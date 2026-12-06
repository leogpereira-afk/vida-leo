import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

const html=readFileSync(new URL('../publico/index.html',import.meta.url),'utf8');
// O helper de DOM substitui arqPor. Aqui só os adaptadores de disco e nuvem são simulados.
const leitor=html.slice(html.indexOf('async function arqPor(ref)'),html.indexOf('/* Sobe primeiro, indexa depois.'));
function ambiente(){
  const a=setup(),local=new Map(),servidor=new Map();
  a.ctx.crypto=webcrypto;
  a.ctx.arqLocaisPor=async ref=>[...local.values()].filter(x=>x.ref===ref);
  a.ctx.arqPorLocal=async id=>local.get(id);
  a.ctx.arqGravarLocal=async reg=>local.set(reg.id,reg);
  a.ctx.arqIndice=async()=>servidor;
  a.run(leitor);
  a.run("E.gastos=[{id:'manual',valor:30}]; E.tratamentos=[{id:'trat-a',compras:[{id:'c1'},{id:'c2'}]}]");
  return {a,local,servidor};
}
function nota(texto,nome){const arquivo=new Blob([texto],{type:'application/pdf'});arquivo.name=nome;return arquivo}

test('anexar na compra e repetir depois em Gastos compartilha o arquivo por conteúdo e ID',async()=>{
  const {a,local}=ambiente();
  a.ctx.arquivo=nota('documento sintético','nota.pdf');
  const dados=a.run('JSON.stringify(E)');
  const primeiro=await a.run("arqAdd('saude:compra:c1',arquivo)");
  assert.equal(a.run('JSON.stringify(E)'),dados);
  assert.equal(local.size,1);
  assert.equal((await a.run("arqPor('gasto:manual')")).length,0);
  a.run("E.gastos[0].origemRef='saude:compra:c1'");
  a.ctx.arquivo=nota('documento sintético','renomeado.pdf');
  const segundo=await a.run("arqAdd('gasto:manual',arquivo)");
  assert.equal(segundo.id,primeiro.id);
  assert.equal(segundo.ref,'saude:compra:c1');
  assert.equal(local.size,1);
  for(const ref of ['gasto:manual','saude:compra:c1']){
    const arquivos=await a.run('arqPor('+JSON.stringify(ref)+')');
    assert.equal(arquivos.length,1);
    assert.equal(arquivos[0].id,primeiro.id);
  }
  assert.equal((await a.run("arqPor('saude:compra:c2')")).length,0);
  assert.equal(a.run('E.tratamentos[0].compras.length'),2);
  assert.equal(a.run('E.gastos.length'),1);
});

test('nota anterior ao vínculo permanece acessível em ambas as telas e é reconhecida no reenvio',async()=>{
  const {a,servidor,local}=ambiente();
  const blob=nota('compra anterior','cupom.pdf');
  const antigo={id:'arquivo-antigo',ref:'gasto:manual',nome:blob.name,tam:blob.size,nuvem:true};
  servidor.set(antigo.ref,[antigo]);local.set(antigo.id,{...antigo,blob});
  assert.equal((await a.run("arqPor('saude:compra:c1')")).length,0);
  a.run("E.gastos[0].origemRef='saude:compra:c1'");
  a.ctx.copia=nota('compra anterior','nota renomeada.pdf');
  assert.equal((await a.run("arqAdd('saude:compra:c1',copia)")).id,antigo.id);
  assert.equal(local.size,1);
  for(const ref of ['gasto:manual','saude:compra:c1']){
    const arquivos=await a.run('arqPor('+JSON.stringify(ref)+')');
    assert.equal(arquivos.length,1);
    assert.equal(arquivos[0].ref,antigo.ref);
    assert.equal(arquivos[0].nuvem,true);
  }
  a.run("delete E.gastos[0].origemRef");
  assert.equal((await a.run("arqPor('gasto:manual')"))[0].id,antigo.id);
  assert.equal((await a.run("arqPor('saude:compra:c1')")).length,0);
});

test('a limpeza em massa de Gastos não apaga um anexo de propriedade da compra',async()=>{
  const {a,local}=ambiente();
  local.set('antigo',{id:'antigo',ref:'gasto:manual'});
  local.set('nota',{id:'nota',ref:'saude:compra:c1'});
  a.run("E.gastos[0].origemRef='saude:compra:c1'");
  a.ctx.arqDel=async id=>local.delete(id);
  assert.equal(await a.run("apagarAnexosDe('gasto:manual')"),true);
  assert.equal(local.size,1);
  assert.ok(local.has('nota'));
});
