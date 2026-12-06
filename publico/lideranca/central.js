import { createLeadershipDrive } from './drive.js';
import { createLeadershipStore } from './store.js?v=2a4f8d45d472';
import { mountLeadershipHub } from './hub.js?v=cd230c246269';
import { createViradaStore } from './model.js?v=026d33e0823f';
import { importarPrevia } from './importar-previa.js';
import { criarPlacarPdg } from './placar-pdg.js?v=bbdbccc1ef35';
import { accountMetadata, createLeadershipSync } from './conta-sync.js?v=13c915482523';

function contaDaBiblioteca(sessao, local) {
  if (local && !sessao) return 'desenvolvimento-local';
  try {
    const payload = sessao.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), char => char.charCodeAt(0));
    const conta = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof conta.sub === 'string' && conta.sub.trim()) return 'conta.' + conta.sub.trim().toLowerCase();
  } catch {
    // Only the backend authorizes access. This key selects the matching local cache.
  }
  throw new Error('Entre novamente na Central para abrir seus materiais.');
}

let active;
export function prepararContaLideranca({sessao, local, lerSessao, endpoint, listar}) {
  const namespace = contaDaBiblioteca(sessao, local);
  if (active?.namespace === namespace) return active;
  active?.sync?.stop();
  active?.placar?.stop();
  const program = createViradaStore(namespace);
  const library = createLeadershipStore({namespace, ...createLeadershipDrive(listar)});
  const account = {
    namespace, program, library, listeners:new Set(), revision:0,
    status:{state:'syncing',message:'Consultando sua conta…'},
  };
  function dispatch(event) {
    for (const listener of [...account.listeners]) listener(event);
  }
  active = account;
  if (!sessao || !endpoint || !lerSessao) return account;
  const request = async body => {
    const current = lerSessao();
    if (!current || contaDaBiblioteca(current, false) !== namespace) {
      throw Object.assign(new Error('Entre novamente na Central para sincronizar.'), {status:401});
    }
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),45000);
    try {
      const response = await fetch(endpoint, {method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+current},
        signal:controller.signal,body:JSON.stringify(body)});
      const result = await response.json().catch(()=>null);
      if (!response.ok || !result || result.erro) {
        throw Object.assign(new Error(result?.erro || 'O servidor não confirmou a sincronização.'),{status:response.status});
      }
      return result;
    } finally {clearTimeout(timeout);}
  };
  const metadata = accountMetadata(namespace);
  const placar = criarPlacarPdg({request,metadata,
    onChange() { account.revision++; dispatch('placar'); },
  });
  account.placar = placar;
  account.program = {...program, snapshot:()=>program.snapshot(placar.enrichPeople),
    placarPdg:true, async atualizarPlacar() {
      if (!await placar.atualizar()) throw new Error('Não foi possível atualizar o placar da Impresilk.');
    }};
  account.sync = createLeadershipSync({namespace,program,library,request,metadata,
    onStatus(status) {account.status=status; dispatch('status');},
    onRemoteChange() {account.revision++; dispatch('remote');},
  });
  Promise.resolve(account.sync.start()).catch(()=>{
    // The persistent queue and the status indicator handle offline or expired sessions.
  });
  return account;
}

export async function montarLideranca(pagina, options) {
  const account = prepararContaLideranca(options);
  const {program,library} = account;
  const art = Object.fromEntries(['oficina','conferencia','silk','auditorio','inteligencia'].map(name =>
    [name,new URL('./imagens/'+name+'.webp',import.meta.url).href]));
  const revision = account.revision;
  const portraits = await program.loadPortraits();
  if (!pagina.isConnected) return;
  const controls = await mountLeadershipHub(pagina,{program,library,art,portraits,cloud:account.sync ? account : null,
    async onImportPreview(file) {
      await importarPrevia(file,{program,library});
      Object.assign(portraits,await program.loadPortraits());
    },
  });
  if (!pagina.isConnected) {controls();return;}
  let closed=false;
  async function update(event) {
    if (closed || !pagina.isConnected) return;
    controls.updateStatus?.();
    if (event === 'remote' || event === 'placar') {
      try {
        if (event === 'remote') Object.assign(portraits,await program.loadPortraits());
        if (!closed) await controls.refresh?.(event);
      } catch { /* The next refresh reads the persisted data again. */ }
    }
  }
  account.listeners.add(update);
  account.placar?.start();
  pagina._liderancaDispose=()=>{closed=true;account.listeners.delete(update);if (!account.listeners.size) account.placar?.stop();controls();};
  await update(revision===account.revision?'status':'remote');
}
