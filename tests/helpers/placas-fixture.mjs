// Apenas referências aceitas pelo validador público. As descrições, combinações,
// preferências e imagens vazias são locais aos testes e não usam o acervo privado.
const vazio='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');
const categorias={
  PDP:'Pisos e Revestimentos',PDE:'Enxoval',PDF:'Fachadas',PDTI:'Tintas',
  PDC:'Cortinas',PDM:'Mesas e Bancadas',PDA:'Armários',PDDO:'Decks'
};
const composicoes=[
  ['PDP04','PDP05'],['PDP04','PDE01','PDP09'],['PDP12','PDA01'],
  ['PDF01','PDA02'],['PDTI01','PDM01'],['PDC01','PDM02'],
  ['PDA03','PDE02'],['PDDO01','PDM04']
];
function produto(codigo,categoria){
  const tamanhos=[15,30,40];
  return {
    codigo,categoria,tamanhos,imagem:'teste/'+codigo+'.svg',
    ambiente:'Exemplo '+codigo,descricao:'Descrição de teste, com acentuação.',
    variantes:tamanhos.map(ladoCm=>({sku:codigo+'-'+ladoCm,ladoCm}))
  };
}
export function placasFixture(M){
  const modelos=[],kits=[];
  for(const codigo of M.codigos){
    const prefixo=codigo.slice(0,-2);
    if(prefixo==='KIT'){
      const codigos=[...composicoes[Number(codigo.slice(-2))-1]];
      kits.push({...produto(codigo,'Kits'),codigos,nome:'Conjunto '+codigo,publico:'Teste',hipotese:'Exemplo'});
    }else modelos.push({...produto(codigo,categorias[prefixo]),pagina:1});
  }
  const imagens={'logo.svg':vazio};
  for(const p of [...modelos,...kits])imagens[p.imagem]=vazio;
  const marcas=Array.from({length:4},(_,i)=>({
    id:'opcao'+i,nome:'Opção '+i,logo:vazio,icone:vazio,fundo:'#fff',cor:'#000',
    frase:'Teste',ideia:'Exemplo',publico:'Teste',perfil:'Exemplo'
  }));
  return {modelos,kits,marcas,imagens,conceito:vazio,loja:'<title>Teste</title>',
    atendimento:'Teste',testes:'Casos fictícios',instagram:'Exemplo',
    csvKits:['SKU,Exibir na loja',...kits.flatMap(k=>k.variantes.map(v=>v.sku+',NÃO'))].join('\r\n')};
}
