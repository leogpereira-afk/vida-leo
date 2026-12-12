/* Resumo do ano-calendário. O enquadramento vem exclusivamente da ficha do lançamento. */
const RendimentosIRPF = (() => {
  function resumo(d, ano) {
    const rotulos = {...opcoesRendimento().irpf, pendente:'Sem classificação'};
    const chaves = Object.keys(rotulos);
    const novo = nome => ({nome, valores:Object.fromEntries(chaves.map(c => [c,0])), total:0, quantidade:0});
    const total = novo('Total');
    const fontes = new Map();
    const detalhes = [];
    let pendentes = 0;
    for (const x of d.recorte({anos:[ano],situacao:'Registrados'})) {
      if (!d.ganho(x)) continue;
      const nome = d.nome(x);
      const categoria = chaves.includes(x.irpf) ? x.irpf : 'pendente';
      const centavos = Math.sign(x.valor) * Math.round(Math.abs(x.valor) * 100);
      if (!Number.isSafeInteger(centavos)) continue;
      if (!fontes.has(nome)) fontes.set(nome,novo(nome));
      for (const grupo of [fontes.get(nome),total]) {
        grupo.valores[categoria] += centavos;
        grupo.total += centavos;
        grupo.quantidade++;
      }
      if (categoria === 'pendente') pendentes++;
      detalhes.push([nome,d.mensal(x) ? fmtDataAno(x.data) : String(ano),x.instituicao || '',x.tipo || '',
        rotulos[categoria],{v:centavos/100,s:2}]);
    }
    const linhas = [...fontes.values()].sort((a,b) => b.total-a.total || a.nome.localeCompare(b.nome,'pt-BR'));
    return {ano,rotulos,chaves,total,linhas,pendentes,detalhes};
  }

  function exportar({ano,rotulos,chaves,total,linhas,detalhes}) {
    const cabecalho = titulos => titulos.map(v => ({v,s:1}));
    const linha = grupo => [
      {v:grupo.nome,s:grupo === total ? 1 : 0},
      ...[...chaves.map(c => grupo.valores[c]),grupo.total].map(v => ({v:v/100,s:grupo === total ? 3 : 2}))
    ];
    const abas = [
      {nome:'IRPF ' + ano,larguras:[36,19,19,21,21,23,20],linhas:[
        [{v:'IRPF · ' + ano,s:5}],
        ['Valores registrados por fonte, sem previsões nem repasses.'],
        cabecalho(['Fonte / empresa',...Object.values(rotulos),'Total']),
        ...linhas.map(linha),linha(total)
      ]},
      {nome:'Lançamentos ' + ano,larguras:[36,18,24,30,26,20],linhas:[
        cabecalho(['Fonte / empresa','Data ou ano','Instituição','Tipo','IRPF','Valor']),
        ...detalhes.sort((a,b) => a[0].localeCompare(b[0],'pt-BR'))
      ]}
    ];
    baixarBlob(gerarXlsx(abas),'Rendimentos-IRPF-' + ano + '.xlsx');
  }

  function render(container,{d,estado,mudar}) {
    const ano = Number(estado.irpfAno || (estado.anos.length === 1 ? estado.anos[0] : hoje().slice(0,4)));
    const dados = resumo(d,ano);
    const {rotulos,chaves,total,linhas,pendentes} = dados;
    const painel = el('<section class="ri-painel"><header><div><h2>Resumo anual de IRPF</h2><p>Lançamentos do ano selecionado, sem previsões nem repasses. Os filtros das outras abas não se aplicam aqui.</p></div><div class="ri-acoes"><label>Ano-calendário <select></select></label></div></header></section>');
    container.appendChild(painel);
    const seletor = painel.querySelector('select');
    for (const a of [...d.anos].reverse()) {
      const opcao = el('<option></option>');
      opcao.value = String(a);
      opcao.textContent = String(a);
      opcao.selected = ano === a;
      seletor.appendChild(opcao);
    }
    seletor.onchange = () => mudar({irpfAno:Number(seletor.value)});
    const baixar = acao('Exportar Excel',() => exportar(dados));
    baixar.dataset.irpfExcel = '';
    baixar.disabled = !linhas.length;
    painel.querySelector('.ri-acoes').appendChild(baixar);
    if (!linhas.length) {
      painel.appendChild(el('<p class="ri-vazio" role="status">Sem lançamentos de ganhos registrados para este ano.</p>'));
      return;
    }

    const resumoAno = el('<div class="ri-resumo"><div class="ri-total"><span>Valor registrado</span><strong></strong><small></small></div><div class="ri-composicao"><div class="ri-barra" aria-hidden="true"></div><div class="ri-legenda"></div></div></div>');
    painel.appendChild(resumoAno);
    resumoAno.querySelector('strong').textContent = brl(total.total/100);
    resumoAno.querySelector('small').textContent = total.quantidade + (total.quantidade === 1 ? ' lançamento' : ' lançamentos')
      + ' · ' + linhas.length + (linhas.length === 1 ? ' fonte' : ' fontes');
    const barra = resumoAno.querySelector('.ri-barra');
    // Um ajuste líquido negativo não é uma participação do todo.
    const proporcional = total.total > 0 && chaves.every(c => total.valores[c] >= 0);
    if (!proporcional) barra.remove();
    for (const c of chaves) {
      const valor = total.valores[c];
      const item = el('<div><span></span><strong></strong></div>');
      item.dataset.irpf = c;
      item.firstElementChild.textContent = rotulos[c];
      item.lastElementChild.textContent = brl(valor/100);
      resumoAno.querySelector('.ri-legenda').appendChild(item);
      if (proporcional && valor > 0) {
        const faixa = el('<span></span>');
        faixa.dataset.irpf = c;
        faixa.style.width = valor/total.total*100 + '%';
        barra.appendChild(faixa);
      }
    }
    if (pendentes) {
      const aviso = el('<p class="ri-aviso"></p>');
      aviso.textContent = pendentes + (pendentes === 1 ? ' lançamento sem classificação de IRPF.' : ' lançamentos sem classificação de IRPF.')
        + ' Abra a fonte para revisar os lançamentos.';
      painel.appendChild(aviso);
    }

    const tabela = el('<table aria-label="Valores anuais por fonte e enquadramento de IRPF"><thead><tr></tr></thead><tbody></tbody><tfoot></tfoot></table>');
    const titulos = ['Fonte / empresa',...Object.values(rotulos),'Total'];
    for (const titulo of titulos) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = titulo;
      tabela.querySelector('thead tr').appendChild(th);
    }
    for (const grupo of [...linhas,total]) {
      const tr = document.createElement('tr');
      const fonte = document.createElement('th');
      fonte.scope = 'row';
      if (grupo === total) fonte.textContent = 'Total do ano';
      else {
        const abrir = document.createElement('button');
        abrir.type = 'button';
        abrir.textContent = grupo.nome;
        abrir.title = 'Ver lançamentos de ' + grupo.nome;
        abrir.onclick = () => mudar({aba:'lancamentos',anos:[ano],meses:[],de:'',ate:'',empresas:[grupo.nome],busca:'',
          situacao:'Registrados',tipo:'',natureza:'',forma:'',instituicao:''});
        fonte.appendChild(abrir);
      }
      tr.appendChild(fonte);
      const valores = [...chaves.map(c => grupo.valores[c]),grupo.total];
      valores.forEach((v,i) => {
        const td = document.createElement('td');
        td.dataset.rotulo = titulos[i+1];
        td.textContent = brl(v/100);
        tr.appendChild(td);
      });
      tabela.querySelector(grupo === total ? 'tfoot' : 'tbody').appendChild(tr);
    }
    const quadro = el('<div class="ri-tabela"></div>');
    quadro.appendChild(tabela);
    painel.appendChild(quadro);
  }

  return Object.freeze({render});
})();
