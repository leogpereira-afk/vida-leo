/* O calendário combina treinos realizados, planos com data e os horários da rotina. */
const EsportesCalendario = (() => {
  const modalidades = {corrida:'Corrida', mtb:'Mountain Bike', hyrox:'HYROX', musculacao:'Musculação'};
  const nomesRealizados = {...modalidades, outros:'Outras atividades'};
  const nomesDias = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
  const dataValida = valor => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)
    && Number.isFinite(+new Date(valor+'T12:00:00')) && dataLocal(new Date(valor+'T12:00:00')) === valor;
  const planos = () => E.esportes?.planejados || [];

  function validarBackup(lista) {
    if (!Array.isArray(lista)) throw Error('Lista inválida de treinos planejados.');
    const ids = new Set();
    for (const p of lista) {
      if (!p || typeof p.id !== 'string' || !p.id || ids.has(p.id) || !Object.hasOwn(modalidades,p.modalidade)
        || !dataValida(p.data) || typeof p.nome !== 'string' || !p.nome.trim()
        || typeof p.local !== 'string' || (p.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.hora))) {
        throw Error('Confira a data e os campos do treino planejado.');
      }
      ids.add(p.id);
    }
  }

  function persistir(lista) {
    validarBackup(lista);
    const anterior = E.esportes, versao = E._mt;
    E.esportes = {...anterior, planejados:lista};
    try { salvar(); } catch (erro) { E.esportes=anterior; E._mt=versao; throw erro; }
  }

  function editarPlano(dia, esporte, anterior, aposSalvar) {
    abrirModal(anterior ? 'Editar treino planejado' : 'Planejar treino', '', (corpo,fechar) => {
      const form = el('<form class="ecl-form"><label>Modalidade<select name="modalidade"></select></label><label>Nome do treino<input name="nome" required maxlength="100" placeholder="Ex.: Longão de domingo"></label><label>Data<input name="data" type="date" required></label><label>Horário (opcional)<input name="hora" type="time"></label><label>Local (opcional)<input name="local" maxlength="120"></label><p role="alert"></p><div class="ecl-acoes"><button type="submit" class="btn">Salvar planejamento</button><button type="button" class="btn ghost">Cancelar</button></div></form>');
      const campo = nome => form.querySelector('[name="'+nome+'"]');
      for (const [id,nome] of Object.entries(modalidades)) {
        const o=document.createElement('option'); o.value=id; o.textContent=nome;
        o.selected=id===(anterior?.modalidade || (Object.hasOwn(modalidades,esporte) ? esporte : 'corrida')); campo('modalidade').append(o);
      }
      campo('nome').value=anterior?.nome || '';
      campo('data').value=anterior?.data || dia;
      campo('hora').value=anterior?.hora || '';
      campo('local').value=anterior?.local || '';
      form.querySelector('[type=button]').onclick=fechar;
      form.onsubmit = ev => {
        ev.preventDefault();
        try {
          if (anterior && JSON.stringify(planos().find(p=>p.id===anterior.id))!==JSON.stringify(anterior))
            throw Error('Este planejamento mudou. Reabra a ficha para conferir.');
          const p={id:anterior?.id || uid(), modalidade:campo('modalidade').value,
            nome:campo('nome').value.trim(), data:campo('data').value,
            hora:campo('hora').value || '', local:campo('local').value.trim()};
          persistir([...planos().filter(item=>item.id!==p.id),p]);
          fechar(); aposSalvar(p.data);
        } catch (erro) { form.querySelector('[role=alert]').textContent=erro.message; }
      };
      corpo.append(form);
    },null,{recarregar:false});
  }

  function datas(recorte) {
    const dias=[];
    const d=new Date(recorte.inicio+'T12:00:00');
    while (dataLocal(d)<=recorte.fim) { dias.push(dataLocal(d)); d.setDate(d.getDate()+1); }
    return dias;
  }

  function porData(recorte, esporte, realizados) {
    const mapa=new Map(datas(recorte).map(data=>[data,{realizados:[],planejados:[]}]));
    const feitos=new Set((E.esportes?.atividadesManuais || []).map(a=>a?.planejadoId).filter(Boolean));
    for(const a of realizados) mapa.get(a.data)?.realizados.push(a);
    for(const p of planos()) {
      if(!feitos.has(p.id) && (!esporte || p.modalidade===esporte)) mapa.get(p.data)?.planejados.push(p);
    }
    // Os horários recorrentes descrevem a rotina atual. Apenas planos datados têm histórico prévio.
    const locais=new Map((E.esportesLocais || []).map(l=>[l.id,l.nome]));
    const semanais=(E.esportesHorarios || []).filter(h=>(!esporte || h.modalidade===esporte) && locais.has(h.localId));
    const atual=hoje();
    for(const [data,grupo] of mapa) {
      if(data<atual) continue;
      const diaSemana=new Date(data+'T12:00:00').getDay();
      for(const h of semanais) {
        const chave='rotina/'+h.id+'/'+data;
        if(h.dia===diaSemana && !feitos.has(chave)) grupo.planejados.push({id:chave, recorrente:true, data, hora:h.hora,
          nome:modalidades[h.modalidade], modalidade:h.modalidade, local:locais.get(h.localId)});
      }
      grupo.planejados.sort((a,b)=>(a.hora||'').localeCompare(b.hora||''));
    }
    return mapa;
  }

  function tag(tipo,texto,classe) {
    const n=document.createElement(tipo); n.textContent=texto; if(classe)n.className=classe; return n;
  }
  function botao(texto,acao,classe) {
    const b=tag('button',texto,classe); b.type='button'; b.onclick=acao; return b;
  }
  function plural(n,unico,muitos) {return n+' '+(n===1?unico:muitos);}
  function modalidadeDoTreino(a) {
    return Object.hasOwn(modalidades,a.modalidade) ? a.modalidade : 'outros';
  }
  function modalidadesRealizadas(itens) {
    const praticadas = new Set(itens.map(modalidadeDoTreino));
    return Object.keys(nomesRealizados).filter(id => praticadas.has(id));
  }
  function iconeModalidade(id) {
    const icone = esportesIcone(id === 'outros' ? 'atividades' : id);
    icone.dataset.modalidade = id;
    icone.title = nomesRealizados[id];
    return icone;
  }
  function botaoTreinos(id, realizados, abrirTreinos, comNome = false) {
    const treinos = realizados.filter(a => modalidadeDoTreino(a) === id);
    const nome = nomesRealizados[id];
    const b = botao(comNome ? nome : '', () => abrirTreinos(treinos,b),
      comNome ? 'ecl-modalidade-legenda' : 'ecl-abrir-treino');
    const rotulo = (treinos.length === 1 ? 'Ver treino de ' : 'Ver '+treinos.length+' treinos de ')
      + nome+' em '+fmtDataAno(treinos[0].data);
    b.setAttribute('aria-label',rotulo);
    b.setAttribute('aria-haspopup','dialog');
    b.title = rotulo;
    b.prepend(iconeModalidade(id));
    return b;
  }
  function legendaEsportes(ids, realizados, abrirTreinos) {
    const grupo = tag('div','','ecl-legenda-esportes');
    grupo.setAttribute('role','group');
    grupo.setAttribute('aria-label','Modalidades realizadas');
    if (realizados) grupo.append(tag('span','Realizados','ecl-real'));
    for (const id of ids) {
      if (realizados) {
        grupo.append(botaoTreinos(id,realizados,abrirTreinos,true));
        continue;
      }
      const item = tag('span',nomesRealizados[id],'ecl-modalidade-legenda');
      item.prepend(iconeModalidade(id));
      grupo.append(item);
    }
    return grupo;
  }
  function descricao(r,p,esportes = []) {
    const nomes = esportes.map(id => nomesRealizados[id]).join(', ');
    const feitos = r && (plural(r,'realizado','realizados') + (nomes ? ' ('+nomes+')' : ''));
    return [feitos,p && plural(p,'planejado','planejados')].filter(Boolean).join(' · ');
  }
  function contagens(b,r,p) {
    const marcas=tag('span','','ecl-marcas');
    if(r)marcas.append(tag('span',String(r),'ecl-real'));
    if(p)marcas.append(tag('span',String(p),'ecl-plano'));
    marcas.setAttribute('aria-hidden','true');
    b.append(marcas);
  }

  function render({dia,unidade,recorte,esporte,itens,selecionarDia,abrirRegistro,abrirTreinos}) {
    const sec=tag('section','','ecl-cal'); sec.setAttribute('aria-label','Calendário de treinos');
    const cab=tag('div','','ecl-cab'); cab.append(tag('h4','Calendário de treinos'));
    cab.append(botao('Planejar treino',()=>editarPlano(dia,esporte,null,selecionarDia),'ecl-planejar'));
    sec.append(cab);
    const mapa=porData(recorte,esporte,itens);
    if(unidade==='dia') {
      const grupo=mapa.get(dia);
      const praticadas=modalidadesRealizadas(grupo.realizados);
      if(praticadas.length) sec.append(legendaEsportes(praticadas,grupo.realizados,abrirTreinos));
      for(const p of grupo.planejados) {
        const linha=tag('div','','ecl-ficha');
        const info=tag('div','');
        info.append(tag('small',p.recorrente?'Planejado · Minha rotina':'Planejado'),tag('strong',p.nome));
        info.append(tag('span',[modalidades[p.modalidade],p.hora,p.local].filter(Boolean).join(' · '))); linha.append(info);
        if(dia<=hoje()) linha.append(botao('Registrar como realizado',()=>abrirRegistro({data:dia,modalidade:p.modalidade,
          nome:p.nome,local:p.local,planejadoId:p.id})));
        if(!p.recorrente)linha.append(botao('Editar planejamento',()=>editarPlano(dia,esporte,p,selecionarDia)));
        sec.append(linha);
      }
      if(!grupo.planejados.length)sec.append(tag('p','Sem treino planejado para este dia.','ecl-vazio'));
      return sec;
    }
    const grade=tag('div','','ecl-grade');
    if(unidade==='ano') {
      grade.classList.add('ecl-meses');
      const quantidades = Array.from({length:12},()=>({r:0,p:0}));
      for(const [data,grupo] of mapa) {
        const mes=quantidades[+data.slice(5,7)-1]; mes.r+=grupo.realizados.length; mes.p+=grupo.planejados.length;
      }
      for(const [i,q] of quantidades.entries()) {
        const data=dia.slice(0,4)+'-'+String(i+1).padStart(2,'0')+'-01';
        const nome=new Date(data+'T12:00:00').toLocaleDateString('pt-BR',{month:'short'}).replace('.','');
        const b=botao(nome,()=>selecionarDia(data,'mes'));
        b.setAttribute('aria-label',[nome,data.slice(0,4),descricao(q.r,q.p)].filter(Boolean).join(' · '));
        contagens(b,q.r,q.p); grade.append(b);
      }
    } else {
      for(const nome of nomesDias)grade.append(tag('span',nome,'ecl-dia-semana'));
      const espaco=(new Date(recorte.inicio+'T12:00:00').getDay()+6)%7;
      for(let i=0;i<espaco;i++)grade.append(tag('span',''));
      const atual=hoje();
      for(const [data,grupo] of mapa) {
        const celula=tag('div','','ecl-celula');
        const b=botao(String(Number(data.slice(8))),()=>selecionarDia(data),'ecl-data');
        const r=grupo.realizados.length, p=grupo.planejados.length;
        const praticadas=modalidadesRealizadas(grupo.realizados);
        b.dataset.data=data; b.setAttribute('aria-label',[fmtDataAno(data),descricao(r,p,praticadas)].filter(Boolean).join(' · '));
        if(data===atual)b.setAttribute('aria-current','date');
        contagens(b,r,p);
        celula.append(b);
        if(praticadas.length) {
          const icones=tag('span','','ecl-esportes');
          for(const id of praticadas) icones.append(botaoTreinos(id,grupo.realizados,abrirTreinos));
          celula.append(icones);
        }
        grade.append(celula);
      }
    }
    const legenda=tag('div','','ecl-legenda');
    legenda.append(tag('span','Realizados','ecl-real'),tag('span','Planejados','ecl-plano'));
    sec.append(grade,legenda);
    if(unidade!=='ano') {
      const praticadas=modalidadesRealizadas(itens);
      if(praticadas.length) sec.append(legendaEsportes(praticadas));
    }
    return sec;
  }
  return {render, validarBackup, porData, editarPlano};
})();
