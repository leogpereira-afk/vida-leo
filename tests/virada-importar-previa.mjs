import test from 'node:test';
import assert from 'node:assert/strict';
import { importarPrevia, lerRetratos } from '../publico/lideranca/importar-previa.js';

const photo = 'data:image/webp;base64,'+Buffer.from('RIFFabcdWEBPVP8 ').toString('base64');
function sample() {
  return {
    seed:{source:'Placar de exemplo',people:[
      {id:'p1',name:'Pessoa 1',role:'Direção',isDirector:true, officialPoints:4,officialAsOf:'2030-01-12'},
      {id:'p2',name:'Pessoa 2',role:'Equipe',mentorId:'p1'}]},
    source:[{type:'palestra',title:'Palestra de exemplo',files:[
      {id:'file-1',title:'Apresentação',role:'apresentacao',url:'https://docs.google.com/presentation/d/file-1/edit?resourcekey=example&usp=drive_link'}]}],
    portraits:{p1:photo},
  };
}
const file = data => new Blob(['<html><script>throw Error("conteúdo fora do bloco")</script>',
  '<script type="application/json" id="materials">',JSON.stringify(data),'</script></html>']);
function adapters() {
  const seen=new Set(),saved=[],photos={}, calls={groups:0,seed:0};
  return {saved,calls,program:{
    async importSeed(seed,key) {const alreadyImported=seen.has(key);seen.add(key);calls.seed++;return {alreadyImported};},
    async savePortraits(map) {for(const [id,value] of Object.entries(map))photos[id]??=value;},
    async loadPortraits() {return photos;},
  },library:{
    async list() {return {items:structuredClone(saved)};},
    async importSuggestion(group,files,primaryId) {calls.groups++;const row={...group,files,primaryId};saved.push(row);return row;},
  }};
}

test('migração local usa um único grupo de cada fonte, preserva edições e os parâmetros de acesso', async () => {
  const env=adapters(), blob=file(sample());
  assert.deepEqual(await importarPrevia(blob,env),{pessoas:2,retratos:1,grupos:1,arquivos:1,jaImportado:false});
  assert.equal(env.saved[0].files[0].url,'https://docs.google.com/presentation/d/file-1/edit?resourcekey=example');
  env.saved[0].title='Nome escolhido pelo usuário';
  assert.equal((await importarPrevia(blob,env)).jaImportado,true);
  assert.equal(env.calls.groups,1);
  assert.equal(env.saved[0].title,'Nome escolhido pelo usuário');
  assert.deepEqual(await lerRetratos(env.program),{p1:photo});
});

test('arquivo corrompido, mentor desconhecido, foto inválida e link externo são recusados antes da primeira gravação', async() => {
  for(const change of [
    d=>{d.seed.people[1].mentorId='desconhecido';},
    d=>{d.seed.people[0].officialAsOf='2030-02-31';},
    d=>{d.portraits.p1='https://example.org/photo.webp';},
    d=>{d.portraits.p1='data:image/webp;base64,aW52YWxpZA==';},
    d=>{d.source[0].files[0].url='https://outside.example/file/d/file-1/view';},
    d=>{d.source[0].files[0].url='https://drive.google.com/open?id=wrong-id';},
  ]) {
    const data=sample(),env=adapters();
    change(data);
    await assert.rejects(importarPrevia(file(data),env),/inválido/);
    assert.equal(env.calls.seed,0);
  }
  await assert.rejects(importarPrevia(new Blob(['<html></html>']),adapters()),/bloco único/);
});
