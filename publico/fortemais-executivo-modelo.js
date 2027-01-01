/* Fortemais executiva: projeção sem migração destrutiva. Valores ausentes são null. */
(function(root){
  'use strict';
  const n=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
  const sum=xs=>xs.reduce((s,x)=>s+x,0);
  // Caixa mantém a projeção patrimonial completa. Bases antigas ainda não têm seleção.
  function projetos(e){
    const lista=projetosCaixa(e), chaves=e.fortemaisExecutivo?.portfolio;
    if(chaves===undefined)return lista;
    const ativos=new Set(chaves);
    return lista.filter(p=>ativos.has(p.key));
  }
  function projetosCaixa(e){
    const obras=e.obras||[],emps=e.empreend||[],links=e.fortemaisExecutivo?.vinculos||{};
    const usados=new Set(),lista=[];
    for(const obra of obras){
      const id=links[obra.id],emp=id&&!usados.has(id)?emps.find(x=>x.id===id):null;
      if(emp)usados.add(emp.id);
      lista.push({key:'obra:'+obra.id,obra,emp,nome:obra.nome||emp?.nome||'Sem nome',status:obra.status||'Em planejamento'});
    }
    for(const emp of emps)if(!usados.has(emp.id))lista.push({key:'emp:'+emp.id,emp,nome:emp.nome||'Sem nome',status:emp.fmStatus||'Em planejamento'});
    return lista.map(p=>{const f=e.fortemaisExecutivo?.fichas?.[p.key];return f?{...p,nome:f.nome||p.nome,status:f.status||p.status}:p;});
  }
  function ficha(e,p){
    const old=p.obra?.fmPrevisao||{},raw=e.fortemaisExecutivo?.fichas?.[p.key];
    if(raw){const f=structuredClone(raw);if(f.investidores===undefined)f.investidores=(old.investidores||[]).map(x=>({...x,participacao:n(x.pct)}));return f;}
    const aportes=(e.obraAportes||[]).filter(x=>p.obra&&x.obra===p.obra.id);
    const antigos=old.fluxos||[];
    const fluxos = antigos.length ? antigos.map(x => ({
      ...x,
      socio:(old.investidores || []).find(i => i.id === x.investidorId)?.nome || x.socio || '',
      tipo:x.tipo === 'Recebimento previsto' ? 'recebimento' : 'aporte',
      valor:n(x.valor), data:x.data || ''
    })) : aportes.map(x => ({
      id:x.id, investidorId:x.investidorId, socio:x.quem || x.socio || '',
      tipo:'aporte', valor:n(x.valor), data:x.data || ''
    }));
    return {nome:p.nome,status:p.status,vgv:n(old.venda)??n(p.emp?.vgv),terreno:n(old.terreno),obra:n(old.construcao),outros:n(old.outras),
      documentacaoPct:n(old.documentacaoPct),comissao:n(old.comissaoPct),comissaoTipo:'pct',imposto:n(old.impostoPct),impostoTipo:'pct',
      meses:null,realizado:null,executado:null,vendido:null,saldoReceber:null,fluxos,investidores:(old.investidores||[]).map(x=>({...x,participacao:n(x.pct)})),distribuicaoModo:'percentual'};
  }
  function custos(f){
    const vgv=n(f.vgv),linhas=[
      {id:'terreno',nome:'Terreno',valor:f.terreno,tipo:f.terrenoTipo||'valor'},
      {id:'obra',nome:'Construção',valor:f.obra,tipo:f.obraTipo||'valor'},
      {id:'documentacao',nome:'Documentação',valor:f.documentacao!==undefined?f.documentacao:(f.documentacaoPct??0),tipo:f.documentacao!==undefined?(f.documentacaoTipo||'valor'):'pct'},
      {id:'comissao',nome:'Comissão de venda',valor:f.comissao,tipo:f.comissaoTipo||'pct'},
      {id:'imposto',nome:'Impostos',valor:f.imposto,tipo:f.impostoTipo||'pct'},
      {id:'outros',nome:'Outros custos',valor:f.outros,tipo:f.outrosTipo||'valor'},
      ...(f.custosAdicionais||[]).map(x=>({...x,id:'extra:'+x.id}))
    ];
    return linhas.map(x=>{const valor=n(x.valor),valido=valor!==null&&valor>=0;const dinheiro=!valido?null:x.tipo==='pct'?(valor===0?0:vgv!==null?vgv*valor/100:null):valor;
      return {...x,valor,valido,dinheiro,percentual:x.tipo==='pct'&&valido?valor:dinheiro!==null&&vgv>0?dinheiro/vgv*100:null};});
  }
  function investidores(f){
    return (f.investidores||[]).map(x=>{
      const fs=(f.fluxos||[]).filter(v=>v.tipo==='aporte'&&v.investidorId===x.id);
      const aporte=fs.length?(fs.every(v=>n(v.valor)>0)?sum(fs.map(v=>n(v.valor))):null):n(x.aporte);
      return {...x,aporte,porFluxos:!!fs.length,participacao:n(x.participacao!==undefined?x.participacao:x.pct)};
    });
  }
  function capitalProjeto(f, aportes) {
    const socios = investidores(f);
    if (!aportes.length && !socios.length) {
      return {capital:n(f.capitalEstimado) > 0 ? n(f.capitalEstimado) : null};
    }
    if (aportes.some(x => !(n(x.valor) > 0))) {
      return {capital:null, aviso:'Complete os valores dos aportes.'};
    }
    const movimentado = sum(aportes.map(x => n(x.valor)));
    const semFluxo = socios.filter(s => !s.porFluxos);
    const pendentes = semFluxo.some(s => s.aporte === null || s.aporte < 0);
    const informado = sum(semFluxo.map(s => s.aporte ?? 0));
    // Um aporte avulso pode corresponder a um valor já previsto por um participante.
    // Preserve o total registrado até que o vínculo seja explícito.
    if (socios.length && aportes.some(x => !x.investidorId)) {
      const aviso = 'Vincule os aportes aos investidores em “Complementar análise” para conferir o capital e calcular ROI e TIR.';
      return {capital:movimentado, aviso, incompleto:true, pendente:true};
    }
    if (pendentes) return {capital:null, aviso:'Informe o aporte de cada investidor. Use zero para quem participa apenas do resultado.', incompleto:true};
    const capital = movimentado + informado;
    return {capital:capital > 0 ? capital : null, incompleto:informado > 0};
  }
  function calcular(f){
    const vgv=n(f.vgv),linhasCustos=custos(f),falta=linhasCustos.filter(x=>!x.valido).map(x=>x.id==='obra'?'custo de obra':x.nome.toLowerCase());
    if(vgv===null||vgv<0)falta.unshift('VGV');
    const percentual=sum(linhasCustos.filter(x=>x.tipo==='pct'&&x.valido).map(x=>x.valor));
    const fixo=sum(linhasCustos.filter(x=>x.tipo!=='pct'&&x.valido).map(x=>x.valor));
    const baseCompleta=linhasCustos.every(x=>x.valido);
    const custo=baseCompleta&&(percentual===0||vgv!==null)?fixo+(vgv??0)*percentual/100:null;
    const lucro=custo!==null&&vgv!==null?vgv-custo:null;
    const fluxos=f.fluxos||[],aportes=fluxos.filter(x=>x.tipo==='aporte'),recebimentos=fluxos.filter(x=>x.tipo==='recebimento');
    const {capital, aviso:avisoCapital, incompleto, pendente:capitalPendente = false} = capitalProjeto(f, aportes);
    const roi=!capitalPendente&&lucro!==null&&capital>0?lucro/capital*100:null,meses=n(f.meses);
    const anual=roi!==null&&roi>=-100&&meses>0?((1+roi/100)**(12/meses)-1)*100:null;
    const completos=!incompleto&&fluxos.length&&fluxos.every(x=>root.FortemaisFinance.data(x.data)&&n(x.valor)>0);
    const tir=completos?root.FortemaisFinance.tir(fluxos.map(x=>({data:x.data,valor:n(x.valor)*(x.tipo==='aporte'?-1:1)}))):{taxa:null,motivo:capitalPendente ? avisoCapital : incompleto ? 'Registre os aportes de cada investidor com as respectivas datas para calcular a TIR.' : 'Complete aportes e recebimentos líquidos, com datas, para calcular a TIR.'};
    const recebido=recebimentos.length&&recebimentos.every(x=>n(x.valor)>0)?sum(recebimentos.map(x=>n(x.valor))):null;
    const conciliado=!capitalPendente&&capital!==null&&lucro!==null&&recebido!==null&&Math.abs(recebido-capital-lucro)<0.02;
    const equilibrio=baseCompleta&&percentual<100?fixo/(1-percentual/100):null;
    return {vgv,linhasCustos,capital,capitalPendente,avisoCapital,fixo,custo,lucro,roi,anual:Number.isFinite(anual)?anual:null,margem:lucro!==null&&vgv>0?lucro/vgv*100:null,
      roiCusto:lucro!==null&&custo>0?lucro/custo*100:null,equilibrio,equilibrioPct:equilibrio!==null&&vgv>0?equilibrio/vgv*100:null,
      tir:tir.taxa,tirMotivo:tir.motivo,conciliado,recebido,falta,percentual,meses,vendido:n(f.vendido),saldoReceber:n(f.saldoReceber),
      alertas:[...(avisoCapital?[avisoCapital]:[]),...(!vgv?['Sem VGV informado.']:[]),...(capital!==null&&vgv!==null&&capital>vgv?['Capital aportado maior que o VGV.']:[]),...(!completos||tir.taxa===null?['Fluxo incompleto ou sem TIR única.']:[]),...(recebido!==null&&lucro!==null&&capital!==null&&!conciliado?['Recebimentos líquidos não conciliam com capital + lucro previsto.']:[])]};
  }
  function mesesDepois(iso,meses){
    const d=new Date(iso+'T00:00:00Z'),dia=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+meses);
    const fim=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(dia,fim));return d.toISOString().slice(0,10);
  }
  function cenario(f,venda=1,atraso=0){
    const base=calcular(f),c=structuredClone(f);if(n(c.vgv)!==null)c.vgv*=venda;if(n(c.meses)!==null)c.meses=n(c.meses)+atraso;
    const novo=calcular(c),delta=novo.lucro!==null&&base.lucro!==null?novo.lucro-base.lucro:null;
    if(base.conciliado&&base.tir!==null){
      for(const x of c.fluxos)if(x.tipo==='recebimento'){x.valor=n(x.valor)+delta*x.valor/base.recebido;x.data=mesesDepois(x.data,atraso);}
      return calcular(c);
    }
    return {...novo,tir:null,tirMotivo:'Concilie os recebimentos líquidos com capital + lucro para simular a TIR.'};
  }
  function carteira(e){
    const linhas=projetos(e).map(p=>({...p,f:ficha(e,p)})).map(p=>({...p,r:calcular(p.f)}));
    const total=k=>{const valores=linhas.map(x=>x.r[k]).filter(x=>x!==null);return {valor:valores.length?sum(valores):null,n:valores.length,total:linhas.length}};
    const margem=linhas.filter(x=>x.r.margem!==null),roi=linhas.filter(x=>x.r.roi!==null),tir=linhas.filter(x=>x.r.tir!==null&&x.r.capital>0);
    return {linhas,vgv:total('vgv'),capital:total('capital'),lucro:total('lucro'),
      margem:{valor:margem.length?sum(margem.map(x=>x.r.lucro))/sum(margem.map(x=>x.r.vgv))*100:null,n:margem.length,total:linhas.length},
      roi:{valor:roi.length?sum(roi.map(x=>x.r.lucro))/sum(roi.map(x=>x.r.capital))*100:null,n:roi.length,total:linhas.length},
      tir:{valor:tir.length?sum(tir.map(x=>x.r.tir*x.r.capital))/sum(tir.map(x=>x.r.capital)):null,n:tir.length,total:linhas.length}};
  }
  function validar(f){
    if(!String(f.nome||'').trim())throw Error('Informe o nome do empreendimento.');
    if(f.comercial!==undefined&&!['Fora de venda','À venda','Em negociação','Reservada','Vendida'].includes(f.comercial))throw Error('Confira a situação comercial.');
    for(const k of ['precoAnuncio','area','areaTerreno'])if(f[k]!=null&&(n(f[k])===null||n(f[k])<0))throw Error('Confira a área e o preço anunciado.');
    if(f.areas!==undefined){
      if(!Array.isArray(f.areas))throw Error('Confira o detalhamento de custos.');
      const nomes=new Set();
      for(const a of f.areas){
        if(typeof a?.nome!=='string'||!a.nome.trim())throw Error('Informe o nome de cada área.');
        if(a.distribuir!==undefined&&!['orcado','realizado'].includes(a.distribuir))throw Error('Confira o saldo de distribuição.');
        const nome=a.nome.trim().toLowerCase();
        if(nomes.has(nome))throw Error('Use um nome diferente para cada área.');
        nomes.add(nome);
        for(const k of ['realizado','orcado'])if(a[k]!=null&&(!Number.isFinite(a[k])||a[k]<0))throw Error('Confira os valores da área '+a.nome+'.');
      }
    }
    if(f.imagens3d!==undefined){
      if(!Array.isArray(f.imagens3d))throw Error('Confira a lista de imagens 3D.');
      const imagens=new Set();
      for(const ref of f.imagens3d){
        if(typeof ref?.id!=='string'||!ref.id.trim()||typeof ref.nome!=='string'||!ref.nome.trim()||imagens.has(ref.id))
          throw Error('Confira os nomes e os vínculos das imagens 3D.');
        imagens.add(ref.id);
      }
    }
    for(const k of ['vgv','terreno','obra','outros','comissao','imposto','documentacao','documentacaoPct','meses','capitalEstimado','realizado','executado','vendido','saldoReceber']){
      if(f[k]!=null&&f[k]!==''&&(n(f[k])===null||n(f[k])<0))throw Error('Confira o campo '+k+'.');
    }
    for(const k of ['executado','vendido','documentacaoPct'])if(n(f[k])>100)throw Error(k+': use um percentual de 0 a 100.');
    for(const k of ['comissao','imposto'])if(!['pct','valor'].includes(f[k+'Tipo'])||f[k+'Tipo']==='pct'&&n(f[k])>100)throw Error('Confira '+k+' e sua unidade.');
    for(const k of ['terreno','obra','documentacao','outros'])if(f[k+'Tipo']!==undefined&&!['pct','valor'].includes(f[k+'Tipo']))throw Error('Confira a unidade de '+k+'.');
    for(const key of ['custosAdicionais','investidores','investidoresArquivados','custosArquivados'])if(f[key]!==undefined&&!Array.isArray(f[key]))throw Error('Confira a lista '+key+'.');
    const ids=new Set();
    for(const x of f.custosAdicionais||[]){if(!x.id||ids.has(x.id)||!String(x.nome||'').trim()||!['valor','pct'].includes(x.tipo)||x.valor!=null&&(n(x.valor)===null||n(x.valor)<0))throw Error('Confira nome, unidade e valor dos custos adicionais.');ids.add(x.id);}
    ids.clear();
    for(const x of f.investidores||[]){if(!x.id||ids.has(x.id)||!String(x.nome||'').trim())throw Error('Cada investidor precisa de nome e identificação única.');ids.add(x.id);for(const k of ['aporte','participacao'])if(x[k]!=null&&(n(x[k])===null||n(x[k])<0))throw Error('Confira aporte e participação de '+x.nome+'.');if(n(x.participacao!==undefined?x.participacao:x.pct)>100)throw Error('Participação individual não pode ultrapassar 100%.');}
    if(f.distribuicaoModo!==undefined&&!['percentual','aportes'].includes(f.distribuicaoModo))throw Error('Escolha o critério de distribuição.');
    if(distribuir(f).excedido)throw Error('A participação total ultrapassa 100%. Ajuste a distribuição antes de salvar.');
    if(f.vgvReferencia!=null && !(n(f.vgvReferencia)>0))throw Error('Informe um preço de referência positivo.');
    if(calcular(f).percentual>=100)throw Error('Os custos vinculados à venda devem somar menos de 100%.');
    if(n(f.meses)!==null&&n(f.meses)<=0)throw Error('O prazo deve ser maior que zero.');
    if(f.inicioInvestimento&&!root.FortemaisFinance.data(f.inicioInvestimento))throw Error('Confira a data inicial do investimento.');
    for(const v of Object.values(f.patrimonial||{}))if(v!=null&&(n(v)===null||n(v)<0))throw Error('Confira os valores patrimoniais.');
    for(const x of f.fluxos||[]){if(!['aporte','recebimento'].includes(x.tipo)||!(n(x.valor)>0))throw Error('Cada fluxo precisa ter tipo e valor positivo.');if(x.data&&!root.FortemaisFinance.data(x.data))throw Error('Confira a data do fluxo.');}
    return f;
  }
  function distribuir(f,resultado){
    const r=resultado||calcular(f),ls=investidores(f),modo=f.distribuicaoModo||'percentual';
    const aportesCompletos=ls.length>0&&ls.every(x=>x.aporte!==null&&x.aporte>=0),capital=aportesCompletos?sum(ls.map(x=>x.aporte)):null;
    const linhas=ls.map(x=>({...x,pct:modo==='aportes'?(capital>0?x.aporte/capital*100:null):x.participacao}));
    const total=sum(linhas.map(x=>x.pct??0)),excedido=total>100+1e-8,completo=linhas.length>0&&linhas.every(x=>x.pct!==null)&&Math.abs(total-100)<1e-8;
    const pode=r.lucro!==null&&!excedido,valorAbsoluto=Math.abs(r.lucro??0)*100,sinal=(r.lucro??0)<0?-1:1;
    const parcelas=linhas.map((x,i)=>{const exato=x.pct===null?0:valorAbsoluto*x.pct/100;return {i,base:Math.floor(exato),fracao:exato-Math.floor(exato)}});
    if(pode){let centavos=Math.round(valorAbsoluto*total/100)-sum(parcelas.map(x=>x.base));for(const x of [...parcelas].sort((a,b)=>b.fracao-a.fracao||a.i-b.i)){if(centavos<=0)break;if(linhas[x.i].pct!==null){x.base++;centavos--;}}}
    const items=linhas.map((x,i)=>{const lucro=pode&&x.pct!==null?sinal*parcelas[i].base/100:null;return {...x,lucro,totalReceber:x.aporte!==null&&lucro!==null?x.aporte+lucro:null}});
    const distribuido=pode?sum(items.map(x=>x.lucro??0)):null;
    return {linhas:items,modo,total,excedido,completo,capital,pendente:Math.max(0,100-total),distribuido,naoDistribuido:r.lucro!==null&&distribuido!==null?Math.round((r.lucro-distribuido)*100)/100:null};
  }
  function validarEstado(e){
    const x=e.fortemaisExecutivo;if(x===undefined)return;
    const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
    if(!obj(x)||x.schema!==1||!obj(x.fichas)||!obj(x.vinculos)||!Array.isArray(x.demandas))throw Error('Base executiva Fortemais inválida. Preserve o arquivo e confira sua estrutura.');
    if(x.portfolio!==undefined&&(!Array.isArray(x.portfolio)||new Set(x.portfolio).size!==x.portfolio.length||
      x.portfolio.some(k=>typeof k!=='string'||!/^(obra|emp):.+$/.test(k))))throw Error('Confira a lista de obras do portfólio.');
    root.fmComercialValidar?.(x);
    root.FortemaisLicitacoes?.validar?.(x.licitacoes);
    if(x.marketingObras!==undefined&&(!obj(x.marketingObras)||Object.entries(x.marketingObras).some(([k,v])=>!/^(posts|campanhas):.+$/.test(k)||typeof v!=='string'||!/^(obra|emp):.+$/.test(v))))throw Error('Confira os vínculos de Marketing.');
    for(const [k,f] of Object.entries(x.fichas)){
      if(!/^(obra|emp):.+/.test(k)||!obj(f)||!Array.isArray(f.fluxos))throw Error('Ficha executiva inválida.');
      validar(f);if(f.historico!==undefined&&!Array.isArray(f.historico))throw Error('Histórico executivo inválido.');
    }
    const usados=new Set();for(const id of Object.values(x.vinculos)){if(typeof id!=='string'||!id||usados.has(id))throw Error('Vínculo executivo inválido ou repetido.');usados.add(id);}
    const ids=new Set();for(const d of x.demandas){if(!obj(d)||!d.id||ids.has(d.id)||!String(d.titulo||'').trim()||!['Aberta','Resolvida'].includes(d.status)||!['Alta','Média','Baixa'].includes(d.prioridade)||d.prazo&&!root.FortemaisFinance.data(d.prazo))throw Error('Demanda macro inválida.');ids.add(d.id);}
  }
  function laje(f){
    const positivo=(v,nome)=>{if(!(n(v)>0))throw Error('Informe '+nome+'.');return n(v)};
    const area=f.modo==='area'?positivo(f.area,'a área'):positivo(f.largura,'a largura')*positivo(f.comprimento,'o comprimento');
    const perda=n(f.perda);if(perda===null||perda<0||perda>100)throw Error('Perda deve ficar entre 0 e 100%.');
    const t=positivo(f.espessura,'a espessura'),trelica=f.tipo!=='macica',fator=1+perda/100;
    const coef=trelica?n(f.consumo):t/100,volume=coef>0?area*coef:null;
    const compras=[],pendencias=[];
    if(volume!==null)compras.push({nome:'Concreto usinado',liquido:volume,compra:volume*fator,un:'m³'});else pendencias.push('Informe o consumo de concreto (m³/m²) da ficha do fabricante para esta capa e laje.');
    if(trelica){
      const inter=n(f.intereixo),ench=n(f.enchimentos);
      if(inter>0)compras.push({nome:'Vigotas — metragem estimada',liquido:area/inter,compra:area/inter*fator,un:'m'});else pendencias.push('Informe o intereixo das vigotas conforme o projeto.');
      if(ench>0)compras.push({nome:'Enchimentos',liquido:area*ench,compra:Math.ceil(area*ench*fator),un:'un'});else pendencias.push('Informe as peças de enchimento por m² do fornecedor.');
    }
    const aco=n(f.aco);if(aco>0)compras.push({nome:'Aço / malha — estimativa por consumo',liquido:area*aco,compra:area*aco*fator,un:'kg'});else pendencias.push('Consumo de aço/malha (kg/m²) depende do projeto estrutural.');
    if(f.concreto==='dosado'){
      compras.splice(0,compras[0]?.nome==='Concreto usinado'?1:0);
      if(volume!==null&&['cimento','areia','brita'].every(k=>n(f[k])>0)){
        for(const [k,nome,un,div] of [['cimento','Cimento — saco de 50 kg','sacos',50],['areia','Areia','m³',1],['brita','Brita','m³',1]]){const q=volume*n(f[k])/div;compras.push({nome,liquido:q,compra:k==='cimento'?Math.ceil(q*fator):q*fator,un});}
      }else pendencias.push('Para concreto dosado, informe a dosagem aprovada por m³: cimento (kg), areia e brita (m³).');
    }
    return {area,volume,perda,compras,pendencias};
  }
  function tapume(f){
    const pos=(k,label)=>{if(!(n(f[k])>0))throw Error('Informe '+label+'.');return n(f[k])};
    const l=pos('comprimento','o comprimento'),h=pos('altura','a altura'),esp=pos('espacamento','o espaçamento'),perda=n(f.perda);
    if(perda===null||perda<0||perda>100)throw Error('Perda deve ficar entre 0 e 100%.');
    const largura=f.material==='metal'?pos('larguraUtil','a largura útil da telha'):1.1,altura=f.material==='metal'?pos('alturaTelha','o comprimento da telha'):2.2;
    const chapas=Math.ceil(l/largura)*Math.ceil(h/altura),postes=Math.ceil(l/esp)+(f.fechado==='sim'?0:1),linhas=pos('travessas','a quantidade de linhas de travessas'),fix=pos('fixadores','os fixadores por chapa');
    if(!Number.isInteger(linhas)||!Number.isInteger(fix))throw Error('Linhas e fixadores devem ser quantidades inteiras.');
    const fator=1+perda/100;
    return {area:l*h,perda,pendencias:[],compras:[{nome:f.material==='metal'?'Telhas metálicas':'Chapas OSB / madeirite 2,20 × 1,10 m',liquido:chapas,compra:Math.ceil(chapas*fator),un:'un'},
      {nome:'Pontaletes / mourões',liquido:postes,compra:Math.ceil(postes*fator),un:'un'},
      {nome:'Travessas horizontais',liquido:l*linhas,compra:l*linhas*fator,un:'m'},
      {nome:'Pregos / parafusos — estimativa',liquido:chapas*fix,compra:Math.ceil(chapas*fix*fator),un:'un'}]};
  }
  function alvenaria(f){
    const pos=(k,label)=>{const v=n(f[k]);if(!(v>0))throw Error('Informe '+label+'.');return v};
    const largura=pos('largura','o comprimento da parede'),altura=pos('altura','a altura da parede');
    const comprimento=pos('pecaComprimento','o comprimento da peça'),pecaAltura=pos('pecaAltura','a altura da peça');
    const perda=n(f.perda),junta=n(f.junta),aberturas=n(f.aberturas);
    if(perda===null||perda<0||perda>100)throw Error('Perda deve ficar entre 0 e 100%.');
    if(junta===null||junta<0)throw Error('Informe uma junta válida.');
    if(aberturas===null||aberturas<0||aberturas>largura*altura)throw Error('As aberturas devem ficar entre zero e a área da parede.');
    const area=largura*altura-aberturas,modulo=(comprimento+junta)*(pecaAltura+junta)/10000;
    const teto=x=>Math.ceil(x-Number.EPSILON*Math.abs(x)*8);
    const liquido=teto(area/modulo),compra=teto(liquido*(1+perda/100));
    if(!Number.isSafeInteger(compra))throw Error('Quantidade acima do limite seguro. Confira as medidas.');
    return {area,perda,compras:[{nome:f.material==='bloco'?'Blocos':'Tijolos',liquido,compra,un:'un'}],pendencias:[],modulo};
  }
  function investimento(f){
    const r=calcular(f),meses=n(f.meses),capital=r.capital,retorno=!r.capitalPendente&&capital!==null&&r.lucro!==null?capital+r.lucro:null;
    const mensal=r.roi!==null&&r.roi>=-100&&meses>0?((1+r.roi/100)**(1/meses)-1)*100:null;
    const inicio=f.inicioInvestimento||'',dataOk=!!root.FortemaisFinance.data(inicio);
    let fim=null,tirSimulada=null,motivo=r.capitalPendente?r.avisoCapital:'Informe capital, prazo em meses inteiros e data inicial para simular a TIR.';
    if(capital>0&&retorno>0&&meses>0&&Number.isInteger(meses)&&meses<=1200&&dataOk){
      fim=mesesDepois(inicio,meses);const tir=root.FortemaisFinance.tir([{data:inicio,valor:-capital},{data:fim,valor:retorno}]);tirSimulada=tir.taxa;motivo=tir.motivo||'';
    }else if(retorno!==null&&retorno<=0)motivo='Sem recebimento positivo, não há TIR calculável para este cenário.';
    const datas=(f.fluxos||[]).filter(x=>root.FortemaisFinance.data(x.data)).map(x=>x.data).sort();
    const diasFluxo=datas.length>=2?(new Date(datas.at(-1)+'T00:00:00Z')-new Date(datas[0]+'T00:00:00Z'))/86400000:null;
    const prazos=[...new Set([6,12,18,24,...(meses>0?[meses]:[])])].sort((a,b)=>a-b);
    const comparacao=prazos.map(m=>{const anual=r.roi!==null&&r.roi>=-100?((1+r.roi/100)**(12/m)-1)*100:null;return {meses:m,roi:r.roi,anual:Number.isFinite(anual)?anual:null}});
    return {capital,retorno,lucro:r.lucro,roi:r.roi,anual:r.anual,mensal:Number.isFinite(mensal)?mensal:null,meses,inicio,fim,tirSimulada,motivo,tirFluxos:r.tir,tirMotivo:r.tirMotivo,diasFluxo,comparacao};
  }
  root.FortemaisExecutivoModelo={n,projetos,projetosCaixa,ficha,calcular,carteira,cenario,validar,validarEstado,laje,tapume,alvenaria,investimento,custos,investidores,distribuir};
})(globalThis);
