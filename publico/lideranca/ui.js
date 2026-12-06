const stages = ['Ideia', 'Em preparação', 'Pronto para aplicar', 'Já aplicado'];
const types = { treinamento: 'Treinamento', palestra: 'Palestra' };

function tag(name, cls, content) {
  const el = document.createElement(name);
  if (cls) el.className = cls;
  if (content != null) el.textContent = content;
  return el;
}

function button(text, fn, cls = '') {
  const el = tag('button', 'lp-btn ' + cls, text);
  el.type = 'button';
  el.addEventListener('click', fn);
  return el;
}

function safeUrl(raw, local = false) {
  try {
    const url = new URL(raw);
    if (url.username || url.password) return '';
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
    if (local && url.protocol === 'blob:') {
      const privateFile = location.protocol === 'file:' && url.href.startsWith('blob:null/');
      if (url.origin === location.origin || privateFile) return url.href;
    }
  } catch {}
  return '';
}

function norm(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function matches(value, keys) {
  return keys.every(key => norm(value).includes(key));
}

function field(caption, element, wide = false) {
  const wrap = tag('label', 'lp-field' + (wide ? ' lp-wide' : ''));
  wrap.append(tag('span', '', caption), element);
  return wrap;
}

function input(type, value = '') {
  const el = tag('input');
  el.type = type;
  el.value = value;
  return el;
}

function select(options, value) {
  const el = tag('select');
  for (const [key, text] of options) el.add(new Option(text, key));
  if (value != null) el.value = value;
  return el;
}

function words(count, one, many) {
  return count + ' ' + (count === 1 ? one : many);
}

function fileKey(f) {
  return f.id || f.url;
}

function sourceTitle(f) {
  return f.title || f.name || 'Material';
}

function bestFile(files) {
  const best = files.find(f => ['apresentacao', 'versao_final', 'principal', 'edicao_visual'].includes(norm(f.role))) ||
    files.find(f => /presentation|powerpoint/.test(f.mimeType || '') || /\.(pptx?|odp)$/i.test(sourceTitle(f))) || files[0];
  return best ? fileKey(best) : '';
}

function notice(text, isError = false) {
  const p = tag('p', 'lp-notice', text);
  p.setAttribute('role', isError ? 'alert' : 'status');
  return p;
}

export async function mountLeadership(root, api, options = {}) {
  const view = tag('section', 'lp-view');
  root.replaceChildren(view);
  view.setAttribute('aria-label', 'Liderança & Palestras');
  const top = tag('header', 'lp-head');
  const heading = tag(options.type ? 'h2' : 'h1', '', 'Liderança & Palestras');
  const actions = tag('div', 'lp-head-actions');
  top.append(heading, actions);
  const compass = tag('section', 'lp-compass');
  const tabs = tag('div', 'lp-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Tipo de material');
  const toolbar = tag('div', 'lp-toolbar');
  const list = tag('div', 'lp-list');
  const status = tag('div', 'lp-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  view.append(top, status, compass, tabs, toolbar, list);
  let state = {items: [], focusId: ''};
  let active = options.type === 'palestra' ? 'palestra' : 'treinamento';
  let query = '';
  let stage = '';
  let modal = null;
  let revision = 0;

  function say(text) { status.textContent = text; }

  function safeMessage(err) {
    return err && err.message ? String(err.message) : 'Não foi possível concluir. Tente novamente.';
  }

  function dialog(title) {
    if (modal) modal.close();
    const dlg = tag('dialog', 'lp-dialog');
    const head = tag('header', 'lp-dialog-head');
    const name = tag('h2', '', title);
    name.id = 'lp-modal-' + Math.random().toString(36).slice(2);
    dlg.setAttribute('aria-labelledby', name.id);
    const close = button('Fechar', () => dlg.close(), 'lp-link');
    head.append(name, close);
    const content = tag('div', 'lp-dialog-content');
    const foot = tag('footer', 'lp-dialog-foot');
    dlg.append(head, content, foot);
    view.append(dlg);
    dlg.addEventListener('close', () => {
      if (modal === dlg) modal = null;
      dlg.remove();
    }, {once: true});
    dlg.addEventListener('click', event => {
      if (event.target !== dlg) return;
      const b = dlg.getBoundingClientRect();
      if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dlg.close();
    });
    modal = dlg;
    dlg.showModal();
    return {dlg, content, foot};
  }

  async function refresh() {
    const version = ++revision;
    const result = await api.list();
    if (version !== revision || view.parentNode !== root) return;
    state = {items: Array.isArray(result.items) ? result.items : [], focusId: result.focusId || ''};
    renderCompass();
    renderBrowse();
  }

  async function openFile(file, onError = say) {
    const immediate = file.kind !== 'local' && safeUrl(file.url);
    if (immediate) {
      const a = tag('a');
      a.href = immediate;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }
    const tab = window.open('about:blank', '_blank');
    if (!tab) { onError('Permita abrir uma nova aba para ver o arquivo.'); return; }
    tab.opener = null;
    try {
      const url = safeUrl(await api.url(file), file.kind === 'local');
      if (!url) throw new Error('O endereço do arquivo é inválido.');
      if (file.kind === 'local' && url.startsWith('blob:') && !/^(application\/pdf|image\/(?:jpeg|png|webp|gif))$/i.test(file.mimeType || '')) {
        const link = tab.document.createElement('a');
        link.textContent = 'Baixar ' + sourceTitle(file);
        link.href = url;
        link.download = sourceTitle(file);
        tab.document.body.append(link);
        link.click();
      } else { tab.location.replace(url); }
    } catch (err) { tab.close(); onError(safeMessage(err)); }
  }

  async function setFocus(item) {
    try {
      await api.setFocus(item.id);
      await refresh();
      say('Treinamento em foco: ' + item.title + '.');
    } catch (err) { say(safeMessage(err)); }
  }

  function pickFocus() {
    const trainers = state.items.filter(i => i.type === 'treinamento');
    if (!trainers.length) { editor(null, 'treinamento', true); return; }
    const {dlg,content} = dialog('Escolher treinamento em foco');
    const choices = tag('div', 'lp-files');
    for (const item of trainers) {
      const b = button(item.title, async () => { dlg.close(); await setFocus(item); }, 'lp-soft');
      b.setAttribute('aria-pressed', String(item.id === state.focusId));
      choices.append(b);
    }
    content.append(choices);
    content.append(button('Criar treinamento', () => editor(null, 'treinamento', true), 'lp-link'));
  }

  function renderCompass() {
    compass.replaceChildren();
    const focus = state.items.find(i => i.id === state.focusId && i.type === 'treinamento');
    const left = tag('div', 'lp-compass-main');
    left.append(tag('h2', 'lp-compass-heading', 'Minha bússola de liderança'));
    const name = tag('h3', '', focus ? focus.title : 'Qual treinamento você quer preparar?');
    left.append(name);
    if (focus) {
      if (focus.theme || focus.audience) left.append(tag('p', 'lp-hint', [focus.theme, focus.audience].filter(Boolean).join(' · ')));
      if (focus.objective) left.append(tag('p', '', focus.objective));
    }
    const hasTrainers = state.items.some(i => i.type === 'treinamento');
    left.append(button(focus ? 'Alterar foco' : hasTrainers ? 'Escolher treinamento' : 'Criar treinamento', pickFocus, 'lp-soft'));
    const right = tag('div', 'lp-compass-next');
    if (focus) {
      right.append(tag('strong', '', 'Próximo passo'), tag('p', '', focus.nextStep || 'Defina a próxima ação deste treinamento.'));
      right.append(button('Continuar preparação', () => editor(focus), 'lp-primary'));
    } else {
      right.append(tag('strong', '', 'Próximo passo'), tag('p', '', 'Escolha um treinamento para acompanhar a próxima ação aqui.'));
    }
    compass.append(left, right);
  }

  function renderBrowse() {
    if (options.type) {
      tabs.hidden = true;
      compass.hidden = active === 'palestra';
      heading.textContent = active === 'palestra' ? 'Minhas palestras' : 'Meus treinamentos';
      options.onTypeChange?.(active);
    }
    tabs.replaceChildren();
    for (const [key,name] of [['treinamento','Treinamentos'],['palestra','Palestras']]) {
      const b = button(name + ' (' + state.items.filter(i=>i.type===key).length + ')', () => {
        active=key; query=''; stage=''; renderBrowse();
      });
      b.setAttribute('aria-pressed', String(active === key));
      b.classList.toggle('lp-selected', active === key);
      tabs.append(b);
    }
    toolbar.replaceChildren();
    const search = input('search', query);
    search.className = 'lp-search';
    search.setAttribute('aria-label', 'Buscar por título, tema, público ou evento');
    search.placeholder = 'Buscar por título, tema ou evento';
    search.addEventListener('input', () => { query=search.value; renderList(); });
    toolbar.append(search);
    if (active === 'treinamento') {
      const filter = select([['','Todas as etapas'],['pendente','Etapa a definir'],...stages.map(s=>[s,s])], stage);
      filter.className='lp-stage-filter'; filter.setAttribute('aria-label','Filtrar etapa do treinamento');
      filter.addEventListener('change', () => { stage=filter.value; renderList(); });
      toolbar.append(filter);
    }
    renderList();
  }

  function renderList() {
    list.replaceChildren();
    const terms=norm(query).split(/\s+/).filter(Boolean);
    const all=state.items.filter(i=>i.type===active);
    const items=all.filter(i=>(!stage || active!=='treinamento' || (i.stage || 'pendente')===stage) &&
      matches([i.title,i.theme,i.event,i.audience].filter(Boolean).join(' '),terms));
    if (!items.length) {
      const blank=tag('section','lp-empty');
      blank.append(tag('h3','', all.length ? 'Nenhum resultado' : active==='treinamento' ? 'Seu primeiro treinamento' : 'Suas palestras'));
      blank.append(tag('p','', all.length ? 'Ajuste a busca ou os filtros.' : active==='treinamento' ? 'Comece com uma ideia ou selecione um treinamento que já está no Drive.' : 'Adicione uma apresentação ou selecione as palestras que já estão no Drive.'));
      if (!all.length) blank.append(button('Selecionar no Drive',suggestions,'lp-soft'));
      list.append(blank); return;
    }
    for (const item of items) {
      const card=tag('article','lp-card');
      const illustration=options.cover?.(item);
      if(illustration){
        const film=tag('div','lh-cover lh-cover-'+illustration.style);
        const img=tag('img');img.src=illustration.src;img.alt='';img.loading='lazy';film.append(img);card.append(film);
      }
      const group=tag('div','lp-card-head');
      group.append(tag('h3','lp-card-title',item.title));
      if (item.type==='treinamento') group.append(tag('span','lp-stage',item.stage || 'Etapa a definir'));
      card.append(group);
      const meta=[item.theme,item.audience,item.event].filter(Boolean).join(' · ');
      if (meta) card.append(tag('p','lp-hint',meta));
      if (item.type==='treinamento' && item.nextStep) card.append(tag('p','lp-summary','Próximo passo: '+item.nextStep));
      const files=item.files || [];
      const selected=files.find(f=>fileKey(f)===item.primaryId) || files.find(f=>fileKey(f)===bestFile(files));
      const buttons=tag('div','lp-card-actions');
      if (selected) buttons.append(button('Abrir apresentação',()=>openFile(selected),'lp-soft'));
      buttons.append(button('Editar',()=>editor(item),'lp-link'));
      if (item.type==='treinamento' && state.focusId!==item.id) buttons.append(button('Definir como foco',()=>setFocus(item),'lp-link'));
      card.append(buttons);
      if (files.length) {
        const details=tag('details','lp-card-materials');details.append(tag('summary','',words(files.length,'arquivo','arquivos')));
        const links=tag('ul','lp-files');
        for (const f of files) {
          const li=tag('li','lp-file');li.append(button(sourceTitle(f),()=>openFile(f),'lp-link'));
          if (fileKey(f)===fileKey(selected)) li.append(tag('small','lp-tag','Principal'));
          links.append(li);
        }
        details.append(links);card.append(details);
      }
      list.append(card);
    }
  }

  function editor(existing, requestedType=active, initialFocus=false) {
    const wasNew=!existing;
    const item=existing ? {...existing,files:[...(existing.files||[])]} :
      {title:'',type:requestedType,theme:'',event:'',audience:'',objective:'',nextStep:'',stage:stages[0],reflection:'',files:[],primaryId:''};
    const files=item.files;
    let primary=item.primaryId || bestFile(files);
    const {dlg,content,foot}=dialog(wasNew?'Adicionar material':'Editar material');
    const form=tag('form','lp-form');
    form.id='lp-form-'+Math.random().toString(36).slice(2); content.append(form);
    const fields=tag('div','lp-fields');form.append(fields);
    const controls={};
    const trainingFields=[];
    function add(key,label,kind,wide=false,onlyTraining=false) {
      const el=kind==='area'?tag('textarea'):kind==='type'?select(Object.entries(types),item.type):
        kind==='stage'?select([['','Etapa a definir'],...stages.map(v=>[v,v])],item.stage ?? stages[0]):input('text',item[key] || '');
      if (kind==='area') { el.rows=2; el.value=item[key]||''; }
      if (kind==='text' || kind==='area') el.maxLength=kind==='area'?4000:240;
      if (key==='title') { el.required=true; el.maxLength=180; }
      controls[key]=el;const wrapper=field(label,el,wide);fields.append(wrapper);
      if (onlyTraining) trainingFields.push(wrapper);
      return el;
    }
    add('title','Título','text',true);
    add('type','Tipo','type');add('stage','Etapa','stage',false,true);
    add('theme','Tema','text');add('audience','Público','text');add('event','Evento ou encontro','text');
    add('objective','O que quero que as pessoas consigam fazer?','area',true,true);
    add('nextStep','Próximo passo','area',true,true);
    add('reflection','O que funcionou e o que melhorar?','area',true,true);
    const focusCheck=input('checkbox');focusCheck.checked=initialFocus||Boolean(item.id && item.id===state.focusId);
    const focusLabel=tag('label','lp-import-row');focusLabel.append(focusCheck,document.createTextNode(' Manter este treinamento em foco'));form.append(focusLabel);
    function toggleTraining() {
      const visible=controls.type.value==='treinamento';
      trainingFields.forEach(el=>{el.hidden=!visible;});
      focusLabel.hidden=!visible;
    }
    controls.type.addEventListener('change',toggleTraining);toggleTraining();
    form.append(tag('h3','','Materiais e versões'));
    const filelist=tag('div','lp-files');form.append(filelist);
    const fileTabs=tag('div','lp-source-tabs');form.append(fileTabs);
    const panel=tag('div','lp-src-pane');form.append(panel);
    const msg=notice('');form.append(msg);
    const report=t=>{msg.textContent=t;};
    const save=tag('button','lp-btn lp-primary','Salvar');save.type='submit';save.setAttribute('form',form.id);
    foot.append(button('Cancelar',()=>dlg.close(),'lp-link'),save);
    let pending=0;let fileTab='';let searchTicket=0;
    function renderFiles() {
      filelist.replaceChildren();
      if (!files.length) {filelist.append(tag('p','lp-hint','Você pode salvar sem arquivo e anexar os materiais depois.'));return;}
      for (const f of files) {
        const row=tag('div','lp-file');
        const lbl=tag('label','lp-import-row');const radio=input('radio');radio.name='lp-primary-'+form.id;
        radio.checked=fileKey(f)===primary;radio.addEventListener('change',()=>{primary=fileKey(f);});
        radio.setAttribute('aria-label','Usar como apresentação principal: '+sourceTitle(f));
        lbl.append(radio,document.createTextNode(sourceTitle(f)));
        const remove=button('Remover',()=>{
          const pos=files.findIndex(v=>fileKey(v)===fileKey(f)); if(pos!==-1)files.splice(pos,1);
          if(primary===fileKey(f))primary=bestFile(files);renderFiles();
        },'lp-link lp-mini');
        row.append(lbl,remove);filelist.append(row);
      }
      if (files.length>1) filelist.append(tag('small','lp-hint','Marque a versão que o botão “Abrir apresentação” deve abrir.'));
    }
    function append(file) {
      if(!file.id && !file.url) return;
      if(!files.some(f=>fileKey(f)===fileKey(file) || (f.url && file.url && f.url===file.url))) files.push(file);
      if(!primary)primary=fileKey(file);renderFiles();
    }
    const sourceButtons={};
    function showSource(key) {
      fileTab=key; searchTicket++;panel.replaceChildren();report('');
      for(const [k,b] of Object.entries(sourceButtons)) b.setAttribute('aria-pressed',String(k===key));
      if(key==='local') {
        const selectFile=input('file');selectFile.multiple=true;selectFile.setAttribute('aria-label','Selecionar arquivos do computador');
        selectFile.addEventListener('change',async()=>{
          const batch=Array.from(selectFile.files);if(!batch.length)return;
          pending++;save.disabled=true;selectFile.disabled=true;
          try {
            for(const blob of batch) append(await api.addLocal(blob));
            report('Arquivos selecionados. Salve para vincular ao material.');
          } catch(e){report(safeMessage(e));}
          finally{pending--;save.disabled=Boolean(pending);selectFile.disabled=false;selectFile.value='';}
        });
        panel.append(selectFile, tag('small','lp-hint',options.cloud ? 'Arquivos do computador também sincronizam com sua conta.' : 'Os arquivos do computador ficam salvos neste navegador.'));
      } else if(key==='link') {
        const title=input('text');title.placeholder='Nome do arquivo ou da página';title.setAttribute('aria-label','Nome do link');
        const url=input('url');url.placeholder='https://';url.setAttribute('aria-label','Endereço do material');
        panel.append(title,url,button('Vincular link',()=>{
          const addr=safeUrl(url.value.trim());if(!addr){report('Informe um link completo começando por https:// ou http://.');url.focus();return;}
          const known=files.find(f=>f.url===addr);
          if(!known) append({id:'link-'+(globalThis.crypto?.randomUUID?.() || String(Date.now())),kind:'link',title:title.value.trim()||new URL(addr).hostname,url:addr});
          title.value='';url.value='';report(known?'Este link já está na lista.':'Link selecionado. Salve para vincular ao material.');
        },'lp-soft'));
      } else if(key==='drive') {
        const query=input('search');query.placeholder='Nome do arquivo no Drive';query.setAttribute('aria-label','Procurar arquivo no Drive');
        const results=tag('div','lp-files');
        async function lookup() {
          const ticket=++searchTicket;results.replaceChildren(notice('Buscando arquivos…'));
          try {
            const q=query.value.trim();
            const docs=q && api.discover ? await api.discover(q) : (await api.suggestions(q)).flatMap(r=>r.files||[]);
            if(ticket!==searchTicket||fileTab!=='drive')return;
            results.replaceChildren();
            const found=new Set();
            for(const doc of docs){
              if(!fileKey(doc)||found.has(fileKey(doc))||!safeUrl(doc.url))continue;found.add(fileKey(doc));
              const b=button(sourceTitle(doc),()=>{append({...doc,kind:'drive'});report('Selecionado: '+sourceTitle(doc));},'lp-link');results.append(b);
            }
            if(!found.size)results.append(notice('Nenhum arquivo encontrado.'));
          }catch(e){if(ticket===searchTicket)results.replaceChildren(notice(safeMessage(e),true));}
        }
        query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();lookup();}});
        panel.append(query,button('Buscar arquivo',lookup,'lp-soft'),results);lookup();
      }
    }
    for(const [key,label] of [['local','Do computador'],['drive','Do Drive'],['link','Colar link']]) {
      const b=button(label,()=>showSource(key),'lp-soft');sourceButtons[key]=b;fileTabs.append(b);
    }
    renderFiles();
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(pending||save.disabled)return;
      const name=controls.title.value.trim();if(!name){controls.title.setCustomValidity('Informe um título.');controls.title.reportValidity();controls.title.setCustomValidity('');return;}
      save.disabled=true;
      try{
        for(const [k,el] of Object.entries(controls))item[k]=String(el.value||'').trim();
        item.files=[...files];item.primaryId=primary;
        const stored=await api.save(item);
        if(item.type==='treinamento' && focusCheck.checked && state.focusId!==stored.id) await api.setFocus(stored.id);
        else if(state.focusId===stored.id && (item.type!=='treinamento'||!focusCheck.checked)) await api.setFocus('');
        active=item.type;query='';stage='';await refresh();dlg.close();say(wasNew?'Material adicionado.':'Alterações salvas.');
      }catch(e){report(safeMessage(e));save.disabled=false;}
    });
    controls.title.focus();
  }

  async function suggestions() {
    const {dlg,content,foot}=dialog('Selecionar materiais do Drive');
    const intro=tag('p','lp-hint','Escolha os arquivos para o acervo. As versões e os materiais de apoio podem ficar no mesmo registro.');
    const search=input('search');search.placeholder='Filtrar estas sugestões';search.setAttribute('aria-label','Filtrar sugestões por nome');
    const findings=tag('div','lp-suggestions');const msg=notice('');
    const choices=[];
    const submit=button('Adicionar ao acervo',commit,'lp-primary');submit.disabled=true;
    foot.append(button('Fechar',()=>dlg.close(),'lp-link'),submit);
    content.append(intro,search,msg,findings);
    let submitting=false;
    function summary() {
      const selected=choices.reduce((acc,group)=>acc+group.boxes.filter(o=>o.input.checked).length,0);
      submit.disabled=submitting||!selected;
      msg.textContent=selected ? words(selected,'arquivo selecionado','arquivos selecionados') : 'Selecione pelo menos um arquivo.';
    }
    const roleLabel={apresentacao:'Apresentação',versao_final:'Versão final',principal:'Principal',material_complementar:'Complemento',caderno:'Caderno',diario:'Diário',apoio:'Apoio',edicao_aci:'Edição ACI',edicao_marmore:'Edição Mármore',edicao_visual:'Edição visual',edicao_comercial:'Edição comercial'};
    try {
      msg.textContent='Buscando materiais no Drive…';
      const records=await api.suggestions();
      if(!dlg.open)return;
      if(!records.length){msg.textContent='Nenhuma sugestão disponível. Você também pode cadastrar um material e vincular um arquivo pelo nome ou pelo link.';return;}
      for(const record of records){
        const files=(record.files||[]).filter(f=>fileKey(f)&&safeUrl(f.url));
        if(!files.length) continue;
        const block=tag('details','lp-suggestion');
        const heading=tag('summary','');
        heading.append(tag('strong','',record.title),tag('small','lp-tag',words(files.length,'arquivo','arquivos')));
        block.append(heading);
        const matchesRecord=state.items.find(i=>i.sourceKey && i.sourceKey===record.sourceKey || i.type===record.type && norm(i.title)===norm(record.title));
        const inType=state.items.filter(i=>i.type===record.type);
        const destination=select([['','Criar no acervo'],...inType.map(i=>[i.id,i.title])],matchesRecord?.id||'');
        const principal=select([['','Selecionar automaticamente']], '');
        const group={el:block,record,files,boxes:[],destination,principal};
        const identity=[types[record.type]||'Material',record.theme,record.event].filter(Boolean).join(' · ');
        if(identity)block.append(tag('p','lp-hint',identity));
        const bulk=button('Selecionar todos',()=>{
          const selectAll=!group.boxes.every(v=>v.input.checked);for(const entry of group.boxes)entry.input.checked=selectAll;updateGroup();
        },'lp-link lp-mini');
        block.append(bulk);
        const rows=tag('div','lp-files');
        for(const f of files){
          const line=tag('div','lp-file');
          const label=tag('label','lp-import-row');const check=input('checkbox');check.checked=false;
          label.append(check,document.createTextNode(sourceTitle(f)));
          const details=[];
          if(roleLabel[f.role])details.push(roleLabel[f.role]);
          const stamp=new Date(f.modifiedTime||'');
          if(Number.isFinite(stamp.valueOf()))details.push(stamp.toLocaleDateString('pt-BR'));
          if(details.length)label.append(tag('small','lp-hint',details.join(' · ')));
          line.append(label,button('Abrir',()=>openFile({...f,kind:'drive'},m=>{msg.textContent=m;}),'lp-link lp-mini'));
          group.boxes.push({file:f,input:check});check.addEventListener('change',updateGroup);rows.append(line);
        }
        block.append(rows,field('Salvar em',destination),field('Apresentação principal',principal));
        function updateGroup() {
          const current=principal.value;
          principal.replaceChildren(new Option('Selecionar automaticamente',''));
          const selected=group.boxes.filter(entry=>entry.input.checked);
          for(const entry of selected)principal.add(new Option(sourceTitle(entry.file),fileKey(entry.file)));
          if(selected.some(entry=>fileKey(entry.file)===current))principal.value=current;
          const all=selected.length===group.boxes.length;
          bulk.textContent=all?'Limpar seleção':'Selecionar todos';summary();
        }
        findings.append(block);choices.push(group);
      }
      if(!choices.length){msg.textContent='Nenhum arquivo com link de acesso disponível.';return;}
      choices[0].el.open=true;summary();
      search.addEventListener('input',()=>{
        const terms=norm(search.value).split(/\s+/).filter(Boolean);
        for(const g of choices)g.el.hidden=!matches([g.record.title,g.record.theme,...g.files.map(sourceTitle)].join(' '),terms);
      });
    }catch(err){msg.textContent=safeMessage(err);}
    async function commit() {
      if(submitting)return;
      submitting=true;submit.disabled=true;
      const savedTypes=[];
      try {
        for(const g of choices){
          const selected=g.boxes.filter(e=>e.input.checked).map(e=>({...e.file,kind:'drive'}));
          if(!selected.length)continue;
          if(g.destination.value) {
            const latest=(await api.list()).items.find(i=>String(i.id)===g.destination.value);
            if(!latest)throw new Error('Este material foi alterado. Feche e abra a seleção novamente.');
            const merged=[...(latest.files||[])];
            for(const f of selected)if(!merged.some(m=>fileKey(m)===fileKey(f) || m.url && m.url===f.url))merged.push(f);
            await api.save({...latest,files:merged,primaryId:g.principal.value || latest.primaryId || bestFile(merged)});
          } else if(typeof api.importSuggestion==='function') {
            await api.importSuggestion(g.record,selected,g.principal.value || bestFile(selected));
          } else {
            await api.save({...g.record,stage:'',files:selected,primaryId:g.principal.value || bestFile(selected)});
          }
          savedTypes.push(g.record.type);
          for(const entry of g.boxes)entry.input.checked=false;
        }
        if(savedTypes.length)active=savedTypes[0];
        stage='';query='';
        await refresh();dlg.close();say('Materiais adicionados ao acervo.');
      } catch(err) {
        await refresh().catch(()=>{});
        submitting=false;summary();msg.textContent=safeMessage(err);
      }
    }
  }

  actions.append(button('Selecionar no Drive',suggestions,'lp-soft'),
    button('Adicionar material',()=>editor(null,active),'lp-primary'));
  try{await refresh();}catch(err){
    say(safeMessage(err));renderCompass();renderBrowse();
    actions.append(button('Tentar novamente',()=>refresh().then(()=>say('')).catch(e=>say(safeMessage(e))),'lp-link'));
  }
  return Object.assign(()=>{if(modal)modal.close();view.remove();revision++;},{refresh});
}
