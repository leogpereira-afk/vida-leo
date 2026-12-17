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
  ['PDA03','PDE02'],['PDDO01','PDM04'],['PDP04','PDP09'],
  ['PDA02','PDA04'],['PDM01','PDC01'],['PDDO02','PDF02','PDM03']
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
  const imagem=(tipo,dados)=>'data:image/'+tipo+';base64,'+Buffer.from(dados).toString('base64');
  const posts=[2,3,3].map((n,i)=>({
    titulo:'Carrossel '+(i+1),legenda:'Legenda '+(i+1)+'\n<teste>',
    slides:Array.from({length:n},(_,j)=>({
      arquivo:i+'-'+j+'.jpg',alt:'Texto alternativo '+i+'-'+j,url:imagem('jpeg','tela'+i+'-'+j)
    }))
  }));
  const concorrentes=[
    {nome:'Exemplo Árvore',tipo:'Direto',produto:'Catálogo de MDF',preco:'Sob consulta',site:'https://teste.invalid/produto',
      instagram:'https://www.instagram.com/teste_ficticio/',fonteInstagram:'https://teste.invalid/',nota:'Material de teste',
      responsavel:'Dado excluído',fonteResponsavel:'https://teste.invalid/privado'},
    {nome:'Exemplo B',tipo:'Indireto',produto:'Pisos',preco:'Sem preço',site:'https://outra.invalid/',instagram:'',fonteInstagram:'',nota:'Teste'},
    {nome:'Exemplo C',tipo:'Direto',produto:'<iframe>',preco:'',site:'javascript:alert(1)',
      instagram:'https://instagram.com.exemplo.invalid/teste/',fonteInstagram:'http://inseguro.invalid/',nota:'<script>'}
  ];
  const identidade={assinatura:vazio,clara:vazio,perfil:imagem('png','perfil')};
  return {modelos,kits,identidade,posts,concorrentes,imagens,capa:imagem('jpeg','capa'),conceito:vazio,loja:'<title>Teste</title>',
    lojaUrl:'https://loja.invalid/',atendimento:'Teste',testes:Array.from({length:15},(_,i)=>'Caso '+(i+1)).join('\n'),instagram:'Exemplo',
    csvKits:['SKU,Exibir na loja',...kits.flatMap(k=>k.variantes.map(v=>v.sku+',NÃO'))].join('\r\n')};
}
