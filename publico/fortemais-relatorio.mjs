/* Relatório vetorial da ficha executiva. O gerador só recebe a ficha atual e
   os arquivos escolhidos. Não consulta o armazenamento nem envia dados. */
import {PDFDocument, StandardFonts, PageSizes, rgb} from './vendor/pdf-lib-1.17.1/pdf-lib.min.mjs';

const dinheiro = v => v==null ? '—' : v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replaceAll('\u00a0',' ');
const taxa = v => v==null ? '—' : v.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
const prazo = v => v>0 ? v.toLocaleString('pt-BR')+(v===1?' mês':' meses') : '—';
const data = v => v ? v.split('-').reverse().join('/') : '—';
const estilos = {
  base:['Base',1,0], menos:['Venda -10%',.9,0],
  mais:['Venda +10%',1.1,0], prazo:['Prazo +3 meses',1,3]
};
const tinta=rgb(.055,.055,.066), texto=rgb(.24,.24,.27), cinza=rgb(.34,.34,.38),
      claro=rgb(.966,.967,.976), linha=rgb(.865,.865,.89), branco=rgb(1,1,1),
      vermelho=rgb(.93,.11,.14), vinho=rgb(.73,.055,.09), rosa=rgb(1,.95,.95);
const [W,H]=PageSizes.A4;
const M=36,L=W-2*M,limite=H-61;

export async function relatorio({modelo,ficha,logo,em,imagens=[],cenario='base'}) {
  const f=modelo.validar(structuredClone(ficha));
  const base=modelo.calcular(f);
  const [nome,fator,atraso]=estilos[cenario]||estilos.base;
  const simulacao=cenario!=='base';
  const r=simulacao?modelo.cenario(f,fator,atraso):base;
  const inv=modelo.investimento({...f,vgv:r.vgv,meses:r.meses});
  const dist=modelo.distribuir(f,r);
  const doc=await PDFDocument.create();
  doc.setTitle('Previsão de rentabilidade | '+f.nome);
  doc.setAuthor('Fortemais Construtora');
  const regular=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const marca=await doc.embedPng(logo);
  const codigos=new Set(regular.getCharacterSet());
  const limpar=v=>Array.from(String(v??'').normalize('NFC').replace(/\s+/g,' ').trim(),c=>codigos.has(c.codePointAt(0))?c:'-').join('');
  let page,y;
  function caixa(x,top,w,h,cor) {
    page.drawRectangle({x,y:H-top-h,width:w,height:h,color:cor});
  }
  function escrever(v,x,top,tam=10,fonte=regular,cor=tinta,largura=L,direita=false) {
    const t=limpar(v);
    if(!t)return;
    const medida=fonte.widthOfTextAtSize(t,tam);
    const size=Math.min(tam,tam*largura/medida);
    const dx=direita?largura-fonte.widthOfTextAtSize(t,size):0;
    page.drawText(t,{x:x+dx,y:H-top-size,font:fonte,size,color:cor});
  }
  function quebrar(v,w,tam,fonte=regular) {
    const linhas=[];
    let atual='';
    for(const palavra of limpar(v).split(' ')){
      const proxima=atual?atual+' '+palavra:palavra;
      if(fonte.widthOfTextAtSize(proxima,tam)<=w){atual=proxima;continue;}
      if(atual)linhas.push(atual);
      atual='';
      for(const c of palavra) {
        if(fonte.widthOfTextAtSize(atual+c,tam)>w){linhas.push(atual);atual='';}
        atual+=c;
      }
    }
    if(atual)linhas.push(atual);
    return linhas;
  }
  function cabecalho(assunto) {
    page=doc.addPage([W,H]);
    caixa(0,0,W,56,tinta);
    caixa(0,0,6,56,vermelho);
    const fator=109/marca.width;
    page.drawImage(marca,{x:M,y:H-28-marca.height*fator/2,width:109,height:marca.height*fator});
    escrever(assunto.toUpperCase(),M+145,16,9,bold,branco,L-145,true);
    escrever('Emitido em '+data(em),M+145,30,8.5,regular,linha,L-145,true);
    y=77;
  }
  function tema(v,sub) {
    for(const t of quebrar(v,L,23,bold)){
      if(y+30>limite)cabecalho('Previsão de rentabilidade');
      escrever(t,M,y,23,bold);y+=27;
    }
    y+=4;
    if(sub){escrever(sub,M,y,10,regular,cinza);y+=16;}
    y+=14;
  }
  function nova(secao='Previsão de rentabilidade') {
    cabecalho(secao);
    escrever(f.nome,M,y,13,bold,tinta,L-155);
    escrever(simulacao?'Simulação  /  '+nome:'Cenário base',M+L-155,y+2,9,bold,vinho,155,true);
    y+=30;
  }
  function espaco(h){if(y+h>limite)nova();}
  function secao(titulo,min=50){
    espaco(28+min);
    caixa(M,y+2,3,14,vermelho);
    escrever(titulo,M+10,y-1,13,bold,tinta,L-10);
    y+=24;
  }
  function nota(v,cor=cinza) {
    for(const t of quebrar(v,L,9.3)) {espaco(14);escrever(t,M,y,9.3,regular,cor);y+=13;}
    y+=6;
  }
  function faixa(itens) {
    espaco(71);
    const w=L/itens.length;
    for(const [i,[rotulo,v,destaque]] of itens.entries()){
      const x=M+i*w;
      caixa(x,y,w,58,destaque?tinta:claro);
      if(destaque)caixa(x,y,3,58,vermelho);
      else if(i>0)caixa(x,y+11,.7,36,linha);
      escrever(rotulo,x+12,y+10,9.5,regular,destaque?branco:texto,w-20);
      escrever(v,x+12,y+25,16,bold,destaque?branco:tinta,w-22);
    }
    y+=74;
  }
  // A mesma grade é usada no cabeçalho e no corpo, inclusive em páginas de continuação.
  function tabela(titulo,colunas,linhas,larguras,alinhar=[0]) {
    const ws=larguras.map(n=>L*n/100);
    function desenhar(celulas,tipo=''){
      const cab=tipo==='cab',especial=tipo==='total',atual=tipo==='atual';
      const tam=cab?8.8:9.8,fonte=cab||especial||atual?bold:regular;
      const partes=celulas.map((c,i)=>alinhar.includes(i)?quebrar(c,ws[i]-16,tam,fonte):[c]);
      const qtd=Math.max(1,...partes.map(a=>a.length));
      let pos=0;
      while(pos<qtd) {
        if(!cab && y+24>limite){nova();topo(true);}
        const n=Math.max(1,Math.min(qtd-pos,Math.floor((limite-y-11)/13)));
        const h=11+n*13;
        if(cab||especial||atual)caixa(M,y,L,h,atual?rosa:claro);
        let x=M;
        partes.forEach((ls,i)=>{
          const esquerda=alinhar.includes(i);
          for(const [j,v] of ls.slice(pos,pos+n).entries()){
            const cor=atual?vinho:cab?cinza:especial||i===celulas.length-1?tinta:texto;
            escrever(v,x+8,y+5.5+j*13,tam,(!cab&&i===celulas.length-1)?bold:fonte,cor,ws[i]-16,!esquerda);
          }
          x+=ws[i];
        });
        y+=h;caixa(M,y-.6,L,.6,linha);pos+=n;
      }
    }
    function topo(seg){
      secao(titulo+(seg?' · continuação':''),Math.min(3,linhas.length+1)*24);
      desenhar(colunas,'cab');
    }
    topo(false);
    for(const item of linhas)desenhar(item.valores||item,item.tipo);
    y+=12;
  }
  async function incluirImagem(item,numero){
    cabecalho('Perspectivas 3D');
    const img=item.tipo==='png'?await doc.embedPng(item.dados):await doc.embedJpg(item.dados);
    const area=504,escala=Math.min(L/img.width,area/img.height);
    const w=img.width*escala,h=img.height*escala;
    caixa(M,y,L,area,claro);
    page.drawImage(img,{x:M+(L-w)/2,y:H-y-(area+h)/2,width:w,height:h});
    y+=area+9;
    escrever(item.legenda||'Perspectiva '+String(numero).padStart(2,'0'),M,y,9.5,regular,cinza,L-120);
    escrever('Imagem ilustrativa',M+L-118,y,9.5,regular,cinza,118,true);
    y+=36;
    caixa(M,y,34,3,vermelho);y+=13;
    escrever('PREVISÃO DE RENTABILIDADE',M,y,10,bold,vinho);y+=18;
    escrever(f.nome,M,y,26,bold,tinta,L);y+=39;
    escrever([f.status,prazo(r.meses),simulacao?'Simulação · '+nome:'Cenário base'].filter(Boolean).join('   /   '),M,y,11,regular,cinza);
  }
  if(imagens.length)await incluirImagem(imagens[0],1);
  cabecalho('Previsão de rentabilidade');
  tema(f.nome,[f.status,prazo(r.meses),simulacao?'Simulação · '+nome:'Cenário base'].filter(Boolean).join('   /   '));
  faixa([['Venda prevista',dinheiro(r.vgv)],['Custo total',dinheiro(r.custo)],[r.lucro<0?'Prejuízo previsto':'Lucro líquido previsto',dinheiro(r.lucro),true]]);
  if(r.falta.length)nota('Previsão incompleta. Falta informar '+r.falta.join(', ')+'. Os traços indicam valores indisponíveis.',vinho);
  const custos=r.linhasCustos.map(x=>[x.nome,
    ['documentacao','comissao','imposto'].includes(x.id)?taxa(x.percentual):'',
    dinheiro(x.dinheiro)]);
  custos.push({tipo:'total',valores:['Custo total','',dinheiro(r.custo)]});
  tabela('Valores do projeto',['Descrição','% da venda','Valor'],custos,[49,19,32]);
  if(dist.linhas.length) {
    const rows=dist.linhas.map(i=>[i.nome,dinheiro(i.aporte),taxa(i.pct),dinheiro(i.lucro),dinheiro(i.totalReceber)]);
    const total=dist.linhas.every(i=>i.totalReceber!=null)?dist.linhas.reduce((s,x)=>s+x.totalReceber,0):null;
    rows.push({tipo:'total',valores:['Total',dinheiro(dist.capital),taxa(dist.total),dinheiro(dist.distribuido),dinheiro(total)]});
    tabela('Investidores',['Investidor','Aporte','Cota',r.lucro<0?'Prejuízo':'Lucro','Total a receber'],rows,[28,20,10,20,22]);
    nota((dist.modo==='aportes'?'Divisão proporcional aos aportes.':'Divisão por percentuais acordados.')+' O total a receber inclui a devolução do aporte.'+
      (dist.completo?'':' Cotas a conferir. Saldo de '+taxa(dist.pendente)+' do resultado.'),dist.completo?cinza:vinho);
  }else nota('Distribuição entre investidores ainda não definida.');
  if(r.avisoCapital)nota(r.avisoCapital,vinho);
  faixa([['Margem sobre a venda',taxa(r.margem)],['Retorno sobre o custo',taxa(r.roiCusto)],['ROI no período',taxa(r.roi)]]);
  nota('A margem considera o valor de venda. O retorno sobre o custo usa o orçamento total. O ROI considera o capital investido.');

  cabecalho('Análise do investimento');
  tema('Prazo e retorno',f.nome+'   /   '+(simulacao?'Simulação · '+nome:'Cenário base'));
  faixa([['Capital investido',dinheiro(r.capital)],['Capital + resultado',dinheiro(inv.retorno)],['Venda de equilíbrio',dinheiro(r.equilibrio)]]);
  const comparativo=Object.entries(estilos).map(([id,[rotulo,venda,meses]])=>{
    const c=id==='base'?base:modelo.cenario(f,venda,meses);
    return {tipo:id===cenario?'atual':'',valores:[rotulo,prazo(c.meses),dinheiro(c.vgv),dinheiro(c.lucro),taxa(c.roi),taxa(c.anual)]};
  });
  tabela('Cenários',['Cenário','Prazo','Venda','Resultado','ROI','ROI anual'],comparativo,[19,14,21,21,12,13]);
  const variaveis=base.linhasCustos.filter(x=>x.tipo==='pct'&&x.valor>0).map(x=>x.nome.toLowerCase());
  nota(variaveis.length?'Acompanham o preço de venda os custos lançados em percentual ('+variaveis.join(', ')+'). Os demais permanecem fixos.':'Os custos desta ficha estão fixos em reais. A variação do prazo mantém o orçamento.');
  const tempos=inv.comparacao.map(x=>({tipo:x.meses===r.meses?'atual':'',valores:[prazo(x.meses),taxa(x.roi),taxa(x.anual)]}));
  tabela('Retorno por prazo',['Prazo de investimento','ROI no período','Equivalente anual'],tempos,[48,25,27]);
  nota('Com o mesmo capital e resultado, o prazo altera a taxa anual equivalente. Para o prazo selecionado, a taxa mensal equivalente é '+taxa(inv.mensal)+'.',cinza);
  tabela('Taxa interna de retorno',['Método','Período considerado','TIR anual'],[
    ['Retorno no final',inv.fim?data(inv.inicio)+' a '+data(inv.fim):'Datas incompletas',taxa(inv.tirSimulada)],
    ['Fluxos datados',inv.diasFluxo==null?'Fluxos incompletos':inv.diasFluxo+' dias',taxa(r.tir)]
  ],[37,43,20],[0,1]);
  nota('O retorno no final simula um aporte inicial e um único recebimento no vencimento. A TIR dos fluxos usa os movimentos datados, com base de 365 dias.'+(r.tir===null?' '+r.tirMotivo:''));
  if((f.fluxos||[]).length) {
    const fs=[...f.fluxos].sort((a,b)=>String(a.data).localeCompare(String(b.data)));
    tabela('Movimentos da base',['Data','Movimento','Investidor ou origem','Valor'],fs.map(x=>[data(x.data),x.tipo==='aporte'?'Aporte':'Recebimento líquido',dist.linhas.find(i=>i.id===x.investidorId)?.nome||x.socio||'—',dinheiro(modelo.n(x.valor))]),[17,26,34,23],[0,1,2]);
    if(simulacao)nota('Os movimentos acima pertencem ao cadastro original. Os valores simulados aparecem no comparativo de cenários.');
  }
  const extras=[
    ['Custo realizado',f.realizado],['Execução física',f.executado,taxa],
    ['Vendido',f.vendido,taxa],['Saldo contratual a receber',f.saldoReceber],
    ['Aporte total contratado',f.patrimonial?.aporteTotal],['Aporte ainda a fazer',f.patrimonial?.aporteResidual],
    ['Previsão patrimonial de recebimento',f.patrimonial?.previsao]
  ].filter(([,v])=>modelo.n(v)!==null);
  if(extras.length)tabela('Andamento e patrimônio',['Descrição','Valor'],extras.map(([t,v,fmt=dinheiro])=>[t,fmt(modelo.n(v))]),[62,38]);
  for(let i=1;i<imagens.length;i++)await incluirImagem(imagens[i],i+1);
  const paginas=doc.getPages();
  paginas.forEach((p,i)=>{
    page=p;
    caixa(M,H-44,L,.7,linha);
    caixa(M,H-44,20,1.5,vermelho);
    escrever('Fortemais Construtora   /   Projeção sujeita a alterações',M,H-32,8.5,regular,cinza,L-75);
    escrever(String(i+1).padStart(2,'0')+'   /   '+String(paginas.length).padStart(2,'0'),W-M-65,H-32,9,bold,tinta,65,true);
  });
  return doc.save();
}
