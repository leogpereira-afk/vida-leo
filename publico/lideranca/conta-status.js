function make(tag, name, text) {
  const el=document.createElement(tag);
  el.className=name;
  if (text) el.textContent=text;
  return el;
}

export function mountAccountStatus(header, account) {
  const area=make('div','lh-account');
  const state=make('span','lh-account-state');
  state.setAttribute('role','status');
  const actions=make('div','lh-account-actions');
  const feedback=make('span','lh-account-feedback');
  feedback.setAttribute('role','status');
  area.append(state,actions,feedback);
  header.append(area);
  function button(label, action) {
    const control=make('button','lh-account-button',label);
    control.type='button';
    control.onclick=async()=>{
      control.disabled=true;feedback.textContent='';
      try {await action();}
      catch(error) {feedback.textContent=error.message || 'Não foi possível concluir.';}
      finally {control.disabled=false;}
    };
    return control;
  }
  const retry=button('Sincronizar agora',()=>account.sync.syncNow());
  const backup=button('Baixar cópia de recuperação',async()=>{
    const blob=await account.sync.downloadConflictBackup();
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download='lideranca-recuperacao-'+new Date().toISOString().slice(0,10)+'.json';
    area.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  });
  const choose=button('Usar versão da conta',async()=>{
    if(window.confirm('Usar os dados da conta neste aparelho? Uma cópia de recuperação com as alterações deste aparelho ficará disponível para baixar.')) {
      await account.sync.useAccountVersion();
    }
  });
  actions.append(retry,backup,choose);
  return function renderStatus() {
    const s=account.status;
    area.dataset.state=s.state;
    state.textContent=s.message;
    retry.disabled=s.state==='syncing';
    choose.hidden=s.state!=='conflict';
    backup.hidden=s.state!=='conflict' && !s.savedBackup;
  };
}
