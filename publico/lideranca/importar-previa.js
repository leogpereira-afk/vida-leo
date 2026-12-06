// The preview is read as text only. No HTML from the selected file enters the page.
const limit = 20 * 1024 * 1024;
const header = /<script\s+(?:type=["']application\/json["']\s+id=["']materials["']|id=["']materials["']\s+type=["']application\/json["'])\s*>/gi;
const own = (object, key) => Object.hasOwn(object, key);
const invalid = detail => {throw new Error('Arquivo de prévia inválido. ' + detail);};

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Confira a estrutura dos registros.');
  return value;
}

function text(value, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || (required && !value.trim())) invalid('Há um campo de texto ausente ou inválido.');
  return value.trim();
}

function identifier(value) {
  const id = text(value, true);
  if (!/^[\w-]{1,200}$/.test(id) || id in Object.prototype || id === 'prototype') invalid('Confira os identificadores.');
  return id;
}

function previewPeople(seed) {
  record(seed);
  if (!Array.isArray(seed.people) || !seed.people.length) invalid('Nenhum participante encontrado.');
  const ids = new Set();
  const people = seed.people.map(item => {
    record(item);
    const id = identifier(item.id);
    if (ids.has(id)) invalid('Um participante foi incluído duas vezes.');
    ids.add(id);
    const person = {id, name:text(item.name, true), role:text(item.role), company:text(item.company)};
    if (item.mentorId) person.mentorId = identifier(item.mentorId);
    if (own(item,'isDirector')) {
      if (typeof item.isDirector !== 'boolean') invalid('Confira os vínculos de direção.');
      person.isDirector = item.isDirector;
    }
    if (item.officialPoints != null) {
      const date = text(item.officialAsOf, true);
      const parsed = new Date(date + 'T12:00:00Z');
      if (!Number.isSafeInteger(item.officialPoints) || item.officialPoints < 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsed) ||
          parsed.toISOString().slice(0,10) !== date) invalid('Confira a data e o saldo do placar.');
      person.officialPoints = item.officialPoints;
      person.officialAsOf = date;
    }
    return person;
  });
  if (people.some(person => person.mentorId && !ids.has(person.mentorId))) invalid('Um mentor não consta na equipe.');
  return {source:text(seed.source, true), people};
}

function verifiedPhoto(value) {
  if (typeof value !== 'string' || !/^data:image\/webp;base64,[a-zA-Z0-9+/]+={0,2}$/.test(value)) return false;
  try {
    const bytes = atob(value.slice('data:image/webp;base64,'.length));
    return bytes.length >= 16 && bytes.slice(0,4) === 'RIFF' && bytes.slice(8,12) === 'WEBP';
  } catch { return false; }
}

function driveFile(item) {
  record(item);
  const id = identifier(item.id);
  let link;
  try { link = new URL(text(item.url, true)); } catch { invalid('Um material tem endereço inválido.'); }
  if (link.protocol !== 'https:' || link.username || link.password || link.port) invalid('Use endereços HTTPS do Google Drive.');
  const path = link.pathname;
  const filePath = link.hostname === 'drive.google.com' && (
    (path === '/open' && link.searchParams.get('id') === id) ||
    path === '/file/d/'+id+'/view' || path === '/file/d/'+id+'/preview');
  const docPath = link.hostname === 'docs.google.com' &&
    ['presentation','document','spreadsheets'].some(type =>
      ['edit','view','preview'].some(action => path === '/'+type+'/d/'+id+'/'+action));
  if (!filePath && !docPath) invalid('Um endereço não corresponde ao arquivo do Google Drive.');
  // Keep resource keys where link-based access requires them, and only file-opening parameters.
  for (const key of [...link.searchParams.keys()]) {
    if (key !== 'resourcekey' && !(path === '/open' && key === 'id')) link.searchParams.delete(key);
  }
  link.hash = '';
  return {id, kind:'drive', url:link.href, title:text(item.title,true), role:text(item.role),
    mimeType:text(item.mimeType), modifiedTime:text(item.modifiedTime)};
}

function previewGroups(source) {
  if (!Array.isArray(source)) invalid('Confira a lista de materiais.');
  return source.map(item => {
    record(item);
    if (!['treinamento','palestra'].includes(item.type) || !Array.isArray(item.files) || !item.files.length) {
      invalid('Confira o tipo e os arquivos do material.');
    }
    const files = item.files.map(driveFile);
    return {title:text(item.title, true), type:item.type, theme:text(item.theme), event:text(item.event),
      stage:'', sourceKey:text(item.sourceKey) || 'drive:'+files[0].id, files};
  });
}

async function readPackage(file) {
  if (!file || typeof file.text !== 'function' || !file.size || file.size > limit) {
    throw new Error('Selecione o arquivo HTML da prévia com até 20 MB.');
  }
  const html = await file.text();
  const matches = [...html.matchAll(header)];
  if (matches.length !== 1) invalid('Não encontrei um bloco único de materiais da prévia.');
  const from = matches[0].index + matches[0][0].length;
  const end = html.indexOf('</script>',from);
  if (end < 0) invalid('O arquivo parece incompleto.');
  let data;
  try { data = JSON.parse(html.slice(from,end)); } catch { invalid('Não foi possível ler os materiais.'); }
  record(data);
  const seed = previewPeople(data.seed);
  const people = new Set(seed.people.map(row=>row.id));
  const photos = Object.create(null);
  for (const [id,image] of Object.entries(record(data.portraits))) {
    if (!people.has(id) || !verifiedPhoto(image)) invalid('Confira os retratos dos participantes.');
    photos[id] = image;
  }
  return {seed, photos, groups:previewGroups(data.source)};
}

export async function lerRetratos(program) {
  const stored = await program.loadPortraits();
  return Object.fromEntries(Object.entries(stored || {}).filter(([,value])=>verifiedPhoto(value)));
}

export async function importarPrevia(file, {program, library}) {
  const {seed, photos, groups} = await readPackage(file);
  // A stable team key lets retries resume after an interrupted library import without replacing edits.
  const ids = seed.people.map(p=>p.id).sort();
  const imported = await program.importSeed(seed, 'previa-lideranca-v1/'+ids.join('/'));
  await program.savePortraits(photos);
  const {items} = await library.list();
  for (const group of groups.slice().reverse()) {
    const existing = items.find(item => item.sourceKey === group.sourceKey ||
      group.files.some(file => item.files.some(old => old.kind === 'drive' && old.id === file.id)));
    if (existing && group.files.every(file => existing.files.some(old => old.kind === 'drive' && old.id === file.id))) continue;
    const primary = group.files.find(file=>file.role === 'apresentacao') || group.files[0];
    const saved = await library.importSuggestion(group, group.files, primary.id);
    if (existing) items[items.indexOf(existing)] = saved;
    else items.push(saved);
  }
  return {pessoas:ids.length, retratos:Object.keys(photos).length, grupos:groups.length,
    arquivos:groups.reduce((count,group)=>count+group.files.length,0), jaImportado:imported.alreadyImported};
}
