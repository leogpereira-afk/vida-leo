#!/bin/bash
# ============================================================================
# Publica as Edge Functions da Central do Leo no Supabase.
#
# POR QUE ESTE ARQUIVO EXISTE: a integracao GitHub<->Supabase do projeto nao
# republica as functions deste repositorio no push. Sem isto, o codigo fica no
# git e o servidor continua rodando a versao velha, calado -- a equipe-auth
# manda no login de seis sistemas, entao esse silencio custa caro.
#
# ARMADILHA: a Management API recusa o User-Agent padrao do urllib (Cloudflare
# 1010, HTTP 403). Por isso aqui e curl, e nao um script Python.
#
# COMO USAR (o token e o "personal access token" do Supabase, comeca com sbp_;
# pegue em https://supabase.com/dashboard/account/tokens):
#
#   export SUPABASE_ACCESS_TOKEN=sbp_...
#   ./scripts/publicar-functions.sh                 # publica todas
#   ./scripts/publicar-functions.sh leo-sync        # so uma
#   ./scripts/publicar-functions.sh --changed BASE_SHA HEAD_SHA # somente alteradas no push
#
# O token NAO fica gravado em lugar nenhum: sai do ambiente e some quando o
# terminal fecha. Nunca escreva ele num arquivo do repositorio -- este repo e
# publico.
# ============================================================================
set -euo pipefail

REF="${SUPABASE_PROJECT_REF:-heveemylixartyijxewh}"
TOKEN="${SUPABASE_ACCESS_TOKEN:-}"
RAIZ="$(cd "$(dirname "$0")/../supabase/functions" && pwd)"

FUNCOES=("$@")
if [ "${1:-}" = "--changed" ]; then
  if [ "$#" -ne 3 ] || ! [[ "$2" =~ ^[0-9a-fA-F]{40}$ ]] || ! [[ "$3" =~ ^[0-9a-fA-F]{40}$ ]]; then
    echo "Use --changed BASE_SHA HEAD_SHA com duas referencias completas." >&2
    exit 2
  fi
  BASE="$2"
  CABECA="$3"
  cd "$RAIZ/../.."
  if [ "$BASE" = "0000000000000000000000000000000000000000" ]; then
    BASE=$(git hash-object -t tree /dev/null)
  else
    git cat-file -e "$BASE^{commit}" 2>/dev/null || { echo "A referencia anterior nao esta disponivel; nenhum deploy realizado." >&2; exit 2; }
  fi
  git cat-file -e "$CABECA^{commit}" 2>/dev/null || { echo "A referencia atual nao esta disponivel; nenhum deploy realizado." >&2; exit 2; }
  [ "$(git rev-parse HEAD)" = "$CABECA" ] || { echo "O checkout nao corresponde ao push; nenhum deploy realizado." >&2; exit 2; }
  # --no-renames inclui origem e destino quando um modulo muda de function.
  # Nomes de function sao slugs; caminhos fora desse formato falham fechados.
  ALTERADOS=$(git -c core.quotePath=false diff --no-renames --name-only "$BASE" "$CABECA" -- supabase/functions/ \
      publico/placas/crm-dominio.mjs publico/placas/crm-catalogo.mjs) || exit 2
  FUNCOES=()
  selecionar_funcao() {
    local fn="$1"
    if [[ "$fn" = _* ]]; then
      echo "Dependencia compartilhada alterada: revise os imports e selecione as functions explicitamente. Nenhum deploy automatico." >&2
      exit 2
    fi
    [[ "$fn" =~ ^[a-z][a-z0-9_-]*$ ]] || { echo "Nome de function invalido; nenhum deploy realizado." >&2; exit 2; }
    if [ ! -f "$RAIZ/$fn/index.ts" ]; then
      echo "$fn: removida do repositorio; nao sera removida nem republicada no servidor automaticamente."
      return 0
    fi
    case " ${FUNCOES[*]:-} " in *" $fn "*) ;; *) FUNCOES+=("$fn") ;; esac
  }
  while IFS= read -r caminho; do
    [ -n "$caminho" ] || continue
    case "$caminho" in
      publico/placas/crm-dominio.mjs|publico/placas/crm-catalogo.mjs)
        selecionar_funcao leo-sync
        if [ -f "$RAIZ/leo-placas-pla/index.ts" ]; then selecionar_funcao leo-placas-pla; fi
        ;;
      supabase/functions/*/*) fn="${caminho#supabase/functions/}"; selecionar_funcao "${fn%%/*}" ;;
      *) echo "Arquivo compartilhado de functions alterado: selecione as functions explicitamente." >&2; exit 2 ;;
    esac
  done <<< "$ALTERADOS"
  if [ ${#FUNCOES[@]} -eq 0 ]; then
    echo "Nenhuma function alterada neste push. Nenhum deploy realizado."
    exit 0
  fi
elif [ ${#FUNCOES[@]} -eq 0 ]; then
  # Execucao manual conserva a opcao explicita de publicar o conjunto.
  FUNCOES=(equipe-auth leo-sync)
  if [ -f "$RAIZ/leo-placas-pla/index.ts" ]; then FUNCOES+=(leo-placas-pla); fi
fi

for fn in "${FUNCOES[@]}"; do
  [[ "$fn" =~ ^[a-z][a-z0-9_-]*$ ]] || { echo "Nome de function invalido." >&2; exit 2; }
done
if [ -z "$TOKEN" ]; then
  echo "Falta SUPABASE_ACCESS_TOKEN. Nenhuma function foi publicada." >&2
  exit 1
fi

cd "$RAIZ"
falhou=0
temporario=""
for fn in "${FUNCOES[@]}"; do
  [ -f "$fn/index.ts" ] || { echo "$fn: nao existe em supabase/functions"; falhou=1; continue; }

  # _shared/cripto.ts sobe junto de quem importa (login e conferencia de cracha).
  # O nome do arquivo tem de ser o CAMINHO RELATIVO que o import usa
  # ("../_shared/cripto.ts"), senao o bundle nao resolve e a function sobe morta.
  pacote="$fn"
  args=()
  if [ "$fn" = leo-placas-pla ] || { [ "$fn" = leo-sync ] && grep -Fq '../../../publico/placas/crm-dominio.mjs' "$fn/index.ts"; }; then
    # Os módulos do Plá também importam as regras do CRM entre si. Reescreva
    # os caminhos apenas no pacote, sem tocar no código da Central ou do Plá.
    if [ -z "$temporario" ]; then
      temporario=$(mktemp -d)
      trap 'rm -rf -- "$temporario"' EXIT
    fi
    pacote="$temporario/$fn"
    mkdir -p "$pacote"
    while IFS= read -r arquivo; do
      dep="${arquivo#"$fn/"}"
      mkdir -p "$(dirname "$pacote/$dep")"
      sed -E 's#\.\./\.\./\.\./publico/placas/(crm-(dominio|catalogo)\.mjs)#./\1#g' "$arquivo" > "$pacote/$dep"
    done < <(find "$fn" -type f \( -name '*.ts' -o -name '*.mjs' -o -name '*.js' \) | sort)
    for dep in crm-dominio.mjs crm-catalogo.mjs; do
      arquivo="../../publico/placas/$dep"
      [ -s "$arquivo" ] || { echo "Falta a dependência $dep de $fn." >&2; exit 2; }
      cp "$arquivo" "$pacote/$dep"
    done
  fi
  args+=(-F "file=@$pacote/index.ts;filename=index.ts;type=application/typescript")
  # Procura o IMPORT, nao a mencao. Com `grep -q "_shared/cripto.ts"` bastava a
  # palavra aparecer num comentario para o script anexar um arquivo que aquele
  # repositorio nem tem -- e o curl morria com "Failed to open/read local data",
  # que nao diz nada sobre a causa. Aconteceu com a equipe-auth, que so CITA o
  # cripto.ts do painel para dizer que repete o mesmo mecanismo.
  # Anexa TODO arquivo de _shared que o index.ts importar. O padrao casa o ALVO
  # do import (`from "../_shared/x.ts"`), e nao a palavra solta: um `grep
  # "_shared/cripto.ts"` pegava a mencao em COMENTARIO (e anexava arquivo que o
  # repo nao tem), e um `grep "^import"` perdia o import MULTILINHA -- que e o
  # do painel-auth, e o deploy dele quebrou por isso em 17/08/2026.
  while read -r dep; do
    [ -f "_shared/$dep" ] && args+=(-F "file=@_shared/$dep;filename=../_shared/$dep;type=application/typescript")
  done < <(grep -oE 'from "\.\./_shared/[A-Za-z0-9_.-]+\.ts"' "$fn/index.ts" \
             | sed -E 's|.*_shared/||; s|"$||' | sort -u)

  # Inclui os módulos TypeScript e JavaScript da function, também dependências
  # transitivas. Inspecionar apenas imports do index deixava módulos de fora.
  while IFS= read -r arquivo; do
    dep="${arquivo#"$pacote/"}"
    tipo=application/typescript
    case "$dep" in crm-dominio.mjs|crm-catalogo.mjs) tipo=application/javascript ;; esac
    args+=(-F "file=@$arquivo;filename=$dep;type=$tipo")
  done < <(find "$pacote" -type f \( -name '*.ts' -o -name '*.mjs' -o -name '*.js' \) ! -path "$pacote/index.ts" | sort)

  # POST /functions/deploy com uma parte `metadata` em JSON. O caminho antigo
  # (PATCH /functions/<slug> com os campos na query string) responde
  # "Cannot read properties of undefined" desde agosto/2026 -- e o erro nao diz
  # nada sobre o que mudou, entao fica registrado aqui.
  #
  # verify_jwt=false de proposito: quem confere o cracha e a propria function,
  # com o PAINEL_JWT_SECRET. O gateway do Supabase nao conhece esse cracha.
  resp=$(curl -sS -X POST \
    "https://api.supabase.com/v1/projects/$REF/functions/deploy?slug=$fn" \
    -H "Authorization: Bearer $TOKEN" \
    -F "metadata={\"entrypoint_path\":\"index.ts\",\"name\":\"$fn\",\"verify_jwt\":false};type=application/json" \
    "${args[@]}") || { echo "$fn: falhou a chamada"; falhou=1; continue; }

  echo "$resp" | FN="$fn" python3 -c "
import json, os, sys
fn = os.environ['FN']
try:
    d = json.load(sys.stdin)
except Exception:
    print(f'{fn}: resposta inesperada'); sys.exit(1)
if d.get('version'):
    print(f\"{fn}: {d.get('status')} v{d.get('version')}\")
else:
    print(f\"{fn}: ERRO -- {d.get('message') or d}\"); sys.exit(1)
" || falhou=1
done

exit $falhou
