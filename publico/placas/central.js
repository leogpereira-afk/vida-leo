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
    const autorizado=()=>!!sessao && temSessao() && pegaToken()===sessao && base===E && alvo(emp)
      && empresaPorId(emp.id)===emp && filtro.empresaId===emp.id && anterior===emp.placasDemonstrativas;
    if(!autorizado())throw Error('Entre na Central e selecione a ficha atual da Impresilk.');
    if(!globalThis.PDApp || !globalThis.PDModelo || !globalThis.PDArquivos || !globalThis.PDDesempenho || !globalThis.PDOperacao)throw Error('O módulo não carregou. Atualize a página e tente de novo.');
    const historia=d=>JSON.stringify([d.pedidos,d.itens]);
    const original=historia(anterior??PDModelo.inicial());
    async function transacao(comando,revisao){
      const conferirSessao=()=>{
        if(!autorizado())throw Error('A sessão ou a ficha mudou. Reabra Placas Demonstrativas.');
      };
      conferirSessao();
      const leitura=comando===undefined;
      if(!leitura && (!comando||typeof comando!=='object'||Array.isArray(comando)||!Number.isSafeInteger(revisao)||revisao<0))
        throw Error('Informe um comando com a revisão atual do CRM.');
      let resposta,dados;
      try{
        resposta=await fetch(API_SYNC,{
          method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
          headers:{Authorization:'Bearer '+sessao,'Content-Type':'application/json'},
          body:JSON.stringify(leitura?{acao:'placasCrm'}:{acao:'placasCrm',comando,revisao}),
          signal:AbortSignal.timeout(30000)
        });
        dados=await resposta.json();
      }catch{
        throw Error('Sem confirmação do servidor. Atualize o CRM antes de tentar novamente.');
      }
      conferirSessao();
      if(!resposta.ok){
        const mensagem=[400,401,409,413,422,503].includes(resposta.status) && typeof dados?.erro==='string' && dados.erro;
        throw Object.assign(Error(mensagem||'CRM indisponível. Confira a sessão e atualize antes de continuar.'),{status:resposta.status});
      }
      if(resposta.status!==200 || !Number.isSafeInteger(dados?.revisao)||dados.revisao<0 ||
        (!leitura && dados.revisao!==revisao+1)||Object.keys(dados).length!==4||
        !['crm_oportunidades','itens_por_pedido','eventos'].every(k=>Array.isArray(dados[k])))
        throw Error('Resposta do CRM inválida. Atualize e confira os dados na origem.');
      return dados;
    }
    async function pla(acao,dados={}){
      if(!autorizado())throw Error('Sessão expirada.');
      const campos={regressao:[],painel:[],assumir:['ref','versao','evento','fase','revisao'],versoes:['ref'],status:[],pausar:['canal'],retomar:['canal'],simular:['canal','exemplo']};
      if(!Object.hasOwn(campos,acao)||!dados||typeof dados!=='object'||Array.isArray(dados)
        ||Object.keys(dados).length!==campos[acao].length||!campos[acao].every(k=>Object.hasOwn(dados,k))
        ||(campos[acao].includes('canal')&&!['wa','ig'].includes(dados.canal))
        ||(acao==='simular'&&!['pisos','kit','financeiro','espessura'].includes(dados.exemplo)))
        throw Error('Escolha um canal ou exemplo válido.');
      const corpo={acao};
      for(const k of campos[acao])corpo[k]=dados[k];
      const resposta=await fetch(new URL('./leo-placas-pla/admin',API_SYNC),{
        method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        headers:{Authorization:'Bearer '+sessao,'Content-Type':'application/json'},
        body:JSON.stringify(corpo),signal:AbortSignal.timeout(30000)
      });
      if(!resposta.ok||!autorizado())throw Error('Não foi possível consultar o Plá.');
      const retorno=await resposta.json();
      if(!autorizado())throw Error('Sessão expirada.');
      return retorno;
    }
    return PDArquivos.obter(sessao).then(conteudo=>{
      if(!autorizado())throw Error('A sessão ou a ficha mudou. Reabra Placas Demonstrativas.');
      return PDApp.abrir({
        conteudo, inicial:structuredClone(anterior), autorizado, transacao, pla,
        comercial:async()=>{
          if(!autorizado())throw Error('Sessão expirada.');
          const res=await fetch(new URL('./leo-placas-plano-3mm',API_SYNC),{
            credentials:'omit',redirect:'error',cache:'no-store',
            headers:{Authorization:'Bearer '+sessao},signal:AbortSignal.timeout(30000)
          });
          if(!res.ok||!autorizado())throw Error('Área comercial indisponível.');
          const bytes=await res.arrayBuffer();
          const soma=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
          if(soma!=='13b9d90d31a315cfa00fecad7bf9292316be686a1795a47586b2987f94413f36')throw Error('Atualize a Central para abrir a versão atual.');
          const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
          return new Response(stream).json();
        },
        abrirVendas:new URLSearchParams(location.search).get('area')==='vendas',
        abrirPla:new URLSearchParams(location.search).get('area')==='pla',
        abrirCRM:new URLSearchParams(location.search).get('area')==='crm',
        abrirComercial:new URLSearchParams(location.search).get('area')==='comercial',
        base:'./placas/',
        salvar(dados){
          if(!autorizado())throw Error('A sessão ou a ficha mudou. Reabra Placas Demonstrativas.');
          PDModelo.validar(dados);
          if(historia(dados)!==original)throw Error('Pedidos e fichas do histórico são somente para consulta. Use CRM e pedidos.');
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
  // O acervo privado tem imagens e registros anteriores à linha de 3 mm.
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
    const {catalogo_skus}=await import('./crm-catalogo.mjs');
    return PDOperacao.catalogo(c,catalogo_skus);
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
