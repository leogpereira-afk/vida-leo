import { createLeadershipDrive } from './drive.js';
import { createLeadershipStore } from './store.js';
import { mountLeadershipHub } from './hub.js?v=8400b000bf50';
import { createViradaStore } from './model.js?v=9075052a1f8d';
import { importarPrevia } from './importar-previa.js';

// The current account selects the local library. Drive authorizes each remote read.
function contaDaBiblioteca(sessao, local) {
  if (local && !sessao) return 'desenvolvimento-local';
  try {
    const payload = sessao.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), char => char.charCodeAt(0));
    const conta = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof conta.sub === 'string' && conta.sub.trim()) return 'conta.' + conta.sub.trim().toLowerCase();
  } catch {
    // Expired or incomplete browser sessions should not open a shared fallback library.
  }
  throw new Error('Entre novamente na Central para abrir seus materiais.');
}

export async function montarLideranca(pagina, { sessao, local, listar }) {
  const namespace = contaDaBiblioteca(sessao, local);
  const api = createLeadershipStore({ namespace, ...createLeadershipDrive(listar) });
  const art = Object.fromEntries(['oficina','conferencia','silk','auditorio','inteligencia'].map(name =>
    [name,new URL('./imagens/'+name+'.webp',import.meta.url).href]));
  const program = createViradaStore(namespace);
  const portraits = await program.loadPortraits();
  if (!pagina.isConnected) return;
  return mountLeadershipHub(pagina, {library:api, program, art, portraits,
    async onImportPreview(file) {
      await importarPrevia(file, {program, library:api});
      Object.assign(portraits, await program.loadPortraits());
    },
  });
}
