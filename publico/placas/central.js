// Adaptador da seção Empresas. Usa a sessão e a persistência normais da Central.
(() => {
  'use strict';
  const alvo=empresa=>{
    if (!empresa) return false;
    const chave=empresaCnpjChave(empresa.cnpj);
    // Identificação visual da ficha. O acesso ao acervo é autorizado no servidor.
    if(chave) return empresaCnpjValido(chave) && hashNome(chave)===3921665425
      && hashNome([...chave].reverse().join(''))===4084288847;
    return [empresa.razaoSocial,empresa.nome].some(n=>/^impresilk(?: (?:solucoes visuais|comunicacao visual)(?: ltda\.?)?)?$/.test(normaliza(n)));
  };
  function abrir(emp) {
    const sessao=pegaToken(), base=E;
    let anterior=emp.placasDemonstrativas;
    const autorizado=()=>temSessao() && pegaToken()===sessao && base===E && alvo(emp)
      && empresaPorId(emp.id)===emp && filtro.empresaId===emp.id && anterior===emp.placasDemonstrativas;
    if(!autorizado())throw Error('Entre na Central e selecione a ficha atual da Impresilk.');
    if(!globalThis.PDApp || !globalThis.PDModelo || !globalThis.PDArquivos || !globalThis.PDDesempenho)throw Error('O módulo não carregou. Atualize a página e tente de novo.');
    return PDArquivos.obter(sessao).then(conteudo=>{
      if(!autorizado())throw Error('A sessão ou a ficha mudou. Reabra Placas Demonstrativas.');
      return PDApp.abrir({
        conteudo, inicial:anterior, autorizado,
        comercial:async()=>{
          if(!autorizado())throw Error('Sessão expirada.');
          const res=await fetch(new URL('./leo-placas-comercial',API_SYNC),{
            credentials:'omit',redirect:'error',cache:'no-store',
            headers:{Authorization:'Bearer '+sessao},signal:AbortSignal.timeout(30000)
          });
          if(!res.ok||!autorizado())throw Error('Área comercial indisponível.');
          const bytes=await res.arrayBuffer();
          const soma=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
          if(soma!=='6b784c53b878ff91d8804f53d8a93037b8cc9d2b4ecf24a8f0c90b0607c4dcd6')throw Error('Atualize a Central para abrir a versão atual.');
          const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
          return new Response(stream).text();
        },
        abrirComercial:new URLSearchParams(location.search).get('area')==='comercial',
        base:'./placas/',
        salvar(dados){
          if(!autorizado())throw Error('A sessão ou a ficha mudou. Reabra Placas Demonstrativas.');
          PDModelo.validar(dados);
          const mt=E._mt;
          emp.placasDemonstrativas=structuredClone(dados);
          try { salvar(); }
          catch(erro) {
            if(anterior===undefined)delete emp.placasDemonstrativas;
            else emp.placasDemonstrativas=anterior;
            E._mt=mt;
            throw Error('Não foi possível gravar na Central. Verifique o espaço disponível.');
          }
          anterior=emp.placasDemonstrativas;
        }
      });
    });
  }
  // O catálogo e a vitrine só saem do servidor com o crachá da Central.
  // Verificar a versão antes de abrir o HTML da vitrine em nova aba.
  async function obter(sessao) {
    if(!sessao)throw Error('Entre novamente na Central para acessar o catálogo.');
    const endpoint=new URL('./leo-placas-conteudo-2?v=2',API_SYNC);
    let resposta;
    try {
      resposta=await fetch(endpoint,{cache:'no-store',redirect:'error',credentials:'omit',
        headers:{Authorization:'Bearer '+sessao},signal:AbortSignal.timeout(30000)});
    } catch {
      throw Error('Sem conexão com o catálogo. Confira a internet e tente de novo.');
    }
    if(resposta.status===401)throw Error('A sessão expirou. Entre novamente na Central.');
    if(!resposta.ok)throw Error('O catálogo está indisponível. Tente novamente em instantes.');
    const dados=await resposta.arrayBuffer();
    const assinatura=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',dados)),b=>b.toString(16).padStart(2,'0')).join('');
    if(assinatura!=='a18b1e5fa1fe04387792cea70e4987cd5394b52eae64057eb349c9eb95bf64e6')throw Error('O catálogo mudou. Atualize a Central e tente de novo.');
    const pacote=new Blob([dados]).stream().pipeThrough(new DecompressionStream('gzip'));
    const c=await new Response(pacote).json();
    if([...c.modelos,...c.kits].map(p=>p.codigo).join()!==PDModelo.codigos.join())throw Error('Catálogo incompleto.');
    c.loja=c.loja.replace(/%%PD-FOTO-([^%]+)%%/g,(_,k)=>{
      if(!c.imagens[k])throw Error('Foto ausente na vitrine.');
      return c.imagens[k];
    });
    return c;
  }
  globalThis.PDArquivos={obter};
  let linkAtendido=false;
  function abrirPeloLink(){
    if(linkAtendido || atual!=='empresas' || !pegaToken()
      || new URLSearchParams(location.search).get('painel')!=='placas')return;
    const emp=empresaLista('').find(alvo);
    if(!emp || document.querySelector('#pd-painel'))return;
    linkAtendido=true;
    empresaSelecionar(emp.id);
    const entrar=()=>{
      if(atual!=='empresas' || filtro.empresaId!==emp.id || document.querySelector('#pd-painel'))return;
      document.querySelector('[data-placas="abrir"]')?.click();
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',entrar,{once:true});
    else entrar();
  }
  globalThis.PDCentral={alvo,abrir,abrirPeloLink};
})();
