import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {contaLideranca, atenderLideranca, bancoLideranca} from '../supabase/functions/leo-sync/lideranca.mjs';

const program = () => Object.fromEntries(['people','meetings','tasks','stages','entries','activity','imports','commands','settings'].map(key=>[key,[]]));
const snapshot = () => ({format:1,program:program(),library:{items:[],files:[],settings:[]}});
const conta = 'conta-de-teste';
function ambiente() {
  const contas = new Map();
  const blocos = new Map();
  const banco = async dono => ({
    async versao() { return contas.get(dono)?.versao || 0; },
    async ler() { return contas.get(dono); },
    async gravar(base,registro) {
      if ((contas.get(dono)?.versao || 0) !== base) return false;
      contas.set(dono, structuredClone(registro));
      return true;
    },
    async tamanho(hash) { return blocos.get(dono+'/'+hash)?.length ?? null; },
    async gravarBloco(hash, bytes) { blocos.set(dono+'/'+hash,bytes); },
    async lerBloco(hash) { return blocos.get(dono+'/'+hash); },
  });
  return async (acao, body={}, dono=conta) => {
    const r=await atenderLideranca({acao,...body},dono,banco,{});
    assert.equal(r.headers.get('Cache-Control'),'no-store');
    return {status:r.status,...await r.json()};
  };
}
test('liderança aceita apenas sessão privada da conta dona e ignora identidade do corpo', async()=>{
  const sessao={uso:'',papel:'dono',sub:conta};
  assert.equal(contaLideranca({...sessao,sub:conta.toUpperCase()},conta),conta);
  for (const p of [null,{...sessao,sub:'outra'},{...sessao,papel:'visitante'},{...sessao,uso:'strava-state'}]) {
    assert.equal(contaLideranca(p,conta),null);
  }
  const api=ambiente();
  assert.equal((await api('liderancaLer',{},null)).status,401);
  assert.equal((await api('liderancaSalvar',{base:0,operacao:randomUUID(),dados:snapshot(),conta:'outra'})).versao,1);
  assert.deepEqual(await api('liderancaLer',{},'outra'),{status:200,versao:0,dados:null});
});
test('gravação CAS concorrente, repetição após perda da resposta e depois de outra edição', async()=>{
  const api=ambiente();
  const saves=[0,1].map(n=>{const dados=snapshot();dados.program.people.push({id:String(n)});return {base:0,operacao:randomUUID(),dados};});
  const saidas=await Promise.all(saves.map(x=>api('liderancaSalvar',x)));
  const i=saidas.findIndex(r=>r.status===200);
  assert.deepEqual(saidas[1-i],{status:409,erro:'Outro aparelho atualizou a liderança. Releia os dados antes de gravar.',conflito:true,versao:1});
  const original=saves[i];const reordenado={...original,dados:{library:original.dados.library,format:1,program:original.dados.program}};
  assert.deepEqual(await api('liderancaSalvar',reordenado),{status:200,versao:1});
  assert.equal((await api('liderancaSalvar',{...original,dados:snapshot()})).status,400);
  assert.equal((await api('liderancaSalvar',{base:1,operacao:randomUUID(),dados:snapshot()})).versao,2);
  assert.deepEqual(await api('liderancaSalvar',original),{status:200,versao:1});
  assert.equal((await api('liderancaLer')).versao,2);
});
test('anexo só se torna visível após o último bloco correto estar guardado na mesma conta',async()=>{
  const api=ambiente(), corpo=Buffer.from('bloco sintético'), hash=createHash('sha256').update(corpo).digest('hex');
  const pacote={hash,conteudo:corpo.toString('base64')};
  const dados=snapshot();dados.library.files.push({id:'arquivo',blob:{size:corpo.length,type:'text/plain',parts:[{hash,size:corpo.length}]}});
  const salvar={base:0,operacao:randomUUID(),dados};
  assert.equal((await api('liderancaSalvar',salvar)).status,422);
  assert.equal((await api('liderancaBlobGravar',{...pacote,hash:'0'.repeat(64)})).status,400);
  assert.equal((await api('liderancaBlobGravar',pacote,'outra')).status,200);
  assert.equal((await api('liderancaBlobLer',{hash})).status,404);
  assert.equal((await api('liderancaSalvar',salvar)).status,422);
  assert.equal((await api('liderancaBlobGravar',pacote)).status,200);
  assert.equal((await api('liderancaBlobGravar',pacote)).status,200);
  assert.equal((await api('liderancaSalvar',salvar)).versao,1);
  assert.equal((await api('liderancaBlobLer',{hash})).conteudo,pacote.conteudo);
  assert.deepEqual((await api('liderancaLer')).dados,dados);
});
test('snapshot truncado e IDs duplicados jamais substituem a nuvem',async()=>{
  const api=ambiente();
  const dados=snapshot();dados.program.people=[{id:'x'},{id:'x'}];
  for(const invalido of [dados,{format:1},{}]) assert.equal((await api('liderancaSalvar',{base:0,operacao:randomUUID(),dados:invalido})).status,400);
  assert.equal((await api('liderancaLer')).versao,0);
});
test('adaptador de storage bloqueia bucket público e não transmite o conteúdo',async()=>{
  let operacoes=0;
  const sb={storage:{from:n=>{assert.equal(n,'leo-lideranca');return {upload(){operacoes++},download(){operacoes++}}},getBucket:async()=>({data:{public:true}})}};
  const banco=await bancoLideranca(sb,conta);
  await assert.rejects(banco.gravarBloco('0'.repeat(64),new Uint8Array([1])),/privado/);
  await assert.rejects(banco.lerBloco('0'.repeat(64)),/privado/);
  assert.equal(operacoes,0);
});

test('consulta a mesma versão sem transferir retratos ou materiais novamente',async()=>{
  const api=ambiente(),dados=snapshot();
  assert.deepEqual(await api('liderancaLer',{desde:0}), {status:200,versao:0,inalterado:true});
  await api('liderancaSalvar',{dados,base:0,operacao:randomUUID()});
  assert.deepEqual(await api('liderancaLer',{desde:0}), {status:200,versao:1,dados});
  assert.deepEqual(await api('liderancaLer',{desde:1}), {status:200,versao:1,inalterado:true});
  assert.deepEqual(await api('liderancaLer'), {status:200,versao:1,dados});
});

function apiPlacar(fonte) {
  const chamadas=[];
  const sb={storage:{from:()=>({})}, async rpc(funcao,parametros) {
    chamadas.push({funcao,parametros});
    return fonte();
  }};
  return {chamadas, consultar:(extra={},dono=conta)=>atenderLideranca(
    {acao:'liderancaPlacarPdg',...extra},dono,usuario=>bancoLideranca(sb,usuario),{})};
}
const placarTeste=()=>({
  cycleId:'73f92cff-1668-42bc-9763-2a5f8c255227',version:8,sourceUpdatedAt:'2026-04-05T10:30:00.000Z',
  scores:[{personId:'ficha-a',points:0},{personId:'ficha-b',points:10}],unavailable:['ficha-c'],
});

test('placar PDG usa só a conta autenticada e devolve valores confirmados e ausências separadamente',async()=>{
  const dados=placarTeste();
  const api=apiPlacar(()=>({data:{...dados,interno:'omitir',scores:dados.scores.map(s=>({...s,nome:'privado'}))}}));
  assert.equal((await api.consultar({},null)).status,401);
  for (const extra of [{personId:'outra-ficha'},{p_chave:'outra-conta'},{scores:[]}]) {
    assert.equal((await api.consultar(extra)).status,400);
  }
  assert.deepEqual(api.chamadas,[]);
  const inicio=Date.now();
  const res=await api.consultar(), {checkedAt,...retorno}=await res.json();
  assert.equal(res.status,200);
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  assert.ok(Date.parse(checkedAt)>=inicio && Date.parse(checkedAt)<=Date.now());
  assert.deepEqual(retorno,dados);
  const hash=createHash('sha256').update(conta).digest('hex');
  assert.deepEqual(api.chamadas,[{funcao:'leo_lideranca_placar',parametros:{p_chave:'lideranca:v1:'+hash}}]);
});
test('reabrir uma missão faz a leitura seguinte do PDG refletir a redução do saldo',async()=>{
  const dados=placarTeste(), api=apiPlacar(()=>({data:dados}));
  assert.equal((await (await api.consultar()).json()).scores[1].points,10);
  dados.version++;
  dados.scores[1].points=0;
  const atualizado=await (await api.consultar()).json();
  assert.equal(atualizado.version,9);
  assert.equal(atualizado.scores[1].points,0);
});
test('placar não informa zero para fonte indisponível, ciclo ausente ou resposta inconsistente',async()=>{
  const dados=placarTeste();
  for(const resposta of [null,{...dados,cycleId:null},{...dados,version:null},{...dados,sourceUpdatedAt:'?'},{...dados,scores:null},
      {...dados,scores:[{personId:'p',points:null}]},{...dados,scores:[{personId:'p',points:-10}]},
      {...dados,unavailable:['ficha-a']},{...dados,scores:[...dados.scores,dados.scores[0]]}]) {
    const r=await apiPlacar(()=>({data:resposta})).consultar();
    assert.equal(r.status,503);
    const json=await r.json();
    assert.match(json.erro,/placar|ciclo/i);
    assert.equal(json.scores,undefined);
  }
  const r=await apiPlacar(()=>({error:{message:'detalhe interno'}})).consultar();
  assert.equal(r.status,503);
  assert.doesNotMatch((await r.json()).erro,/interno/);
});
