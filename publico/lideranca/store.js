// Pass a stable namespace for this user and, optionally, their Drive adapters.
export function createLeadershipStore({
  namespace = 'previa-local', listSuggestions, searchDrive, uploadFile,
} = {}) {
  const dbName = 'central-leo.lideranca.' + String(namespace);
  let opening;

  function db() {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const req = indexedDB.open(dbName, 1);
        req.onupgradeneeded = () => {
          for (const name of ['items', 'files', 'settings']) {
            req.result.createObjectStore(name, { keyPath: 'id' });
          }
        };
        req.onerror = () => { opening = null; reject(req.error); };
        req.onsuccess = () => {
          const connection = req.result;
          connection.onversionchange = () => { connection.close(); opening = null; };
          resolve(connection);
        };
      });
    }
    return opening;
  }

  function request(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function transaction(names, mode, work) {
    const connection = await db();
    const tx = connection.transaction(names, mode);
    const committed = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Não foi possível salvar a alteração.'));
      tx.onerror = () => {}; // A failed request also aborts this transaction.
    });
    let value;
    try {
      value = await work(tx);
    } catch (error) {
      try { tx.abort(); } catch { /* The failed request already aborted the transaction. */ }
      await committed.catch(() => {});
      throw error;
    }
    await committed;
    return value;
  }

  const newId = () => crypto.randomUUID();
  const text = value => String(value ?? '').trim();
  const stages = ['Ideia', 'Em preparação', 'Pronto para aplicar', 'Já aplicado'];

  function remoteUrl(value) {
    let parsed;
    try { parsed = new URL(text(value)); } catch { /* Invalid or relative URL. */ }
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error('Informe um link completo que comece com https:// ou http://.');
    }
    return parsed.href;
  }

  function fileMetadata(file) {
    if (!file || typeof file !== 'object') throw new Error('Material inválido.');
    const url = file.kind === 'local' ? '' : remoteUrl(file.url || file.webViewLink);
    const drive = url && /^(drive|docs)\.google\.com$/i.test(new URL(url).hostname);
    const kind = !url ? 'local' : file.kind === 'drive' || drive ? 'drive' : 'link';
    const id = text(file.id || url);
    if (!id) throw new Error('Este arquivo precisa ser selecionado novamente.');
    return {
      id, kind, url, title: text(file.title || file.name) || (url && new URL(url).hostname) || 'Arquivo',
      role: text(file.role), mimeType: text(file.mimeType || file.type),
      ...(file.modifiedTime && { modifiedTime: text(file.modifiedTime) }),
      ...(typeof file.size === 'number' && { size: file.size }),
    };
  }

  function uniqueFiles(files) {
    const ids = new Set(), urls = new Set(), result = [];
    for (const entry of files || []) {
      const file = fileMetadata(entry);
      if (ids.has(file.id) || (file.url && urls.has(file.url))) continue;
      ids.add(file.id);
      if (file.url) urls.add(file.url);
      result.push(file);
    }
    return result;
  }

  function groupKey(record, files) {
    return text(record.sourceKey) || (files.find(f => f.kind === 'drive')?.id
      ? 'drive:' + files.find(f => f.kind === 'drive').id : '');
  }

  async function list() {
    return transaction(['items', 'settings'], 'readonly', async tx => {
      const [items, focus] = await Promise.all([
        request(tx.objectStore('items').getAll()), request(tx.objectStore('settings').get('focus')),
      ]);
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { items, focusId: focus?.value || '' };
    });
  }

  async function save(input) {
    if (!input || typeof input !== 'object') throw new Error('Material inválido.');
    return transaction(['items', 'settings'], 'readwrite', async tx => {
      const store = tx.objectStore('items');
      const items = await request(store.getAll());
      const attached = input.files === undefined ? null : uniqueFiles(input.files);
      const byId = input.id && items.find(i => i.id === input.id);
      const importKey = text(input.sourceKey);
      const imported = !byId && importKey && items.find(i =>
        i.sourceKey === importKey || (attached || []).some(f =>
          f.kind === 'drive' && i.files.some(old => old.kind === 'drive' && (old.id === f.id || old.url === f.url))));
      const current = byId || imported || null;
      if (byId && input.revision != null && input.revision !== byId.revision) {
        throw new Error('Este material foi alterado em outra aba. Reabra-o para ver a versão atual.');
      }
      // A second import may add new editions; keep the user's title, stage and notes.
      const fields = imported ? {} : input;
      const merged = { ...current, ...fields };
      const type = text(merged.type) || 'treinamento';
      const title = text(merged.title);
      if (!title) throw new Error('Informe o título do material.');
      if (!['palestra', 'treinamento'].includes(type)) throw new Error('Escolha o tipo de material.');
      let files = attached ?? current?.files ?? [];
      if (imported || (byId && attached && input.revision == null)) {
        files = uniqueFiles([...current.files, ...files]);
      }
      const primary = [imported && current.primaryId, input.primaryId, current?.primaryId]
        .find(id => files.some(f => f.id === id));
      const item = {
        id: current?.id || text(input.id) || newId(), type, title, files,
        sourceKey: current?.sourceKey || importKey,
        primaryId: primary || files[0]?.id || '',
        revision: (current?.revision || 0) + 1, updatedAt: new Date().toISOString(),
      };
      for (const key of ['theme', 'audience', 'event', 'objective', 'nextStep', 'reflection']) {
        item[key] = text(merged[key]);
      }
      item.stage = stages.includes(merged.stage) ? merged.stage : (merged.stage === '' || importKey ? '' : stages[0]);
      if (type !== 'treinamento') {
        const settings = tx.objectStore('settings');
        const focus = await request(settings.get('focus'));
        if (focus?.value === item.id) settings.delete('focus');
      }
      await request(store.put(item));
      return item;
    });
  }

  async function setFocus(id) {
    return transaction(['items', 'settings'], 'readwrite', async tx => {
      const settings = tx.objectStore('settings');
      if (!id) { await request(settings.delete('focus')); return; }
      const item = await request(tx.objectStore('items').get(id));
      if (item?.type !== 'treinamento') throw new Error('Selecione um treinamento para a bússola.');
      await request(settings.put({ id: 'focus', value: id }));
    });
  }

  async function addLocal(file) {
    if (!(file instanceof Blob) || !text(file.name)) throw new Error('Selecione um arquivo no computador.');
    if (uploadFile) return fileMetadata({ ...(await uploadFile(file)), kind: 'drive' });
    const id = newId();
    await transaction(['files'], 'readwrite', tx => request(tx.objectStore('files').put({ id, blob: file })));
    return fileMetadata({ id, title: file.name, kind: 'local', mimeType: file.type, size: file.size });
  }

  async function url(file) {
    const meta = fileMetadata(file);
    if (meta.kind !== 'local') return meta.url;
    const saved = await transaction(['files'], 'readonly', tx => request(tx.objectStore('files').get(meta.id)));
    if (!saved?.blob) throw new Error('Arquivo indisponível neste navegador. Adicione o arquivo novamente.');
    // Only render passive formats whose signature matches. Other files stay downloads.
    const bytes = new Uint8Array(await saved.blob.slice(0, 8).arrayBuffer());
    const prefix = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    const safe = [
      ['255044462d', 'application/pdf'], ['89504e470d0a1a0a', 'image/png'],
      ['ffd8ff', 'image/jpeg'], ['474946383761', 'image/gif'], ['474946383961', 'image/gif'],
    ].find(([sig]) => prefix.startsWith(sig));
    const objectUrl = URL.createObjectURL(saved.blob.slice(0, saved.blob.size, safe?.[1] || 'application/octet-stream'));
    setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
    return objectUrl;
  }

  async function suggestions(query = '', refresh = false) {
    const response = listSuggestions ? await listSuggestions(query, refresh) : [];
    const records = Array.isArray(response) ? response : response?.records || [];
    return records.map(record => {
      const files = uniqueFiles(record.files);
      return { ...record, files, sourceKey: groupKey(record, files) };
    });
  }

  async function discover(query = '') {
    if (searchDrive) {
      const response = await searchDrive(query);
      return uniqueFiles(Array.isArray(response) ? response : response?.files || []);
    }
    const fold = v => text(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const words = fold(query).split(/\s+/).filter(Boolean);
    return uniqueFiles((await suggestions()).flatMap(record =>
      record.files.filter(f => words.every(s => fold(record.title + ' ' + f.title).includes(s)))));
  }

  async function importSuggestion(record, selectedFiles = record.files, primaryId) {
    const files = uniqueFiles(record.files);
    if (!selectedFiles.length) throw new Error('Escolha ao menos um arquivo.');
    return save({ ...record, id: undefined, sourceKey: groupKey(record, files), files: selectedFiles, primaryId });
  }

  return { list, save, setFocus, addLocal, url, suggestions, discover, importSuggestion };
}
