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
