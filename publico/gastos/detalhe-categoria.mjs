const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

function detalharFontes(itens) {
  const fontes = new Map();
  for (const { registro, valor, tipo } of itens) {
    const id = String(registro.account || 'sem-fonte');
    if (!fontes.has(id)) fontes.set(id, { id, lancado: 0, previsto: 0, finais: new Set(), cartao: false, temPrevisao: false });
    const fonte = fontes.get(id);
    if (tipo === 'previsto') {
      fonte.previsto += valor;
      fonte.temPrevisao = true;
    } else {
      fonte.lancado += valor;
    }
    if (/^\d{4}$/.test(registro.cardLast4 ?? '')) fonte.finais.add(String(registro.cardLast4));
    if (fonte.finais.size || registro.statementMonth || id.startsWith('fatura:')) fonte.cartao = true;
  }
  return [...fontes.values()].sort((a, b) =>
    Math.abs(b.lancado + b.previsto) - Math.abs(a.lancado + a.previsto) || a.id.localeCompare(b.id, 'pt-BR'));
}

function botaoFonte(fonte, ativa, nomeDaFonte, money) {
  const { id, lancado, previsto, finais, cartao, temPrevisao } = fonte;
  const nome = escapar(nomeDaFonte(id) || 'Fonte não informada');
  const detalhes = [];
  if (finais.size) detalhes.push([...finais].sort().map(n => '•• ' + n).join(' / '));
  if (temPrevisao) detalhes.push(escapar(money(lancado)) + ' lançado · ' + escapar(money(previsto)) + ' previsto');
  return '<button type="button" class="cd-source-button" data-a="categoryDetailSource" data-id="' + escapar(id)
    + '" aria-pressed="' + (id === ativa) + '"><span class="cd-source-icon ' + (cartao ? 'cd-card-icon' : 'cd-account-icon')
    + '" aria-hidden="true"></span><span class="cd-source-name">' + nome + '</span><strong>' + escapar(money(lancado + previsto))
    + '</strong>' + (detalhes.length ? '<small>' + detalhes.join(' · ') + '</small>' : '') + '</button>';
}

function historico(serie, money, nomeMes) {
  const conhecidos = serie.map(p => p.valor).filter(Number.isSafeInteger);
  const minimo = Math.min(0, ...conhecidos), maximo = Math.max(0, ...conhecidos);
  const amplitude = maximo - minimo || 1, eixo = -minimo / amplitude * 100;
  return '<section class="cd-box"><h3>Evolução dos lançamentos</h3><ul class="cd-series">' + serie.map(p => {
    const label = nomeMes(p.mes, true);
    const ano = String(p.mes).slice(0, 4);
    const conhecido = Number.isSafeInteger(p.valor);
    const largura = conhecido ? Math.abs(p.valor) / amplitude * 100 : 0;
    const inicio = p.valor < 0 ? eixo - largura : eixo;
    const barra = conhecido
      ? '<span class="cd-track" aria-hidden="true" style="--cd-axis:' + eixo + '%"><i class="'
        + (p.valor < 0 ? 'cd-negative' : p.valor === 0 ? 'cd-zero' : 'cd-positive') + '" style="left:' + inicio + '%;width:' + largura + '%"></i></span>'
      : '<span class="cd-track cd-missing" aria-hidden="true"></span>';
    return '<li><time datetime="' + escapar(p.mes) + '">' + escapar(label) + '<small> ' + escapar(ano) + '</small></time>' + barra
      + '<span class="cd-series-value' + (conhecido ? '' : ' cd-nodata') + '">' + (conhecido ? escapar(money(p.valor)) : 'Sem dados') + '</span></li>';
  }).join('') + '</ul></section>';
}

function estabelecimentos(itens, ativa, money) {
  const nomes = new Map();
  for (const { tipo, registro, valor } of itens) {
    if (tipo !== 'lancado' || (ativa && String(registro.account || 'sem-fonte') !== ativa)) continue;
    const nome = String(registro.desc || '').trim();
    if (nome) nomes.set(nome, (nomes.get(nome) || 0) + valor);
  }
  if (!nomes.size) return '';
  const maiores = [...nomes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).slice(0, 3);
  return '<details class="cd-box cd-merchants"><summary>Maiores lançamentos por descrição</summary><ul>' + maiores.map(([nome, valor]) =>
    '<li><span>' + escapar(nome) + '</span><strong>' + escapar(money(valor)) + '</strong></li>').join('') + '</ul></details>';
}

export function painelDetalheCategoria({ itens, serie, fonteAtiva = '', nomeDaFonte, money, nomeMes }) {
  const fontes = detalharFontes(itens);
  const botao = fonte => botaoFonte(fonte, fonteAtiva, nomeDaFonte, money);
  const extras = fontes.slice(4);
  const mais = extras.length ? '<details class="cd-extra"' + (extras.some(s => s.id === fonteAtiva) ? ' open' : '')
    + '><summary>Mais fontes (' + extras.length + ')</summary>' + extras.map(botao).join('') + '</details>' : '';
  return '<aside class="category-detail-dashboard" aria-label="Análise da categoria"><section class="cd-box"><div class="cd-section-head">'
    + '<h3>Cartões e contas</h3><button type="button" class="cd-show-all" data-a="categoryDetailSource" data-id="" aria-pressed="' + !fonteAtiva
    + '">Todas as fontes</button></div>' + (fontes.length ? fontes.slice(0, 4).map(botao).join('') + mais
    : '<p class="category-detail-empty">Sem fontes neste mês.</p>') + '</section>'
    + historico(serie, money, nomeMes) + estabelecimentos(itens, fonteAtiva, money) + '</aside>';
}
