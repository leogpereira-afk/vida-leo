import test from 'node:test';
import assert from 'node:assert/strict';
import {criarPlacarPdg} from '../publico/lideranca/placar-pdg.js';

function equipe() {
  return [{id:'p',officialPoints:99},{id:'zero'},{id:'falta',officialPoints:55},{id:'avulso'},{id:'fora',pertenceVirada:false}];
}
const ler=(p,version=3)=>({cycleId:'ciclo',version,checkedAt:'2026-12-06T01:00:00Z',
  sourceUpdatedAt:'2026-12-05T23:00:00Z',scores:[{personId:'p',points:p},{personId:'zero',points:0}],unavailable:['falta']});
function montar(request,copia={}) {
  const environment=new EventTarget(), document=new EventTarget();
  const listeners=[];
  const placar=criarPlacarPdg({request,environment,document,intervalMs:0,
    metadata:{get:async()=>copia.item,set:async(_k,v)=>{copia.item=v;}},
    onChange:()=>listeners.push(true)});
  return {placar,environment,document,listeners};
}
test('atualiza ao entrar e ao voltar para a aba, credita e retira XP só na leitura oficial',async()=>{
  const original=equipe();let dado=ler(10,3), reads=0;
  const {placar,document}=montar(async body=>{assert.deepEqual(body,{acao:'liderancaPlacarPdg'});reads++;return dado;});
  placar.start();await placar.atualizar();
  const [p,zero,falta,avulso,fora]=placar.enrichPeople(original);
  assert.equal(p.officialPoints,10);assert.equal(p.pdgStatus,'live');assert.equal(p.officialAsOf,'2026-12-05');
  assert.equal(zero.officialPoints,0);assert.equal(zero.pdgStatus,'live');
  assert.equal(falta.officialPoints,null);assert.equal(falta.pdgStatus,'unavailable');
  assert.equal(avulso.pdgStatus,'unlinked');assert.strictEqual(fora,original[4]);assert.equal(original[0].officialPoints,99);
  dado=ler(0,4);
  document.dispatchEvent(new Event('visibilitychange'));await placar.atualizar();
  assert.equal(reads,2);assert.equal(placar.enrichPeople(original)[0].officialPoints,0);
  placar.stop();document.dispatchEvent(new Event('visibilitychange'));assert.equal(reads,2);
});
test('leitura indisponível ou inválida preserva o último saldo confirmado entre sessões',async()=>{
  const cache={};
  let reply=ler(20);const one=montar(async()=>reply,cache);
  one.placar.start();await one.placar.atualizar();one.placar.stop();
  reply={...ler(0),scores:[{personId:'p',points:null}]};
  const two=montar(async()=>reply,cache);
  two.placar.start();await two.placar.atualizar();
  assert.equal(two.placar.enrichPeople(equipe())[0].pdgStatus,'cached');
  assert.equal(two.placar.enrichPeople(equipe())[0].officialPoints,20);
  reply=ler(0,4);two.environment.dispatchEvent(new Event('online'));await two.placar.atualizar();
  assert.equal(two.placar.enrichPeople(equipe())[0].pdgStatus,'live');
  two.environment.dispatchEvent(new Event('offline'));assert.equal(two.placar.enrichPeople(equipe())[0].pdgStatus,'cached');
  two.placar.stop();
  const empty=montar(async()=>{throw new Error('indisponível');});empty.placar.start();await empty.placar.atualizar();
  assert.equal(empty.placar.enrichPeople(equipe())[0].officialPoints,null);
  assert.equal(empty.placar.enrichPeople(equipe())[0].pdgStatus,'unavailable');empty.placar.stop();
});
