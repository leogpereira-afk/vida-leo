/* Locais são compartilhados entre modalidades. O valor pertence à assinatura em Gastos. */
const EsportesRotina = (() => {
  const dias = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
  const modalidades = { corrida:'Corrida', mtb:'Mountain bike', hyrox:'HYROX', musculacao:'Musculação' };
  const assinaturas = () => E.assinaturas || [];
  const locais = () => E.esportesLocais || [];
  const horarios = () => E.esportesHorarios || [];
  const assinatura = id => assinaturas().find(a => a.id === id);
  const cancelada = a => ['Cancelar','Cancelado'].includes(a.status);

  function vencimentoDoMes(ano, mes, dia) {
    const ultimo = new Date(ano, mes + 1, 0).getDate();
    return dataLocal(new Date(ano, mes, Math.min(ultimo, dia), 12));
  }

  function vencimento(a, referencia) {
    const dia = Number(a?.dia);
    if (!Number.isInteger(dia) || dia < 1 || dia > 31 || cancelada(a) || a.ciclo === 'Anual') return '';
    const base = referencia > (a.esporteVencimentoInicial || '') ? referencia : a.esporteVencimentoInicial;
    const d = new Date(base + 'T12:00:00');
    const atual = vencimentoDoMes(d.getFullYear(), d.getMonth(), dia);
    return atual >= base ? atual : vencimentoDoMes(d.getFullYear(), d.getMonth() + 1, dia);
  }

  function proximos(modalidade, agora = new Date()) {
    return horarios().filter(h => h.modalidade === modalidade).map(h => {
      const data = new Date(agora);
      const [hora, minuto] = h.hora.split(':').map(Number);
      data.setDate(data.getDate() + (h.dia - data.getDay() + 7) % 7);
      data.setHours(hora, minuto, 0, 0);
      if (data.getTime() + 60000 <= agora.getTime()) data.setDate(data.getDate() + 7);
      return { ...h, data, local:locais().find(l => l.id === h.localId) };
    }).filter(h => h.local).sort((a,b) => a.data - b.data);
  }

  function botao(texto, clique, primaria=false) {
    const b = el('<button type="button" class="btn mini"></button>');
    if (!primaria) b.classList.add('ghost');
    b.textContent = texto;
    b.onclick = clique;
    return b;
  }

  function campo(form, nome, titulo, tipo='text', opcoes=null) {
    const label = document.createElement('label');
    const span = document.createElement('span');
    span.textContent = titulo;
    const input = document.createElement(opcoes ? 'select' : 'input');
    if (opcoes) for (const [valor, texto] of opcoes) {
      const option = document.createElement('option');
      option.value = valor;
      option.textContent = texto;
      input.appendChild(option);
    } else input.type = tipo;
    input.name = nome;
    label.append(span, input);
    form.appendChild(label);
    return input;
  }

  function comRegistro(lista, registro) {
    return lista.some(r => r.id === registro.id)
      ? lista.map(r => r.id === registro.id ? registro : r)
      : [...lista,registro];
  }

  function persistir(patch) {
    const estado = E;
    const campos = [...Object.keys(patch),'_mt'];
    const anteriores = campos.map(k => [k,Object.getOwnPropertyDescriptor(estado,k)]);
    try {
      Object.assign(estado,patch);
      salvar();
    } catch (erro) {
      for (const [k,anterior] of anteriores) {
        if (anterior) Object.defineProperty(estado,k,anterior);
        else delete estado[k];
      }
      throw erro;
    }
  }

  function formulario(titulo, subtitulo, montar) {
    abrirModal(titulo, subtitulo, (corpo, fechar) => {
      const form = el('<form class="esr-form"><div class="esr-campos"></div><p role="alert" class="esr-erro" hidden></p><div class="esr-acoes"><button type="button" class="btn ghost">Cancelar</button><button type="submit" class="btn">Salvar</button></div></form>');
      corpo.appendChild(form);
      form.querySelector('button[type=button]').onclick = fechar;
      const lerAlteracoes = montar(form.firstElementChild, form);
      let salvo = false;
      form.onsubmit = e => {
        e.preventDefault();
        if (salvo || !form.reportValidity()) return;
        try { persistir(lerAlteracoes()); salvo = true; fechar(); }
        catch (erro) {
          const aviso = form.querySelector('[role=alert]');
          aviso.hidden = false;
          aviso.textContent = erro.message;
        }
      };
    });
  }

  function editarLocal(modalidade, local) {
    const registro = local || {id:uid(), modalidades:[modalidade]};
    const anterior = assinatura(registro.assinaturaId);
    const assinaturaInicial = JSON.stringify(anterior), localInicial = JSON.stringify(registro);
    formulario(local ? 'Editar local de treino' : 'Novo local de treino',
      'Use o mesmo local e a mesma mensalidade nas modalidades praticadas aqui.', campos => {
        const nome = campo(campos,'nome','Nome do local');
        nome.required = true; nome.value = registro.nome || '';
        const professor = campo(campos,'professor','Professor responsável');
        professor.value = registro.professor || '';
        const contato = campo(campos,'contato','Contato do professor ou do local');
        contato.value = registro.contato || '';
        const grupo = el('<fieldset class="esr-modalidades"><legend>Modalidades neste local</legend></fieldset>');
        const checks = Object.entries(modalidades).map(([id, titulo]) => {
          const label = el('<label><input type="checkbox"><span></span></label>');
          label.querySelector('span').textContent = titulo;
          const input = label.firstElementChild;
          input.value = id;
          input.checked = (registro.modalidades || []).includes(id);
          if (horarios().some(h => h.localId === registro.id && h.modalidade === id)) input.disabled = true;
          grupo.appendChild(label);
          return input;
        });
        campos.appendChild(grupo);
        const ocupadas = new Set(locais().filter(l => l.id !== registro.id).map(l => l.assinaturaId));
        const disponiveis = assinaturas().filter(a => a.id && !ocupadas.has(a.id) && a.ciclo !== 'Anual' && !cancelada(a));
        const opcoes = [
          ...(anterior ? [[anterior.id, anterior.nome || 'Mensalidade vinculada']] : []),
          ['', anterior ? 'Desvincular e manter a assinatura em Gastos' : 'Sem mensalidade'],
          ...(!anterior ? [['nova','Cadastrar mensalidade em Gastos']] : []),
          ...disponiveis.filter(a => a !== anterior).map(a => [a.id, 'Usar assinatura existente: ' + a.nome])
        ];
        const vinculo = campo(campos,'assinatura','Mensalidade em Gastos','text',opcoes);
        const valor = campo(campos,'valor','Valor da mensalidade (R$)');
        valor.inputMode = 'decimal';
        const data = campo(campos,'vencimento','Data de vencimento','date');
        let assinaturaSelecionada;
        function selecionar() {
          const a = assinatura(vinculo.value);
          assinaturaSelecionada = JSON.stringify(a);
          const ativo = !!vinculo.value;
          for (const input of [valor,data]) {
            input.parentElement.hidden = !ativo;
            input.disabled = !ativo || !!(a && (cancelada(a) || a.ciclo === 'Anual'));
            input.required = ativo && !input.disabled;
          }
          valor.value = a ? String(a.valor ?? '').replace('.',',') : '';
          data.value = a ? (vencimento(a,hoje()) || '') : '';
        }
        vinculo.onchange = selecionar;
        selecionar();
        return () => {
          if (!nome.value.trim()) throw Error('Informe o nome do local.');
          const lista = checks.filter(c => c.checked).map(c => c.value);
          if (!lista.length) throw Error('Selecione pelo menos uma modalidade.');
          if (local && JSON.stringify(locais().find(l => l.id === local.id)) !== localInicial)
            throw Error('Este local mudou. Reabra a ficha para conferir.');
          if (anterior && JSON.stringify(assinatura(anterior.id)) !== assinaturaInicial)
            throw Error('A mensalidade mudou em Gastos. Reabra a ficha para conferir.');
          if (locais().some(l => l.id !== registro.id && l.nome.trim().toLocaleLowerCase('pt-BR') === nome.value.trim().toLocaleLowerCase('pt-BR')))
            throw Error('Este local já está cadastrado. Use “Vincular local existente”.');
          let assId = vinculo.value;
          let a = assId && assinatura(assId);
          if (assId && assId !== 'nova' && (!a || locais().some(l => l.id !== registro.id && l.assinaturaId === assId)))
            throw Error('Confira a assinatura disponível em Gastos.');
          if (a && JSON.stringify(a) !== assinaturaSelecionada)
            throw Error('A assinatura selecionada mudou. Reabra a ficha para conferir.');
          const patch = {};
          if (assId && !valor.disabled) {
            const quantia = financeiroNumero(valor.value);
            if (!(quantia > 0) || !Number.isSafeInteger(Math.round(quantia * 100))) throw Error('Informe uma mensalidade maior que zero.');
            if (!dataISOValida(data.value)) throw Error('Confira a data de vencimento.');
            // Um mês curto pode exibir 28/02 para uma assinatura do dia 31.
            // Editar apenas o professor ou o valor não muda o dia contratual.
            const alterouData = !a || !a.esporteVencimentoInicial || data.value !== vencimento(a, hoje());
            const dia = !a || data.value !== vencimento(a, hoje()) ? Number(data.value.slice(-2)) : a.dia;
            const camposAssinatura = {valor:quantia, dia,
              esporteVencimentoInicial:alterouData ? data.value : a.esporteVencimentoInicial};
            if (!a) {
              assId = uid();
              camposAssinatura.esporteInicioCobranca = data.value.slice(0,7);
              a = {id:assId, nome:'Academia · '+nome.value.trim(), ciclo:'Mensal', status:'Ativa', pago:'', obs:'', esporteLocalId:registro.id};
            }
            if (a.esporteInicioCobranca && a.esporteInicioCobranca > hoje().slice(0,7) && alterouData)
              camposAssinatura.esporteInicioCobranca = data.value.slice(0,7);
            if (a.esporteLocalId === registro.id) camposAssinatura.nome = 'Academia · '+nome.value.trim();
            patch.assinaturas = comRegistro(assinaturas(),{...a,...camposAssinatura});
          }
          patch.esportesLocais = comRegistro(locais(),{...registro,nome:nome.value.trim(), professor:professor.value.trim(),
            contato:contato.value.trim(),modalidades:lista,assinaturaId:assId || ''});
          return patch;
        };
      });
  }

  function vincularLocal(modalidade) {
    formulario('Vincular local existente','A mensalidade fica compartilhada pelas modalidades.',campos => {
      const opcoes = locais().filter(l => !l.modalidades.includes(modalidade)).map(l => [l.id,l.nome]);
      const select = campo(campos,'local','Local','text',opcoes);
      return () => {
        const local = locais().find(l => l.id === select.value);
        if (!local) throw Error('Confira o local selecionado.');
        return {esportesLocais:comRegistro(locais(),{...local,modalidades:[...new Set([...local.modalidades,modalidade])]})};
      };
    });
  }

  function editarHorario(modalidade, horario) {
    const base = JSON.stringify(horario);
    formulario(horario ? 'Editar horário' : 'Novo horário semanal','Escolha onde e quando você treina.',campos => {
      const opcoes = locais().filter(l => l.modalidades.includes(modalidade)).map(l => [l.id,l.nome]);
      const local = campo(campos,'local','Local de treino','text',opcoes);
      const dia = campo(campos,'dia','Dia da semana','text',[1,2,3,4,5,6,0].map(n => [n,dias[n]]));
      const hora = campo(campos,'hora','Horário','time');
      hora.required = true;
      if (horario) { local.value=horario.localId; dia.value=horario.dia; hora.value=horario.hora; }
      return () => {
        if (horario && JSON.stringify(horarios().find(h => h.id === horario.id)) !== base)
          throw Error('O horário mudou. Reabra a ficha.');
        if (!locais().some(l => l.id === local.value && l.modalidades.includes(modalidade))) throw Error('Confira o local de treino.');
        if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hora.value)) throw Error('Confira o horário.');
        const diaSemana = Number(dia.value);
        if (!Number.isInteger(diaSemana) || diaSemana < 0 || diaSemana > 6) throw Error('Confira o dia da semana.');
        if (horarios().some(h => h.id !== horario?.id && h.modalidade === modalidade && h.dia === diaSemana && h.hora === hora.value))
          throw Error('Esta modalidade já tem treino nesse dia e horário.');
        const camposHorario = {modalidade,localId:local.value,dia:diaSemana,hora:hora.value};
        return {esportesHorarios:comRegistro(horarios(),{id:horario?.id || uid(),...camposHorario})};
      };
    });
  }

  function render(host, modalidade) {
    const secao = el('<section class="esr"><header><h3>Minha rotina</h3><div class="esr-acoes"></div></header></section>');
    const controles = secao.querySelector('.esr-acoes');
    const meus = locais().filter(l => l.modalidades.includes(modalidade));
    controles.appendChild(botao('Novo local',() => editarLocal(modalidade),!meus.length));
    if (locais().length > meus.length) controles.appendChild(botao('Vincular local existente',() => vincularLocal(modalidade)));
    if (meus.length) controles.appendChild(botao('Novo horário',() => editarHorario(modalidade),true));
    const agenda = proximos(modalidade);
    if (agenda.length) {
      const p = agenda[0];
      const proximo = el('<p class="esr-proximo"><strong>Próximo treino</strong> <span></span></p>');
      proximo.lastElementChild.textContent = fmtDataAno(dataLocal(p.data)) + ' às ' + p.hora + ' · ' + p.local.nome;
      secao.appendChild(proximo);
    }
    if (!meus.length) secao.appendChild(el('<p class="esr-vazio">Cadastre um local para organizar seus treinos.</p>'));
    for (const l of meus) {
      const a = assinatura(l.assinaturaId);
      const card = el('<article class="esr-local"><header><h4></h4></header><div class="esr-dados"></div></article>');
      card.querySelector('h4').textContent = l.nome;
      card.querySelector('header').appendChild(botao('Editar local',() => editarLocal(modalidade,l)));
      const dados = card.lastElementChild;
      function linha(t,v) {
        const p = el('<p><strong></strong> <span></span></p>');
        p.firstElementChild.textContent = t;
        p.lastElementChild.textContent = v;
        dados.appendChild(p);
      }
      if (l.professor) linha('Professor',l.professor);
      if (l.contato) linha('Contato',l.contato);
      if (a) {
        const data = vencimento(a,hoje());
        const detalhes = [brl2(a.valor) + (a.ciclo === 'Anual' ? '/ano' : '/mês')];
        if (cancelada(a)) detalhes.push('cancelada em Gastos');
        else if (data) detalhes.push('vence em ' + fmtDataAno(data));
        linha('Mensalidade',detalhes.join(' · '));
        dados.appendChild(botao('Ver em Gastos',() => {abreBloco('gt-assin');irTela('gastos')}));
      } else if (l.assinaturaId) linha('Mensalidade','Assinatura removida em Gastos. Edite o local para revisar o vínculo.');
      const hLista = horarios().filter(h => h.modalidade === modalidade && h.localId === l.id)
        .sort((x,y) => ((x.dia+6)%7)-((y.dia+6)%7) || x.hora.localeCompare(y.hora));
      if (!hLista.length) linha('Rotina','Sem horário cadastrado.');
      for (const h of hLista) {
        const linhaHorario = el('<div class="esr-horario"><span></span></div>');
        linhaHorario.firstElementChild.textContent = dias[h.dia] + ' às ' + h.hora;
        linhaHorario.append(botao('Editar horário',() => editarHorario(modalidade,h)),botao('Remover horário',() => {
          if (!confirm('Remover este horário semanal?')) return;
          if (horarios().find(item => item.id === h.id) !== h) { tela(); return; }
          try {
            persistir({esportesHorarios:horarios().filter(item => item.id !== h.id)});
            tela();
          } catch (erro) {
            let aviso = linhaHorario.querySelector('[role=alert]');
            if (!aviso) { aviso=el('<span class="esr-erro" role="alert"></span>');linhaHorario.appendChild(aviso); }
            aviso.textContent = 'Não foi possível remover o horário: '+erro.message;
          }
        }));
        card.appendChild(linhaHorario);
      }
      secao.appendChild(card);
    }
    host.appendChild(secao);
  }

  function anotarVencimentosGastos(painel) {
    const ids = new Set(locais().map(l => l.assinaturaId).filter(Boolean));
    if (!ids.size) return;
    for (const input of painel.querySelectorAll('[data-bid="gt-assin"] [data-k="dia"]')) {
      // A tabela de Assinaturas indexa seus controles na própria lista de Gastos.
      const a = assinaturas()[Number(input.dataset.i)];
      if (!a || !ids.has(a.id)) continue;
      const data = vencimento(a,hoje());
      if (data) {
        const nota = document.createElement('small');
        nota.className = 'esr-vencimento';
        nota.textContent = fmtDataAno(data);
        nota.title = 'Próximo vencimento da mensalidade de esporte';
        input.parentElement.appendChild(nota);
      }
    }
  }

  return {render, proximos, vencimento, anotarVencimentosGastos};
})();
