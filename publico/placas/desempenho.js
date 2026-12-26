// Relatório somente de leitura. Data de criação e etapa pertencem ao pedido.
(() => {
  'use strict';
  const grupos={modelo:'Modelo',placas:'Placas nos pedidos',tamanho:'Tamanho',categoria:'Categoria',sku:'SKU',origem:'Origem'};
  const ordens={vendidas:'Unidades vendidas',pagos:'Pedidos pagos',abertas:'Consultas em aberto',pendentes:'Unidades em aberto'};
  const periodos={todos:'Todo o período',semana:'Últimos 7 dias',mes:'Este mês',trinta:'Últimos 30 dias',noventa:'Últimos 90 dias',intervalo:'Escolher datas'};
  const dataBR=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  const numero=new Intl.NumberFormat('pt-BR');
  const percentual=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1});
  const fmt=n=>numero.format(n);
  const quantidade=(n,singular,plural)=>fmt(n)+' '+(n===1?singular:plural);
  const html=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const medida=lado=>lado+' × '+lado+' cm';

  function limites(periodo,agora,de,ate){
    if(periodo==='todos')return ['',''];
    if(periodo==='intervalo')return [de,ate];
    const hoje=dataBR.format(agora);
    if(periodo==='mes')return [hoje.slice(0,7)+'-01',hoje];
    // Conta dias de calendário em Brasília, incluindo hoje.
    const inicio=new Date(hoje+'T00:00:00Z');
    inicio.setUTCDate(inicio.getUTCDate()+1-({semana:7,trinta:30,noventa:90})[periodo]);
    return [inicio.toISOString().slice(0,10),hoje];
  }

  const contagens=()=>({pagos:0,abertas:0,vendidas:0,pendentes:0});
  function consolidar(item){
    item.registros=item.pagos+item.abertas;
    item.conversao=item.registros?item.pagos/item.registros:null;
    return item;
  }

  function calcular(d,produtos,M,{grupo='modelo',ordem='vendidas',origem='',periodo='todos',de='',ate='',agora=Date.now()}={}){
    const [inicio,fim]=limites(periodo,agora,de,ate);
    if(inicio && fim && inicio>fim)throw Error('A data inicial deve vir antes da data final ou ser igual a ela.');
    const porSku=new Map(),avulsas=new Map(produtos.filter(m=>!m.codigos).map(m=>[m.codigo,m]));
    const modelo=m=>[m.codigo,m.ambiente,m.codigo+' · '+m.categoria];
    for(const m of produtos)for(const v of m.variantes){
      const tam=medida(v.ladoCm);
      const componentes=m.codigos || [m.codigo];
      const campos={
        modelo:modelo(m),
        categoria:[m.categoria,m.categoria,''],
        tamanho:[tam,tam,''],
        sku:[v.sku,v.sku,m.ambiente+' · '+tam]
      };
      const destinos=grupo==='placas'?componentes.map(codigo=>modelo(avulsas.get(codigo))):[campos[grupo]];
      porSku.set(v.sku,{quantidade:componentes.length,destinos,lado:v.ladoCm});
    }
    const status=M.etapas.filter(e=>e!=='Cancelado');
    const etapas=Object.fromEntries(status.map(e=>[e,0]));
    const pagos=new Set(status.slice(status.indexOf('Pagamento conferido')));
    const totais={...contagens(),placasPagas:0,placasAbertas:0},itens=new Map();
    // PDModelo já garante IDs únicos. Um pedido com várias linhas do mesmo
    // grupo soma todas as unidades, mas contribui uma só vez para sua conversão.
    for(const p of d.pedidos){
      if(!Object.hasOwn(etapas,p.etapa) || (origem && p.origem!==origem))continue;
      if(inicio || fim){
        const dia=dataBR.format(p.criado);
        if((inicio && dia<inicio) || (fim && dia>fim))continue;
      }
      etapas[p.etapa]++;
      const pago=pagos.has(p.etapa),conta=pago?'pagos':'abertas',unidades=pago?'vendidas':'pendentes';
      totais[conta]++;
      const vistos=new Set();
      for(const linha of p.linhas){
        const info=porSku.get(linha.sku);
        totais[unidades]+=linha.qtd;
        totais[pago?'placasPagas':'placasAbertas']+=linha.qtd*info.quantidade;
        const destinos=grupo==='origem'?[[p.origem,p.origem,'']]:info.destinos;
        for(const [id,nome,detalhe] of destinos){
          if(!itens.has(id))itens.set(id,{id,nome,detalhe,...contagens()});
          const item=itens.get(id);
          if(!vistos.has(id)){item[conta]++;vistos.add(id)}
          item[unidades]+=linha.qtd;
          if(grupo==='placas'){
            const medidas=item.medidas??={vendidas:{},pendentes:{}};
            const lados=medidas[unidades];
            lados[info.lado]=(lados[info.lado]||0)+linha.qtd;
          }
        }
      }
    }
    const ranking=[...itens.values()].filter(x=>x[ordem]>0).map(consolidar)
      .sort((a,b)=>b[ordem]-a[ordem] || a.id.localeCompare(b.id,'pt-BR',{numeric:true}));
    return {totais:consolidar(totais),ranking,etapas};
  }

  const css=`
    .pd-vendas{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    .pd-vendas .pd-filtros{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
    .pd-vendas .pd-filtros input,.pd-vendas .pd-filtros select{padding-inline:8px}
    .pd-vendas .pd-intervalo{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:540px}
    .pd-vendas .pd-posicoes{list-style:none;margin:0;padding:0}
    .pd-vendas .pd-posicoes li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;padding:14px 0;margin:0;break-inside:avoid}
    .pd-vendas .pd-posicoes li+li{border-top:1px solid var(--borda)}
    .pd-vendas .pd-posicoes li:last-child{padding-bottom:0}
    .pd-vendas .numero{align-self:start;min-width:34px;text-align:center}
    .pd-vendas .pd-par{display:flex;justify-content:space-between;align-items:baseline;gap:5px 14px;flex-wrap:wrap}
    .pd-vendas .pd-valor{font-weight:700;font-size:16px;color:var(--acento)}
    .pd-vendas .pd-trilho{background:var(--fundo);height:7px;overflow:hidden;border-radius:6px;margin:8px 0}
    .pd-vendas .pd-trilho i{display:block;height:100%;background:var(--acento);border-radius:6px}
    .pd-vendas .pd-funil .pd-par{font-size:14px;margin-top:14px}
    .pd-vendas .pd-funil .pd-trilho{margin-top:5px}
    .pd-vendas .pd-rodape{margin-top:16px}
    .pd-vendas .pd-funil .pd-pagos{border-top:1px solid var(--borda);padding-top:16px;margin-top:20px}
    .pd-vendas .pd-funil .rotulo{margin:16px 0 0}
    .pd-vendas .pd-aviso{margin-top:18px}
    @media(max-width:740px){
      .pd-vendas .pd-filtros{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:20px}
      .pd-vendas .pd-posicoes li{gap:9px}
      .pd-vendas .numero{padding-inline:6px;min-width:29px}
    }
    @media(max-width:480px){
      .pd-vendas .pd-filtros>label:nth-child(n+3){grid-column:1/-1}
    }
    @media(max-width:350px){
      .pd-vendas .pd-filtros,.pd-vendas .pd-intervalo{grid-template-columns:minmax(0,1fr)}
    }
  `;
  const escolha=(campo,nome,lista)=>`<label>${nome}<select name="${campo}">${Object.entries(lista)
    .map(([k,v],i)=>`<option value="${html(k)}"${i?'':' selected'}>${html(v)}</option>`).join('')}</select></label>`;
  const kpi=(nome,valor,nota)=>`<article class="kpi"><small>${nome}</small><b>${valor}</b><span>${nota}</span></article>`;
  const barra=(n,total)=>`<div class="pd-trilho" aria-hidden="true"><i style="width:${100*n/total}%"></i></div>`;

  function lista(itens,ordem,grupo){
    const fisicas=grupo==='placas',venda=['vendidas','pagos'].includes(ordem);
    const titulo=fisicas?'Placas nos pedidos':ordens[ordem]+' por '+(grupo==='sku'?'SKU':grupos[grupo].toLowerCase());
    if(!itens.length){
      return `<h3>${titulo}</h3><p>${venda?'Ainda não há pagamentos conferidos neste período.':'Não há consultas em aberto neste período.'}</p>
        <button type="button" data-ordem="${venda?'abertas':'vendidas'}">${venda?'Ver consultas em aberto':'Ver vendas'}</button>`;
    }
    const un=fisicas?['placa','placas']:['unidade','unidades'];
    const unidade={vendidas:un,pagos:['pedido','pedidos'],abertas:['consulta','consultas'],pendentes:un};
    const nota=fisicas?'<p>Somamos as placas avulsas e as de cada kit por modelo. Cada placa entra uma vez. As vendas incluem as entregas concluídas.</p>':'';
    let posicao=0;
    return `<h3>${titulo}</h3>${nota}<ol class="pd-posicoes">${itens.map((x,i)=>{
      const valor=x[ordem];
      if(valor!==itens[i-1]?.[ordem])posicao=i+1;
      const pago=ordem==='pagos'?quantidade(x.vendidas,un[0]+' vendida',un[1]+' vendidas'):quantidade(x.pagos,'pedido pago','pedidos pagos');
      const interesse=ordem==='abertas'?quantidade(x.pendentes,un[0]+' em aberto',un[1]+' em aberto'):quantidade(x.abertas,'consulta em aberto','consultas em aberto');
      const medidas=fisicas?Object.entries(x.medidas[venda?'vendidas':'pendentes'])
        .map(([lado,n])=>fmt(n)+' de '+medida(lado)).join(' · '):'';
      return `<li><span class="numero">${posicao}</span><div>
        <div class="pd-par"><b>${html(x.nome)}</b><span class="pd-valor">${quantidade(valor,...unidade[ordem])}</span></div>
        ${x.detalhe?'<small>'+html(x.detalhe)+'</small>':''}
        ${barra(valor,itens[0][ordem])}
        ${medidas?'<small><b>'+(venda?'Pagas':'Em aberto')+'</b> · '+html(medidas)+'</small>':''}
        <small>${pago} · ${interesse} · ${percentual.format(x.conversao)} de conversão</small>
      </div></li>`;
    }).join('')}</ol>`;
  }

  function funil({etapas,totais}){
    return `<article class="cartao bloco pd-funil"><h3>Funil de vendas</h3><small>Etapa atual de cada registro</small>
      ${Object.entries(etapas).map(([etapa,n],i)=>`
        ${i===0?'<div class="rotulo">EM ABERTO</div>':etapa==='Pagamento conferido'?'<div class="rotulo pd-pagos">PAGOS</div>':''}
        <div class="pd-par"><span>${html(etapa)}</span><b>${fmt(n)}</b></div>${barra(n,totais.registros)}`).join('')}
      </article>
      <article class="cartao bloco"><h3>Como ler</h3>
        <small>Cada kit ou placa avulsa conta como uma unidade vendida após a confirmação do pagamento. Selecione “Placas nos pedidos” para somar as placas físicas por modelo e medida.</small>
        <small class="pd-rodape">A conversão divide os pedidos pagos pelo total de registros válidos. Cada pedido conta uma vez por grupo, mesmo com várias medidas.</small>
      </article>`;
  }

  function render(main,d,produtos,M){
    const origens={'':'Todas',...Object.fromEntries(M.origens.map(o=>[o,o]))};
    const [desde,hoje]=limites('trinta',Date.now());
    main.innerHTML=`<style>${css}</style><div class="pd-vendas">
      <div class="cab"><div><h2>Histórico de vendas</h2>
        <p>Registros anteriores ao CRM de 3 mm, somente para consulta. Os totais excluem cancelamentos.</p></div>
        <button type="button" data-acao="aba" data-valor="2" class="primario">CRM e pedidos</button></div>
      <div class="pd-filtros">
        ${escolha('periodo','Período',periodos)}${escolha('origem','Origem',origens)}
        ${escolha('grupo','Agrupar por',grupos)}${escolha('ordem','Ordenar por',ordens)}
        <div class="pd-intervalo" hidden>
          <label>De<input type="date" name="de" value="${desde}"></label>
          <label>Até<input type="date" name="ate" value="${hoje}"></label>
        </div>
      </div>
      <div class="pd-resultados" aria-live="polite"></div>
    </div>`;
    const filtros=main.querySelector('.pd-filtros'),saida=main.querySelector('.pd-resultados');
    function mostrar(){
      const op=Object.fromEntries([...filtros.querySelectorAll('[name]')].map(el=>[el.name,el.value]));
      filtros.querySelector('.pd-intervalo').hidden=op.periodo!=='intervalo';
      for(const k of ['vendidas','pendentes']){
        filtros.querySelector('[name=ordem] [value="'+k+'"]').textContent=op.grupo==='placas'?ordens[k].replace('Unidades','Placas'):ordens[k];
      }
      if(op.periodo==='intervalo'&&(!op.de||!op.ate||op.de>op.ate)){
        saida.innerHTML='<p role="alert">Escolha as duas datas com início anterior ou igual ao fim.</p>';
        return;
      }
      const dados=calcular(d,produtos,M,op),t=dados.totais;
      if(!t.registros){
        const filtrado=op.origem||op.periodo!=='todos';
        saida.innerHTML=`<div class="cartao vazio pd-aviso"><h3>${filtrado?'Nenhum registro para estes filtros':'Ainda não há dados neste histórico'}</h3>
          <p>${filtrado?'Altere o período ou a origem para consultar outros registros.':'Esta área preserva o acervo anterior. Acompanhe cotações, pedidos e devoluções em CRM e pedidos.'}</p></div>`;
        return;
      }
      saida.innerHTML=`<div class="grade indicadores">
        ${kpi('Unidades vendidas',fmt(t.vendidas),quantidade(t.placasPagas,'placa no total','placas no total'))}
        ${kpi('Pedidos pagos',fmt(t.pagos),'Inclui os entregues')}
        ${kpi('Consultas em aberto',fmt(t.abertas),fmt(t.pendentes)+' un. · '+quantidade(t.placasAbertas,'placa','placas'))}
        ${kpi('Conversão',percentual.format(t.conversao),fmt(t.pagos)+' de '+quantidade(t.registros,'registro','registros'))}
        </div>
        <div class="dupla"><section class="cartao bloco">${lista(dados.ranking,op.ordem,op.grupo)}</section><aside>${funil(dados)}</aside></div>`;
      const alternar=saida.querySelector('[data-ordem]');
      if(alternar)alternar.onclick=()=>{
        const ordem=filtros.querySelector('[name=ordem]');
        ordem.querySelector('[value="'+alternar.dataset.ordem+'"]').selected=true;
        mostrar();ordem.focus();
      };
    }
    filtros.addEventListener('change',mostrar);
    mostrar();
  }
  globalThis.PDDesempenho={render,calcular};
})();
