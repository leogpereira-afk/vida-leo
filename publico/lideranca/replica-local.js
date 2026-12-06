// Keep the local CAS token in the existing database so every tab observes it in the same transaction.
const revisionKey = '__lideranca_replica_local_v1';

export function idbRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function keyOf(collection, row) {
  return collection === 'activity' ? row.sequence : row.id;
}

export function validateReplica(data, names) {
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).length !== names.length || !names.every(name => Array.isArray(data[name]))) {
    throw new Error('O conteúdo recebido está incompleto. A cópia neste aparelho foi preservada.');
  }
  for (const name of names) {
    const keys = new Set();
    for (const row of data[name]) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Registro de sincronização inválido.');
      const key = keyOf(name, row);
      const validKey = name === 'activity' ? Number.isSafeInteger(key) && key > 0 : typeof key === 'string' && !!key;
      if (!validKey || keys.has(key) || (name === 'settings' && key === revisionKey)) {
        throw new Error('Identificador de sincronização inválido ou repetido.');
      }
      if (name === 'files' && !(row.blob instanceof Blob)) throw new Error('Um anexo ainda não foi recebido por inteiro.');
      keys.add(key);
    }
  }
}

// Legacy tabs can still write without updating the token. Locally attached files always have an immutable ID.
function sameStoredValue(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (left instanceof Blob || right instanceof Blob) {
    return left instanceof Blob && right instanceof Blob && left.size === right.size && left.type === right.type;
  }
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && sameStoredValue(left[key], right[key]));
}

export function createLocalReplica(db, dbName, names) {
  const revisions = new WeakMap();
  const writes = new WeakSet();
  const listeners = new Set();
  const channelName = 'lideranca-alterada.' + dbName;
  let channel;
  function dispatch() {
    for (const listener of listeners) {
      // Notification failures must not turn committed transactions into rejected edits.
      try { listener(); } catch (error) { console.error('Falha ao avisar sobre a atualização local.', error); }
    }
  }
  function storageChanged(event) { if (event.key === channelName && event.newValue) dispatch(); }
  function onChange(listener) {
    if (typeof listener !== 'function') throw new TypeError('Informe uma função para receber as alterações.');
    if (!listeners.size && typeof window !== 'undefined') {
      if (typeof BroadcastChannel === 'function') {
        channel = new BroadcastChannel(channelName);
        channel.onmessage = dispatch;
      } else {
        window.addEventListener('storage', storageChanged);
        window.addEventListener(channelName, dispatch);
      }
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size || typeof window === 'undefined') return;
      channel?.close(); channel = undefined;
      window.removeEventListener('storage', storageChanged);
      window.removeEventListener(channelName, dispatch);
    };
  }
  function changed() {
    if (typeof window === 'undefined') { dispatch(); return; }
    try {
      if (typeof BroadcastChannel === 'function') {
        const sender = channel || new BroadcastChannel(channelName);
        sender.postMessage(true);
        if (!channel) sender.close();
        dispatch();
      } else {
        window.dispatchEvent(new Event(channelName));
        localStorage.setItem(channelName, crypto.randomUUID());
      }
    } catch (error) { console.error('Não foi possível avisar as outras abas.', error); }
  }
  function write(req) {
    writes.add(req.transaction);
    return idbRequest(req);
  }
  async function transaction(stores, mode, work) {
    const scope = mode === 'readwrite' ? [...new Set([...stores, 'settings'])] : stores;
    const tx = (await db()).transaction(scope, mode);
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('A alteração local não foi salva.'));
    });
    let result;
    try {
      result = await work(tx);
      if (writes.has(tx)) await idbRequest(tx.objectStore('settings').put({id:revisionKey, value:crypto.randomUUID()}));
      await done;
    } catch (error) {
      try { tx.abort(); } catch { /* Transaction already ended. */ }
      await done.catch(() => {});
      throw error;
    }
    if (writes.has(tx)) changed();
    return result;
  }
  async function readAll(tx) {
    const entries = await Promise.all(names.map(async name => [name, await idbRequest(tx.objectStore(name).getAll())]));
    const data = Object.fromEntries(entries);
    const marker = data.settings.find(row => row.id === revisionKey);
    data.settings = data.settings.filter(row => row.id !== revisionKey);
    revisions.set(data, marker?.value || '');
    return data;
  }
  function exportReplica() { return transaction(names, 'readonly', readAll); }
  async function applyReplica(data, expectedLocal) {
    validateReplica(data, names);
    const expected = expectedLocal ?? await exportReplica();
    if (!revisions.has(expected)) throw new Error('Leia novamente a cópia local antes de sincronizar.');
    return transaction(names, 'readwrite', async tx => {
      const current = await readAll(tx);
      if (revisions.get(current) !== revisions.get(expected) || !sameStoredValue(current, expected)) return false;
      for (const name of names) {
        const store = tx.objectStore(name);
        if (name !== 'files' && sameStoredValue(current[name], data[name])) continue;
        if (!current[name].length && !data[name].length) continue;
        await idbRequest(store.clear());
        for (const row of data[name]) await idbRequest(store.add(row));
      }
      // Advance CAS for other in-flight hydrations, without queuing a second cloud upload.
      await idbRequest(tx.objectStore('settings').put({id:revisionKey, value:crypto.randomUUID()}));
      return true;
    });
  }
  return {write, transaction, exportReplica, applyReplica, onChange};
}
