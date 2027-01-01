import '../../publico/google-datas.js';
import '../../publico/fortemais-financeiro.js';
import '../../publico/fortemais-demandas-modelo.js';
import '../../publico/fortemais-inovacoes-modelo.js';
import '../../publico/fortemais-documentos-modelo.js';
import ICAL from 'ical.js';
import {parseHTML} from 'linkedom';
import vm from 'node:vm';import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../../publico/index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>')).replace(/if\(temSessao\(\)\)\{menu\(\);tela\(\);puxarNuvem[\s\S]*$/,'');
export function setup({hostname='localhost',legacyFortemais=false}={}){const {document,HTMLElement}=parseHTML(html);HTMLElement.prototype.scrollIntoView=function(){};HTMLElement.prototype.focus=function(){};
const storage={getItem:()=>null,setItem(){},removeItem(){}};
const ctx=vm.createContext({LeoGoogleDatas:globalThis.LeoGoogleDatas,FortemaisFinance:globalThis.FortemaisFinance,FortemaisDemandasModelo:globalThis.FortemaisDemandasModelo,FortemaisInovacoesModelo:globalThis.FortemaisInovacoesModelo,FortemaisDocumentosModelo:globalThis.FortemaisDocumentosModelo,ICAL,atob,btoa,document,window:{addEventListener(){},scrollTo(){},matchMedia:()=>({matches:false})},location:{hostname,hash:''},history:{pushState(){}},localStorage:storage,sessionStorage:storage,console,structuredClone,Date,URL,URLSearchParams,Blob,TextEncoder,TextDecoder,setTimeout:()=>0,clearTimeout(){},alert(){},confirm:()=>false});
vm.runInContext(readFileSync(new URL('../../publico/fortemais-demandas.js',import.meta.url),'utf8'),ctx);
for(const file of ['holding-modelo.js','holding-resumo.js','holding-carteira-modelo.js','holding-carteira-central.js','holding-carteira-ui.js','holding-dashboard.js','holding-ui.js','holding-central.js','pagamentos-gastos.js','aviao-simulador.js']) {
  vm.runInContext(readFileSync(new URL('../../publico/'+file,import.meta.url),'utf8'),ctx);
}
vm.runInContext(readFileSync(new URL('../../publico/fortemais-inovacoes.js',import.meta.url),'utf8'),ctx);
for(const file of ['fortemais-ferramentas-modelo.js','fortemais-apoio-modelo.js','fortemais-produtos-3d.js', 'fortemais-obra-3d.js','fortemais-materiais.js','fortemais-ferramentas.js'])vm.runInContext(readFileSync(new URL('../../publico/'+file,import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/fortemais-documentos.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/fortemais-pdf.js',import.meta.url),'utf8'),ctx);
for(const file of ['fortemais-compras-modelo.js','fortemais-compras.js','fortemais-imovel-modelo.js','fortemais-imovel.js','fortemais-obras-dashboard.js'])vm.runInContext(readFileSync(new URL('../../publico/'+file,import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/donboy-email.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/openclaw-fila.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/marketing-fortemais.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/marketing.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/saude-comparacao.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/saude-tratamentos.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/leonardo-design.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/inicio-google.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/rendimentos-modelo.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/rendimentos-dashboards-modelo.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/financeiro-graficos.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/rendimentos-dashboards.js',import.meta.url),'utf8'),ctx);
for(const file of ['rendimentos-ganhos.js','rendimentos-conciliacao.js','rendimentos-irpf.js'])vm.runInContext(readFileSync(new URL('../../publico/'+file,import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/rendimentos-avancado.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/gastos-modelo.js',import.meta.url),'utf8'),ctx);
vm.runInContext(readFileSync(new URL('../../publico/gastos-painel.js',import.meta.url),'utf8'),ctx);
for(const file of ['saude-esportes-dados.js','saude-esportes-guias.js','saude-esportes-forca.js','saude-esportes-visuais.js', 'esportes-calendario.js', 'esportes-sessao-detalhes.js', 'esportes-sessao-historico.js', 'esportes-percurso.js', 'esportes-atividades.js', 'esportes-rotina.js', 'esportes-manuais.js', 'esportes-imagens.js', 'esportes-icones.js', 'esportes-coach-endurance.js', 'esportes-coach-forca.js', 'esportes-hyrox-apoio.js', 'esportes-hyrox-aquecimentos.js', 'esportes-corrida.js','esportes-guias-praticos.js', 'esportes-exercicios.js','esportes-exportar.js','esportes-planilha.js','esportes-catalogo.js', 'esportes-guia.js', 'esportes.js']) {
  vm.runInContext(readFileSync(new URL('../../publico/'+file,import.meta.url),'utf8'), ctx);
}
for(const file of ['fortemais-executivo-modelo.js','fortemais-executivo.js','fortemais-portfolio.js'])vm.runInContext(readFileSync(new URL('../../publico/'+file,import.meta.url),'utf8'),ctx);
vm.runInContext(source,ctx);
if(legacyFortemais)vm.runInContext('MODS.find(x=>x.id==="fortemais").render=vFortemaisLegado;vFortemais=vFortemaisLegado;',ctx);
vm.runInContext("fmResumo=async()=>({});arqTotal=async()=>({n:0,b:0,fila:0});arqPor=async()=>[];apiEquipe=async()=>({usuarios:[],historico:[]});",ctx);
return {ctx,document,run:s=>vm.runInContext(s,ctx)};}
