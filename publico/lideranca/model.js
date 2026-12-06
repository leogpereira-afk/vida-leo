import { createLocalReplica, idbRequest as request } from './replica-local.js?v=b96d4d11a1e3';
import { manifestoActions, manifestoSnapshot } from './combinados.js?v=1f8592927d41';

// Each account has its own IndexedDB cache.
const entityTypes = { people: 'person', meetings: 'meeting', tasks: 'task', stages: 'stage' };
const collectionNames = [...Object.keys(entityTypes), 'entries', 'activity', 'imports', 'commands', 'settings'];
const meetingStates = ['Planejada', 'Realizada', 'Cancelada'];
const taskStates = ['A fazer', 'Em andamento', 'Concluída', 'Cancelada'];
const clean = value => String(value ?? '').trim();

function required(value, message) {
  const result = clean(value);
  if (!result) throw new Error(message);
  return result;
}

function civilDate(value) {
  const date = clean(value);
  if (!date) return '';
  const parsed = new Date(date + 'T12:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date) throw new Error('Informe uma data válida.');
  return date;
}

function today() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
}

function statusOf(value, options) {
  const status = clean(value) || options[0];
  if (!options.includes(status)) throw new Error('Status inválido.');
  return status;
}

// Every person saved before the directory was introduced belonged to the A Virada cycle.
export function resolveViradaMembership(current, requested) {
  if (requested === undefined) return current?.pertenceVirada !== false;
  if (typeof requested !== 'boolean') throw new Error('Opção de participação no ciclo inválida.');
  if (!requested && current && current.pertenceVirada !== false) {
    throw new Error('Esta pessoa já participa de A Virada.');
  }
  return requested;
}

const skillLevels = ['', 'Com apoio', 'Com autonomia', 'Orienta outras pessoas'];
const developmentStatuses = ['Combinada', 'Em andamento', 'Concluída'];

function profileObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Confira os dados da ficha de desenvolvimento.');
  }
  return value;
}

function profileList(rows, normalize) {
  if (!Array.isArray(rows)) throw new Error('Confira a lista de itens da ficha.');
  const ids = new Set();
  return rows.map(row => {
    profileObject(row);
    const id = clean(row.id) || crypto.randomUUID();
    if (ids.has(id)) throw new Error('O mesmo item aparece duas vezes na ficha.');
    ids.add(id);
    return {id, ...normalize(row)};
  });
}

// An omitted section retains its last saved contents. An empty list clears that section.
export function mergeLeadershipProfile(previous = {}, changes = {}) {
  profileObject(changes);
  const sections = {...previous, ...changes};
  const preferences = {...previous.preferences, ...profileObject(changes.preferences ?? {})};
  const skills = profileList(sections.skills ?? [], item => ({
    name:required(item.name, 'Informe o nome da competência.'),
    level:statusOf(item.level, skillLevels),
    target:statusOf(item.target, skillLevels),
    evidence:clean(item.evidence),
  }));
  const skillIds = new Set(skills.map(item => item.id));
  return {
    skills,
    preferences:{
      communication:clean(preferences.communication),
      feedback:clean(preferences.feedback),
      autonomy:clean(preferences.autonomy),
      support:clean(preferences.support),
      agreedOn:civilDate(preferences.agreedOn),
    },
    actions:profileList(sections.actions ?? [], item => ({
      title:required(item.title, 'Descreva a ação de desenvolvimento.'),
      skillId:skillIds.has(clean(item.skillId)) ? clean(item.skillId) : '',
      due:civilDate(item.due),
      indicator:clean(item.indicator),
      status:statusOf(item.status, developmentStatuses),
      result:clean(item.result),
    })),
    checkins:profileList(sections.checkins ?? [], item => ({
      date:required(civilDate(item.date), 'Informe a data da conversa.'),
      notes:required(item.notes, 'Registre o que foi conversado.'),
      nextStep:clean(item.nextStep),
    })),
  };
}

function amount(value) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw new Error('Informe uma quantidade inteira de pontos.');
  return value;
}

const byCreation = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export function deriveVirada({people = [], meetings = [], tasks = [], stages = [], entries = [], activity = []}) {
  const ledgers = new Map(people.map(p => [p.id, {
    personId:p.id, pdgStatus:p.pdgStatus, officialPoints:p.officialPoints ?? null, officialAsOf:p.officialAsOf || '',
    mission:0n, manual:0n, count:0, netEntries:0
  }]));
  for (const entry of entries) {
    const score = ledgers.get(entry.personId);
    if (!score) throw new Error('Lançamento com participante inexistente.');
    if (entry.category === 'mission') score.mission += BigInt(entry.points);
    else score.manual += BigInt(entry.points);
    if (entry.kind === 'reversal') score.netEntries -= 1;
    else { score.count += 1; score.netEntries += 1; }
  }
  const scores = Array.from(ledgers.values(), ({personId, pdgStatus, officialPoints, officialAsOf, mission, manual, count, netEntries}) => {
    let points = null;
    if (pdgStatus) {
      if (pdgStatus==='live' || pdgStatus==='cached') points=officialPoints;
    } else if (officialPoints != null) points=amount(Number(BigInt(officialPoints) + mission));
    else if (count) points=amount(Number(mission + manual));
    return {personId, officialPoints, officialAsOf, missionPoints:amount(Number(mission)),
      manualPoints:amount(Number(manual)), points, count, netEntries};
  });
  const orderedEntries = [...entries].sort((a,b) => b.date.localeCompare(a.date) || byCreation(a,b));
  const orderedActivity = [...activity].sort((a,b) => b.at.localeCompare(a.at) || b.sequence - a.sequence);
  return {people, meetings, tasks, stages, entries: orderedEntries, scores, activity: orderedActivity};
}

export function createViradaStore(namespace = 'previa-local') {
  const dbName = 'central-leo.virada.' + required(namespace, 'Informe a carteira de trabalho.');
  let opening;

  function db() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 3);
      req.onupgradeneeded = () => {
        for (const name of collectionNames) {
          if (req.result.objectStoreNames.contains(name)) continue;
          const store = req.result.createObjectStore(name,
            name === 'activity' ? {keyPath:'sequence', autoIncrement:true} : {keyPath:'id'});
          if (name === 'entries') {
            store.createIndex('byRequest', 'requestId', {unique:true});
            store.createIndex('byReversal', 'reversesId', {unique:true});
            store.createIndex('byTask', 'taskId');
            store.createIndex('byPerson', 'personId');
          }
        }
      };
      req.onerror = () => { opening = null; reject(req.error); };
      req.onsuccess = () => {
        const connection = req.result;
        connection.onversionchange = () => { connection.close(); opening = null; };
        resolve(connection);
      };
    });
    return opening;
  }

  const {transaction, write, ...replica} = createLocalReplica(db, dbName, collectionNames);

  function audit(tx, type, entityId, personId, title, at, details = {}) {
    return write(tx.objectStore('activity').add({
      id:crypto.randomUUID(), type, entityId, personId, title, at, ...details
    }));
  }

  async function linked(tx, collection, id, message) {
    const row = id && await request(tx.objectStore(collection).get(id));
    if (!row) throw new Error(message);
    return row;
  }

  async function cycleMember(tx, id, missingMessage) {
    const person = await linked(tx, 'people', id, missingMessage);
    if (person.pertenceVirada === false) {
      throw new Error('Inclua a pessoa em A Virada antes de registrar uma atividade do ciclo.');
    }
    return person;
  }

  function importedAuthority(input) {
    const authority = {};
    if (input.mentorId != null) authority.mentorId = clean(input.mentorId);
    if (input.isDirector != null) {
      if (typeof input.isDirector !== 'boolean') throw new Error('O vínculo de direção deve ser verdadeiro ou falso.');
      authority.isDirector = input.isDirector;
    }
    return authority;
  }

  async function saveEntity(tx, name, input, importing = false) {
    if (!input || typeof input !== 'object') throw new Error('Registro inválido.');
    const id = clean(input.id) || crypto.randomUUID();
    const store = tx.objectStore(name);
    const current = await request(store.get(id));
    if (importing && current) throw new Error('Identificador de importação já cadastrado: ' + id);
    if (input.revision != null && input.revision !== (current?.revision || 0)) {
      throw new Error('O registro foi atualizado em outra aba. Reabra antes de editar.');
    }
    const data = {...current, ...input};
    const at = new Date().toISOString();
    const row = {id, revision:(current?.revision || 0) + 1, createdAt:current?.createdAt || at, updatedAt:at};
    if (data.source) row.source = clean(data.source);
    if (name === 'people') {
      row.name = required(data.name, 'Informe o nome do participante.');
      row.role = clean(data.role);
      row.company = clean(data.company);
      row.pertenceVirada = resolveViradaMembership(current, input.pertenceVirada);
      row.leadership = mergeLeadershipProfile(current?.leadership, input.leadership);
      // Editing a participant never grants a reviewer role.
      Object.assign(row, importedAuthority(importing ? input : current || {}));
      if (importing && data.officialPoints != null) {
        if (!row.pertenceVirada) throw new Error('Inclua a pessoa em A Virada antes de importar o saldo oficial.');
        row.officialPoints = amount(data.officialPoints);
        row.officialAsOf = required(civilDate(data.officialAsOf), 'Informe a data do saldo oficial.');
        required(row.source, 'Informe a origem do saldo oficial.');
      } else if (current?.officialPoints != null) {
        row.officialPoints = current.officialPoints;
        row.officialAsOf = current.officialAsOf;
        row.source = current.source;
      } else if (input.officialPoints != null) {
        throw new Error('Um saldo oficial precisa ser importado com data e fonte.');
      }
    } else {
      row.title = required(data.title || data.name, 'Informe o título.');
      row.notes = clean(data.notes);
      if (name === 'meetings') {
        row.date = civilDate(data.date);
        row.status = statusOf(data.status, meetingStates);
      } else if (name === 'tasks') {
        row.personId = required(data.personId, 'Escolha o responsável pela entrega.');
        await cycleMember(tx, row.personId, 'Participante não encontrado.');
        row.meetingId = clean(data.meetingId);
        if (row.meetingId) await linked(tx, 'meetings', row.meetingId, 'Reunião não encontrada.');
        row.due = civilDate(data.due);
        if (data.status === 'Validada' && current?.status !== 'Validada') {
          throw new Error('Valide a entrega com outra pessoa e registre a evidência.');
        }
        if (current?.status === 'Validada' && data.status !== 'Validada') {
          throw new Error('Use Reabrir para estornar os pontos da entrega.');
        }
        row.status = data.status === 'Validada' ? 'Validada' : statusOf(data.status, taskStates);
        row.validation = current?.validation || null;
        if (current?.lastReopening) row.lastReopening = current.lastReopening;
        if (current && (current.personId !== row.personId || current.meetingId !== row.meetingId) &&
            await request(tx.objectStore('entries').index('byTask').count(id))) {
          throw new Error('Esta entrega tem lançamentos vinculados. Preserve o responsável e a reunião do histórico.');
        }
      } else {
        row.status = clean(data.status);
        row.date = civilDate(data.date);
        if (data.order != null) row.order = amount(data.order);
      }
    }
    await write(store.put(row));
    await audit(tx, entityTypes[name], id, name === 'people' ? id : row.personId || '',
      row.name || row.title, at, {action:importing ? 'import' : current ? 'edit' : 'create', revision:row.revision});
    return row;
  }

  async function post(tx, input, importing = false) {
    if (!input || typeof input !== 'object') throw new Error('Lançamento inválido.');
    const store = tx.objectStore('entries');
    const personId = required(input.personId, 'Escolha o participante.');
    const points = amount(input.points);
    const reason = required(input.reason, 'Informe o motivo dos pontos.');
    const requestId = clean(input.requestId);
    const taskId = clean(input.taskId);
    let meetingId = clean(input.meetingId);
    await cycleMember(tx, personId, 'Participante não encontrado.');
    if (taskId) {
      const task = await linked(tx, 'tasks', taskId, 'Entrega não encontrada.');
      if (task.personId !== personId || (meetingId && task.meetingId && task.meetingId !== meetingId)) {
        throw new Error('Confira o responsável e a reunião da entrega.');
      }
      meetingId ||= task.meetingId;
    }
    if (meetingId) await linked(tx, 'meetings', meetingId, 'Reunião não encontrada.');
    const suppliedDate = civilDate(input.date);
    if (requestId) {
      const previous = await request(store.index('byRequest').get(requestId));
      if (previous) {
        if (importing) throw new Error('O identificador deste lançamento já foi usado em outra importação ou edição.');
        if (personId !== previous.personId || reason !== previous.reason || points !== previous.points ||
            taskId !== previous.taskId || meetingId !== previous.meetingId || (suppliedDate && suppliedDate !== previous.date)) {
          throw new Error('Este identificador já foi usado em outro lançamento.');
        }
        return previous;
      }
    }
    const at = new Date().toISOString();
    const row = {id:importing ? required(input.id, 'Informe o identificador do lançamento.') : crypto.randomUUID(),
      kind:'entry', category:'manual', personId, points, reason, date:suppliedDate || (importing ? '' : today()),
      meetingId, taskId, createdAt:at};
    if (requestId) row.requestId = requestId;
    if (input.source) row.source = clean(input.source);
    await assertTotal(tx, personId, points);
    await write(store.add(row));
    await audit(tx, 'points', row.id, personId, reason, at,
      {points, meetingId, taskId, action:importing ? 'import' : 'create'});
    return row;
  }

  async function assertTotal(tx, personId, delta, category = 'manual') {
    const entries = tx.objectStore('entries').index('byPerson');
    const history = await request(entries.getAll(personId));
    let mission = 0n, manual = 0n;
    for (const row of history) {
      if (row.category === 'mission') mission += BigInt(row.points);
      else manual += BigInt(row.points);
    }
    if (category === 'mission') mission += BigInt(delta);
    else manual += BigInt(delta);
    amount(Number(mission));
    amount(Number(manual));
    const person = await request(tx.objectStore('people').get(personId));
    amount(Number(person.officialPoints != null ? BigInt(person.officialPoints) + mission : mission + manual));
  }

  async function postReversal(tx, current, reason) {
    const entries = tx.objectStore('entries');
    const found = await request(entries.index('byReversal').get(current.id));
    if (found) {
      if (found.reason !== reason) throw new Error('Este lançamento já tem um estorno.');
      return found;
    }
    const at = new Date().toISOString();
    const row = {id:crypto.randomUUID(), kind:'reversal', reversesId:current.id,
      category:current.category || 'manual', personId:current.personId, points:current.points === 0 ? 0 : -current.points,
      reason, date:today(), meetingId:current.meetingId, taskId:current.taskId, createdAt:at};
    await assertTotal(tx, row.personId, row.points, row.category);
    await write(entries.add(row));
    await audit(tx, 'reversal', row.id, row.personId, reason, at, {
      category:row.category, points:row.points, reversesId:current.id, meetingId:row.meetingId, taskId:row.taskId
    });
    return row;
  }

  async function reversePoints(id, reasonText) {
    const reason = required(reasonText, 'Informe o motivo do estorno.');
    return transaction(['entries','people','activity'], 'readwrite', async tx => {
      const current = await linked(tx, 'entries', clean(id), 'Lançamento não encontrado.');
      if (current.kind !== 'entry') throw new Error('Escolha o lançamento original para estornar.');
      if (current.category === 'mission') throw new Error('Reabra a entrega para estornar os pontos da missão.');
      return postReversal(tx, current, reason);
    });
  }

  async function updateMission(action, taskId, args = {}) {
    const id = required(taskId, 'Escolha a entrega.');
    const isValidation = action === 'validate';
    const details = isValidation ? {
      validatorId:required(args.validatorId, 'Escolha quem validou a missão.'),
      evidence:required(args.evidence, 'Informe a evidência da entrega.')
    } : {reason:required(args.reason, 'Informe o motivo da reabertura.')};
    if (isValidation && clean(args.result)) details.result = clean(args.result);
    const commandId = clean(args.requestId);
    const signature = JSON.stringify([action, id, details]);
    return transaction(['tasks','people','meetings','entries','commands','activity'], 'readwrite', async tx => {
      const commands = tx.objectStore('commands');
      const receipt = commandId && await request(commands.get(commandId));
      if (receipt) {
        if (receipt.signature !== signature) throw new Error('Identificador usado para outra operação.');
        return receipt.result;
      }
      const task = await linked(tx, 'tasks', id, 'Entrega não encontrada.');
      if (args.revision != null && args.revision !== task.revision) {
        throw new Error('A missão mudou em outra aba. Reabra a ficha para conferir a validação atual.');
      }
      let changed = true;
      const at = new Date().toISOString();
      if (isValidation) {
        const owner = await cycleMember(tx, task.personId, 'Responsável não encontrado.');
        const reviewer = await cycleMember(tx, details.validatorId, 'Validador não encontrado.');
        if (details.validatorId === task.personId) throw new Error('O validador deve ser diferente do responsável.');
        if (owner.mentorId) {
          if (reviewer.id !== owner.mentorId && reviewer.isDirector !== true) {
            throw new Error('A validação desta missão exige o mentor do responsável ou a direção.');
          }
          required(details.result, 'Informe o resultado observado da missão.');
        }
        if (task.status === 'Cancelada') throw new Error('A entrega está cancelada.');
        if (task.status === 'Validada') {
          if (task.validation.validatorId !== details.validatorId || task.validation.evidence !== details.evidence ||
              (task.validation.result || '') !== (details.result || '')) {
            throw new Error('Esta entrega já foi validada. Reabra para rever a validação.');
          }
          changed = false;
        } else {
          const entry = {id:crypto.randomUUID(), kind:'entry', category:'mission', personId:task.personId, points:10,
            reason:'Missão validada · ' + task.title, date:today(), meetingId:task.meetingId || '', taskId:id,
            ...details, createdAt:at};
          await assertTotal(tx, task.personId, entry.points, 'mission');
          await write(tx.objectStore('entries').add(entry));
          await audit(tx, 'points', entry.id, task.personId, entry.reason, at, {
            category:'mission', points:10, taskId:id, meetingId:entry.meetingId, ...details
          });
          task.status = 'Validada';
          task.validation = {...details, entryId:entry.id, at};
        }
      } else {
        if (task.status !== 'Validada') {
          if (task.status !== 'Em andamento' || task.lastReopening?.reason !== details.reason) {
            throw new Error('Apenas uma entrega validada pode ser reaberta com estorno.');
          }
          changed = false;
        } else {
          const entry = await linked(tx, 'entries', task.validation.entryId, 'Validação original não encontrada.');
          const reversal = await postReversal(tx, entry, details.reason);
          task.lastReopening = {reason:details.reason, reversesId:entry.id, entryId:reversal.id, at};
          task.validation = null;
          task.status = 'Em andamento';
        }
      }
      if (changed) {
        task.revision += 1;
        task.updatedAt = at;
        await write(tx.objectStore('tasks').put(task));
        await audit(tx, 'task', id, task.personId, task.title, at, {action, revision:task.revision, ...details});
      }
      if (commandId) await write(commands.add({id:commandId, signature, result:task}));
      return task;
    });
  }

  async function snapshot(enrichPeople) {
    const names = [...Object.keys(entityTypes), 'entries', 'activity'];
    return transaction([...names,'settings'], 'readonly', async tx => {
      const rows = await Promise.all(names.map(name => request(tx.objectStore(name).getAll())));
      const settings = tx.objectStore('settings');
      const [cycle, manifesto] = await Promise.all([
        request(settings.get('cycle')),
        request(settings.getAll(IDBKeyRange.bound('manifesto:', 'manifesto;', false, true)))
      ]);
      const data = Object.fromEntries(names.map((name, i) => [name, rows[i]]));
      if (typeof enrichPeople === 'function') data.people = enrichPeople(data.people);
      return {...deriveVirada(data), ...manifestoSnapshot(manifesto),
        cycle:cycle || {startDate:'',revision:0}};
    });
  }

  async function loadPortraits() {
    return transaction(['settings'], 'readonly', async tx => {
      const row = await request(tx.objectStore('settings').get('portraits'));
      return row?.byPerson || {};
    });
  }

  async function savePortraits(portraits) {
    if (!portraits || typeof portraits !== 'object' || Array.isArray(portraits)) {
      throw new Error('Informe os retratos por participante.');
    }
    return transaction(['settings'], 'readwrite', async tx => {
      const settings = tx.objectStore('settings');
      const row = await request(settings.get('portraits'));
      const byPerson = new Map(Object.entries(row?.byPerson || {}));
      const previousSize = byPerson.size;
      for (const [id, image] of Object.entries(portraits)) {
        if (!id.trim() || id !== id.trim() || Object.hasOwn(Object.prototype, id) ||
            typeof image !== 'string' || !image.startsWith('data:image/webp;base64,')) {
          throw new Error('Confira o identificador e a imagem do participante.');
        }
        if (!byPerson.has(id)) byPerson.set(id, image);
      }
      const result = Object.fromEntries(byPerson);
      if (byPerson.size > previousSize) await write(settings.put({id:'portraits',byPerson:result}));
      return result;
    });
  }

  // These dates and scoreboard readings belong to the private namespace only.
  async function setCycleStart(value, revision) {
    const startDate = civilDate(value);
    return transaction(['settings','activity'], 'readwrite', async tx => {
      const settings = tx.objectStore('settings');
      const previous = await request(settings.get('cycle')) || {startDate:'',revision:0};
      if (previous.startDate === startDate) return previous;
      if (revision != null && revision !== previous.revision) throw new Error('A data mudou em outra aba. Atualize antes de editar.');
      const row = {id:'cycle',startDate,revision:previous.revision+1};
      await write(settings.put(row));
      await audit(tx, 'cycle', 'cycle', '', startDate ? 'Início do ciclo definido' : 'Início do ciclo a combinar',
        new Date().toISOString(), {action:'local-date',previousDate:previous.startDate,startDate});
      return row;
    });
  }

  async function recordOfficialSnapshot({asOf,source,scores} = {}) {
    const date = required(civilDate(asOf), 'Informe a data em que consultou o placar.');
    if (date > today()) throw new Error('Informe uma data de consulta até hoje.');
    const origin = required(source, 'Informe a fonte consultada.');
    if (!Array.isArray(scores) || !scores.length) throw new Error('Informe os saldos que conferiu.');
    const ids = new Set();
    return transaction(['people','entries','activity'], 'readwrite', async tx => {
      let updated = 0;
      for (const score of scores) {
        const id = required(score?.personId, 'Escolha o participante.');
        if (ids.has(id)) throw new Error('O participante aparece duas vezes na mesma conferência.');
        ids.add(id);
        const points = amount(score.points);
        if (points < 0) throw new Error('O saldo do placar deve ser zero ou positivo.');
        const row = await cycleMember(tx, id, 'O participante precisa estar cadastrado no ciclo.');
        if (row.officialAsOf && row.officialAsOf > date) throw new Error('Já existe uma conferência mais recente.');
        if (row.officialAsOf === date && row.officialPoints === points && row.source === origin) continue;
        if (score.revision != null && score.revision !== row.revision) {
          throw new Error('O participante mudou em outra aba. Atualize antes de conferir o saldo.');
        }
        if (row.officialAsOf === date && score.revision == null) {
          throw new Error('Atualize a ficha e confirme a revisão para alterar uma leitura do mesmo dia.');
        }
        const oldPoints = row.officialPoints ?? null;
        const oldDate = row.officialAsOf || '';
        const oldSource = row.source || '';
        const entries = await request(tx.objectStore('entries').index('byPerson').getAll(id));
        const simulation = entries.filter(e => e.category === 'mission').reduce((s,e) => s + BigInt(e.points),0n);
        amount(Number(BigInt(points) + simulation));
        row.officialPoints = points;
        row.officialAsOf = date;
        row.source = origin;
        row.revision += 1;
        row.updatedAt = new Date().toISOString();
        await write(tx.objectStore('people').put(row));
        await audit(tx, 'observation', id, id, 'Conferência manual do placar', row.updatedAt,
          {action:'observe',previousPoints:oldPoints,previousDate:oldDate,previousSource:oldSource,
            officialPoints:points,officialAsOf:date,source:origin,revision:row.revision});
        updated += 1;
      }
      return {updated,observed:scores.length};
    });
  }

  // For explicit local import of verified records. Stable source IDs link rows across collections.
  async function importSeed(seed, key) {
    const id = required(key || seed?.key, 'Informe a identificação desta importação.');
    if (!seed || typeof seed !== 'object') throw new Error('Importação inválida.');
    return transaction(collectionNames, 'readwrite', async tx => {
      const imports = tx.objectStore('imports');
      const old = await request(imports.get(id));
      if (old) {
        // Earlier versions of this same private seed did not carry mentor assignments.
        // Fill only newly supplied fields; retain the user's local records and all points.
        const people = tx.objectStore('people');
        for (const member of seed.people || []) {
          const grant = importedAuthority(member);
          if (!Object.keys(grant).length) continue;
          const person = await request(people.get(required(member.id, 'Informe o ID do participante.')));
          if (!person) continue;
          let changed = false;
          for (const [field,value] of Object.entries(grant)) {
            if (!Object.hasOwn(person,field)) { person[field] = value; changed = true; }
          }
          if (changed) {
            person.updatedAt = new Date().toISOString();
            person.revision += 1;
            await write(people.put(person));
            await audit(tx,'person',person.id,person.id, 'Vínculo de revisão importado',person.updatedAt,
              {action:'import-reviewer',revision:person.revision});
          }
        }
        return {...old, alreadyImported:true};
      }
      const counts = {};
      for (const name of ['people','meetings','stages','tasks','entries']) {
        const rows = seed[name] ?? [];
        if (!Array.isArray(rows)) throw new Error('Lista inválida: ' + name);
        counts[name] = rows.length;
        for (const row of rows) {
          const item = {...row, id:required(row.id, 'Cada registro importado precisa de ID.'),
            source:row.source || seed.source};
          if (name === 'entries') {
            if (row.kind && row.kind !== 'entry') throw new Error('Importe pontos originais e use o estorno para corrigi-los.');
            await post(tx, item, true);
          } else await saveEntity(tx, name, item, true);
        }
      }
      const result = {id, counts, at:new Date().toISOString()};
      await write(imports.add(result));
      return {...result, alreadyImported:false};
    });
  }

  const save = (name, data) => transaction(
    name === 'tasks' ? ['tasks','people','meetings','entries','activity'] : [name,'activity'],
    'readwrite', tx => saveEntity(tx, name, data));
  return {
    ...manifestoActions({transaction, write, cycleMember}),
    ...replica, snapshot, importSeed, loadPortraits, savePortraits, reversePoints, setCycleStart, recordOfficialSnapshot,
    validateTask:(id, data) => updateMission('validate', id, data),
    reopenTask:(id, data) => updateMission('reopen', id, data),
    savePerson:data => save('people', data),
    saveMeeting:data => save('meetings', data),
    saveTask:data => save('tasks', data),
    addPoints:data => transaction(['people','meetings','tasks','entries','activity'], 'readwrite', tx => post(tx, data))
  };
}
