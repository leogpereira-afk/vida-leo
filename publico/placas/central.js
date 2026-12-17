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
        conteudo, inicial:anterior, autorizado, base:'./placas/',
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
    const endpoint=new URL('./leo-placas-conteudo',API_SYNC);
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
    if(assinatura!=='047147984d9a428dc02c748fc68d709c97b265a55cc582df76b0beb1c985dd21')throw Error('O catálogo mudou. Atualize a Central e tente de novo.');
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
  globalThis.PDCentral={alvo,abrir};
})();
