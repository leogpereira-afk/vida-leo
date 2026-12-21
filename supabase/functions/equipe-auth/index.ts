// ============================================================================
// equipe-auth — o login de verdade do Brief e do PCP.
//
// O QUE ESTA FUNÇÃO CONSERTA
// Nos dois apps, a conta da pessoa morava dentro do JSON de configuração que
// todo aparelho baixa, com a SENHA EM TEXTO PURO, e a conferência acontecia no
// navegador. Como o token que autoriza o download está no bundle público, dava
// para ler a senha de todo mundo só abrindo o site. Aqui a senha vira PBKDF2
// (mesmo mecanismo do Painel: 120 mil iterações, salt de 16 bytes, hex) e a
// conferência acontece no servidor.
//
// O CRACHÁ É LONGO DE PROPÓSITO (30 dias). O Brief e o PCP são usados na rua,
// muitas vezes sem sinal. Login novo precisa de internet uma vez; depois o
// aparelho segue funcionando com o crachá guardado. Sessão curta trancaria o
// instalador no meio de uma obra.
//
// QUEM PODE ADMINISTRAR
//   1) quem tem crachá de papel administrador DAQUELE sistema; ou
//   2) a Central do Léo — o mesmo token HMAC da leo-sync (LEO_SESSION_SECRET).
// A Central é o dono da empresa: por decisão dele, ela manda em tudo.
//
// verify_jwt = false: quem autoriza é o crachá conferido aqui dentro, e o
// preflight CORS chega sem credencial nenhuma.
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const JWT_SECRET = Deno.env.get("EQUIPE_JWT_SECRET") ?? "";
const LEO_SECRET = Deno.env.get("LEO_SESSION_SECRET") ?? "";
const DIAS = 30;
const SISTEMAS = ["brief", "pcp", "compras", "dre", "painel", "rh", "pops", "vof", "central", "bosques", "domo"] as const;
type Sistema = typeof SISTEMAS[number];

// Papéis de cada sistema, com quem administra. Lista fechada: papel digitado
// errado vira gente sem acesso a nada (ou com acesso demais).
const PAPEIS: Record<Sistema, { todos: string[]; admin: string[] }> = {
  // bosques (25/08/2026): sistema PESSOAL do dono, só-leitura no painel-acesso
  // — ninguém cria conta dele por aqui; a lista existe para validação apenas.
  bosques: { todos: ["direcao", "escritorio", "corretor"], admin: [] },
  // domo (25/08/2026): idem — sistema pessoal do dono, só-leitura no painel.
  domo: { todos: ["direcao", "escritorio", "obra"], admin: [] },
  // medidor (05/08/2026): quem vai à rua medir. Vê só o que foi DIRECIONADO a
  // ele e só a parte de campo do briefing (da etapa 4 em diante). Não cria
  // briefing, não vê preço nem O.S. -- o trabalho dele é medir e fotografar.
  brief: { todos: ["vendedor", "designer", "medidor", "admin"], admin: ["admin"] },
  pcp: {
    todos: ["admin", "pcp", "montagem", "operacao", "comercial"],
    admin: ["admin"],
  },
  // Compras (03/08/2026): admin aprova e configura; comprador cota e emite OC;
  // solicitante pede material e registra recebimento.
  compras: { todos: ["admin", "comprador", "solicitante"], admin: ["admin"] },
  // DRE (03/08/2026): é uma PORTA, não um quadro de gente. Uma senha de entrada
  // para quem alimenta o sistema. `admin: []` de propósito — ninguém administra
  // acesso de dentro do DRE; a senha se troca pela Central.
  dre: { todos: ["equipe"], admin: [] },
  // Painel e RH têm login PRÓPRIO e mais antigo que este. Eles entram aqui só
  // para a Central poder administrar de um lugar só — ninguém faz login por
  // esta função neles, e ninguém administra a partir de dentro deles aqui.
  painel: { todos: ["tudo"], admin: [] },
  rh: { todos: ["ADMIN_RH", "GESTOR", "COLABORADOR"], admin: [] },
  // A Central do Léo (11/08/2026): app pessoal, uma pessoa só. Entra no quadro
  // para deixar de ser um caso à parte -- mesma tabela, mesmo crachá, mesma
  // senha. `admin: []` porque nao se administra acesso de dentro dela.
  central: { todos: ["dono"], admin: [] },
  // Pops & Fabricação (03/08/2026): admin edita tudo e vê o mapa de treinamento;
  // gestor edita os POPs do(s) setor(es) dele; equipe lê e registra leitura.
  pops: { todos: ["admin", "gestor", "equipe"], admin: ["admin"] },
  // Método V.O.F. (25/09/2026): sistema próprio do método do Léo, que saiu da
  // Central. admin é o Léo (tudo, inclusive apagar e editar o conteúdo do APN);
  // facilitador lê tudo e cria e edita turmas, empresas, diagnósticos, planos e
  // salas, sem apagar. Participante de turma não tem conta. Sem entrada em
  // TAB_CFG: o V.O.F. não espelha elenco na própria config.
  vof: { todos: ["admin", "facilitador"], admin: ["admin"] },
};

/* Sistemas com mecanismo próprio: a Central administra, mas o login é lá.
   O `login` é recusado para eles, e `salvarConta`/`removerConta` caem em
   handlers que escrevem na tabela de VERDADE de cada um (painel_contas, perfis
   + Auth) — nunca em `equipe_contas`.

   `central` entrou em 16/08/2026, e a falta dela era um buraco silencioso: a
   Central do Léo autentica pela leo-sync (LEO_SESSION_SECRET) e não tem linha
   em `equipe_contas`. Sem estar aqui, um `salvarConta` para sistema `central`
   caía no ramo genérico e CRIAVA essa linha, com senha PBKDF2 — uma segunda
   senha, válida, para o app pessoal do dono, nascida de um clique em "Criar a
   conta lá" na tela de Acessos. E `login` responderia 200 com ela.

   Diferente de painel e rh, `central` não tem handler próprio: não se
   administra de lugar nenhum. Ela aparece na tela de Acessos só como registro
   de quem a abre. */
const EXTERNOS = new Set(["painel", "rh", "central"]);
// Dos EXTERNOS, os que a Central sabe administrar. `central` fica de fora de
// propósito — ver acima.
const ADMINISTRAVEIS = new Set(["painel", "rh"]);
// TERCEIRA copia desta lista (as outras: painel/supabase/functions/painel-auth
// e painel/src/lib/modulos.js). Ela estava CINCO modulos atrasada -- gestao,
// glossario, compromissos, manutencoes e patrimonio -- e o filtro abaixo
// descartava esses ids sem dizer nada: a direcao marcava a caixa, recebia
// {ok:true} e a pessoa nao ganhava acesso nenhum.
//
// Nao da para importar de outro repo aqui, entao a defesa e o `descartados` da
// resposta: id que nao existir volta na resposta e a tela reclama. Modulo novo
// entra nos TRES lugares.
// fluxo-caixa e produtos sairam: as telas nao existem mais no painel.
const MODULOS_PAINEL = ["virada", "ferramenta-ia", "gestao", "contas-atrasadas", "orcamentos",
  "bancos", "marketing", "licitacoes", "glossario", "compromissos", "manutencoes",
  // `permutas` faltava aqui, e aconteceu exatamente o que o aviso acima
  // descreve: em 19/08/2026 a direcao marcou Permutas para duas pessoas, viu a
  // caixa marcada, e ninguem ganhou acesso. Dois dias procurando o defeito na
  // tela de Permutas, que estava certa -- o buraco era esta lista.
  "permutas",
  // E ACONTECEU DE NOVO em 20/08/2026, com `campanhas`. Do mesmo jeito: o Leo
  // marcou a caixa, viu marcada, e ninguem ganhou acesso. Eu conferi as duas
  // listas do repo do painel (13/13, "sem divergencia") e nao rodei o
  // `conferir-sistemas.mjs`, que le esta aqui e teria acusado na hora.
  // O script agora roda no deploy do painel -- ver .github/workflows/pages.yml.
  "campanhas",
  // 14/09/2026 — as duas telas de agenda so para ver no Painel: "agenda"
  // (calendario e programacao da producao) e "calendario-empresa" (os eventos
  // da casa). Entraram nas TRES listas na mesma hora, de proposito: e esta
  // aqui, a terceira, que de fato concede -- as duas de cima ja estavam certas
  // nas vezes em que permutas e campanhas nao funcionaram.
  "agenda", "calendario-empresa", "reunioes", "demandas",
  // 14/09/2026 -- `documentos` ("Documentos e ativos") nasce aqui como modulo
  // de verdade. Ate hoje a tela nao tinha modulo NENHUM: a rota do Painel
  // abria sem `Restrito`, o item entrava no menu fora do filtro, e a porta de
  // dados (painel-ativos) so exigia modulo para marketing/licitacao/predial.
  // Quem entrasse com um unico modulo de consulta lia -- e APAGAVA -- as
  // certidoes da empresa, o contrato social, as apolices com a importancia
  // segurada e a ficha dos carros e maquinas. A tela de conceder acesso
  // prometia o contrario, com todas as letras.
  "documentos", "documentos-pessoais",
  "financeiro", "financeiro-pessoas", "financeiro-fiscal", "financeiro-conferencia", "financeiro-exportar", "financeiro-documentos",
  "patrimonio", "inventario-valores", "seguranca",
  // 15/09/2026 -- "planilhas": as planilhas do Google que a casa mexe (a
  // Caixinha, os servicos de terceiro), abertas DENTRO do Painel, no molde da
  // aba Planilhas da Central do Leo. Duas coisas que quem mexer aqui precisa
  // saber:
  //
  // 1. O MODULO E PLANO DE PROPOSITO. Cada planilha pertence a um SETOR, e o
  //    setor e concedido a parte -- nao como `planilhas:FIN` dentro desta
  //    lista. Se fosse assim, o `filter(p => MODULOS_PAINEL.includes(p))` la
  //    embaixo descartaria `planilhas:FIN` (includes e igualdade exata) e a
  //    concessao de setor sumiria calada, que e o defeito que permutas e
  //    campanhas ja pagaram. A regua de setor mora no SERVIDOR, na poda da
  //    leitura, e nunca nesta string.
  // 2. O PAINEL DECIDE QUEM ACHA A PLANILHA; O GOOGLE DECIDE QUEM LE. Sao duas
  //    trancas, e a tela diz isso com todas as letras. Enquanto uma planilha
  //    estiver compartilhada como "qualquer pessoa com o link", este modulo
  //    organiza um menu -- nao fecha uma porta.
  "planilhas",
  "configuracoes"];
// Calculado na hora de usar, não na carga do módulo: normalizarUsuario é um
// const declarado mais abaixo, e chamá-lo aqui derruba a function inteira.
const masterPainel = () => normalizarUsuario(Deno.env.get("PAINEL_AUTH_MASTER_USUARIO") || "leonardo");
const DOMINIO_RH = "rh.impresilk.local";

const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json" } });

const enc = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytesHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));

// Comparação em tempo constante: com === o tempo de resposta contaria quantos
// caracteres bateram.
function igual(a: string, b: string): boolean {
  let dif = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return dif === 0;
}

// Mesma normalização do Painel e do RH: o nome é a chave de login, então tem
// que casar com acento, sem acento, maiúscula e espaço sobrando.
const normalizarUsuario = (s: unknown): string =>
  String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();

// ------------------------------------------------------------------ senha
// PBKDF2-HMAC-SHA256, salt de 16 bytes, 256 bits de saída, tudo em hex —
// idêntico ao painel/_shared/cripto.ts, de propósito: um mecanismo de senha
// reescrito é um mecanismo de senha enfraquecido.
async function hashSenha(senha: string, saltHex?: string, iter = 120000) {
  const salt = saltHex ? bytesHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const km = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, km, 256);
  return { hash: hex(new Uint8Array(bits)), salt: hex(salt), iter };
}

async function conferirSenha(senha: string, reg: { hash?: string; salt?: string; iter?: number }) {
  if (!reg?.hash || !reg?.salt) return false;
  const { hash } = await hashSenha(senha, reg.salt, reg.iter || 120000);
  return igual(hash, reg.hash);
}

// ------------------------------------------------------------------ crachá
// JWT HS256 escrito à mão (só Web Crypto, sem dependência).
const b64url = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const b64urlBytes = (s: string) => {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const b64urlTexto = (s: string) => b64url(enc.encode(s));

async function chaveHmac(segredo: string) {
  return crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" },
    false, ["sign", "verify"]);
}

async function assinarCracha(dados: Record<string, unknown>) {
  const agora = Math.floor(Date.now() / 1000);
  const corpo = { ...dados, iat: agora, exp: agora + DIAS * 86400 };
  const cab = b64urlTexto(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const meio = `${cab}.${b64urlTexto(JSON.stringify(corpo))}`;
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await chaveHmac(JWT_SECRET), enc.encode(meio)));
  return `${meio}.${b64url(sig)}`;
}

async function lerCracha(token: string): Promise<Record<string, any> | null> {
  const p = String(token || "").split(".");
  if (p.length !== 3) return null;
  const ok = await crypto.subtle.verify("HMAC", await chaveHmac(JWT_SECRET),
    b64urlBytes(p[2]), enc.encode(`${p[0]}.${p[1]}`));
  if (!ok) return null;
  try {
    const corpo = JSON.parse(new TextDecoder().decode(b64urlBytes(p[1])));
    if (!corpo.exp || corpo.exp < Math.floor(Date.now() / 1000)) return null;
    return corpo;
  } catch { return null; }
}

// Crachá da Central do Léo: "<expira_ms>.<hmac hex>" assinado com LEO_SESSION_SECRET.
// É o mesmo formato da leo-sync — reaproveitado para a Central não precisar de
// mais um segredo só para administrar acessos.
/* O CRACHÁ DA CENTRAL ABRE OS SETE SISTEMAS. Ele é emitido pelo app pessoal do
   Léo (leo-sync) depois do login dele, e aqui vale como "admin de tudo": criar,
   trocar senha e remover acesso em qualquer sistema.

   O da leo-sync vale 180 DIAS, porque lá ele é sessão de um app pessoal. Aceitar
   180 dias AQUI é outra coisa: um crachá copiado do navegador dele — ou deixado
   num computador — administra a empresa inteira por meio ano.

   Então a validade é conferida DUAS vezes: não pode estar vencido, e não pode
   ter nascido para durar mais que TETO_CENTRAL. Sessão longa continua servindo
   para o app pessoal; para mandar nos sistemas, tem de ser recente. */
const TETO_CENTRAL_MS = 12 * 60 * 60 * 1000;

async function ehCentral(token: string): Promise<boolean> {
  if (!LEO_SECRET || !token) return false;
  const [expS, mac] = String(token).split(".");
  const exp = Number(expS);
  if (!exp || exp < Date.now() || !mac || mac.length !== 64) return false;
  if (exp > Date.now() + TETO_CENTRAL_MS) return false;
  const chave = await crypto.subtle.importKey("raw", enc.encode(LEO_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const calc = hex(new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(String(exp)))));
  return igual(calc, mac);
}

const bearer = (req: Request) => (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

// Quem está pedindo: a Central, um admin do sistema, ou ninguém.
//
// O PAPEL VEM DO BANCO, NÃO DO CRACHÁ. O crachá vale 30 dias — se a permissão
// saísse de dentro dele, rebaixar ou desligar um admin só teria efeito um mês
// depois. Aqui o crachá só diz QUEM é; o que essa pessoa pode, pergunta-se à
// tabela toda vez.
async function quemPede(req: Request, sistema: Sistema) {
  const t = bearer(req);
  if (await ehCentral(t)) return { central: true, admin: true, quem: "central", usuario: "" };
  const c = await lerCracha(t);
  if (!c || c.sis !== sistema) return { central: false, admin: false, quem: "", usuario: "" };
  const { data: conta } = await sb.from("equipe_contas").select("papel, ativo")
    .eq("sistema", sistema).eq("usuario", String(c.sub)).maybeSingle();
  // conta apagada ou desativada perde tudo na hora, mesmo com crachá válido
  const vale = !!conta && conta.ativo !== false;
  return {
    central: false,
    admin: vale && PAPEIS[sistema].admin.includes(String(conta!.papel)),
    quem: `${sistema}:${c.sub}`,
    usuario: String(c.sub),
  };
}

// A operação deixaria o sistema sem nenhuma conta de gestão ativa?
async function ficariaSemAdmin(sistema: Sistema, usuario: string, papelNovo: string, ativoNovo: boolean) {
  const { data } = await sb.from("equipe_contas").select("usuario, papel, ativo").eq("sistema", sistema);
  const admins = (data ?? []).filter((c: any) => c.ativo !== false && PAPEIS[sistema].admin.includes(c.papel));
  if (!admins.some((c: any) => c.usuario === usuario)) return false;   // não é admin ativo: não muda a conta
  const continua = ativoNovo && PAPEIS[sistema].admin.includes(papelNovo);
  return admins.length === 1 && !continua;
}

// ---------------------------------------------------------------- painel
// Mesma tabela e MESMO formato de senha que a painel-auth usa (PBKDF2 120k,
// salt 16 bytes, tudo hex, em três colunas). Se isto divergir, a conta criada
// aqui não abre lá — por isso não se reescreve o mecanismo, se repete.
async function painelListar() {
  const { data, error } = await sb.from("painel_contas")
    .select("usuario, nome, permissoes, vendedor_id, atualizado_em").order("usuario");
  if (error) throw new Error(error.message);
  return (data ?? []).map((c: any) => ({
    usuario: c.usuario,
    nome: c.nome || c.usuario,
    papel: (c.permissoes ?? []).includes("*") ? "tudo" : ((c.permissoes ?? []).join(", ") || "nada"),
    ativo: true,                       // o Painel não tem "desativado": ou existe, ou não
    trocarSenha: false,
    atualizadoEm: c.atualizado_em,
    master: c.usuario === masterPainel(),
  }));
}

async function painelSalvar(body: Record<string, any>) {
  const usuario = normalizarUsuario(body.usuario);
  if (!usuario) return json({ erro: "Informe o usuário." }, 400);
  if (usuario === masterPainel()) {
    return json({ erro: "Esta é a conta da direção no Painel: ela já entra e já vê tudo. A senha dela se troca dentro do Painel." }, 400);
  }
  const { data: atual } = await sb.from("painel_contas").select("*").eq("usuario", usuario).maybeSingle();
  const senha = String(body.senha ?? "");
  if (!atual && senha.length < 6) return json({ erro: "Defina uma senha de ao menos 6 caracteres." }, 400);
  if (senha && senha.length < 6) return json({ erro: "A senha precisa ter ao menos 6 caracteres." }, 400);
  const reg = senha ? await hashSenha(senha) : { hash: atual!.hash, salt: atual!.salt, iter: atual!.iter };
  // "tudo" = curinga; qualquer outra coisa vira a lista de módulos informada
  const pedidos: string[] = Array.isArray(body.permissoes) ? body.permissoes : [];
  const permissoes = body.papel === "tudo" ? ["*"]
    : (Array.isArray(body.permissoes) ? pedidos.filter((p: string) => MODULOS_PAINEL.includes(p))
      : (atual?.permissoes ?? []));
  // O que foi pedido e nao existe aqui. Vai na resposta para a tela reclamar --
  // silencio aqui e concessao que nunca aconteceu, e ninguem descobre.
  const descartados = pedidos.filter((p: string) => !MODULOS_PAINEL.includes(p) && p !== "*");
  /* O VÍNCULO COM O VENDEDOR passa a poder ser gravado daqui. Antes esta linha
     era `atual?.vendedor_id ?? ""` sem alternativa: preservava, e só. Como a
     tela de Acessos escreve o Painel por esta função, NÃO HAVIA CAMINHO NENHUM
     para ligar alguém a um vendedor — a Michelle ficou 149 orçamentos sem o
     dela, abrindo a mesa do time inteiro em vez da própria fila, e sem aviso.
     Ausente continua preservando (é o que a maioria das gravações quer). */
  const { error } = await sb.from("painel_contas").upsert({
    usuario, nome: String(body.nome ?? "").trim() || usuario, permissoes,
    vendedor_id: body.vendedorId === undefined
      ? (atual?.vendedor_id ?? "")
      : String(body.vendedorId ?? "").replace(/\s+/g, " ").trim(),
    ...reg, atualizado_em: new Date().toISOString(),
  }, { onConflict: "usuario" });
  if (error) throw new Error(error.message);
  return json({ ok: true, temporaria: false, descartados: descartados.length ? descartados : undefined });
}

async function painelRemover(body: Record<string, any>) {
  const usuario = normalizarUsuario(body.usuario);
  if (!usuario) return json({ erro: "Informe o usuário." }, 400);
  if (usuario === masterPainel()) return json({ erro: "A conta da direção não pode ser removida." }, 400);
  const { error } = await sb.from("painel_contas").delete().eq("usuario", usuario);
  if (error) throw new Error(error.message);
  return json({ ok: true });
}

// ---------------------------------------------------------------- rh
// O RH usa o Supabase Auth de verdade: a senha mora em auth.users e a tabela
// "perfis" só liga a conta a um colaborador e a um perfil. O login é por NOME;
// o e-mail é sintético só porque o Auth exige um.
const emailRh = (usuario: string) => `${usuario.replace(/\s+/g, ".")}@${DOMINIO_RH}`;

async function rhListar() {
  const { data, error } = await sb.from("perfis")
    .select("usuario, nome, perfil, colaborador_id, atualizado_em").order("usuario");
  if (error) throw new Error(error.message);
  return (data ?? []).map((c: any) => ({
    usuario: c.usuario, nome: c.nome || c.usuario, papel: c.perfil,
    ativo: true, trocarSenha: false, atualizadoEm: c.atualizado_em,
  }));
}

async function rhSalvar(body: Record<string, any>) {
  const usuario = normalizarUsuario(body.usuario);
  const perfil = String(body.papel ?? "COLABORADOR");
  if (!usuario) return json({ erro: "Informe o nome." }, 400);
  if (!PAPEIS.rh.todos.includes(perfil)) return json({ erro: "Perfil inválido." }, 400);
  const senha = String(body.senha ?? "");
  const { data: existente } = await sb.from("perfis").select("user_id, colaborador_id, nome").eq("usuario", usuario).maybeSingle();
  if (!existente && senha.length < 6) return json({ erro: "Defina uma senha de ao menos 6 caracteres." }, 400);

  // Conta nova precisa estar ligada a um colaborador — senão o RH mostra uma
  // pessoa que não existe na ficha de ninguém.
  let colaboradorId = existente?.colaborador_id ?? "";
  if (!existente) {
    // A coluna e `registro`, nao `dados` (conferido no banco). Com o nome
    // errado, `r.dados` era sempre undefined, NENHUM colaborador batia e criar
    // conta de RH respondia "nao achei fulano entre os colaboradores" para
    // todo mundo -- ou seja, nunca deu para criar conta de RH por aqui.
    const { data: regs } = await sb.from("registros").select("id, registro").eq("colecao", "colaboradores");
    const achado = (regs ?? []).find((r: any) =>
      normalizarUsuario((r.registro ?? {}).nome) === usuario);
    if (!achado) {
      return json({ erro: `Não achei "${body.usuario}" entre os colaboradores do RH. Cadastre a pessoa no RH primeiro — o acesso se liga à ficha dela.` }, 400);
    }
    colaboradorId = String(achado.id);
  }

  const email = emailRh(usuario);
  let userId = existente?.user_id ?? "";
  if (existente) {
    if (senha) {
      const { error } = await sb.auth.admin.updateUserById(userId, { password: senha });
      if (error) throw new Error(error.message);
    }
  } else {
    const { data, error } = await sb.auth.admin.createUser({
      email, password: senha, email_confirm: true,
      user_metadata: { nome: String(body.nome ?? body.usuario) },
    });
    if (error) throw new Error(error.message);
    userId = data.user!.id;
  }
  const { error: erroPerfil } = await sb.from("perfis").upsert({
    user_id: userId, usuario, colaborador_id: colaboradorId,
    nome: String(body.nome ?? body.usuario), perfil, atualizado_em: new Date().toISOString(),
  });
  if (erroPerfil) throw new Error(erroPerfil.message);
  return json({ ok: true, temporaria: false });
}

async function rhRemover(body: Record<string, any>) {
  const usuario = normalizarUsuario(body.usuario);
  if (!usuario) return json({ erro: "Informe o nome." }, 400);
  const { data: existente } = await sb.from("perfis").select("user_id").eq("usuario", usuario).maybeSingle();
  if (!existente) return json({ ok: true });                 // já não existe
  const { count } = await sb.from("perfis").select("usuario", { count: "exact", head: true }).eq("perfil", "ADMIN_RH");
  const { data: eu } = await sb.from("perfis").select("perfil").eq("usuario", usuario).maybeSingle();
  if (eu?.perfil === "ADMIN_RH" && (count ?? 0) <= 1) {
    return json({ erro: "Este é o único ADMIN_RH. Promova outra pessoa antes de remover esta." }, 400);
  }
  const { error } = await sb.auth.admin.deleteUser(existente.user_id);   // cascata apaga o perfil
  if (error) throw new Error(error.message);
  return json({ ok: true });
}

async function registrar(sistema: string, usuario: string, acao: string, por: string, detalhe = "") {
  // O histórico é TESTEMUNHA, não dono da operação: se a gravação falhar, a
  // troca de senha (ou o login) tem que acontecer do mesmo jeito. Sem este
  // try, um problema na tabela de log tirava o sistema inteiro do ar.
  try {
    await sb.from("equipe_acessos_log").insert({ sistema, usuario, acao, por, detalhe });
  } catch (e) {
    console.warn("[equipe-auth] log falhou:", (e as Error)?.message);
  }
}

// ---------------------------------------------------------------- elenco
// Os dois apps continuam precisando saber QUEM é da equipe mesmo sem sinal:
// o Brief usa a lista para conferir se alguém foi desligado e para oferecer os
// designers; o PCP, para montar a tela de montagem. Então o elenco (nome, papel,
// ativo) segue dentro da configuração que os aparelhos baixam — mas SEM SENHA
// NENHUMA, que é o que vazava. Esta função reescreve esse elenco a cada mudança,
// para as duas listas nunca discordarem.
const TAB_CFG: Record<Sistema, string> = {
  brief: "brief_config_global",
  pcp: "pcp_config_global",
  compras: "compras_config_global",
};

async function espelharElenco(sistema: Sistema) {
  // Sistema sem tabela de configuração mapeada não tem elenco para espelhar —
  // e não pode derrubar a criação da conta por causa disso.
  if (!TAB_CFG[sistema]) return "";
  const { data: contas } = await sb.from("equipe_contas")
    .select("usuario, nome, papel, ativo").eq("sistema", sistema).order("usuario");
  const { data: linha } = await sb.from(TAB_CFG[sistema]).select("config").eq("id", true).maybeSingle();
  const cfg = (linha?.config ?? {}) as Record<string, any>;
  const antigos: any[] = Array.isArray(cfg.usuarios) ? cfg.usuarios : [];
  const acharId = (u: string) => {
    const a = antigos.find((x) => normalizarUsuario(x.usuario ?? x.nome) === u);
    return a?.id;
  };
  cfg.usuarios = (contas ?? []).map((c: any) => {
    const base: Record<string, unknown> = {
      nome: c.nome || c.usuario, usuario: c.usuario, papel: c.papel, ativo: c.ativo !== false,
    };
    // o Brief liga o designer ao briefing por este id; quem não tem ganha um
    // agora, senão o designer novo não aparece para ser atribuído
    base.id = acharId(c.usuario) || ("u-" + crypto.randomUUID().slice(0, 8));
    return base;                  // repare: SEM campo "senha"
  });
  const { error } = await sb.from(TAB_CFG[sistema])
    .upsert({ id: true, config: cfg, atualizado_em: new Date().toISOString() }, { onConflict: "id" });
  if (error) { console.error("[equipe-auth] espelharElenco", error.message); return error.message; }
  return "";
}

// Nunca devolve hash nem salt para a tela.
const publica = (c: any) => ({
  usuario: c.usuario,
  nome: c.nome || c.usuario,
  papel: c.papel,
  ativo: c.ativo !== false,
  trocarSenha: !!c.trocar_senha,
  atualizadoEm: c.atualizado_em,
  criadoEm: c.criado_em,
});

// Senha errada espera um pouco — força bruta fica cara sem atrapalhar quem digita.
const freia = () => new Promise((r) => setTimeout(r, 400));
const ERRO_LOGIN = "Usuário ou senha incorretos.";

/* O CRACHÁ NASCEU DEPOIS DA SENHA PROVISÓRIA?
   É a única situação em que a troca da própria senha dispensa a senha atual:
   quem tem um crachá emitido depois que a provisória foi gravada acabou de
   entrar COM ela, então já provou que sabe. Um crachá mais velho não prova
   nada: ele vale 30 dias e mora no localStorage de uma origem que 11 sistemas
   dividem. Antes desta regra, logo depois de a direção definir uma senha
   provisória, qualquer crachá antigo da pessoa escolhia a senha nova dela em
   todos os sistemas, inclusive na entrada única, sem saber senha nenhuma.

   O carimbo é `equipe_contas.atualizado_em` da linha DESTE sistema. Todo
   caminho que grava a provisória carimba na mesma escrita: o `salvarConta`
   daqui e o `acesso_senha_gravar` do Painel. Ele também muda por outros
   motivos (papel, nome, ativar ou desativar), e aí a regra fica mais rígida,
   nunca mais frouxa: a pessoa digita a provisória, ou entra de novo.

   O `iat` vem em segundos inteiros (arredondado para baixo) do login daqui e
   da `acesso-entrar` do Painel. O `+ 1` compensa esse arredondamento: um
   crachá do mesmo segundo da gravação não vira "antigo". Crachá sem `iat`,
   carimbo ausente ou ilegível: antigo, pede a atual. */
function crachaDepoisDaSenha(c: Record<string, any>, carimbo: unknown): boolean {
  const iat = c?.iat;
  if (typeof iat !== "number" || !Number.isFinite(iat)) return false;
  const gravadaEm = Date.parse(String(carimbo ?? ""));
  if (!Number.isFinite(gravadaEm)) return false;
  return (iat + 1) * 1000 >= gravadaEm;
}

// ------------------------------------------------------------------ handler

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  if (!JWT_SECRET) return json({ erro: "EQUIPE_JWT_SECRET ausente" }, 500);

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ erro: "JSON inválido." }, 400); }

  const acao = String(body.acao ?? body.action ?? "");
  const sistema = String(body.sistema ?? "") as Sistema;
  // "historico" com sistema "*" é a visão da Central (todos os sistemas de uma
  // vez) -- por isso ela escapa da lista fechada aqui; quem barra é a checagem
  // de Central lá dentro.
  const precisaSistema = acao !== "eu" && !(acao === "historico" && sistema === "*");
  if (precisaSistema && !SISTEMAS.includes(sistema)) {
    return json({ erro: `sistema inválido (use ${SISTEMAS.join(" ou ")})` }, 400);
  }

  try {
    switch (acao) {
      // -------------------------------------------------------------- login
      case "login": {
        if (EXTERNOS.has(sistema)) {
          return json({ erro: "Este sistema tem login próprio — entre por ele." }, 400);
        }
        const usuario = normalizarUsuario(body.usuario);
        const senha = String(body.senha ?? "");
        if (!usuario || !senha) return json({ erro: "Informe usuário e senha." }, 400);
        /* FREIO. O `freia()` de 400ms daqui embaixo nunca foi freio: ele nao
           serializa, entao 20 tentativas em paralelo voltavam em 2,33s (medido
           em 17/08/2026). A contagem mora no banco (public.porta_travada), a
           mesma que as outras quatro portas de senha usam -- e conta o que ja
           esta no equipe_acessos_log, sem tabela nova.
           Oito falhas em 15 min tranca por 15 min: quem so esqueceu a senha erra
           duas ou tres vezes; oito e quem esta adivinhando. */
        const { data: travado } = await sb.rpc("porta_travada", {
          p_sistema: sistema, p_usuario: usuario,
        });
        if (travado === true) {
          await registrar(sistema, usuario, "login-barrado", "-", "porta travada por tentativas");
          return json({
            erro: "Muitas tentativas seguidas. Espere 15 minutos ou peça uma senha nova à gestão.",
          }, 429);
        }
        const { data: conta } = await sb.from("equipe_contas").select("*")
          .eq("sistema", sistema).eq("usuario", usuario).maybeSingle();
        // Conta inexistente e senha errada precisam ser indistinguíveis, senão
        // dá para descobrir quem tem acesso só tentando nomes.
        if (!conta || !(await conferirSenha(senha, conta))) {
          await freia();
          // Tentativa que falhou também é histórico: é assim que se percebe
          // alguém tentando entrar na conta de outro (ou alguém travado na
          // senha errada, que é o caso comum e merece ajuda).
          await registrar(sistema, usuario, "login-falhou", "-", conta ? "senha errada" : "usuário não existe");
          return json({ erro: ERRO_LOGIN }, 401);
        }
        if (conta.ativo === false) {
          await registrar(sistema, usuario, "login-barrado", "-", "conta desativada");
          return json({ erro: "Este acesso está desativado. Fale com a gestão." }, 403);
        }
        const token = await assinarCracha({ sis: sistema, sub: conta.usuario, nome: conta.nome || conta.usuario, papel: conta.papel });
        await registrar(sistema, conta.usuario, "entrou", `${sistema}:${conta.usuario}`);
        return json({
          token, usuario: conta.usuario, nome: conta.nome || conta.usuario,
          papel: conta.papel, trocarSenha: !!conta.trocar_senha, dias: DIAS,
        });
      }

      // ------------------------------------------------------------- crachá
      // O crachá é emitido POR SISTEMA (claim `sis`), e todas as ações conferem
      // isso -- menos esta, que não conferia. O efeito era concreto: o app do
      // DRE só desloga quem recebe 401, então um crachá do Brief passava aqui,
      // voltava 200 e a TELA do DRE abria para quem nunca teve acesso a ela.
      // Dos dez acessos do Brief, nenhum deveria ver o resultado financeiro.
      case "eu": {
        const c = await lerCracha(bearer(req));
        if (!c || c.sis !== sistema) return json({ erro: "Sessão inválida ou expirada." }, 401);
        return json({ sistema: c.sis, usuario: c.sub, nome: c.nome, papel: c.papel, exp: c.exp });
      }

      case "trocarMinhaSenha": {
        const c = await lerCracha(bearer(req));
        if (!c || c.sis !== sistema) return json({ erro: "Sessão inválida ou expirada." }, 401);
        const nova = String(body.novaSenha ?? "");
        if (nova.length < 6) return json({ erro: "A senha nova precisa de ao menos 6 caracteres." }, 400);
        const { data: conta } = await sb.from("equipe_contas").select("*")
          .eq("sistema", sistema).eq("usuario", c.sub).maybeSingle();
        if (!conta) return json({ erro: "Conta não encontrada." }, 404);
        /* A SENHA ATUAL SÓ É DISPENSADA com a senha provisória E um crachá
           emitido depois dela (ver crachaDepoisDaSenha). É o caminho das telas
           obrigatórias do Brief, do PCP e do POPs, que não mostram o campo:
           a pessoa acabou de entrar com a provisória, o crachá é novo, e a
           troca segue sem a atual. Nada mudou para quem sabe a senha atual. */
        const provisoria = !!conta.trocar_senha;
        if (!(provisoria && crachaDepoisDaSenha(c, conta.atualizado_em))) {
          const atual = String(body.senhaAtual ?? "");
          const quem = String(c.sub);
          const por = `${sistema}:${quem}`;
          // Provisória com crachá antigo e sem a atual: não é tentativa contra
          // senha nenhuma, então não gasta ficha do freio. Fica no histórico,
          // porque é exatamente o formato do ataque que esta regra fecha.
          if (provisoria && !atual) {
            await registrar(sistema, quem, "troca-barrada", por, "crachá anterior à senha provisória, sem a senha atual");
            return json({ erro: "Digite a senha atual (a provisória que você recebeu).", pedeSenhaAtual: true }, 401);
          }
          /* O FREIO, o mesmo do login (public.porta_travada), lido ANTES de
             conferir: a ficha é consumida na mesma operação que decide, e é
             isso que segura uma rajada em paralelo. O `freia()` sozinho nunca
             foi freio. Balde próprio ("senha-atual", o mesmo nome que a
             painel-auth do contrato das senhas usa na troca de senha do
             Painel), e não o do login: quem tem um crachá roubado e erra a
             atual não tranca o dono fora da entrada. E como a senha é uma só
             em todos os sistemas, o balde também é um só por pessoa. Banco
             sem responder aqui NÃO deixa passar: é caminho de escrita de
             senha. */
          const chave = normalizarUsuario(quem);
          const { data: travou, error: erroFreio } = await sb.rpc("porta_travada", {
            p_sistema: "senha-atual", p_usuario: chave,
          });
          if (erroFreio) {
            return json({ erro: "Não consegui conferir a sua senha agora. Tente de novo em instantes." }, 503);
          }
          if (travou === true) {
            await registrar(sistema, quem, "troca-barrada", por, "freio de tentativas");
            return json({ erro: "Muitas tentativas seguidas. Espere 15 minutos e tente de novo." }, 429);
          }
          if (!(await conferirSenha(atual, conta))) {
            await freia();
            // O texto digitado NUNCA vai para o log: só o fato.
            await registrar(sistema, quem, "senha-atual-errada", por,
              provisoria ? "senha provisória, crachá anterior a ela" : "");
            return json({ erro: "Senha atual incorreta." }, 401);
          }
        }
        /* A SENHA VAI PARA TODOS OS LUGARES ONDE ELA MORA, e nao so para a
           linha deste sistema.

           A casa tem 64 lugares guardando senha para ~14 pessoas: uma linha por
           pessoa POR SISTEMA em equipe_contas, mais painel_contas, mais o
           Supabase Auth (que e o que a ENTRADA UNICA confere), mais os hashes
           antigos de acesso_senha_legado. Ate 17/08/2026 este botao escrevia
           UMA dessas: a pessoa trocava a senha dentro do Brief, achava que
           tinha trocado, e continuava entrando no POPs e no Painel com a velha
           -- e a entrada unica, que e a porta que ela usa todo dia, nem ficava
           sabendo.

           Agora: todas as linhas dela em equipe_contas, a do painel_contas se
           houver, o Supabase Auth se ela ja migrou, e os hashes antigos sao
           SUBSTITUIDOS por um so -- o novo. Carimbar os antigos como "usados"
           nao adianta: a acesso-entrar aceita qualquer linha da tabela, sem
           olhar o carimbo.

           O que falhar vira AVISO, nao excecao: a senha deste sistema ja foi
           gravada quando o resto roda, e abortar deixaria a pessoa com senhas
           diferentes e sem saber quais. */
        const reg = await hashSenha(nova);
        const avisos: string[] = [];

        // 1) todas as contas dela nos sistemas de equipe_contas
        const { error } = await sb.from("equipe_contas").update({
          ...reg, trocar_senha: false, atualizado_em: new Date().toISOString(),
        }).eq("usuario", c.sub);
        if (error) throw new Error(error.message);

        // 2) o Painel, que tem tabela propria e o MESMO formato de hash
        const { data: noPainel } = await sb.from("painel_contas")
          .select("usuario").eq("usuario", c.sub).maybeSingle();
        if (noPainel) {
          const { error: e2 } = await sb.from("painel_contas")
            .update({ ...reg, atualizado_em: new Date().toISOString() }).eq("usuario", c.sub);
          if (e2) avisos.push("painel: " + e2.message);
        }

        // 3) a IDENTIDADE (Supabase Auth) e os hashes antigos -- e o que a
        //    entrada unica confere. Sem isto, a senha velha continua abrindo a
        //    porta da frente para sempre.
        const { data: pessoa } = await sb.from("acesso_conta")
          .select("id, auth_user_id").eq("usuario", c.sub).maybeSingle();
        if (pessoa) {
          if (pessoa.auth_user_id) {
            const { error: e3 } = await sb.auth.admin.updateUserById(pessoa.auth_user_id, { password: nova });
            if (e3) avisos.push("entrada unica: " + e3.message);
          }
          await sb.from("acesso_senha_legado").delete().eq("conta_id", pessoa.id);
          const { error: e4 } = await sb.from("acesso_senha_legado").insert({
            conta_id: pessoa.id, origem: "propria", hash: reg.hash, salt: reg.salt, iter: reg.iter,
          });
          if (e4) avisos.push("guarda da entrada unica: " + e4.message);
        }

        await registrar(sistema, String(c.sub), "trocou-senha", `${sistema}:${c.sub}`,
          avisos.length ? avisos.join(" · ") : "valeu em todos os sistemas");
        return json({ ok: true, avisos: avisos.length ? avisos : undefined });
      }

      // --------------------------------------------------------- administrar
      case "listarContas": {
        const q = await quemPede(req, sistema);
        if (!q.admin) return json({ erro: "Apenas a gestão." }, 403);
        if (sistema === "painel") return json({ contas: await painelListar(), papeis: PAPEIS.painel.todos, modulos: MODULOS_PAINEL });
        if (sistema === "rh") return json({ contas: await rhListar(), papeis: PAPEIS.rh.todos });
        const { data, error } = await sb.from("equipe_contas").select("*")
          .eq("sistema", sistema).order("usuario");
        if (error) throw new Error(error.message);
        return json({ contas: (data ?? []).map(publica), papeis: PAPEIS[sistema].todos });
      }

      // ------------------------------------------------------------ histórico
      // O log já era gravado desde sempre — mas não havia por onde LER, então
      // ninguém nunca viu. Esta é a porta: quem administra o sistema vê o
      // histórico DELE; a Central vê o de todos (sistema: "*").
      case "historico": {
        const todos = String(body.sistema ?? "") === "*";
        let q: { central: boolean; admin: boolean; quem: string };
        if (todos) {
          const central = await ehCentral(bearer(req));
          if (!central) return json({ erro: "Apenas a Central." }, 403);
          q = { central: true, admin: true, quem: "central" };
        } else {
          q = await quemPede(req, sistema);
          if (!q.admin) return json({ erro: "Apenas a gestão." }, 403);
        }
        const limite = Math.min(Number(body.limite ?? 200), 500);
        let sel = sb.from("equipe_acessos_log")
          .select("em, sistema, usuario, acao, por, detalhe")
          .order("em", { ascending: false }).limit(limite);
        if (!todos) sel = sel.eq("sistema", sistema);
        if (body.usuario) sel = sel.eq("usuario", normalizarUsuario(body.usuario));
        if (body.acao) sel = sel.eq("acao", String(body.acao));
        const { data, error } = await sel;
        if (error) throw new Error(error.message);
        return json({ linhas: data ?? [] });
      }

      case "salvarConta": {
        const q = await quemPede(req, sistema);
        if (!q.admin) return json({ erro: "Apenas a gestão." }, 403);
        /* `central` é EXTERNO e NÃO é administrável: sem esta linha, cairia no
           ramo genérico lá embaixo e criaria em `equipe_contas` uma segunda
           senha, válida, para o app pessoal do dono. Recusar aqui é o que
           impede isso de nascer de um clique. */
        if (EXTERNOS.has(sistema) && !ADMINISTRAVEIS.has(sistema)) {
          return json({ erro: `O ${sistema} tem porta própria e não se administra por aqui.` }, 400);
        }
        if (sistema === "painel") { const r = await painelSalvar(body); await registrar(sistema, normalizarUsuario(body.usuario), "salvou", q.quem); return r; }
        if (sistema === "rh") { const r = await rhSalvar(body); await registrar(sistema, normalizarUsuario(body.usuario), "salvou", q.quem); return r; }
        const usuario = normalizarUsuario(body.usuario);
        if (!usuario) return json({ erro: "Informe o usuário." }, 400);
        const papel = String(body.papel ?? "");
        if (!PAPEIS[sistema].todos.includes(papel)) {
          return json({ erro: `Papel inválido. Use: ${PAPEIS[sistema].todos.join(", ")}` }, 400);
        }
        const { data: atual } = await sb.from("equipe_contas").select("*")
          .eq("sistema", sistema).eq("usuario", usuario).maybeSingle();
        const senha = String(body.senha ?? "");
        if (!atual && senha.length < 6) return json({ erro: "Defina uma senha de ao menos 6 caracteres." }, 400);
        if (senha && senha.length < 6) return json({ erro: "A senha precisa ter ao menos 6 caracteres." }, 400);
        // Conta existente sem senha no corpo = mantém a que já tem.
        const reg = senha ? await hashSenha(senha) : { hash: atual!.hash, salt: atual!.salt, iter: atual!.iter };
        // Senha definida por outra pessoa nasce temporária: quem entra é
        // obrigado a trocar. Só a própria pessoa deixa de ter senha temporária.
        const trocar = senha ? body.temporaria !== false : !!atual?.trocar_senha;
        const ativoNovo = body.ativo === undefined ? (atual?.ativo ?? true) : !!body.ativo;
        // Ficar com zero admin tranca todo mundo para fora — e a contagem só
        // vale se for feita aqui, no banco: a da tela pode estar velha.
        if (atual && await ficariaSemAdmin(sistema, usuario, papel, ativoNovo)) {
          return json({ erro: "Esta é a única conta de gestão ativa. Crie outra antes de mudar esta." }, 400);
        }
        const { error } = await sb.from("equipe_contas").upsert({
          sistema, usuario, nome: String(body.nome ?? "").trim() || usuario, papel,
          ativo: ativoNovo,
          ...reg, trocar_senha: trocar, atualizado_em: new Date().toISOString(),
        }, { onConflict: "sistema,usuario" });
        if (error) throw new Error(error.message);
        await registrar(sistema, usuario, atual ? (senha ? "trocou-senha" : "editou") : "criou", q.quem);
        const falhaEspelho = await espelharElenco(sistema);
        return json({ ok: true, temporaria: trocar, espelho: !falhaEspelho, erroEspelho: falhaEspelho || undefined });
      }

      case "removerConta": {
        const q = await quemPede(req, sistema);
        if (!q.admin) return json({ erro: "Apenas a gestão." }, 403);
        if (EXTERNOS.has(sistema) && !ADMINISTRAVEIS.has(sistema)) {
          return json({ erro: `O ${sistema} tem porta própria e não se administra por aqui.` }, 400);
        }
        if (sistema === "painel") { const r = await painelRemover(body); await registrar(sistema, normalizarUsuario(body.usuario), "removeu", q.quem); return r; }
        if (sistema === "rh") { const r = await rhRemover(body); await registrar(sistema, normalizarUsuario(body.usuario), "removeu", q.quem); return r; }
        const usuario = normalizarUsuario(body.usuario);
        if (!usuario) return json({ erro: "Informe o usuário." }, 400);
        if (!q.central && usuario === q.usuario) {
          return json({ erro: "Você não pode remover o próprio acesso." }, 400);
        }
        if (await ficariaSemAdmin(sistema, usuario, "", false)) {
          return json({ erro: "Esta é a única conta de gestão ativa. Crie outra antes de remover esta." }, 400);
        }
        const { error } = await sb.from("equipe_contas").delete()
          .eq("sistema", sistema).eq("usuario", usuario);
        if (error) throw new Error(error.message);
        await registrar(sistema, usuario, "removeu", q.quem);
        const falhaEspelho2 = await espelharElenco(sistema);
        return json({ ok: true, espelho: !falhaEspelho2, erroEspelho: falhaEspelho2 || undefined });
      }

      // ------------------------------------------------------------ mudança
      // Importa as contas que já existiam no JSON de configuração, com a senha
      // que a pessoa já usa — ninguém precisa trocar nada no dia da virada.
      // Autorizada pelo token DAQUELE sistema (ou pela Central) e só cria o que
      // ainda não existe: rodar duas vezes não estraga senha de ninguém.
      case "importar": {
        // SÓ A CENTRAL. Esta ação já aceitou o token do sistema como
        // autorização, e isso era um buraco: esse token vai no JavaScript
        // público do site (brief-medicao/config.js:5), então qualquer visitante
        // podia mandar {acao:"importar", papel:"admin"} e criar um admin com a
        // senha que quisesse. Token que vive num bundle não autoriza nada.
        const q = await quemPede(req, sistema);
        if (!q.central) return json({ erro: "Não autorizado." }, 401);
        const lista = Array.isArray(body.contas) ? body.contas : [];
        if (!lista.length) return json({ erro: "Nada para importar." }, 400);
        const { data: jaTem } = await sb.from("equipe_contas").select("usuario").eq("sistema", sistema);
        const existentes = new Set((jaTem ?? []).map((x: any) => x.usuario));
        const criadas: string[] = [], puladas: string[] = [], recusadas: string[] = [];
        for (const c of lista) {
          const usuario = normalizarUsuario(c.usuario ?? c.nome);
          const senha = String(c.senha ?? "");
          const papel = String(c.papel ?? "");
          if (!usuario || !senha || !PAPEIS[sistema].todos.includes(papel)) { recusadas.push(usuario || "(sem nome)"); continue; }
          if (existentes.has(usuario)) { puladas.push(usuario); continue; }
          const reg = await hashSenha(senha);
          const { error } = await sb.from("equipe_contas").insert({
            sistema, usuario, nome: String(c.nome ?? "").trim() || usuario, papel,
            ativo: c.ativo !== false, ...reg,
            // senha que a pessoa já usava: não força troca, senão a virada
            // tranca a equipe inteira no mesmo dia
            trocar_senha: false,
          });
          if (error) { recusadas.push(usuario); continue; }
          criadas.push(usuario);
        }
        await registrar(sistema, "*", "importou", q.quem || "token-do-sistema",
          `criadas:${criadas.length} puladas:${puladas.length} recusadas:${recusadas.length}`);
        // reescreve o elenco na configuração SEM as senhas — é isto que fecha o
        // vazamento: depois daqui, nenhum aparelho baixa senha de ninguém
        await espelharElenco(sistema);
        return json({ ok: true, criadas, puladas, recusadas });
      }

      case "diag": {
        const q = await quemPede(req, sistema);
        if (!q.admin) return json({ erro: "Apenas a gestão." }, 403);
        const { count } = await sb.from("equipe_contas")
          .select("usuario", { count: "exact", head: true }).eq("sistema", sistema);
        return json({ sistema, contas: count ?? 0, papeis: PAPEIS[sistema].todos, dias: DIAS });
      }

      default:
        return json({ erro: `Ação desconhecida: ${acao}` }, 400);
    }
  } catch (e) {
    console.error("[equipe-auth]", e);
    // Para a Central (que é o dono) vale dizer o que aconteceu: um "Falha
    // interna" genérico escondeu por um bom tempo que o banco estava recusando
    // o sistema novo por causa de uma trava de coluna. Para o resto continua
    // opaco — mensagem de erro é mapa para quem está sondando.
    const q = await quemPede(req, sistema).catch(() => ({ central: false }));
    const detalhe = e instanceof Error ? e.message : String(e);
    return json(q.central ? { erro: "Falha interna: " + detalhe } : { erro: "Falha interna." }, 500);
  }
});
