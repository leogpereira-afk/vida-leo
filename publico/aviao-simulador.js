/* Cenários privados em centavos. As simulações não alteram os lançamentos. */
const parcelasHoraAviao = [
  ['manutencao', 'Manutenção'],
  ['reservaMotor', 'Reserva para caixa de motor'],
  ['combustivel', 'Combustível'],
  ['oleo', 'Óleo lubrificante']
];

function tarifaHoraAviao(tarifas) {
  const custos = parcelasHoraAviao.map(([chave]) => tarifas?.horaCentavos?.[chave]);
  const intervalos = [tarifas?.pousoCentavos, tarifas?.hangaragemCentavos];
  const centavosValidos = valor => Number.isSafeInteger(valor) && valor >= 0;
  if (!custos.every(centavosValidos)) return null;
  if (!intervalos.every(faixa => Array.isArray(faixa) && faixa.length === 2 &&
    faixa.every(centavosValidos) && faixa[0] <= faixa[1])) return null;
  return custos.reduce((soma, custo) => soma + custo, 0);
}

function estimarVooAviao(tarifas, dados) {
  const hora = tarifaHoraAviao(tarifas);
  if (hora === null) return null;
  return calcularTrechosAviao(hora, tarifas.pousoCentavos, tarifas.hangaragemCentavos, dados);
}

function calcularTrechosAviao(hora, faixaPouso, faixaHangar, dados) {
  if (!Number.isSafeInteger(hora) || hora < 0) return null;
  const inteiros = [dados.hIda, dados.mIda, dados.hVolta, dados.mVolta, dados.pousos, dados.pernoites, dados.extras];
  if (!inteiros.every(n => Number.isSafeInteger(n) && n >= 0) || dados.mIda > 59 || dados.mVolta > 59) return null;
  if (![dados.unitPouso, dados.unitHangar].every(n => n === null || (Number.isSafeInteger(n) && n >= 0))) return null;
  const minutos = (dados.hIda + dados.hVolta) * 60 + dados.mIda + dados.mVolta;
  if (!minutos || !Number.isSafeInteger(hora * minutos)) return null;
  const voo = Math.round(hora * minutos / 60);
  const porOcorrencia = (qtd, faixa, unitario) => faixa.map(n => qtd * (unitario ?? n));
  const pousos = porOcorrencia(dados.pousos, faixaPouso, dados.unitPouso);
  const hangar = porOcorrencia(dados.pernoites, faixaHangar, dados.unitHangar);
  const total = pousos.map((p, i) => voo + p + hangar[i] + dados.extras);
  return total.every(Number.isSafeInteger) ? {minutos, voo, pousos, hangar, total} : null;
}

function linhaSimulacaoAviao(dl, rotulo, valor) {
  const dt = document.createElement('dt'), dd = document.createElement('dd');
  dt.textContent = rotulo; dd.textContent = valor; dl.append(dt, dd);
}

function painelSimuladorAviao(container, cadastro) {
  const tarifas = cadastro.tarifasVoo;
  const hora = tarifaHoraAviao(tarifas);
  const cotacaoManual = hora === null;
  const moeda = valor => brl(valor / 100);
  const faixa = valores => valores[0] === valores[1] ? moeda(valores[0]) : moeda(valores[0]) + ' a ' + moeda(valores[1]);
  const painel = el('<section class="aviao-simulador av-sim-rota" aria-label="Simulador financeiro de viagem"></section>');
  const cabecalho = el('<header><h2>Simular viagem</h2><p>Calcule quanto custa voar esta rota, incluindo escalas e taxas.</p></header>');
  const form = el('<form class="aviao-sim-form" novalidate></form>');
  const campos = {};
  if (!filtro.aviaoSimulacao || filtro.aviaoSimulacao.matricula !== cadastro.matricula)
    filtro.aviaoSimulacao = {matricula: cadastro.matricula, pousos: '1', pernoites: '0'};
  const draft = filtro.aviaoSimulacao;
  const rota = el('<fieldset class="av-sim-itinerario"><legend>Itinerário</legend><div class="aviao-sim-grade"><label>Origem<input name="origem" placeholder="Cidade ou sigla" maxlength="120"></label><label>Destino<input name="destino" placeholder="Cidade ou sigla" maxlength="120"></label></div></fieldset>');
  form.append(rota);
  const origem = rota.querySelector('[name="origem"]'), destino = rota.querySelector('[name="destino"]');
  origem.value = draft.origem || ''; destino.value = draft.destino || '';
  function grupo(titulo, itens, pai = form) {
    const fieldset = document.createElement('fieldset'), legend = document.createElement('legend');
    legend.textContent = titulo; fieldset.appendChild(legend);
    const grade = el('<div class="aviao-sim-grade"></div>');
    itens.forEach(([nome, rotulo, monetario, max]) => {
      const label = document.createElement('label'), inp = document.createElement('input');
      label.textContent = rotulo; inp.type = 'number'; inp.name = nome; inp.min = '0';
      inp.step = monetario ? '0.01' : '1'; inp.inputMode = monetario ? 'decimal' : 'numeric';
      if (max !== undefined) inp.max = String(max);
      inp.value = draft[nome] ?? '';
      inp.placeholder = nome.startsWith('unit') ? (cotacaoManual ? 'Informe a tarifa' : 'Faixa do cadastro') : '0';
      campos[nome] = inp; label.appendChild(inp); grade.appendChild(label);
    });
    fieldset.appendChild(grade); pai.appendChild(fieldset);
    return fieldset;
  }
  const direcao = el('<div class="av-sim-direcao" role="group" aria-label="Trechos da viagem"><button type="button">Somente ida</button><button type="button">Ida e volta</button></div>');
  const botoes = [...direcao.querySelectorAll('button')];
  form.append(direcao);
  grupo('Duração da ida', [['hIda','Horas de ida'], ['mIda','Minutos de ida',false,59]]);
  const volta = grupo('Duração da volta', [['hVolta','Horas de volta'], ['mVolta','Minutos de volta',false,59]]);
  const tarifasRota = el('<details class="av-sim-opcionais"><summary>Taxas e despesas extras</summary></details>');
  form.append(tarifasRota);
  if(cotacaoManual) {
    tarifasRota.open = true;
    grupo('Cotação para esta simulação', [['unitHora','Hora de voo (R$)',true]], tarifasRota);
  }
  grupo('Cobranças da rota', [['pousos','Pousos cobrados'], ['pernoites','Atendimentos ou pernoites']], tarifasRota);
  grupo('Valores por ocorrência', [
    ['unitPouso','Por pouso (R$)',true], ['unitHangar','Por atendimento ou pernoite (R$)',true],
    ['extras','Outras despesas (R$)',true]
  ], tarifasRota);
  tarifasRota.append(el('<p class="aviao-muted">'+(cotacaoManual?'Use a cotação do operador. Informe zero se a cobrança for gratuita.':'Campos de cotação vazios usam as faixas do cadastro.')+'</p>'));
  const resultado = el('<section class="aviao-sim-total" aria-live="polite" aria-atomic="true"><h3>Total estimado da aeronave</h3><strong></strong><p class="av-sim-rota-legenda"></p><dl></dl></section>');
  const total = resultado.querySelector('strong'), linhas = resultado.querySelector('dl');
  function definirVolta(ativa) {
    draft.comVolta = ativa;
    volta.hidden = !ativa;
    for (const [i,botao] of botoes.entries()) botao.setAttribute('aria-pressed',String(i === Number(ativa)));
    atualizar();
  }
  botoes.forEach((botao, i) => { botao.onclick = () => definirVolta(i === 1); });
  function atualizar() {
    linhas.replaceChildren();
    draft.origem = origem.value; draft.destino = destino.value;
    const caption = resultado.querySelector('.av-sim-rota-legenda');
    caption.textContent = [origem.value.trim(), destino.value.trim()].filter(Boolean).join(' → ');
    resultado.classList.add('aguarda');
    const dados = {};
    for (const [nome, inp] of Object.entries(campos)) {
      draft[nome] = inp.value;
      if (!draft.comVolta && (nome === 'hVolta' || nome === 'mVolta')) { dados[nome] = 0; continue; }
      if (inp.validity && !inp.validity.valid) { total.textContent = 'Confira o campo “' + inp.parentNode.textContent + '”.'; return; }
      if (inp.step === '0.01') dados[nome] = inp.value === '' && nome.startsWith('unit') ? null : Math.round(Number(inp.value) * 100);
      else dados[nome] = Number(inp.value);
    }
    if (![dados.hIda,dados.mIda,dados.hVolta,dados.mVolta].some(n => n > 0)) {
      total.textContent = 'Informe a duração do voo.'; return;
    }
    if (cotacaoManual && dados.unitHora === null) { total.textContent = 'Informe a cotação da hora de voo.'; return; }
    if (cotacaoManual && dados.pousos > 0 && dados.unitPouso === null) { total.textContent = 'Informe a tarifa por pouso.'; return; }
    if (cotacaoManual && dados.pernoites > 0 && dados.unitHangar === null) { total.textContent = 'Informe a tarifa de hangaragem.'; return; }
    const calc = cotacaoManual ? calcularTrechosAviao(dados.unitHora,[0,0],[0,0],dados) : estimarVooAviao(tarifas, dados);
    if (!calc) { total.textContent = 'Confira a duração e os valores da rota.'; return; }
    resultado.classList.remove('aguarda');
    total.textContent = faixa(calc.total);
    const duracao = Math.floor(calc.minutos / 60) + 'h' + String(calc.minutos % 60).padStart(2,'0');
    linhaSimulacaoAviao(linhas, 'Voo · ' + duracao, moeda(calc.voo));
    linhaSimulacaoAviao(linhas, 'Pousos · ' + dados.pousos, faixa(calc.pousos));
    linhaSimulacaoAviao(linhas, 'Hangaragem · ' + dados.pernoites, faixa(calc.hangar));
    linhaSimulacaoAviao(linhas, 'Outras despesas', moeda(dados.extras));
  }
  form.addEventListener('input', atualizar);
  form.addEventListener('submit', e => {e.preventDefault(); atualizar();});
  definirVolta(draft.comVolta ?? (Number(draft.hVolta || 0) + Number(draft.mVolta || 0) > 0));
  const quadro = el('<div class="aviao-sim-quadro"></div>');
  quadro.append(resultado);
  if (!cotacaoManual) {
    const ref = el('<details class="aviao-sim-ref"><summary></summary><dl></dl><p></p></details>');
    ref.querySelector('summary').textContent = moeda(hora) + ' por hora de voo · Ver composição';
    const dl = ref.querySelector('dl');
    parcelasHoraAviao.forEach(([k, rotulo]) => linhaSimulacaoAviao(dl, rotulo, moeda(tarifas.horaCentavos[k]) + '/h'));
    linhaSimulacaoAviao(dl, 'Tarifa por pouso', faixa(tarifas.pousoCentavos));
    linhaSimulacaoAviao(dl, 'Hangaragem por atendimento ou pernoite', faixa(tarifas.hangaragemCentavos));
    ref.querySelector('p').textContent = tarifas.fonte ? 'Fonte: ' + tarifas.fonte : 'Tarifas do cadastro da aeronave.';
    quadro.append(ref);
  }
  painel.append(cabecalho, form, quadro);
  container.appendChild(painel);
}

function centavosVendaAviao(valor) {
  if (typeof valor === 'string') {
    const texto = valor.trim().replace(/^R\$\s*/, '');
    const brasileiro = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(texto);
    if (!brasileiro && !/^\d+(?:[,.]\d{1,2})?$/.test(texto)) return null;
    valor = Number((brasileiro ? texto.replaceAll('.', '') : texto).replace(',', '.'));
  }
  const centavos = typeof valor === 'number' && valor >= 0 ? Math.round(valor * 100) : NaN;
  return Number.isSafeInteger(centavos) ? centavos : null;
}

function mesVendaAviao(data) {
  const partes = /^(\d{4})-(0[1-9]|1[0-2])(?:-|$)/.exec(data || '');
  return partes ? Number(partes[1]) * 12 + Number(partes[2]) - 1 : null;
}

function estimarVendaAviao(cadastro, historico, preco, meses, dataBase) {
  const venda = centavosVendaAviao(preco), aporte = centavosVendaAviao(historico.aporte);
  const pagos = centavosVendaAviao(historico.gastosPagos);
  const prazo = String(meses ?? '').trim() === '' ? NaN : Number(meses);
  const inicio = mesVendaAviao(dataBase), fim = inicio + prazo;
  if ([venda, aporte, pagos, inicio].includes(null) || !Number.isSafeInteger(prazo) || prazo < 0 || !Number.isSafeInteger(fim)) return null;

  const porCompetencia = new Map();
  const semValor = new Set();
  for (const cobranca of cadastro.mensalidades || []) {
    if (cobranca.status === 'Cancelado') continue;
    const mes = mesVendaAviao(cobranca.competencia) ?? mesVendaAviao(cobranca.vencimento);
    if (mes === null || mes <= inicio || mes > fim) continue;
    const valor = cobranca.status === 'Pago' ? 0 : centavosVendaAviao(cobranca.minhaCota);
    porCompetencia.set(mes, (porCompetencia.get(mes) || 0) + (valor ?? 0));
    if (valor === null) semValor.add(mes);
  }
  const mesesEstimados = prazo - porCompetencia.size + semValor.size;
  const mensalidadeAtual = centavosVendaAviao(cadastro.manutencaoMinha);
  if (mesesEstimados > 0 && mensalidadeAtual === null) return {mensalidades: null};
  const mensalidades = [...porCompetencia.values()].reduce((soma, valor) => soma + valor, 0) + mesesEstimados * (mensalidadeAtual ?? 0);
  const custo = aporte + pagos + mensalidades;
  return Number.isSafeInteger(custo) ? {aporte, pagos, mensalidades, custo, resultado: venda - custo} : null;
}

function painelVendaAviao(container, cadastro, historico) {
  if (!filtro.aviaoVenda || filtro.aviaoVenda.matricula !== cadastro.matricula) {
    const atual = centavosVendaAviao(cadastro.valorCotaAtual);
    filtro.aviaoVenda = {matricula: cadastro.matricula, preco: atual === null ? '' : brl(atual / 100), meses: '0'};
  }
  const rascunho = filtro.aviaoVenda;
  const painel = el(`<div class="aviao-simulador aviao-sim-venda">
    <h3>Simular venda da cota</h3>
    <form class="aviao-sim-form" novalidate>
      <div class="aviao-sim-grade">
        <label>Preço de venda da sua cota (R$)<input name="precoVenda" inputmode="decimal" placeholder="Ex. 600.000,00"></label>
        <label>Meses até a venda<input name="mesesVenda" type="number" inputmode="numeric" min="0" step="1"></label>
      </div>
    </form>
    <p class="aviao-sim-venda-nota">Use 0 para vender agora. A projeção começa no próximo mês e usa a sua mensalidade atual nos meses sem cobrança cadastrada.</p>
    <section class="aviao-sim-total" aria-live="polite" aria-atomic="true"><h4>Resultado estimado</h4><strong></strong><dl></dl></section>
  </div>`);
  const form = painel.querySelector('form'), preco = form.querySelector('[name="precoVenda"]'), prazo = form.querySelector('[name="mesesVenda"]');
  const titulo = painel.querySelector('h4'), total = painel.querySelector('strong'), linhas = painel.querySelector('dl');
  preco.value = rascunho.preco; prazo.value = rascunho.meses;
  const moeda = valor => brl(valor / 100);
  function atualizar() {
    rascunho.preco = preco.value; rascunho.meses = prazo.value;
    linhas.replaceChildren();
    titulo.textContent = 'Resultado estimado';
    total.classList.remove('aviao-sim-prejuizo');
    const calculo = estimarVendaAviao(cadastro, historico, preco.value, prazo.value, hoje());
    if (!calculo) {
      total.textContent = 'Informe um preço válido e o prazo em meses inteiros.';
      return;
    }
    if (calculo.mensalidades === null) {
      total.textContent = 'Cadastre a sua mensalidade em Ajustar valores.';
      return;
    }
    if (calculo.aporte === 0) {
      total.textContent = 'Cadastre os pagamentos da aquisição para calcular o resultado.';
      return;
    }
    titulo.textContent = calculo.resultado < 0 ? 'Prejuízo estimado' : 'Lucro estimado na venda';
    total.textContent = moeda(calculo.resultado);
    total.classList.toggle('aviao-sim-prejuizo', calculo.resultado < 0);
    linhaSimulacaoAviao(linhas, 'Aporte na cota', moeda(calculo.aporte));
    linhaSimulacaoAviao(linhas, 'Custos operacionais já pagos', moeda(calculo.pagos));
    linhaSimulacaoAviao(linhas, 'Mensalidades projetadas até a venda', moeda(calculo.mensalidades));
    linhaSimulacaoAviao(linhas, 'Custo total até a venda', moeda(calculo.custo));
  }
  form.addEventListener('input', atualizar);
  form.addEventListener('submit', ev => { ev.preventDefault(); atualizar(); });
  atualizar();
  container.appendChild(painel);
}
