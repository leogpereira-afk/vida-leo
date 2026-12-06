const roteiro = [
  {label:'A Virada · 90 dias', title:'Liderar começa no trabalho real.', text:'Escolha com a equipe uma situação em que a informação se perde e o trabalho precisa ser refeito.', question:'Qual retrabalho mais se repetiu nesta semana?', image:'oficina'},
  {label:'Dias 1–30 · Clareza', title:'Combine o que precisa mudar.', text:'Comece por uma O.S. Combine quem confere as medidas, quem aprova a arte e qual registro acompanha a ordem até a produção.', question:'Que informação precisa chegar certa já na primeira vez?', image:'conferencia'},
  {label:'Dias 31–60 · Prática', title:'Teste a mudança em uma entrega.', text:'Registre uma missão com responsável e prazo. Na próxima entrega, reúna a evidência e descreva o que aconteceu.', question:'O que vamos observar para saber se a mudança funcionou?', image:'oficina'},
  {label:'Dias 61–90 · Evolução', title:'Confira o resultado e ensine a equipe.', text:'O acompanhador ou a direção confere a evidência e o resultado. Cada missão validada vale 10 XP. Escolham a prática que vale repetir no próximo ciclo.', question:'Quem já consegue ensinar essa melhoria a outra pessoa?', image:'silk'},
];
export function apresentarCiclo(parent,art,trigger=document.activeElement) {
  const dlg=document.createElement('dialog');dlg.className='lh-slides';dlg.setAttribute('aria-label','Apresentação do ciclo A Virada');
  dlg.innerHTML='<div class="lh-slide-frame"><img alt=""><div class="lh-slide-copy"><span></span><h2></h2><p></p><strong></strong></div><button class="lh-close" type="button" aria-label="Fechar apresentação">×</button></div><footer><span aria-live="polite"></span><div><button type="button">Anterior</button><button type="button">Próximo</button></div></footer>';
  const [close,back,forward]=dlg.querySelectorAll('button');let active=0;
  const title=dlg.querySelector('.lh-slide-copy h2');title.tabIndex=-1;
  const counter=dlg.querySelector('footer span');counter.setAttribute('aria-atomic','true');
  function dismiss(){if(dlg.open)dlg.close();}
  function paint(index) {
    active=Math.min(roteiro.length-1,Math.max(0,index));const row=roteiro[active];
    dlg.querySelector('img').src=art[row.image];dlg.querySelector('.lh-slide-frame').dataset.picture=row.image;
    for(const [tag, key] of [['span','label'],['h2','title'],['p','text'],['strong','question']])dlg.querySelector('.lh-slide-copy '+tag).textContent=row[key];
    counter.textContent='A Virada  /  '+(active+1)+' de '+roteiro.length;
    back.disabled=active===0;forward.textContent=active===roteiro.length-1?'Concluir':'Próximo';
  }
  close.onclick=dismiss;back.onclick=()=>paint(active-1);forward.onclick=()=>active===roteiro.length-1?dismiss():paint(active+1);
  dlg.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
    if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home')paint(0);
    else if(e.key==='End')paint(roteiro.length-1);
    else paint(active+(e.key==='ArrowRight'?1:-1));
    title.focus({preventScroll:true});
  });
  dlg.addEventListener('close',()=>{
    dlg.remove(); if(trigger?.isConnected)trigger.focus({preventScroll:true});
  },{once:true});
  parent.append(dlg);paint(0);dlg.showModal();title.focus({preventScroll:true});
  return dismiss;
}
