import { idbRequest } from './replica-local.js?v=b96d4d11a1e3';

export const DEFAULT_RULES = [
  {
    id:'prazo', title:'Combino o prazo com quem vai executar',
    description:'Antes de prometer uma data ao cliente, confiro a medida, o material e a disponibilidade da equipe. Registro na ordem de serviço a entrega, o responsável e o prazo.'
  },
  {
    id:'imprevisto', title:'Aviso assim que o prazo corre risco',
    description:'Procuro quem depende da entrega, explico o impacto e combino a hora do próximo retorno. Se a data mudar, atualizo a ordem de serviço e aviso o comercial para alinhar com o cliente.'
  },
  {
    id:'autonomia', title:'Delego com autonomia',
    description:'Mostro como vamos conferir se a entrega ficou boa. Combinamos o que a pessoa pode decidir sozinha, quando pedir ajuda e quando vamos rever o andamento.'
  },
  {
    id:'feedback', title:'Escuto antes de corrigir',
    description:'Quando alguém traz um problema, agradeço o aviso e ouço o que aconteceu. Dou feedback em particular, descrevo o fato e combinamos um ajuste. Reconheço quem ajuda a equipe a acertar.'
  },
  {
    id:'entrega', title:'Confiro a entrega e fecho o combinado',
    description:'Verifico o resultado com a equipe, registro o que foi concluído e aviso quem assume a próxima etapa. Se houve retrabalho, combinamos o que mudar no próximo pedido.'
  }
];

const rulePrefix = 'manifesto:regra:';
const assessmentPrefix = 'manifesto:avaliacao:';
const defaults = new Map(DEFAULT_RULES.map(rule => [rule.id, {...rule, revision:0}]));

function publicRule(row) {
  return {id:row.ruleId, title:row.title, description:row.description, revision:row.revision};
}

export function manifestoSnapshot(settings) {
  const rules = new Map(defaults);
  const custom = [];
  const manifestoAssessments = [];
  for (const row of settings) {
    if (row.id.startsWith(rulePrefix)) {
      if (row.archived) rules.delete(row.ruleId);
      else if (defaults.has(row.ruleId)) rules.set(row.ruleId, publicRule(row));
      else custom.push(row);
    } else if (row.id.startsWith(assessmentPrefix)) {
      const {personId,ruleId,status,note,revision,ruleRevision} = row;
      manifestoAssessments.push({personId,ruleId,status,note,revision,ruleRevision});
    }
  }
  custom.sort((a,b) => a.createdAt.localeCompare(b.createdAt) || a.ruleId.localeCompare(b.ruleId));
  return {manifestoRules:[...rules.values()].map(rule => ({...rule})).concat(custom.map(publicRule)), manifestoAssessments};
}

export function resumoCombinados(rules = [], assessments = [], personId) {
  const byRule = new Map();
  for (const assessment of assessments) {
    if (assessment.personId === personId) byRule.set(assessment.ruleId, assessment);
  }
  const counts = {meets:0, improve:0, pending:0};
  const items = rules.map(rule => {
    const assessment = byRule.get(rule.id);
    const status = Object.hasOwn(counts, assessment?.status) ? assessment.status : 'pending';
    counts[status]++;
    return {rule, assessment, status, needsReview: Boolean(assessment && assessment.ruleRevision < rule.revision)};
  });
  return {items, counts};
}

function field(value, label, maxLength, optional = false) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text && !optional) throw new Error('Preencha ' + label + '.');
  if (text.length > maxLength) throw new Error('Use até ' + maxLength + ' caracteres para ' + label + '.');
  return text;
}

function checkRevision(expected, actual) {
  if ((expected ?? 0) !== actual) throw new Error('Este registro foi atualizado. Reabra para conferir antes de salvar.');
}

async function currentRule(settings, ruleId) {
  const stored = await idbRequest(settings.get(rulePrefix + ruleId));
  if (stored && !stored.archived) return stored;
  if (!stored && defaults.has(ruleId)) {
    return {...defaults.get(ruleId), id:rulePrefix + ruleId, ruleId};
  }
  throw new Error('Este combinado já não está ativo. Reabra a lista.');
}

export function manifestoActions({transaction, write, cycleMember}) {
  function saveManifestoRule({id, title, description, revision}) {
    return transaction(['settings'], 'readwrite', async tx => {
      const settings = tx.objectStore('settings');
      const ruleId = id || crypto.randomUUID();
      const row = id ? await currentRule(settings, id) : {
        id:rulePrefix + ruleId, ruleId, revision:0, createdAt:new Date().toISOString()
      };
      checkRevision(revision, row.revision);
      const nextTitle = field(title, 'o título', 120);
      const nextDescription = field(description, 'a descrição', 1500);
      if (row.title === nextTitle && row.description === nextDescription) return publicRule(row);
      const saved = {...row, title:nextTitle, description:nextDescription, revision:row.revision + 1};
      await write(settings.put(saved));
      return publicRule(saved);
    });
  }

  function archiveManifestoRule({id, revision}) {
    return transaction(['settings'], 'readwrite', async tx => {
      const settings = tx.objectStore('settings');
      const row = await currentRule(settings, id);
      checkRevision(revision, row.revision);
      await write(settings.put({...row, archived:true, revision:row.revision + 1}));
    });
  }

  function saveManifestoAssessment({personId, ruleId, ruleRevision, status, note, revision}) {
    return transaction(['people','settings'], 'readwrite', async tx => {
      await cycleMember(tx, personId, 'Participante não encontrado.');
      const settings = tx.objectStore('settings');
      const rule = await currentRule(settings, ruleId);
      if (ruleRevision != null && ruleRevision !== rule.revision) {
        throw new Error('O texto do combinado mudou. Reabra a ficha para avaliar a versão atual.');
      }
      if (!['pending','meets','improve'].includes(status)) throw new Error('Escolha uma situação para este combinado.');
      const id = assessmentPrefix + JSON.stringify([personId, ruleId]);
      const previous = await idbRequest(settings.get(id));
      checkRevision(revision, previous?.revision ?? 0);
      const cleaned = field(note, 'a observação', 1500, true);
      if (previous?.status === status && previous.note === cleaned && previous.ruleRevision === rule.revision) return previous;
      const saved = {id, personId, ruleId, ruleRevision:rule.revision, status, note:cleaned, revision:(previous?.revision ?? 0) + 1};
      await write(settings.put(saved));
      return saved;
    });
  }
  return {saveManifestoRule, archiveManifestoRule, saveManifestoAssessment};
}
