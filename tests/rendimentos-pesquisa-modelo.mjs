import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const contexto=vm.createContext({Date});
vm.runInContext(readFileSync(new URL('../publico/rendimentos-modelo.js',import.meta.url),'utf8'),contexto);
const M=vm.runInContext('RendimentosModelo',contexto);
const registros=[
 {id:'alfa',data:'2025-03-12',empresa:'Empresa Árvore',instituicao:'Banco Exemplo',tipo:'Distribuição',obs:'Receitas de locações',valor:1308.75},
 {id:'maior',data:'2025-03-13',empresa:'Empresa Beta',instituicao:'Banco Exemplo',tipo:'Distribuição',obs:'Receitas de locações',valor:9991308.75},
 {id:'ajuste',data:'2025-03-14',empresa:'Empresa Árvore',tipo:'Ajuste',obs:'Ajuste do período',valor:-1308.75},
 {id:'zero',data:'2025-03-15',empresa:'Empresa Gama',tipo:'Distribuição',valor:0},
 {id:'inteiro',data:'2025-04-01',empresa:'Empresa Gama',tipo:'Distribuição',valor:1308},
 {id:'previsto',data:'2026-12-08',empresa:'Empresa Árvore',tipo:'Distribuição',valor:1308.75},
 {id:'valor-na-observacao',data:'2025-03-16',empresa:'Empresa Delta',obs:'Conferência de R$ 1.308,75',valor:25},
];
const modelo=()=>M.construir(registros,{},'2026-12-07');
const ids=(d,f)=>Array.from(d.recorte(f),x=>x.id);

test('busca ignora acentos, ordem das palavras e espaços, exigindo todos os termos',()=>{
 const d=modelo();
 assert.deepEqual(ids(d,{busca:'  LOCACOES   arvore distribuicao  '}),['alfa']);
 assert.deepEqual(ids(d,{busca:'banco arvore'}),['alfa']);
 assert.deepEqual(ids(d,{busca:'arvore inexistente'}),[]);
 assert.deepEqual(ids(d,{busca:'receitas locacoes'}),['alfa','maior']);
});

test('consulta vazia e somente espaços mantêm os mesmos registros',()=>{
 const d=modelo(),todos=ids(d,{});
 assert.deepEqual(ids(d,{busca:''}),todos);
 assert.deepEqual(ids(d,{busca:' \t\n '}),todos);
});

test('valores com separador correspondem ao valor exato e aceitam moeda brasileira',()=>{
 const d=modelo();
 for(const busca of ['1.308,75','1308,75','1308.75','R$ 1.308,75','R$1.308,75']){
  assert.deepEqual(ids(d,{busca}),['alfa','previsto'],busca);
 }
 assert.deepEqual(ids(d,{busca:'arvore R$ 1.308,75 banco'}),['alfa']);
 assert.deepEqual(ids(d,{busca:'1.308'}),['inteiro']);
 assert.deepEqual(ids(d,{busca:'R$ 1308'}),['inteiro']);
});

test('pesquisa de negativos e zero conserva o sinal e não confunde previsto com ajuste',()=>{
 const d=modelo();
 assert.deepEqual(ids(d,{busca:'-1.308,75'}),['ajuste']);
 assert.deepEqual(ids(d,{busca:'R$ -1.308,75',situacao:'Ajustes'}),['ajuste']);
 assert.deepEqual(ids(d,{busca:'0,00'}),['zero']);
 assert.deepEqual(ids(d,{busca:'R$0'}),['zero']);
 assert.deepEqual(ids(d,{busca:'1.308,75',situacao:'Previstos'}),['previsto']);
 assert.deepEqual(ids(d,{busca:'1.308,75',situacao:'Ajustes'}),[]);
});

test('data brasileira e ISO encontram a mesma data sem alterar o período selecionado',()=>{
 const d=modelo();
 assert.deepEqual(ids(d,{busca:'12/03/2025 arvore'}),['alfa']);
 assert.deepEqual(ids(d,{busca:'2025-03-12 arvore'}),['alfa']);
 assert.deepEqual(ids(d,{busca:'12/03/2025',meses:[4]}),[]);
 assert.deepEqual(ids(d,{busca:'12/03/2025',de:'2025-03-13'}),[]);
});

test('pesquisa combina todos os filtros e mantém registros, valores e datas imutáveis',()=>{
 const copia=registros.map(x=>Object.freeze({...x})),antes=JSON.stringify(copia);
 const d=M.construir(Object.freeze(copia),{},'2026-12-07');
 const filtros={anos:[2025],empresas:['Empresa Árvore'],meses:[3],de:'2025-03-01',ate:'2025-03-31',tipo:'Distribuição',situacao:'Registrados',busca:'locacoes R$ 1.308,75'};
 assert.deepEqual(ids(d,filtros),['alfa']);
 assert.deepEqual(ids(d,{...filtros,anos:[2026]}),[]);
 assert.deepEqual(ids(d,{...filtros,tipo:'Ajuste'}),[]);
 assert.deepEqual(ids(d,{...filtros,empresas:['Empresa Beta']}),[]);
 assert.equal(JSON.stringify(copia),antes);
 assert.equal(d.recorte(filtros)[0],copia[0]);
});
