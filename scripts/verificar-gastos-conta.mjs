// Verificação de integração em localhost. Usa a entrada vGastos, o adaptador,
// a interface e o leitor publicados. Estado, sessão e gravação são fictícios.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {resolve,sep} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const publico=fileURLToPath(new URL('../publico/',import.meta.url));
const index=await readFile(resolve(publico,'index.html'),'utf8');
const begin=index.indexOf('function vGastos(m){'), end=index.indexOf('function vGastosBase(',begin);
assert.ok(begin>0 && end>begin);
const route=index.slice(begin,end);
const host='<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<button id="menu">Gastos</button><main id="main"></main><script src="./gastos-conta.js"></script><script src="./gastos-acoes-central.js"></script><script>'+
  'let E={},atual="",gastosCadastros=false,_tabBase=true;const bancosFonte={contas:[]};'+
  'const naNuvem=()=>true, bancosReunidos=(b)=>b, bancosCarregar=async()=>{}, gastoVinculado=()=>false;'+
  'const conferirBaseInicial=async()=>true;const salvar=()=>{};const enviarNuvem=async()=>(await fetch("/estado-teste",{method:"POST",body:JSON.stringify(E)})).ok;'+
  route+'document.querySelector("#menu").onclick=async()=>{E=await(await fetch("/estado-teste")).json();atual="gastos";vGastos(document.querySelector("#main"))};</script></html>';
let estado={gastos:[{id:'preexistente',oque:'Registro de teste já existente',mes:'2026-11',classe:'Alimentação',valor:12.34,empresaId:'pj-demo'}],bancos:[],empresasPJ:[{id:'pj-demo',nome:'Empresa fictícia'}]};
let gravacoes=0;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://local').pathname;
  if(path==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(host)}
  if(path==='/estado-teste'){
    if(req.method==='POST'){let data='';for await(const c of req)data+=c;estado=JSON.parse(data);gravacoes++}
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(estado))
  }
  const file=resolve(publico,'.'+path);
  if(!file.startsWith(resolve(publico)+sep))throw Error();
  const data=await readFile(file);
  const mime=file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'application/octet-stream';
  res.writeHead(200,{'Content-Type':mime});res.end(data)
 }catch{res.writeHead(404);res.end()}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const importedFile=(name,mimeType,text)=>({name,mimeType,buffer:Buffer.from(text)});
function pdf(){
 const content='BT /F1 12 Tf 32 720 Td (04/11/2026 Restaurante de teste 42,50) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
   '<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let data='%PDF-1.4\n',offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(data.length);data+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const start=data.length;data+='xref\n0 6\n0000000000 65535 f \n';
 for(const n of offsets.slice(1))data+=String(n).padStart(10,'0')+' 00000 n \n';
 return importedFile('fatura-teste.pdf','application/pdf',data+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
}
const csv=importedFile('cartao-teste.csv','text/csv','data;descricao;valor;id\n02/11/2026;Supermercado de teste;180,00;C-01\n03/11/2026;Estorno Supermercado;-30,00;C-02');
const ofx=importedFile('banco-teste.ofx','application/octet-stream','<OFX><CURDEF>BRL<BANKTRANLIST><STMTTRN><DTPOSTED>20261110<TRNAMT>-150.00<FITID>B-01<NAME>Pagamento de fatura</STMTTRN></BANKTRANLIST></OFX>');
const fatura=pdf();
let browser;
const externos=[];
const errors=[];
async function abrir(width){
 const ctx=await browser.newContext({viewport:{width,height:900}});
 await ctx.route('**/*',route=>{const url=route.request().url();if(url.startsWith(base+'/'))return route.continue();externos.push(url);return route.abort()});
 const page=await ctx.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('button',{name:'Gastos',exact:true}).click();
 const frame=page.frameLocator('iframe[data-gastos-app]');
 await frame.getByRole('heading',{name:'Lançamentos',exact:true}).waitFor({state:'visible'});
 return {page,frame,ctx};
}
async function criarFonte(frame,nome,tipo){
 await frame.getByRole('button',{name:'Importar extrato ou fatura'}).click();
 await frame.getByRole('button',{name:'Cadastrar conta ou cartão'}).click();
 await frame.locator('[name="name"]').fill(nome);await frame.locator('[name="type"]').selectOption(tipo);
 await frame.getByRole('button',{name:'Salvar conta'}).click();await frame.locator('#source').waitFor();
 const id=await frame.locator('#source').inputValue();assert.ok(id);
 return id;
}
async function conferir(frame,files,qty,duplicadas=false){
 await frame.locator('#files').setInputFiles(files);
 await frame.getByRole('button',{name:'Conferir arquivos'}).click();
 await frame.getByRole('heading',{name:'Conferir importação'}).waitFor();
 assert.equal(await frame.locator('[data-inc]').count(),qty);
 assert.equal(await frame.locator('[data-inc]:disabled').count(),duplicadas?qty:0);
 await frame.getByRole('button',{name:'Confirmar importação'}).click();
 await frame.locator('dialog').waitFor({state:'hidden'});
}
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 const {frame,ctx}=await abrir(1440);
 const card=await criarFonte(frame,'Cartão fictício','cartao');
 const antes=gravacoes;
 await frame.locator('#files').setInputFiles([csv,fatura]);
 await frame.getByRole('button',{name:'Conferir arquivos'}).click();
 await frame.getByRole('heading',{name:'Conferir importação'}).waitFor();
 assert.equal(await frame.locator('[data-inc]').count(),3);assert.equal(gravacoes,antes);
 await frame.getByRole('button',{name:'Confirmar importação'}).click();await frame.locator('dialog').waitFor({state:'hidden'});
 assert.equal(estado.gastos.length,4);
 const bank=await criarFonte(frame,'Banco fictício','banco');assert.notEqual(card,bank);
 await conferir(frame,[ofx],1);
 assert.equal(estado.gastos.length,4);assert.equal(estado.gastosPainel.movimentos.filter(r=>r.kind==='fatura').length,1);
 assert.ok(estado.gastos.some(r=>r.id==='preexistente'&&r.valor===12.34&&r.empresaId==='pj-demo'));
 assert.equal(Math.round(estado.gastos.reduce((a,r)=>a+r.valor,0)*100),20484);
 const saved=JSON.stringify(estado), writes=gravacoes;
 await frame.getByRole('button',{name:'Importar extrato ou fatura'}).click();await frame.locator('#source').selectOption(card);
 await conferir(frame,[csv,fatura],3,true);assert.equal(gravacoes,writes);assert.equal(JSON.stringify(estado),saved);
 // Recortes e competência devem continuar consultáveis sem disparar uma gravação.
 await frame.locator('[data-a="setRange"][data-id="ano"]').click();
 assert.match(await frame.locator('.period-dates').innerText(),/01\/01\/2026 a 31\/12\/2026/);
 await frame.getByRole('button',{name:'Ver novembro de 2026',exact:true}).click();
 assert.match(await frame.locator('.period-dates').innerText(),/01\/11\/2026 a 30\/11\/2026/);
 const legacy=frame.locator('table.list tbody tr').filter({hasText:'Registro de teste já existente'});
 assert.ok((await legacy.innerText()).includes('Mês de referência'));
 assert.ok((await legacy.innerText()).includes('Empresa fictícia'));
 assert.ok(!(await legacy.innerText()).includes('01/11/2026'));
 await frame.locator('[data-a="setRange"][data-id="12"]').click();
 await frame.locator('[data-a="picker"]').click();
 await frame.locator('[data-a="pickEnd"][data-id="2026-02"]').click();
 assert.match(await frame.locator('.period-dates').innerText(),/01\/03\/2025 a 28\/02\/2026/);
 assert.equal(await frame.locator('[data-a="setRange"][aria-pressed=true]').getAttribute('data-id'),'12');
 await frame.getByRole('button',{name:'Mês atual',exact:true}).click();
 assert.equal(await frame.locator('[data-a="setRange"][aria-pressed=true]').getAttribute('data-id'),'mes');
 assert.equal(gravacoes,writes);
 await ctx.close();
 const mobile=await abrir(390);
 await mobile.frame.getByRole('button',{name:'Todo o histórico',exact:true}).click();
 await mobile.frame.getByRole('button',{name:'Dashboards',exact:true}).click();
 await mobile.frame.getByRole('heading',{name:'Gastos por categoria'}).waitFor();
 const txt=(await mobile.frame.locator('[data-id="consumo"].dash-amount').innerText()).replace(/\s/g,'');
 assert.strictEqual(txt,'R$204,84');
 assert.equal(await mobile.frame.locator('body').evaluate(el=>el.scrollWidth<=el.ownerDocument.documentElement.clientWidth),true);
 await mobile.frame.getByRole('button',{name:'Importar extrato ou fatura'}).click();
 await mobile.frame.locator('#source').selectOption(bank);await conferir(mobile.frame,[ofx],1,true);
 assert.equal(gravacoes,writes);assert.deepEqual(externos,[]);assert.deepEqual(errors,[]);
 console.log('Gastos: rota vGastos → iframe; cadastro real de cartão/banco; CSV/OFX/PDF com revisão; reenvio sem novas gravações; leitura em outra sessão de 390px; dashboard e fonte antiga reconciliados (204,84 de consumo e 150,00 de pagamento).');
}finally{if(browser)await browser.close();server.close();}
