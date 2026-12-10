/* Adaptador da tela Gastos para o estado privado da Central. Nenhum dado de
   demonstração. Compras e estornos usam o livro existente E.gastos; os demais
   movimentos do extrato não entram no consumo dos outros módulos. */
(() => {
  'use strict';
  const PESSOAL = 'pessoal';
  const SEM_FONTE = 'sem-fonte';
  const PENDENTE = 'A classificar';
  const naturezas = new Set(['compra','estorno','transferencia','fatura','reembolso','entrada','revisar']);
  const clone = x => structuredClone(x);
  const lista = v => Array.isArray(v) ? v : [];
  const texto = v => v == null ? '' : String(v).trim();
  const consumo = r => r.kind === 'compra' || r.kind === 'estorno';
  const dia = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
    && Number.isFinite(Date.parse(s+'T12:00Z')) && new Date(s+'T12:00Z').toISOString().slice(0,10) === s;
  const moeda = v => v == null || typeof v === 'boolean' || String(v).trim()==='' ? NaN : Math.round(Number(v)*100);
  const normal = v => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const normalJSON = v => JSON.stringify(v, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(k => [k,value[k]]));
  });
  const igual = (a,b) => normalJSON(a) === normalJSON(b);

  function identidade(estado) {
    const owners = new Map([[PESSOAL,{id:PESSOAL,name:'Pessoal'}]]);
    const empresas = lista(estado.empresasPJ).filter(x=>x && x.id);
    function incluir(id,name) {
      if (!owners.has(id)) owners.set(id,{id,name});
      return id;
    }
    function empresa(id,nome,grupo='legado') {
      if (id) {
        const known = empresas.find(x=>String(x.id)===String(id));
        return incluir('empresa:'+id, known?.nome || nome || 'Empresa a conferir');
      }
      if (!nome) return PESSOAL;
      const matches = empresas.filter(x=>normal(x.nome)===normal(nome));
      if (matches.length===1) return incluir('empresa:'+matches[0].id,matches[0].nome);
      return incluir(grupo+':'+nome, nome);
    }
    for (const emp of empresas) empresa(emp.id,emp.nome);
    return {owners,empresa,incluir};
  }

  function validarLista(arr, label) {
    if (!Array.isArray(arr)) throw Error('Formato inválido em '+label+'.');
    const ids = new Set();
    for(const item of arr) {
      if (!item || typeof item.id!=='string' || !item.id || ids.has(item.id))
        throw Error('Identificador ausente ou repetido em '+label+'.');
      ids.add(item.id);
    }
    return ids;
  }

  function idsForaDoPainel(estado) {
    return new Set(lista(estado.gastosPainel?.idsForaGastosPessoais));
  }

  function gastosVisiveis(estado) {
    const ocultos = idsForaDoPainel(estado);
    return lista(estado.gastos).filter(g => !ocultos.has(g?.id));
  }

  // Os documentos já excluídos continuam na conferência de importação. O
  // histórico é separado do livro ativo e nunca volta a somar como despesa.
  function gastosParaConferencia(estado) {
    return [...lista(estado.gastos),...lista(estado.gastosPainel?.excluidos).flatMap(h => {
      const gasto=h.tipo==='gasto'?h.registro:h.registro?.gastoOriginal;
      return gasto?.id?[gasto]:[];
    })];
  }

  // Uma referência incompleta também pertence à origem: não autoriza
  // transformar um pagamento sem origem resolvida em lançamento avulso.
  function temVinculoOrigem(gasto,opcoes) {
    return Boolean(opcoes.vinculado?.(gasto)||['origemRef','aviaoTipo','aviaoRegistroId',
      'viagemId','viagemCustoId','holdingImovelId','holdingParcelaId','holdingPagamentoId','holdingDespesaId']
      .some(campo=>texto(gasto?.[campo])));
  }

  function acoesDoGasto(gasto,opcoes,locked) {
    const vinculado=temVinculoOrigem(gasto,opcoes);
    const acoes=locked?{}:{editar:'painel',data:'painel'};
    if(!vinculado)acoes.excluir='painel';
    const origem=opcoes.acoes?.(gasto)||{};
    for(const acao of ['editar','data','excluir']){
      if(origem[acao]==='origem')acoes[acao]='origem';
    }
    for(const campo of ['origem','motivo'])if(texto(origem[campo]))acoes[campo]=texto(origem[campo]);
    if(vinculado&&!acoes.editar&&!acoes.data&&!acoes.excluir&&!acoes.motivo){
      acoes.motivo='Abra o cadastro vinculado para corrigir este pagamento.';
    }
    return acoes;
  }

  function projetar(estado, opcoes, catalogo) {
    const meta = estado.gastosPainel || {};
    const ids = identidade(estado);
    const accounts = new Map();
    const addSource = source => accounts.set(source.id,source);
    const bancos = opcoes.bancos ? opcoes.bancos() : lista(estado.bancos);
    for(const b of bancos || []) {
      if (!b?.id) continue;
      const suffix = texto(b.conta).replace(/\W/g,'').slice(-4);
      const owner = b.empresaId||b.titular ? ids.empresa(b.empresaId,b.titular,'titular') : ids.incluir('sem-titular','Titular não informado');
      const bankId = b._gestao?.id || b.origemGestao;
      const id = 'banco:'+(bankId?'gestao:'+bankId:b.id);
      addSource({id,name:[b.banco||'Banco',suffix?'•• '+suffix:'',b.titular||''].filter(Boolean).join(' · '),
        type:normal(b.tipo).includes('cartao')?'cartao':'banco',owner,origin:'cadastro'});
    }
    for(const a of lista(meta.accounts)) {
      if(!accounts.has(a.id)) addSource({...a,origin:a.origin||'manual'});
    }
    const source = (id,owner) => {
      if(!accounts.has(id)) addSource({id,name:id===SEM_FONTE?'Fonte não informada':'Fonte a conferir',type:'desconhecido',owner:id===SEM_FONTE ? ids.incluir('sem-titular','Titular não informado') : owner,origin:'legado'});
      return id;
    };
    const rows = [];
    const ocultos = idsForaDoPainel(estado);
    const arquivados = [];
    const frequencias = new Map();
    for(const gasto of lista(estado.gastos)){
      if(gasto?.id)frequencias.set(texto(gasto.id),(frequencias.get(texto(gasto.id))||0)+1);
    }
    let semPeriodo = 0;
    for(const gasto of lista(estado.gastos)) {
      if(!gasto?.id || frequencias.get(texto(gasto.id))!==1) {semPeriodo++;continue;}
      const amount = moeda(gasto.valor);
      const month = texto(gasto.mes);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isSafeInteger(amount)) {semPeriodo++;continue;}
      const more = gasto.detalheGastos || {};
      const projeto=gasto.escopoGasto==='obra' && texto(gasto.projetoObra);
      const owner = projeto ? ids.incluir('obra:'+projeto,'Custo da obra · '+projeto) : gasto.empresaId || gasto.empresa || gasto.empresaNome
        ? ids.empresa(gasto.empresaId,gasto.empresa||gasto.empresaNome) : more.owner || PESSOAL;
      const fatura=gasto.importacaoFatura;
      const emissor=texto(fatura?.banco);
      const vinculado=temVinculoOrigem(gasto,opcoes);
      let fonte=more.account;
      if(!fonte && emissor){
        // O arquivo conferido identifica o emissor, sem últimos dígitos ou titular.
        fonte='fatura:conferida:'+encodeURIComponent(normal(emissor));
        if(!accounts.has(fonte))addSource({id:fonte,name:'Cartão '+emissor+' · fatura conferida',
          type:'cartao',owner:ids.incluir('sem-titular','Titular não informado'),origin:'legado'});
      }
      const monthOnly = !dia(gasto.data) || !gasto.data.startsWith(month+'-');
      const cat = texto(gasto.classe||gasto.categoria);
      const row = {...more,id:texto(gasto.id),desc:texto(gasto.oque||gasto.descricao||gasto.obs)||'Despesa sem descrição',
        date:monthOnly?month+'-01':gasto.data,monthOnly,amount,situacaoPagamento:texto(gasto.situacao),
        kind:amount<0?'estorno':'compra',cat:!cat||cat==='Sem categoria'?PENDENTE:cat,sub:more.sub||'',
        owner,account:source(fonte||SEM_FONTE,owner),cycle:more.cycle||'Avulsa',
        ...(dia(fatura?.dataCompra)?{purchaseDate:fatura.dataCompra}:{}),
        ...(fatura?.parcela?{installment:fatura.parcela}:{}),
        locked: Boolean(projeto||gasto.idImportacaoFatura||vinculado)};
      row.acoes=acoesDoGasto(gasto,opcoes,row.locked);
      // A permissão deriva do livro original a cada leitura, nunca dos metadados importados.
      delete row.classificacaoEditavel;
      const compraConferida=texto(gasto.idImportacaoFatura)&&emissor&&!vinculado;
      const custoAviao=Boolean(texto(gasto.aviaoRegistroId)&&['mensalidades','despesas'].includes(gasto.aviaoTipo));
      if((compraConferida||custoAviao)&&gasto.escopoGasto!=='obra'&&!texto(gasto.projetoObra)&&!more.parts?.length){
        row.classificacaoEditavel=true;
      }
      // Uma edição do livro original pode ter alterado o total ou a categoria.
      if(row.parts && (!row.parts.some(p=>p.cat===row.cat) || row.parts.reduce((a,p)=>a+p.amount,0)!==amount)) delete row.parts;
      (ocultos.has(row.id) ? arquivados : rows).push(row);
    }
    for(const item of lista(meta.movimentos)) {
      const row = {...item};delete row.gastoOriginal;delete row.classificacaoEditavel;
      row.acoes={editar:'painel',data:'painel',excluir:'painel'};
      row.account=source(row.account||SEM_FONTE,row.owner||PESSOAL);
      (ocultos.has(row.id) ? arquivados : rows).push(row);
    }
    for(const historico of lista(meta.excluidos)){
      if(!historico?.linha?.id)continue;
      const row={...clone(historico.linha),excluido:true};
      delete row.acoes;
      row.account=source(row.account||SEM_FONTE,row.owner||PESSOAL);
      arquivados.push(row);
    }
    const plans=[];
    for(const [key,cat,name] of [
      ['casa','Casa',x=>x.item],['assinaturas','Assinaturas',x=>x.nome],
      ['seguros','Seguros',x=>[x.tipo,x.item].filter(Boolean).join(' — ')],
      ['planos','Saúde',x=>[x.operadora,x.quem].filter(Boolean).join(' · ')]
    ]){
      for(const x of lista(estado[key])) {
        const amount=moeda(x?.valor);
        if(!x?.id||['cancelar','cancelado','cancelada'].includes(normal(x.status))||!Number.isSafeInteger(amount))continue;
        const owner=ids.empresa(x.empresaId,x.empresa);
        const id=key+':'+x.id;
        const override=lista(meta.planClasses).find(p=>p.id===id);
        const startMonth=/^\d{4}-(0[1-9]|1[0-2])$/.test(x.inicioCobranca)?x.inicioCobranca:x.esporteInicioCobranca;
        plans.push({id,desc:name(x)||'Sem descrição',owner,account:source(SEM_FONTE,owner),
          amount,cat:override?.cat||texto(x.categoria)||cat,sub:override?.sub||'',cycle:normal(x.ciclo)==='anual'?'Anual':'Mensal',
          ...(normal(x.ciclo)==='anual'&&dia(x.renova)?{renewalMonth:x.renova.slice(0,7)}:{}),
          origin:'cadastro',...(startMonth?{startMonth}:{})});
      }
    }
    plans.push(...lista(meta.plans));
    const docs=lista(meta.docs);
    for(const x of [...plans,...docs])if(x.account)source(x.account,x.owner||PESSOAL);
    for(const a of accounts.values())if(a.owner)ids.incluir(a.owner,a.owner===PESSOAL?'Pessoal':texto(a.owner).replace(/^[^:]*:/,''));
    for(const row of [...rows,...plans])if(row.owner)ids.incluir(row.owner,texto(row.owner).replace(/^[^:]*:/,''));
    const cats={...(meta.cats || catalogo || {})};
    const existing=meta.cats?[]:lista(estado.config?.catGasto);
    for(const cat of [...existing,...rows.map(r=>r.cat),...plans.map(r=>r.cat)]) {
      if(cat && cat!==PENDENTE && !Object.hasOwn(cats,cat))Object.defineProperty(cats,cat,{value:[],enumerable:true,configurable:true,writable:true});
    }
    return clone({v:1,today:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}),
      accounts:[...accounts.values()],owners:[...ids.owners.values()],rows,arquivados,docs,cats,plans,rules:lista(meta.rules),annual:[],semPeriodo});
  }

  function validarMovimento(r,contas,titulares) {
    if (!dia(r.date)||!Number.isSafeInteger(r.amount)||!naturezas.has(r.kind)||!texto(r.desc)
       || !contas.has(r.account)||!titulares.has(r.owner)) throw Error('Confira data, descrição, responsável, fonte e valor do movimento.');
    if(r.monthOnly!==undefined&&(typeof r.monthOnly!=='boolean'||r.monthOnly&&!r.date.endsWith('-01')))
      throw Error('Informe o mês de referência sem inventar um dia para o lançamento.');
    if(r.cardLast4!==undefined&&(typeof r.cardLast4!=='string'||!/^\d{4}$/.test(r.cardLast4)))throw Error('O final do cartão precisa ter quatro dígitos.');
    if(r.kind==='compra'&&r.amount<0||r.kind==='estorno'&&r.amount>0)throw Error('Sinal incompatível com a natureza do movimento.');
    if(consumo(r)&&!texto(r.cat))throw Error('Informe uma categoria ou deixe o gasto em A classificar.');
    if(r.parts && (!Array.isArray(r.parts)||!r.parts.length||r.parts.some(p=>!texto(p.cat)||!Number.isSafeInteger(p.amount)||Math.sign(p.amount)!==Math.sign(r.amount))
      || r.parts.reduce((a,p)=>a+p.amount,0)!==r.amount))throw Error('A divisão precisa fechar com o valor do lançamento.');
  }

  function gravarGasto(r,anterior,antes,titulares) {
    const g={...anterior,id:anterior?.id||r.id,oque:r.desc,mes:r.date.slice(0,7),
      data:r.monthOnly===true?'':r.date,classe:r.cat,valor:r.amount/100,natureza:r.kind==='estorno'?'Estorno':anterior?.natureza && anterior.natureza!=='Estorno'?anterior.natureza:'Despesa pessoal'};
    if(!anterior)g.situacao='Não informado';
    if(!antes || antes.owner!==r.owner){
      if(r.owner.startsWith('obra:')){
        g.escopoGasto='obra';
        g.projetoObra=r.owner.slice(5);
      }
      g.empresaId=r.owner.startsWith('empresa:')?r.owner.slice(8):'';
      g.empresa=g.empresaId ? titulares.get(r.owner) : '';
      if('empresaNome' in g)g.empresaNome=g.empresa;
    }
    delete g.categoria;
    const extra = {};
    for(const k of ['account','owner','sub','cycle','subscription','parts','ref','doc','key','installment','purchaseDate','purchaseDayMonth','statementMonth',
      'statementType','cardLast4','cardCategory','statementCharge','recorrenteId','recorrenteCompetencia','recorrenteCompetenciasAdicionais']) {
      if(r[k]!==undefined)extra[k]=r[k];
    }
    g.detalheGastos=extra;
    return g;
  }

  function temVinculo(r) {
    return r?.recorrenteId!==undefined || r?.recorrenteCompetencia!==undefined || r?.recorrenteCompetenciasAdicionais!==undefined;
  }

  function validarVinculosRecorrentes(antes,depois,base,modeloVinculos) {
    const planosAntes=new Map(antes.plans.map(p=>[p.id,p]));
    const planosDepois=new Map(depois.plans.map(p=>[p.id,p]));
    const periodos=new Set();
    for(const r of depois.rows){
      if(!temVinculo(r))continue;
      const competencias=modeloVinculos.competenciasDoVinculo(r);
      if(typeof r.recorrenteId!=='string'||!r.recorrenteId||!competencias.length){
        throw Error('Informe o recorrente e a competência da cobrança.');
      }
      for(const mes of competencias){
        const chave=JSON.stringify([r.recorrenteId,mes]);
        if(periodos.has(chave))throw Error('Este recorrente já está vinculado a outro lançamento na competência.');
        periodos.add(chave);
      }
      const original=base.get(r.id);
      // Uma alteração de categoria ou do preço atual do plano preserva um
      // vínculo que já foi conferido e salvo neste mês.
      if(original && ['recorrenteId','recorrenteCompetencia','amount','owner','account','kind','statementMonth'].every(k=>original[k]===r[k]) &&
        igual(original.recorrenteCompetenciasAdicionais,r.recorrenteCompetenciasAdicionais) &&
        texto(original.date).slice(0,7)===texto(r.date).slice(0,7))continue;
      const antigo=planosAntes.get(r.recorrenteId),novo=planosDepois.get(r.recorrenteId);
      // Os dados dos planos vindos dos cadastros só mudam na própria origem.
      const plano=antigo?.origin==='cadastro'?antigo:novo?.origin==='cadastro'?null:novo;
      if(!modeloVinculos.competenciasVinculadas(plano,r).length)throw Error('Confira recorrente, titular, fonte, competência e valor da cobrança.');
    }
  }

  function prepararAlteracao(estado, antes, depois, modeloVinculos) {
    const accounts=validarLista(depois.accounts,'fontes');
    const rowIds=validarLista(depois.rows,'movimentos');
    validarLista(depois.plans,'recorrências');
    validarLista(depois.docs,'documentos');
    const owners=new Map(antes.owners.map(p=>[p.id,p.name]));
    const ownerIds=new Set(owners.keys());
    const registered=new Map(antes.accounts.map(a=>[a.id,a]));
    for(const a of depois.accounts){
      if(!texto(a.name)||!['banco','cartao','desconhecido'].includes(a.type)||!ownerIds.has(a.owner))throw Error('Confira o nome, tipo e responsável da fonte.');
      if(registered.get(a.id)?.origin==='cadastro'&&!igual(registered.get(a.id),a))throw Error('Edite esta fonte no cadastro de bancos.');
    }
    const base=new Map(antes.rows.map(r=>[r.id,r]));
    validarVinculosRecorrentes(antes,depois,base,modeloVinculos);
    if(antes.rows.some(r=>!rowIds.has(r.id)))throw Error('Um lançamento existente foi removido da seleção. Reabra a tela antes de salvar.');
    const anteriores=lista(estado.gastos);
    const gastos=new Map(anteriores.filter(g=>g?.id).map(g=>[texto(g.id),g]));
    const alterados=new Set();
    const meta=estado.gastosPainel||{};
    const movimentos=new Map(lista(meta.movimentos).map(r=>[r.id,r]));
    const ocultos=idsForaDoPainel(estado);
    const excluidos=new Set(antes.arquivados.filter(r=>r.excluido).map(r=>r.id));
    const keys=new Set(antes.arquivados.map(r=>r.key).filter(Boolean));
    for(const r of depois.rows){
      if(ocultos.has(r.id))throw Error('Este lançamento está fora de Gastos pessoais.');
      if(excluidos.has(r.id))throw Error('Este lançamento já foi excluído e está preservado no histórico.');
      if(r.key && keys.has(r.key))throw Error('O documento contém um movimento já importado.');
      if(r.key)keys.add(r.key);
      const original=base.get(r.id);
      if(igual(original,r))continue;
      if(!igual(r.acoes,original?.acoes))throw Error('As ações deste lançamento são definidas na origem.');
      if(r.classificacaoEditavel!==original?.classificacaoEditavel)throw Error('A permissão de classificação é definida na origem.');
      if(original?.classificacaoEditavel){
        const esperado={...original,cat:r.cat,sub:r.sub};
        if(!igual(esperado,r)||typeof r.cat!=='string'||!r.cat.trim()||typeof r.sub!=='string'){
          throw Error('Neste lançamento vinculado, edite somente a categoria e a subcategoria.');
        }
        const gasto=gastos.get(r.id);
        const novo={...gasto};
        if(r.cat!==original.cat)novo.classe=r.cat.trim();
        if(r.sub!==original.sub)novo.detalheGastos={...gasto.detalheGastos,sub:r.sub.trim()};
        gastos.set(r.id,novo);
        alterados.add(r.id);
        continue;
      }
      if(original?.locked)throw Error('Este gasto está vinculado a outro cadastro. Edite-o na origem.');
      if(!original && gastos.has(r.id))throw Error('Este identificador já existe no livro de Gastos.');
      validarMovimento(r,accounts,ownerIds);
      alterados.add(r.id);
      if(consumo(r)){
        const previous=gastos.get(r.id)||movimentos.get(r.id)?.gastoOriginal;
        gastos.set(r.id,gravarGasto(r,previous,original,owners));
        movimentos.delete(r.id);
      }else{
        const previous=gastos.get(r.id)||movimentos.get(r.id)?.gastoOriginal;
        const entry={...r};delete entry.dup;delete entry.similar;delete entry.include;delete entry.acoes;
        if(previous)entry.gastoOriginal=previous;
        movimentos.set(r.id,entry);gastos.delete(r.id);
      }
    }
    const categorias=depois.cats;
    if (!categorias||Array.isArray(categorias)||typeof categorias!=='object'||Object.entries(categorias).some(([k,v])=>!k||!Array.isArray(v)||v.some(s=>typeof s!=='string')))throw Error('Confira o catálogo de categorias.');
    for(const doc of depois.docs){
      if(!accounts.has(doc.account)||!dia(doc.from)||!dia(doc.to)||doc.from>doc.to)throw Error('Confira a cobertura do documento.');
    }
    if(!Array.isArray(depois.rules))throw Error('Regras inválidas.');
    const legacyPlans=new Set(antes.plans.filter(p=>p.origin==='cadastro').map(p=>p.id));
    const planClasses = lista(meta.planClasses).map(clone);
    for(const plan of depois.plans.filter(p=>legacyPlans.has(p.id))){
      const prior=antes.plans.find(p=>p.id===plan.id);
      if(plan.cat===prior.cat&&plan.sub===prior.sub)continue;
      const old=planClasses.findIndex(p=>p.id===plan.id);
      if(old>=0)planClasses.splice(old,1);
      planClasses.push({id:plan.id,cat:plan.cat,sub:plan.sub});
    }
    const novosGastos=[];
    for(const g of anteriores){
      const id=texto(g?.id);
      if(!alterados.has(id)){novosGastos.push(g);continue;}
      if(gastos.has(id))novosGastos.push(gastos.get(id));
      alterados.delete(id);
    }
    for(const id of alterados)if(gastos.has(id))novosGastos.push(gastos.get(id));
    const usadas=new Set([...depois.rows,...depois.docs,...depois.plans].map(item=>item.account));
    const fontesSalvas=depois.accounts.filter(a=>{
      const origem=registered.get(a.id)?.origin;
      return origem!=='cadastro' && origem!=='legado' || a.type!=='desconhecido' && usadas.has(a.id);
    }).map(a=>({id:a.id,name:a.name,type:a.type,owner:a.owner,origin:registered.get(a.id)?.origin||'manual'}));
    return {gastos:novosGastos,gastosPainel:{...meta,v:1,cats:clone(categorias),
      accounts:fontesSalvas,
      docs:clone(depois.docs),rules:clone(depois.rules),plans:clone(depois.plans.filter(p=>!legacyPlans.has(p.id))),
      movimentos:[...movimentos.values()],planClasses}};
  }

  function criar(opcoes) {
    let base=null, version=0, catalogo={}, gravando=false;
    function snapshot() {
      if(!opcoes.autorizado())throw Error('Entre na sua conta da Central para abrir Gastos.');
      const atual=projetar(opcoes.estado(),opcoes,catalogo);
      if(!base||!igual(atual,base)){base=atual;version++;}
      return {version,db:clone(base)};
    }
    async function ler(classes) {
      if(!opcoes.autorizado())throw Error('Entre na sua conta da Central para abrir Gastos.');
      if(classes)catalogo=classes;
      await opcoes.confirmarBase();
      return snapshot();
    }
    async function salvar(revisao,db) {
      if(gravando)throw Error('Aguarde a confirmação da gravação anterior.');
      if(!opcoes.autorizado())throw Error('Entre na sua conta da Central para salvar.');
      gravando=true;
      try {
        const modeloVinculos=lista(db?.rows).some(temVinculo) ? await import('./gastos/modelo.mjs?v=da8d3a1d1e2c') : null;
        await opcoes.confirmarBase();
        if(!base||snapshot().version!==revisao)throw Error('Os gastos mudaram em outro acesso. Reabra a tela e confira os dados.');
        const estado=opcoes.estado();
        const alteracao=prepararAlteracao(estado,base,db,modeloVinculos);
        const anterior={gastos:estado.gastos,gastosPainel:estado.gastosPainel,_mt:estado._mt};
        Object.assign(estado,alteracao);
        try{await opcoes.persistir()}
        catch(e){
          if(e.gravacaoLocalFalhou && estado.gastos===alteracao.gastos){
            for(const [k,v] of Object.entries(anterior)){
              if(v===undefined)delete estado[k];else estado[k]=v;
            }
          }
          throw e;
        }
        return snapshot();
      } finally {gravando=false}
    }
    async function conferirAcao(revisao,id,acao,local) {
      if(!opcoes.autorizado())throw Error('Entre na sua conta da Central para alterar o lançamento.');
      await opcoes.confirmarBase();
      if(!base||snapshot().version!==revisao)throw Error('Os gastos mudaram em outro acesso. Reabra a tela e confira os dados.');
      const linha=base.rows.find(r=>r.id===id);
      if(!linha)throw Error('O lançamento não está mais nesta lista. Atualize os gastos.');
      if(linha.acoes?.[acao]!==local)throw Error(linha.acoes?.motivo||'Esta ação deve ser realizada no cadastro de origem.');
      return linha;
    }
    async function excluir(revisao,id) {
      if(gravando)throw Error('Aguarde a confirmação da gravação anterior.');
      gravando=true;
      try {
        const linha=await conferirAcao(revisao,id,'excluir','painel');
        const estado=opcoes.estado(),meta=estado.gastosPainel||{};
        const gastos=lista(estado.gastos),movimentos=lista(meta.movimentos);
        const originais=gastos.filter(g=>g?.id===id),bancarios=movimentos.filter(r=>r.id===id);
        if(originais.length+bancarios.length!==1)throw Error('O lançamento não possui uma origem única. Reabra o cadastro antes de excluir.');
        const registro=originais[0]||bancarios[0];
        if(originais.length&&temVinculoOrigem(registro,opcoes))throw Error('Exclua este pagamento no cadastro de origem para preservar seus vínculos.');
        const historico={id,em:new Date().toISOString(),tipo:originais.length?'gasto':'movimento',registro:clone(registro),linha:clone(linha)};
        delete historico.linha.acoes;
        const alteracao={gastos:gastos.filter(g=>g?.id!==id),gastosPainel:{...meta,
          movimentos:movimentos.filter(r=>r.id!==id),excluidos:[...lista(meta.excluidos),historico]}};
        const anterior={gastos:estado.gastos,gastosPainel:estado.gastosPainel,_mt:estado._mt};
        Object.assign(estado,alteracao);
        try{await opcoes.persistir()}
        catch(e){
          if(e.gravacaoLocalFalhou&&estado.gastos===alteracao.gastos){
            for(const [k,v] of Object.entries(anterior)){if(v===undefined)delete estado[k];else estado[k]=v;}
          }
          throw e;
        }
        return snapshot();
      } finally {gravando=false}
    }
    async function abrirOrigem(revisao,id,acao='editar') {
      if(gravando)throw Error('Aguarde a confirmação da gravação anterior.');
      if(!['editar','data','excluir'].includes(acao))throw Error('Ação de lançamento inválida.');
      gravando=true;
      try {
        await conferirAcao(revisao,id,acao,'origem');
        if(typeof opcoes.abrirOrigem!=='function')throw Error('Reabra a Central para acessar o cadastro de origem.');
        await opcoes.abrirOrigem(id,acao);
      } finally {gravando=false}
    }
    return {ler,salvar,excluir,abrirOrigem};
  }
  globalThis.GastosConta=Object.freeze({criar,gastosVisiveis,gastosParaConferencia});
})();
