import { folhaMensal } from './folha-mensal.js?v=totalFolha1'

const moeda = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
const quando = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})

export function recursosConta(ctx) {
  const {esc,modal,render} = ctx
  const folha = folhaMensal(ctx)
  const abrirFolha = '<button type="button" class="btn primary" id="abrir-folha" data-cmd="abrir-folha-mensal">Salários</button>'
  let fontes = null, erro = '', setor = '', mostrar = false
  const botao = (texto, cmd, id='') => '<button type="button" class="btn" data-cmd="'+cmd+'" data-id="'+esc(id)+'">'+esc(texto)+'</button>'
  const valor = v => Number.isFinite(v) ? esc(moeda.format(v)) : 'Não informado'
  const nota = t => '<p class="rec-note">'+esc(t)+'</p>'
  function dataRef(value) {
    const n=Date.parse(value)
    return Number.isFinite(n) ? quando.format(n) : ''
  }
  function origem(bloco) {
    const hora=dataRef(bloco.asOf || fontes?.readAt)
    const ref=[bloco.source,hora].filter(Boolean).join(' · ')
    return ref ? '<p class="sub">'+esc(ref)+'</p>' : ''
  }
  function indisponivel(titulo,bloco) {
    const texto=erro || bloco?.reason || (!fontes ? 'Consultando os dados da Impresilk…' : 'A fonte está indisponível. Tente sincronizar novamente.')
    return '<section class="panel"><h2>'+titulo+'</h2>'+nota(texto)+'</section>'
  }
  function aviso(bloco) {
    if (erro) return nota(erro)
    if (bloco.status==='stale') return nota('Exibindo a última leitura disponível. A atualização mais recente desta fonte não foi concluída.')
    return ''
  }
  const kpi = (titulo,dado,explicacao) => '<div class="rec-stat"><small>'+titulo+'</small><strong>'+dado+'</strong><span>'+explicacao+'</span></div>'
  function pessoas() {
    if (folha.aberta) return folha.html()
    const b=fontes?.people
    if (!b || b.status==='unavailable') return '<div class="rec-page">'+indisponivel('Funcionários ativos',b)+'<div>'+abrirFolha+'</div></div>'
    const rows=b.rows || []
    const setores=[...new Set(rows.map(r=>r.sector).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
    const filtradas=rows.filter(row=>!setor||row.sector===setor).sort((a,b)=>a.person.localeCompare(b.person,'pt-BR'))
    const falta=b.missingSalaryCount || 0
    const lista=filtradas.map(r=>'<tr><th scope="row">'+esc(r.person)+'</th><td>'+esc(r.role || '—')+'</td><td>'+esc(r.sector || '—')+'</td><td class="private-number">'+(mostrar ? valor(r.salary) : '••••')+'</td></tr>').join('')
    return '<div class="rec-page"><div class="rec-stats">'+
      kpi('Funcionários ativos',esc(b.count ?? '—'),'Impresilk')+
      kpi(falta ? 'Soma dos salários conhecidos' : 'Folha de salários-base', mostrar ? valor(falta ? b.knownSalaryTotal : b.salaryTotal) : '••••','Mensal · todos os setores')+
      kpi('Salários sem valor informado',esc(falta),'Entre os vínculos ativos')+'</div><section class="panel">'+
      '<div class="section-head"><div><h2>Equipe da Impresilk</h2>'+origem(b)+'</div><div class="folha-acoes">'+botao(mostrar?'Ocultar salários-base':'Mostrar salários-base','real-salarios')+abrirFolha+'</div></div>'+aviso(b)+
      (b.unassignedCompanyCount>0 ? nota('O RH tem vínculos ativos sem empresa atribuída. Eles ficam fora da equipe e da folha da Impresilk até a identificação.') : '')+
      (falta ? nota('A folha está parcial. O total completo depende dos salários pendentes.') : '')+
      '<div class="rec-controls"><label>Setor <select id="real-setor"><option value="">Todos</option>'+setores.map(n=>'<option '+(setor===n?'selected ':'')+'value="'+esc(n)+'">'+esc(n)+'</option>').join('')+'</select></label></div>'+
      (lista ? '<div class="private-table"><table><thead><tr><th>Funcionário</th><th>Cargo</th><th>Setor</th><th>Salário-base mensal</th></tr></thead><tbody>'+lista+'</tbody></table></div>' : nota('Nenhum funcionário ativo neste recorte.'))+
      nota('A soma considera os salários-base cadastrados no RH. Encargos, adicionais e descontos da folha processada ficam fora deste cálculo.')+'</section></div>'
  }
  function financeiro() {
    const b=fontes?.banks
    if (!b || b.status==='unavailable') return indisponivel('Bancos da Impresilk',b)
    const rows=b.rows || []
    return '<section class="panel"><div class="section-head"><div><h2>Bancos da Impresilk</h2>'+origem(b)+'</div><span class="fx-tag">'+rows.length+' conta(s)</span></div>'+aviso(b)+
      (rows.length ? '<div class="fx-list">'+rows.map(r=>'<button type="button" class="fx-item" data-cmd="real-banco" data-id="'+esc(r.id)+'"><span class="fx-main"><strong>'+esc(r.bank || 'Banco sem nome')+'</strong><small>Conta '+esc(r.account ? 'final '+r.account.slice(-4) : 'sem número informado')+'</small></span><span>Ver cadastro ›</span></button>').join('')+'</div>' : nota('Nenhuma conta vinculada à Impresilk na fonte consultada.'))+
      nota('O cadastro bancário informa as contas da empresa. Saldos e extratos dependem de uma fonte de movimentação.')+'</section>'
  }
  function acervo() {
    return '<section class="panel"><h2>Fontes da Impresilk</h2><div class="fx-list">'+[
      ['RH da Impresilk','Funcionários ativos e salários-base','pessoas'],
      ['Gestão bancária','Contas vinculadas à Impresilk','financeiro'],
      ['Sua conta na Central','Registros, encaminhamentos e atas','diario']
    ].map(([t,d,id])=>'<button type="button" class="fx-item" data-cmd="tab" data-id="'+id+'"><span class="fx-main"><strong>'+t+'</strong><small>'+d+'</small></span>›</button>').join('')+'</div></section>'
  }
  function handle(action,id) {
    if (folha.handle(action)) return true
    if (action==='real-salarios') { mostrar=!mostrar; render(); return true }
    if (action!=='real-banco') return false
    const row=fontes?.banks?.rows?.find(r=>r.id===id)
    if (row) modal(row.bank || 'Conta da Impresilk','<dl class="fx-facts">'+[['Empresa','Impresilk'],['Agência',row.branch],['Conta',row.account]].map(([t,v])=>'<div><dt>'+t+'</dt><dd>'+esc(v || 'Não informada')+'</dd></div>').join('')+'</dl>')
    return true
  }
  function atualizar(dados,mensagem='') {
    const novaLeitura = dados && fontes && fontes.people?.asOf!==dados.people?.asOf
    if(dados) fontes=dados
    erro=mensagem
    if (setor && !fontes?.people?.rows?.some(p=>p.sector===setor)) setor=''
    if (novaLeitura && folha.aberta) folha.atualizar()
    else render()
  }
  document.addEventListener('change',ev=>{
    if(ev.target.id==='real-setor'){setor=ev.target.value;render()}
    if(ev.target.id==='mes-folha') folha.trocar(ev.target.value)
  })
  return {pessoas,financeiro,acervo,handle,atualizar,fecharSalarios:folha.fechar}
}
