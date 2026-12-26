// Os números do CRM ficam separados por canal. Visitas existem apenas nos
// campos desta tela e podem ser baixadas localmente por escolha do usuário.
const inteiro = new Intl.NumberFormat('pt-BR');
const dinheiro = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const percentual = new Intl.NumberFormat('pt-BR',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2});
const pedidos = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const moeda = v => v === null ? '—' : dinheiro.format(v/100);
const ler = campo => {
  const valor = campo.value.trim();
  if (!valor) return null;
  return /^\d+$/.test(valor) && Number.isSafeInteger(+valor) ? +valor : NaN;
};

// Multiplica o total da janela pela razão entre visitas futuras e observadas.
// Equivale a visitas × conversão × valor por pedido, sem arredondar no meio.
function projetar(valor, futuras, observadas) {
  if (!Number.isSafeInteger(valor)) return null;
  const a = BigInt(Math.abs(valor)) * BigInt(futuras), b = BigInt(observadas);
  const centavos = Number((2n*a+b)/(2n*b));
  return Number.isSafeInteger(centavos) ? (valor < 0 && centavos ? -centavos : centavos) : null;
}

function calcular({total,semanas}, observadas, futuras) {
  const {pedidos:n,receita,contribuicao} = total;
  const erroOrigem = Number.isNaN(observadas) || observadas !== null && (observadas === 0 || observadas < n);
  const erroMeta = Number.isNaN(futuras);
  const r = {erroOrigem,erroMeta,conversao:null,ticket:null,pedidos:null,receita:null,contribuicao:null,aviso:''};
  const suficiente = n >= 5 && semanas.filter(s => s.unidades > 0).length >= 3;
  if (suficiente && Number.isSafeInteger(receita) && receita > 0) r.ticket = projetar(receita,1,n);
  if (erroOrigem) r.aviso = 'Use visitas inteiras, acima de zero e iguais ou superiores aos pedidos.';
  else if (!suficiente) r.aviso = 'Histórico insuficiente.';
  else if (observadas !== null) r.conversao = n / observadas;
  if (erroMeta && !erroOrigem) r.aviso = 'Use um inteiro a partir de zero nas visitas futuras.';
  if (r.conversao === null || erroMeta || futuras === null) return r;
  r.pedidos = futuras * r.conversao;
  if (r.ticket !== null) {
    r.receita = projetar(receita,futuras,observadas);
    r.contribuicao = projetar(contribuicao,futuras,observadas);
    if (r.receita === null || (Number.isSafeInteger(contribuicao) && r.contribuicao === null)) {
      return {...r,pedidos:null,receita:null,contribuicao:null,erroMeta:true,aviso:'Projeção fora do limite de cálculo.'};
    }
  }
  if (r.receita === null) r.aviso = 'Receita incompleta no CRM.';
  else if (r.contribuicao === null) r.aviso = 'Custos pendentes no CRM.';
  return r;
}

const estilo = `
.pd-trafego{container-type:inline-size;min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.pd-trafego .pd-tr-cab{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}
.pd-trafego .pd-tr-cab>div{flex:1 1 300px}
.pd-trafego small{display:block;color:var(--muted,#5e635f);font-size:12px;line-height:1.5}
.pd-trafego .pd-tr-canal{display:grid;grid-template-columns:1.3fr 2fr 5fr;gap:6px 14px;align-items:center;border-top:1px solid var(--borda,#ddd);padding:13px 0;font-size:14px}
.pd-trafego .pd-tr-canal>div{min-width:0}
.pd-trafego .pd-tr-entrada,.pd-trafego .pd-tr-saida{display:grid;gap:9px;grid-template-columns:repeat(2,minmax(0,1fr))}
.pd-trafego .pd-tr-saida{grid-template-columns:.9fr 1fr .8fr 1.15fr 1.2fr;text-align:right}
.pd-trafego .pd-tr-saida b{display:block;margin-top:3px;font-size:13px}
.pd-trafego .pd-tr-entrada label{font-size:12px;margin:0}
.pd-trafego .pd-tr-entrada input{min-height:36px;padding:6px 8px;text-align:right;margin-top:4px}
.pd-trafego input[aria-invalid=true]{border-color:#a13321}
.pd-trafego .pd-tr-aviso{grid-column:2/-1;text-align:right}
.pd-trafego .pd-tr-aviso:empty{display:none}
.pd-trafego .pd-tr-aviso[role=alert]{color:#992e1b}
.pd-trafego button:disabled{cursor:default;opacity:.55}
@container(max-width:880px){
  .pd-trafego .pd-tr-canal{grid-template-columns:1fr 2fr;gap:12px}
  .pd-trafego .pd-tr-saida,.pd-trafego .pd-tr-aviso{grid-column:1/-1;text-align:left}
}
@container(max-width:520px){
  .pd-trafego .pd-tr-canal{grid-template-columns:minmax(0,1fr)}
  .pd-trafego .pd-tr-canal>div:first-child{display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between}
  .pd-trafego .pd-tr-entrada input{font-size:16px;min-height:42px}
  .pd-trafego .pd-tr-saida{grid-template-columns:repeat(2,minmax(0,1fr))}
  .pd-trafego .pd-tr-saida div:nth-child(3){grid-column:1/-1}
}`;

const campos = [['conversao','Conversão'],['ticket','Ticket médio'],['pedidos','Pedidos¹'],['receita','Receita¹'],['contribuicao','Contribuição¹']];
function linha(dias,horizonte) {
  return `<div class="pd-tr-canal" role="group">
    <div><b data-nome></b><small data-base></small></div>
    <div class="pd-tr-entrada">
      <label>Últimos ${dias} dias<input type="text" data-observadas inputmode="numeric" autocomplete="off" placeholder="Visitas"></label>
      <label>Próx. ${horizonte} dias<input type="text" data-futuras inputmode="numeric" autocomplete="off" placeholder="Visitas"></label>
    </div>
    <div class="pd-tr-saida">${campos.map(([k,n])=>`<div><small>${n}</small><b data-${k}></b></div>`).join('')}</div>
    <small class="pd-tr-aviso" aria-live="polite"></small>
  </div>`;
}

function csv(linhas, dias, horizonte) {
  const celula = x => x === null ? '' : x.toFixed(2).replace('.',',');
  const saida = [['Canal','Dias observados','Pedidos líquidos','Visitas observadas','Conversão (%)',
    'Ticket médio (R$)','Dias futuros','Visitas futuras','Pedidos previstos','Receita prevista (R$)','Contribuição prevista (R$)']];
  for (const {canal,base,observadas,futuras,r} of linhas) {
    const nome = canal.replace(/^[\s=+@-]+/,'').replace(/"/g,'""');
    saida.push(['"'+nome+'"',dias,base,observadas,celula(r.conversao*100),
      r.ticket === null ? '' : celula(r.ticket/100),horizonte,futuras,celula(r.pedidos),
      r.receita === null ? '' : celula(r.receita/100),r.contribuicao === null ? '' : celula(r.contribuicao/100)]);
  }
  return '\uFEFF'+saida.map(l => l.join(';')).join('\r\n');
}

export function montarTrafego(el,{canais,analisarCanal,dias,horizonte,baixar}) {
  dias = Number(dias);
  horizonte = Number(horizonte);
  if (![28,56,84].includes(dias) || ![30,60,90].includes(horizonte)) throw Error('Confira o período das visitas.');
  const exportar = typeof baixar === 'function';
  el.innerHTML = `<style>${estilo}</style><div class="pd-trafego">
    <div class="pd-tr-cab">
      <div><b>Visitas por marketplace</b>
        <small>Informe os totais de visitas de cada canal. Inclui todos os produtos. Exige 5 pedidos líquidos em 3 semanas diferentes por canal.</small></div>
      ${exportar ? '<button type="button" data-csv-trafego disabled>Baixar projeções em CSV</button>' : ''}
    </div>
    ${canais.map(()=>linha(dias,horizonte)).join('')}
    <small>¹ Projeção para ${horizonte} dias com a conversão e os valores médios do canal. A conversão divide os pedidos líquidos pelas visitas. Os campos são opcionais e não ficam salvos.</small>
  </div>`;
  const botao = el.querySelector('[data-csv-trafego]');
  const prontas = new Map();
  el.querySelectorAll('.pd-tr-canal').forEach((bloco,i) => {
    const canal = canais[i], analise = analisarCanal(canal), base = analise.total.pedidos;
    const q = s => bloco.querySelector(s);
    const origem = q('[data-observadas]'), destino = q('[data-futuras]'), aviso = q('.pd-tr-aviso');
    q('[data-nome]').textContent = canal;
    q('[data-base]').textContent = inteiro.format(base)+(base === 1 ? ' pedido líquido' : ' pedidos líquidos');
    bloco.setAttribute('aria-label',canal);
    origem.setAttribute('aria-label',canal+' · Visitas nos últimos '+dias+' dias');
    destino.setAttribute('aria-label',canal+' · Visitas nos próximos '+horizonte+' dias');
    function atualizar() {
      const observadas = ler(origem), futuras = ler(destino);
      const r = calcular(analise,observadas,futuras);
      origem.setAttribute('aria-invalid',String(r.erroOrigem));
      destino.setAttribute('aria-invalid',String(r.erroMeta));
      aviso.setAttribute('role',r.erroOrigem || r.erroMeta ? 'alert' : 'status');
      aviso.textContent = r.aviso;
      q('[data-conversao]').textContent = r.conversao === null ? '—' : percentual.format(r.conversao);
      q('[data-pedidos]').textContent = r.pedidos === null ? '—' : pedidos.format(r.pedidos);
      for (const chave of ['ticket','receita','contribuicao']) q('[data-'+chave+']').textContent = moeda(r[chave]);
      if (!botao) return;
      if (r.pedidos === null) prontas.delete(canal);
      else prontas.set(canal,{canal,base,observadas,futuras,r});
      botao.disabled = !prontas.size;
    }
    origem.oninput = destino.oninput = atualizar;
    atualizar();
  });
  if (botao) botao.onclick = () => {
    const linhas = canais.map(c => prontas.get(c)).filter(Boolean);
    if (linhas.length) baixar('Visitas-marketplaces-'+horizonte+'d.csv',csv(linhas,dias,horizonte),'text/csv;charset=utf-8');
  };
}
