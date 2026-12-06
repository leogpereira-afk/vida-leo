/* Pictogramas da navegação e dos controles. O texto ao lado fornece o nome acessível. */
function esportesIcone(id) {
  const desenhos = {
    corrida:'<circle cx="15.5" cy="4" r="1.8"/><path d="m4 13 4-1 2.6-4.5 4 .8 2.3 4H21M12.7 9.3l-2.1 5 4.3 2.6-1.2 5M10.7 14.3l-3 4.4H3"/>',
    mtb:'<circle cx="5.5" cy="16.4" r="4.1"/><circle cx="18.5" cy="16.4" r="4.1"/><path d="m5.5 16.4 4-8 4.3 8H5.5l4-8h6.3m2.7 8-3-11.5h-3M7.5 7h4"/>',
    hyrox:'<path d="M2 19c1.3 1.2 2.8 1.7 5 1.7h13l2-2M5 17l4-10h3l-4 10m3 0 4-10h3l-4 10M5 17h15"/>',
    musculacao:'<path d="m7.5 14.5 7-7m-4.8 10.1-3.3 3.3-4.1-4.1 3.3-3.3m8.8-6.8 3.3-3.3 4 4-3.3 3.3M4 12.3l2.3-2.2 7.5 7.5-2.2 2.3zm6.2-6.2 2.2-2.3 7.5 7.5-2.2 2.3z"/>',
    strava:'<path d="m2 15 7-13 7 13h-4l-3-5.4L6 15Zm12 1 3 5.5 4.5-8h-3l-1.5 3-1.5-3"/>',
    resumo:'<rect x="3" y="3" width="7" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="3" y="15" width="7" height="6" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/>',
    rotina:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m-14 4h3"/>',
    atividades:'<path d="M2 12h4l3-8 5 16 3-9 2 1h3"/>',
    manual:'<path d="M12 6C9 4 5 4 2.5 4.5v14.7C6 18.5 9 19 12 21c3-2 6-2.5 9.5-1.8V4.5C18 4 15 4 12 6Zm0 0v15"/>',
    fundamentos:'<path d="m2 8 10-5 10 5-10 5zm4 3v5c3 3 9 3 12 0v-5m4-3v7"/>',
    origem:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    equipamentos:'<rect x="2.5" y="8" width="3.5" height="8" rx="1"/><rect x="6" y="5" width="3.5" height="14" rx="1"/><path d="M9.5 12h5"/><rect x="14.5" y="5" width="3.5" height="14" rx="1"/><rect x="18" y="8" width="3.5" height="8" rx="1"/>',
    glossario:'<path d="M5 3h14v18H6a2.5 2.5 0 0 1 0-5h13M5 3v13m3-4 2-6 2 6m-3.3-2h2.6m3-3h2m-2 3h2"/>',
    dicas:'<path d="M9 17c0-3-3.5-3.3-3.5-7a6.5 6.5 0 0 1 13 0c0 3.7-3.5 4-3.5 7Zm.5 3h5m-4 2h3"/>',
    fichas:'<rect x="3" y="6" width="16" height="15" rx="2"/><path d="M7 3h13a2 2 0 0 1 2 2v12M5.5 18l4.5-5 3 3 2-2 3.5 4"/><circle cx="8" cy="10.5" r="1"/>',
    aquecimentos:'<circle cx="15" cy="4" r="2"/><path d="M3 11h4l4-3 3 2 4 1 3-2M11 8l-2 6 5 2 2 5m-6-7-3 4H3"/>',
    exercicios:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4m-6 5h6m-6 4h6m-6 4h4"/>',
    planilha:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/>',
    baixar:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    desdobrar:'<path d="m6 9 6 6 6-6"/>',
    adicionar:'<path d="M12 4v16M4 12h16"/>',
    energia:'<path d="M13 2c1 4-2 6-1 9 1-1 2-2 3-4 3 3 5 6 4 9-1 4-4 6-7 6s-7-2-7-7c0-4 4-7 5-10 0 3 0 4 1 5 1-3 2-4 2-8Z"/>',
    percurso:'<circle cx="5" cy="17" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 17h7a3 3 0 0 0 0-6H9a2.5 2.5 0 0 1 0-5h8"/>',
    concluido:'<path d="m4 12 5 5L20 6"/>',
    ampliar:'<path d="M14 3h7v7m-7 0 7-7M10 21H3v-7m7 0-7 7"/>',
    busca:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    seta:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
    fechar:'<path d="m6 6 12 12M18 6 6 18"/>'
  };
  const no = document.createElement('span');
  no.className = 'ec-icone';
  no.setAttribute('aria-hidden', 'true');
  no.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + (desenhos[id] || desenhos[{bicicleta:'mtb', objetivos:'musculacao'}[id]] || desenhos.manual) + '</svg>';
  return no;
}
