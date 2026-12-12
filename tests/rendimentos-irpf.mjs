import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function app() {
  const a = setup();
  a.run(`
    const base = {empresa:'Fonte A',data:'2025-07-11',natureza:'recorrente'};
    const registros = [
      {...base,valor:110.21,irpf:'tributavel'},
      {...base,valor:-10.11,irpf:'tributavel'},
      {...base,valor:50.12,irpf:'ganho_capital',natureza:'permuta'},
      {...base,valor:50,irpf:'isento',natureza:'repasse'},
      {...base,valor:120.03,irpf:'isento',empresa:'<b>B</b>'},
      {...base,valor:15.83,irpf:'nao_tributavel',empresa:'<b>B</b>'},
      {...base,valor:2,irpf:'desconhecido',empresa:'<b>B</b>'},
      {...base,valor:30,natureza:'pendente'},
      {...base,valor:90,irpf:'tributavel',situacao:'Previsto'},
      {...base,valor:25.01,irpf:'isento',data:'2026-05-11'},
      {...base,valor:888,irpf:'isento',data:'2026-12-31'},
      {...base,valor:99,data:'2025-02-30'}
    ];
    const d = RendimentosModelo.construir(registros,{anos:[2023,2025],totalAno:[500,600]},'2026-07-28');
    const estado = {anos:[2025],meses:[1],de:'2025-01-01',ate:'2025-02-01',empresas:['Outra'],busca:'x',natureza:'repasse'};
    let mudanca,arquivo;
    const raiz = document.createElement('div');
    const mudar = patch => {mudanca = patch};
    const desenhar = () => {raiz.replaceChildren();RendimentosIRPF.render(raiz,{d,estado,mudar})};
    baixarBlob = (blob,nome) => {arquivo = {blob,nome}};
    desenhar();
  `);
  return {...a,root:a.run('raiz')};
}

test('IRPF agrupa o ano por fonte com ajustes em centavos e mantém enquadramentos ausentes ou inválidos em aberto', () => {
  const {root,run} = app();
  assert.equal(root.querySelectorAll('tbody tr').length,2);
  assert.match(root.textContent,/<b>B<\/b>/);
  assert.equal(root.querySelector('tbody b'),null);
  assert.deepEqual(Array.from(root.querySelectorAll('tfoot td'),td=>td.textContent.replace(/[^0-9,-]/g,'')),
    ['100,10','120,03','50,12','15,83','32,00','318,08']);
  assert.equal(run("registros[7].irpf"),undefined);
  assert.equal(run("registros[6].irpf"),'desconhecido');
  assert.equal(run('estado.meses[0]'),1);
});

test('IRPF seleciona o ano independentemente do restante e abre a fonte nos lançamentos registrados', () => {
  const {root,run} = app();
  const seletor = root.querySelector('select');
  const opcao = [...seletor.options].find(x=>x.value==='2026');
  opcao.selected = true;
  seletor.dispatchEvent(new root.ownerDocument.defaultView.Event('change'));
  assert.equal(run('mudanca.irpfAno'),2026);
  run('Object.assign(estado,mudanca);desenhar()');
  assert.match(root.querySelector('tfoot').textContent,/25,01/);
  assert.doesNotMatch(root.textContent,/888,00/);
  root.querySelector('tbody button').click();
  assert.deepEqual(JSON.parse(run('JSON.stringify(mudanca)')),{
    aba:'lancamentos',anos:[2026],meses:[],de:'',ate:'',empresas:['Fonte A'],busca:'',
    situacao:'Registrados',tipo:'',natureza:'',forma:'',instituicao:''
  });
});

test('exportação do IRPF inclui planilhas com valores numéricos por empresa e lançamentos do ano', async () => {
  const {root,run} = app();
  root.querySelector('[data-irpf-excel]').click();
  const arquivo = run('arquivo');
  assert.match(arquivo.nome,/2025\.xlsx$/);
  const xml = await arquivo.blob.text();
  assert.match(xml,/Fonte A/);
  assert.match(xml,/&lt;b&gt;B&lt;\/b&gt;/);
  assert.match(xml,/Sem classificação/);
  assert.match(xml,/xl\/worksheets\/sheet2.xml/);
  assert.match(xml,/<v>318.08<\/v>/);
  assert.doesNotMatch(xml,/<v>(90|25.01|888|99|500|600)<\/v>/);
});

test('IRPF não substitui falta de lançamentos por zero nem repete o total do histórico antigo', () => {
  const {root,run} = app();
  run('estado.irpfAno = 2023;desenhar()');
  assert.match(root.textContent,/Sem lançamentos/);
  assert.doesNotMatch(root.textContent,/500,00|R\$/);
  assert.equal(root.querySelector('[data-irpf-excel]').disabled,true);
});

test('navegação do painel entre conciliação, IRPF e lançamentos mantém os dados intactos', () => {
  const {run,document} = setup();
  run(`
    E.rendimentos = [
      {id:'1',data:'2025-01-10',empresa:'Fonte X',valor:100,tipo:'Aluguel',irpf:'tributavel'},
      {id:'2',data:'2025-02-01',empresa:'Fonte Y',valor:50,tipo:'Aluguel'}
    ];
    E.rendHist = {anos:[]};
    E.gastosPainel = {
      accounts:[{id:'conta',name:'Banco',type:'banco'}],
      movimentos:[{id:'m',date:'2025-01-10',account:'conta',desc:'Empresa X',kind:'entrada',amount:-10000}]
    };
    filtro.rendAno = 2025;
    atual = 'rendimentos';
    tela();
  `);
  const antes = run('JSON.stringify(E)');
  const abrir = nome => [...document.querySelectorAll('.finance-tabs button')].find(b=>b.textContent === nome).click();
  abrir('Conciliar entradas');
  assert.ok(document.querySelector('[data-credito=m]'));
  abrir('IRPF');
  assert.equal(document.querySelectorAll('.ri-tabela tbody tr').length,2);
  document.querySelector('.ri-tabela tbody button').click();
  assert.equal(run('RendimentosUI.estado().aba'),'lancamentos');
  assert.equal(run('RendimentosUI.estado().empresas.join()'),'Fonte X');
  assert.equal(run('JSON.stringify(E)'),antes);
});
