// Wrap the Central's authenticated driveListar(q, options); this adapter performs reads only.
export function createLeadershipDrive(listar) {
  const folderMime = 'application/vnd.google-apps.folder';
  const fields = 'id,name,mimeType,parents,modifiedTime,webViewLink,ownedByMe,shortcutDetails';
  const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const norm = value => plain(value).replace(/[^a-z0-9]+/g, ' ').trim();
  const usefulName = name => String(name || '').replace(/\.(?:pptx?|ppsx?|odp|pdf|docx?|xlsx?|odt|key)$/i,'')
    .replace(/^\s*\d+[\s_.-]+/, '').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();
  const literal = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const excludedFolder = name => /\b(terceiros|referencias externas|materiais recebidos|palestras assistidas|cursos adquiridos|eventos externos|lixeira)\b/.test(norm(name));
  const excludedFile = name => /^(convite|certificado|lista de presenca|orcamento|nota fiscal|comprovante|inscricao|proposta comercial)\b/.test(norm(usefulName(name)));

  function category(name) {
    const n = norm(usefulName(name)).replace(/^(?:meus|minhas|acervo de|materiais de) /,'');
    if (/^(?:palestras?|apresentacoes e palestras)$/.test(n)) return 'palestra';
    if (/^(?:lideranca[s]?|formacao de lideres|treinamentos?(?: de| em) lideranca[s]?|desenvolvimento de liderancas?)$/.test(n)) return 'treinamento';
    return '';
  }

  async function read(q, options = {}) {
    if (typeof listar !== 'function') throw new Error('Conecte o Google Drive para buscar materiais.');
    const result = await listar(q, { campos: fields, ordem:'name', tam:500, limite:30, ...options });
    if (!Array.isArray(result?.arquivos)) throw new Error('O Drive não retornou a lista de arquivos.');
    if (result.incompleto && !options.minimo) throw new Error('O Drive retornou uma lista parcial. Use a busca pelo nome do material.');
    return result.arquivos;
  }

  function role(file) {
    const n = norm(usefulName(file.name));
    if (/\bcaderno\b/.test(n)) return 'caderno';
    if (/\b(diarios?|diario de bordo)\b/.test(n)) return 'diario';
    if (/\broteiros?\b/.test(n)) return 'roteiro';
    if (/\b(exercicios?|atividades?|dinamicas?|pdi|apostilas?|checklists?|folhas? de trabalho)\b/.test(n)) return 'apoio';
    if (/presentation|powerpoint|opendocument\.presentation/i.test(file.mimeType) || /\.(pptx?|ppsx?|odp|key)$/i.test(file.name)) return 'apresentacao';
    return 'material';
  }

  function metadata(file) {
    const target = file.shortcutDetails?.targetId || file.id;
    const raw = String(file.webViewLink || '');
    let url = 'https://drive.google.com/open?id=' + encodeURIComponent(target);
    try {
      const link = new URL(raw);
      if (link.protocol === 'https:' && /(^|\.)google\.com$/i.test(link.hostname)) url = link.href;
    } catch { /* A Drive file may have no webViewLink. */ }
    return {id:target, title:file.name, url, mimeType:file.shortcutDetails?.targetMimeType || file.mimeType,
      kind:'drive', role:role(file), modifiedTime:file.modifiedTime || ''};
  }

  function baseTitle(name) {
    const display=usefulName(name).replace(/\s+(?:edi[çc][ãa]o|vers[ãa]o|revis[ãa]o|rev(?:isado|isada)?|capa corrigida|final|c[oó]pia|v\s*\d+)(?:\s.*)?$/i,'');
    return display.replace(/\s*\(\d+\)\s*$/,'').trim() || usefulName(name);
  }

  const tokens = name => norm(name).split(' ').filter(x => x && !/^(a|o|as|os|de|da|do|das|dos|e|aos?|para|na|no|com|em|aplicad[ao]s?)$/.test(x));
  function sameTopic(left, right) {
    const a=tokens(left),b=tokens(right);
    if (!a.length || !b.length) return false;
    if (a.join(' ') === b.join(' ')) return true;
    // Allow an extra event acronym, e.g. an edition named after its host.
    const [short,long] = a.length <= b.length ? [a,b] : [b,a];
    const extras=long.filter(t => !short.includes(t));
    return short.length>=2 && short.every(t=>long.includes(t)) &&
      extras.length===1 && extras[0].length<=4 &&
      [left,right].some(v=>String(v).split(/\W+/).some(word=>word===extras[0].toUpperCase()));
  }

  function groups(folder, files, type) {
    const subtitle = usefulName(folder.name);
    const dedicated = !category(folder.name);
    const branches = [];
    const sources = files.filter(f=>role(f)==='apresentacao').sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    const supports = files.filter(f=>role(f)!=='apresentacao');
    function groupFor(title) {
      let group=branches.find(g=>sameTopic(g.title,title));
      if (!group) {
        group={title,type,theme:'',event:'',files:[]}; branches.push(group);
      }
      return group;
    }
    for(const f of sources) {
      const title=baseTitle(f.name);
      const namedAfterFolder = dedicated && tokens(subtitle).length && tokens(subtitle).every(t=>tokens(title).includes(t));
      groupFor(namedAfterFolder ? subtitle : title).files.push(metadata(f));
    }
    for(const f of supports) {
      const supportTitle=baseTitle(f.name);
      const supportWords=tokens(supportTitle);
      let group=branches.find(g=>sameTopic(g.title,supportTitle) ||
        (tokens(g.title).length && tokens(g.title).every(t=>supportWords.includes(t))));
      if (!group && dedicated) {
        group=branches.find(g=>norm(g.title)===norm(subtitle)) ||
          (branches.length===1 ? branches[0] : null);
      }
      if(!group && (!branches.length || role(f)==='material')) group=groupFor(dedicated && !branches.length ? subtitle : supportTitle);
      if(group) group.files.push(metadata(f));
    }
    for (const group of branches) {
      group.files.sort((p,q)=>Number(q.role==='apresentacao')-Number(p.role==='apresentacao') ||
        q.modifiedTime.localeCompare(p.modifiedTime) || p.title.localeCompare(q.title,'pt-BR'));
      group.sourceKey='drive-folder:'+folder.id+':'+norm(group.title);
      group.primaryId=group.files[0]?.id;
    }
    return branches.filter(g=>g.files.length);
  }

  async function listSuggestions(query = '') {
    // Numbered folders cannot be located reliably via the Drive name-prefix operator.
    const folders = await read("trashed=false and 'me' in owners and mimeType="+literal(folderMime),
      {tam:1000,campos:'id,name,parents,mimeType'});
    const lookup=new Map(folders.map(f=>[f.id,f]));
    const found=[];
    for (const folder of folders) {
      const seen=new Set();
      let type='', parent=folder,excluded=false;
      while(parent && !seen.has(parent.id)) {
        seen.add(parent.id);
        if(excludedFolder(parent.name)){excluded=true;break;}
        type ||= category(parent.name);
        parent=lookup.get(parent.parents?.[0]);
      }
      if(type && !excluded) found.push({folder,type});
    }
    const grouped=new Map(found.map(({folder})=>[folder.id,[]]));
    for(let i=0;i<found.length;i+=20) {
      const parents=found.slice(i,i+20).map(({folder})=>literal(folder.id)+' in parents');
      const files=await read('trashed=false and mimeType!='+literal(folderMime)+' and ('+parents.join(' or ')+')');
      for(const f of files) {
        if(!f.id || !f.name || excludedFile(f.name) || f.ownedByMe===false) continue;
        const mime=f.shortcutDetails?.targetMimeType || f.mimeType || '';
        if(!/presentation|powerpoint|pdf|document|msword|text\/plain|spreadsheet|ms-excel|video\//i.test(mime) &&
           !/\.(pptx?|ppsx?|pdf|xlsx?|docx?|odp|odt|key)$/i.test(f.name)) continue;
        const folderId=(f.parents||[]).find(id=>grouped.has(id));
        if(folderId) grouped.get(folderId).push(f);
      }
    }
    const results=found.flatMap(({folder,type})=>groups(folder,grouped.get(folder.id),type));
    const terms=tokens(query);
    return results.filter(g=>terms.every(t=>norm(g.title+' '+g.files.map(f=>f.title).join(' ')).includes(t)))
      .sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
  }

  async function searchDrive(query) {
    const terms=String(query||'').trim().split(/\s+/).filter(Boolean);
    if(!terms.length) return [];
    const match=terms.map(t=>'(name contains '+literal(t)+' or fullText contains '+literal(t)+')').join(' and ');
    const files=await read('trashed=false and mimeType!='+literal(folderMime)+' and '+match,
      {ordem:'',tam:100,minimo:100,limite:8});
    return files.filter(f=>f.id && f.name && f.shortcutDetails?.targetMimeType!==folderMime)
      .sort((a,b)=>String(b.modifiedTime||'').localeCompare(String(a.modifiedTime||''))).map(metadata);
  }
  return {listSuggestions,searchDrive};
}
