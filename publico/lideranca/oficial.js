// Use inside the private panel. The only external action is a link opened by the user.
export const officialViradaUrl = 'https://leogpereira-afk.github.io/painel-impresilk/virada';

function node(tag, className = '', label = '') {
  const el = document.createElement(tag);
  el.className = className;
  if (label) el.textContent = label;
  return el;
}

function localToday() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
}

export function mountOfficialReadings(root, store, {onSave,showLink = true} = {}) {
  const panel = node('details','vd-block');
  const summary = node('summary','','Conferir saldo do PDG');
  panel.append(summary);
  const description = node('p','vd-meta','Consulte o placar oficial e registre aqui a leitura de cada participante. A conferência fica neste navegador.');
  panel.append(description);
  if (showLink) {
    const link = node('a','vd-btn vd-light','Consultar o PDG oficial');
    link.href = officialViradaUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    panel.append(link);
  }
  const form = node('form','vd-form');
  const fields = node('div','vd-fields');
  const participant = node('select');
  const balance = node('input');
  balance.type = 'number'; balance.min = '0'; balance.step = '1';
  const asOf = node('input');
  asOf.type = 'date'; asOf.max = asOf.value = localToday();
  for (const [label, control] of [['Participante',participant],['XP no placar',balance],['Data da consulta',asOf]]) {
    control.required = true;
    control.setAttribute('aria-label',label);
    const field = node('label','vd-field',label); field.append(control); fields.append(field);
  }
  const submit = node('button','vd-btn vd-primary','Guardar conferência');
  submit.type = 'submit';
  const current = node('p','vd-meta');
  const feedback = node('p','vd-message');
  feedback.setAttribute('role','status');
  feedback.setAttribute('aria-live','polite');
  form.append(fields,current,submit,feedback);
  panel.append(form); root.replaceChildren(panel);

  let people = new Map();
  function showSelection() {
    const person = people.get(participant.value);
    balance.value = '';
    current.textContent = person?.officialPoints == null ? '' :
      'A conferência anterior registrou ' + person.officialPoints + ' XP em ' + person.officialAsOf.split('-').reverse().join('/') + '.';
    submit.disabled = !person;
  }
  async function refresh() {
    const selected = participant.value;
    const snap = await store.snapshot();
    people = new Map(snap.people.filter(p=>p.pertenceVirada!==false).map(p=>[p.id,p]));
    participant.replaceChildren(new Option('Selecione uma pessoa',''));
    for (const p of [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))) {
      participant.add(new Option(p.name,p.id));
    }
    participant.value = people.has(selected) ? selected : '';
    showSelection();
  }
  const fail = err => { feedback.textContent = err.message || 'Não foi possível registrar a conferência.'; };
  panel.addEventListener('toggle', () => { if (panel.open) refresh().catch(fail); });
  participant.addEventListener('change',showSelection);
  form.addEventListener('submit',async event => {
    event.preventDefault();
    const person = people.get(participant.value);
    if (!person || !form.reportValidity()) return;
    submit.disabled = true;
    try {
      const result = await store.recordOfficialSnapshot({asOf:asOf.value,source:'Placar oficial do PDG',
        scores:[{personId:person.id,points:balance.valueAsNumber,revision:person.revision}]});
      feedback.textContent = result.updated ? 'Conferência salva neste navegador.' : 'Essa conferência já estava registrada.';
      await refresh();
      if (onSave) await onSave();
    } catch (error) {
      fail(error);
      await refresh().catch(fail);
    }
  });
  return panel;
}

export function mountOfficialSnapshot(container, {store, refresh, notify} = {}) {
  return mountOfficialReadings(container, store, {onSave:async () => {
    if (refresh) await refresh();
    if (notify) notify('Conferência do PDG guardada neste navegador.');
  }});
}
