/* Cada modalidade abre diretamente suas fichas na biblioteca de Saúde. */
function esportesManual(modalidade) {
  const id = modalidade === 'mountain-bike' ? 'mtb' : modalidade;
  const esporte = SaudeEsportesDados.modalities.find(item => item.id === id);
  if (!esporte) throw new Error('Modalidade de treino desconhecida.');

  const bloco = document.createElement('section');
  bloco.className = 'esp-biblioteca';
  bloco.setAttribute('aria-label', 'Manual de ' + esporte.title);

  const meusArquivos = document.createElement('details');
  meusArquivos.className = 'esp-nota-compartilhada';
  const titulo = document.createElement('summary');
  titulo.textContent = 'Meus manuais e fichas de ' + esporte.title;
  meusArquivos.append(titulo);
  // Só consulta os anexos privados quando são solicitados pelo usuário.
  meusArquivos.addEventListener('toggle', function carregarArquivos() {
    if (!meusArquivos.open) return;
    meusArquivos.append(areaArquivos('esportes-manual-' + id, 'Anexar manual ou ficha de treino'));
    meusArquivos.removeEventListener('toggle', carregarArquivos);
  });
  bloco.append(meusArquivos, saudeEsportes({modalidade: id, secao: 'training', busca: ''}, false, {incluirDemonstracoes3D:false}));
  return bloco;
}
