import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';

const fonte = stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/leo-sync/strava.ts', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, ''));
const atividade = (id, type, name) => ({
  id, athlete:{id:13}, sport_type:type, name, start_date:'2014-01-04T12:00:00Z',
  start_date_local:'2014-01-04T09:00:00Z', moving_time:1200, elapsed_time:1300, calories:75
});

function ambiente(responder) {
  const dados = {
    leo_config:[{chave:'strava_refresh',valor:{token:'sintetico',atleta:'13'}}],
    leo_strava_cache:[{cache_key:'token',data:{access_token:'sintetico'}},
      ...['hoje','mes','ano'].map(cache_key=>({cache_key,data:{}}))],
    leo_strava_sync:[{id:1,em_andamento:null}], leo_strava_atividades:[], leo_strava_gear:[]
  };
  const chamadas=[];
  const fetch=async url=>{
    const caminho=new URL(url).pathname;
    if (caminho==='/api/v3/athlete') { chamadas.push('atleta');return Response.json({id:13}); }
    assert.match(caminho,/^\/api\/v3\/activities\/\d+$/);
    const id=Number(caminho.split('/').pop());
    chamadas.push(id);
    return responder(id);
  };
  const modulo=vm.runInNewContext(fonte+'\n;({sincronizar,processarAvisosStrava,stravaAcao})',{
    Deno:{env:{get:()=>''}}, fetch, AbortSignal, Response, URL, setTimeout:fn=>queueMicrotask(fn)
  });
  function from(tabela) {
    assert.ok(Object.hasOwn(dados,tabela));
    const filtros=[];
    let operacao='select', alteracoes, unica=false, max=Infinity, ordenar;
    const consulta={
      select(){return this;},
      eq(k,v){filtros.push(r=>r[k]===v);return this;},
      is(k,v){return this.eq(k,v);},
      lt(k,v){filtros.push(r=>r[k]!=null && r[k]<v);return this;},
      like(k,padrao){assert.equal(padrao,'evento:%');filtros.push(r=>r[k].startsWith('evento:'));return this;},
      order(k,{ascending}){ordenar=(a,b)=>String(a[k]).localeCompare(String(b[k]))*(ascending?1:-1);return this;},
      limit(n){max=n;return this;},
      maybeSingle(){unica=true;return this;},
      update(campos){operacao='update';alteracoes=campos;return this;},
      delete(){operacao='delete';return this;},
      async upsert(entrada,{onConflict,ignoreDuplicates}) {
        for(const registro of [].concat(entrada)){
          const existe=dados[tabela].find(r=>r[onConflict]===registro[onConflict]);
          if(!existe)dados[tabela].push({...registro});
          else if(!ignoreDuplicates)Object.assign(existe,registro);
        }
        return {error:null};
      },
      then(ok,erro){
        let linhas=dados[tabela].filter(r=>filtros.every(f=>f(r)));
        if(ordenar)linhas.sort(ordenar);
        linhas=linhas.slice(0,max);
        if(operacao==='update')for(const r of linhas)Object.assign(r,alteracoes);
        if(operacao==='delete')dados[tabela]=dados[tabela].filter(r=>!linhas.includes(r));
        return Promise.resolve({data:structuredClone(unica?linhas[0]??null:linhas),error:null}).then(ok,erro);
      }
    };
    return consulta;
  }
  const sb={from};
  const avisar=(id, data=new Date())=>sb.from('leo_strava_cache').upsert({
    cache_key:'evento:'+id,data:{atleta:'13'},fetched_at:data.toISOString()
  },{onConflict:'cache_key'});
  const pendentes=()=>dados.leo_strava_cache.filter(r=>r.cache_key.startsWith('evento:'));
  const percurso=id=>modulo.stravaAcao('stravaPercurso',{id},sb,new Request('https://example.test/'));
  return {dados,avisar,pendentes,chamadas,percurso,imediata:()=>modulo.processarAvisosStrava(sb),rodada:()=>modulo.sincronizar(sb,{})};
}

test('notificação cria corrida e renomeia Workout antigo pelo detalhe do mesmo ID, inclusive via rodada agendada',async()=>{
  const treino=atividade(22,'Workout','Treino matinal');
  const corrida=atividade(21,'Run','Corrida de teste');
  const a=ambiente(id=>Response.json(id===21?corrida:treino));
  await a.avisar(21);await a.avisar(22);
  await a.imediata();
  assert.equal(a.dados.leo_strava_atividades.length,2);
  const buscar=id=>a.dados.leo_strava_atividades.find(r=>r.id===String(id));
  assert.equal(buscar(21).tipo,'Run');
  assert.equal(buscar(22).calorias,75);
  assert.equal(buscar(22).perf_lido,true);
  treino.name='HYROX - treino de teste';
  await a.avisar(22);
  const r=await a.rodada();
  assert.equal(r.ok,true,r.erro);
  assert.equal(r.detalhes,1);
  assert.equal(a.dados.leo_strava_atividades.length,2);
  assert.equal(buscar(22).nome,treino.name);
  assert.equal(buscar(22).inicio_local,'2014-01-04T09:00:00');
  assert.equal(a.pendentes().length,0);
  assert.deepEqual(a.chamadas,[21,22,22]);
});

test('detalhe de outro dono ou de outro ID não entra na Central',async()=>{
  const a=ambiente(id=>Response.json({...atividade(id===21?21:23,'Run','Teste'),athlete:{id:id===21?14:13}}));
  await a.avisar(21);await a.avisar(22);
  await a.imediata();
  assert.deepEqual(a.chamadas,[21,22]);
  assert.equal(a.dados.leo_strava_atividades.length,0);
});

test('falha transitória mantém o aviso até uma próxima rodada saudável',async()=>{
  let status=503;
  const a=ambiente(id=>Response.json(atividade(id,'Run','Teste'),{status}));
  await a.avisar(21);
  await a.imediata();
  assert.equal(a.pendentes().length,1);
  assert.equal(a.dados.leo_strava_atividades.length,0);
  status=200;
  await a.imediata();
  assert.equal(a.pendentes().length,0);
  assert.equal(a.dados.leo_strava_atividades.length,1);
});

test('aviso recebido durante a consulta permanece para reler o novo título sem duplicar',async()=>{
  const inicial=new Date(), seguinte=new Date(inicial.getTime()+1);
  const a=ambiente(async id=>{
    if(a.chamadas.length===1)await a.avisar(id,seguinte);
    return Response.json(atividade(id,'Workout',a.chamadas.length===1?'Treino':'Treino de HYROX'));
  });
  await a.avisar(22,inicial);
  await a.imediata();
  assert.equal(a.pendentes()[0]?.fetched_at,seguinte.toISOString());
  await a.imediata();
  assert.equal(a.pendentes().length,0);
  assert.deepEqual(a.dados.leo_strava_atividades.map(r=>r.nome),['Treino de HYROX']);
});

test('percurso histórico usa o mapa do próprio atleta, reutiliza o cache privado e respeita a atualização da atividade',async()=>{
  let mapa={summary_polyline:'??AA',polyline:'??AAAA'};
  const a=ambiente(id=>Response.json({...atividade(id,'Run','Treino'),map:mapa}));
  const linha={id:'21',tipo:'Run',atualizado_em:'2022-01-01'};
  a.dados.leo_strava_atividades.push(linha);
  const primeira=await a.percurso('21');
  assert.equal(primeira.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await primeira.json(),{polyline:'??AA'});
  assert.deepEqual(await (await a.percurso('21')).json(),{polyline:'??AA'});
  assert.deepEqual(a.chamadas,[21]);
  linha.atualizado_em='2022-01-02';mapa={polyline:'??AACC'};
  assert.deepEqual(await (await a.percurso('21')).json(),{polyline:'??AACC'});
  assert.deepEqual(a.chamadas,[21,21]);
  a.dados.leo_config[0].valor.atleta='14';
  assert.deepEqual(await (await a.percurso('21')).json(),{polyline:null});
  a.dados.leo_config.length=0;
  assert.equal((await a.percurso('21')).status,403);
});

test('percurso aceita conexão legada e distingue ausência de GPS de limite temporário',async()=>{
  let status=200;
  const a=ambiente(id=>Response.json({...atividade(id,'Ride','Treino'),map:{summary_polyline:null}},{status}));
  a.dados.leo_config[0].valor='sintetico';
  a.dados.leo_strava_atividades.push({id:'21'},{id:'22'});
  assert.equal((await a.percurso('inválido')).status,400);
  assert.deepEqual(await (await a.percurso('30')).json(),{polyline:null});
  assert.deepEqual(a.chamadas,[]);
  assert.deepEqual(await (await a.percurso('21')).json(),{polyline:null});
  assert.deepEqual(a.chamadas,['atleta',21]);
  a.dados.leo_strava_sync[0].em_andamento=new Date().toISOString();
  assert.equal((await a.percurso('22')).status,503);
  a.dados.leo_strava_sync[0].em_andamento=null;
  status=429;
  assert.equal((await a.percurso('22')).status,429);
  assert.equal(a.dados.leo_strava_sync[0].em_andamento,null);
  assert.ok(a.dados.leo_strava_sync[0].chamadas_15min>=100);
});
