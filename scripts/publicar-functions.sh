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
  while IFS= read -r caminho; do
    [ -n "$caminho" ] || continue
    case "$caminho" in
      publico/placas/crm-dominio.mjs|publico/placas/crm-catalogo.mjs) fn=leo-sync ;;
      supabase/functions/*/*) fn="${caminho#supabase/functions/}"; fn="${fn%%/*}" ;;
      *) echo "Arquivo compartilhado de functions alterado: selecione as functions explicitamente." >&2; exit 2 ;;
    esac
    if [[ "$fn" = _* ]]; then
      echo "Dependencia compartilhada alterada: revise os imports e selecione as functions explicitamente. Nenhum deploy automatico." >&2
      exit 2
    fi
    [[ "$fn" =~ ^[a-z][a-z0-9_-]*$ ]] || { echo "Nome de function invalido; nenhum deploy realizado." >&2; exit 2; }
    if [ ! -f "$RAIZ/$fn/index.ts" ]; then
      echo "$fn: removida do repositorio; nao sera removida nem republicada no servidor automaticamente."
      continue
    fi
    case " ${FUNCOES[*]:-} " in *" $fn "*) ;; *) FUNCOES+=("$fn") ;; esac
  done <<< "$ALTERADOS"
  if [ ${#FUNCOES[@]} -eq 0 ]; then
    echo "Nenhuma function alterada neste push. Nenhum deploy realizado."
    exit 0
  fi
elif [ ${#FUNCOES[@]} -eq 0 ]; then
  # Execucao manual conserva a opcao explicita de publicar o conjunto.
  FUNCOES=(equipe-auth leo-sync)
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
for fn in "${FUNCOES[@]}"; do
  [ -f "$fn/index.ts" ] || { echo "$fn: nao existe em supabase/functions"; falhou=1; continue; }

  # _shared/cripto.ts sobe junto de quem importa (login e conferencia de cracha).
  # O nome do arquivo tem de ser o CAMINHO RELATIVO que o import usa
  # ("../_shared/cripto.ts"), senao o bundle nao resolve e a function sobe morta.
  entrada="$fn/index.ts"
  args=()
  if [ "$fn" = leo-sync ] && grep -Fq '../../../publico/placas/crm-dominio.mjs' "$entrada"; then
    # A API recebe apenas arquivos internos ao pacote. Mantém as mesmas regras
    # da tela sem duplicar o código no repositório nem enviar a pasta pública.
    entradaCrm=$(mktemp)
    trap 'rm -f "$entradaCrm"' EXIT
    entrada="$entradaCrm"
    sed 's|\.\./\.\./\.\./publico/placas/crm-dominio\.mjs|./crm-dominio.mjs|g' "$fn/index.ts" > "$entrada"
    for dep in crm-dominio.mjs crm-catalogo.mjs; do
      arquivo="../../publico/placas/$dep"
      [ -s "$arquivo" ] || { echo "Falta a dependência $dep de leo-sync." >&2; exit 2; }
      args+=(-F "file=@$arquivo;filename=$dep;type=application/javascript")
    done
  fi
  args+=(-F "file=@$entrada;filename=index.ts;type=application/typescript")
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
    dep="${arquivo#"$fn/"}"
    args+=(-F "file=@$arquivo;filename=$dep;type=application/typescript")
  done < <(find "$fn" -type f \( -name '*.ts' -o -name '*.mjs' -o -name '*.js' \) ! -path "$fn/index.ts" | sort)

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
