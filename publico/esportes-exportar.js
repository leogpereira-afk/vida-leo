/* Exportações locais da Central de Esportes. O motor de PDF é carregado sob demanda. */
var EsportesExportar = (() => {
  'use strict';
  const nomes = {corrida: 'Corrida', mtb: 'Mountain Bike', hyrox: 'HYROX', musculacao: 'Musculação'};
  const parametros = [
    ['dia', 'Dia ou sessão'], ['volume', 'Volume'], ['intensidade', 'Intensidade ou carga'],
    ['pausa', 'Pausa'], ['notas', 'Observações']
  ];

  function texto(valor) {
    return String(valor ?? '').normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').trim();
  }

  function arquivo(titulo, extensao) {
    const base = texto(titulo).replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ').replace(/\s+/g, ' ').trim();
    return (Array.from(base).slice(0, 100).join('').replace(/[. ]+$/, '') || 'Treino') + '.' + extensao;
  }

  function ficha({titulo, modalidade, linhas}) {
    if (!Array.isArray(linhas) || !linhas.length) throw new Error('Escolha pelo menos um exercício para baixar o arquivo.');
    const esporte = nomes[modalidade] || texto(modalidade);
    return {titulo: texto(titulo) || 'Planilha de treino', esporte, linhas};
  }

  function planilha(opcoes) {
    const {titulo, esporte, linhas} = ficha(opcoes);
    const destaque = v => ({v, s: 1});
    const treino = [[{v: titulo, s: 5}], [esporte], [], ['Ordem', 'Exercício', ...parametros.map(p => p[1])].map(destaque)];
    const guia = [[{v: titulo, s: 5}], [esporte], [], ['Ordem', 'Exercício', 'Seção', 'Explicação'].map(destaque)];

    linhas.forEach((linha, i) => {
      const nome = texto(linha.nome);
      treino.push([i + 1, nome, ...parametros.map(([campo]) => texto(linha[campo]))]);
      const adicionar = (rotulo, valor) => {
        const descricao = texto(valor);
        if (descricao) guia.push([i + 1, nome, rotulo, descricao]);
      };
      adicionar('Nome em português', linha.nomePt);
      adicionar('Grupo', linha.grupo);
      adicionar('Estação relacionada', linha.estacoesNomes?.join(' · '));
      adicionar('Objetivo', linha.objetivo);
      adicionar('Equipamento', linha.equipamento);
      adicionar('Músculos trabalhados', linha.musculos);
      (linha.passos || []).forEach((passo, j) => adicionar('Passo ' + (j + 1), passo));
      adicionar('Dica técnica', linha.dica);
      if (linha.fonte) adicionar('Referência', linha.fonte.nome + ' · ' + linha.fonte.url);
    });

    const planilha = gerarXlsx([
      {nome: 'Treino', larguras: [9, 48, 23, 26, 29, 20, 65], linhas: treino},
      {nome: 'Execução', larguras: [9, 48, 21, 105], linhas: guia}
    ]);
    baixarBlob(planilha, arquivo(titulo, 'xlsx'));
  }

  async function pdf(opcoes) {
    const {titulo, esporte, linhas} = ficha(opcoes);
    const {PDFDocument, StandardFonts, PageSizes, rgb} = await import('./vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
    const doc = await PDFDocument.create();
    const normal = await doc.embedFont(StandardFonts.Helvetica);
    const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
    const caracteres = new Set(normal.getCharacterSet());
    const [largura, altura] = PageSizes.A4;
    const margem = 43, coluna = largura - margem * 2, fim = 57;
    const tinta = rgb(0.08, 0.15, 0.17), verde = rgb(0.1, 0.34, 0.28);
    const cinza = rgb(0.27, 0.32, 0.33), divisoria = rgb(0.82, 0.86, 0.84);
    const lima = rgb(0.84, 0.96, 0.54), branco = rgb(1, 1, 1);
    const formas = {'→':'->', '←':'<-', '≥':'>=', '≤':'<=', '−':'-', '′':"'", '″':'"', '✓':'[x]', '✅':'[x]', '\uFE0F':'', '\u200D':''};
    let pagina, y;

    // As fontes padrão do PDF cobrem o português. Preserve notações de treino e
    // torne legíveis os caracteres fora do repertório, inclusive em notas livres.
    function paraPdf(valor) {
      return Array.from(texto(valor).normalize('NFKC'), c => {
        if (c === '\n' || c === '\r' || c === '\t') return c;
        if (caracteres.has(c.codePointAt(0))) return c;
        return formas[c] ?? '[U+' + c.codePointAt(0).toString(16).toUpperCase() + ']';
      }).join('');
    }

    function quebrar(valor, fonte, tamanho, limite) {
      const resultado = [];
      for (const paragrafo of paraPdf(valor).split(/\r\n?|\n/)) {
        let atual = '';
        for (const palavra of paragrafo.trim().split(/\s+/)) {
          const candidato = atual ? atual + ' ' + palavra : palavra;
          if (fonte.widthOfTextAtSize(candidato, tamanho) <= limite) {
            atual = candidato;
            continue;
          }
          if (atual) resultado.push(atual);
          atual = '';
          if (fonte.widthOfTextAtSize(palavra, tamanho) <= limite) {
            atual = palavra;
          } else {
            for (const letra of palavra) {
              if (fonte.widthOfTextAtSize(atual + letra, tamanho) > limite) {
                resultado.push(atual);
                atual = '';
              }
              atual += letra;
            }
          }
        }
        resultado.push(atual);
      }
      return resultado;
    }

    function novaPagina() {
      pagina = doc.addPage(PageSizes.A4);
      pagina.drawRectangle({x:0, y:altura-54, width:largura, height:54, color:tinta});
      pagina.drawRectangle({x:margem, y:altura-34, width:4, height:15, color:lima});
      pagina.drawText('Central de Esportes', {x:margem+13, y:altura-32, font:negrito, size:13, color:branco});
      if (esporte) {
        const rotulo = paraPdf(esporte);
        pagina.drawText(rotulo, {x:largura-margem-normal.widthOfTextAtSize(rotulo,10), y:altura-31, font:normal, size:10, color:lima});
      }
      y = altura - 83;
    }

    function bloco(valor, {fonte=normal, tamanho=10.5, cor=tinta, antes=0, depois=4, limite=coluna}={}) {
      const linhas = quebrar(valor, fonte, tamanho, limite), entre = tamanho * 1.4;
      return {linhas, fonte, tamanho, cor, antes, depois, entre, altura: antes + linhas.length * entre + depois};
    }

    function escrever(b) {
      y -= b.antes;
      for (const linha of b.linhas) {
        if (y < fim + b.tamanho) novaPagina();
        if (linha) pagina.drawText(linha, {x:margem, y:y-b.tamanho, size:b.tamanho, font:b.fonte, color:b.cor});
        y -= b.entre;
      }
      y -= b.depois;
    }

    function secao(blocos, nome, valor, limite=coluna) {
      if (texto(valor)) {
        blocos.push(bloco(nome, {fonte:negrito, tamanho:9, cor:verde, antes:4, depois:1, limite}), bloco(valor, {limite}));
      }
    }

    const fotos = new Map();
    async function carregarFoto(caminho) {
      if (!/^(?:\.\/)?assets\/esportes\/(?:[\w-]+\/)*[\w-]+\.(?:webp|jpe?g|png)$/i.test(caminho || '')) return null;
      if (fotos.has(caminho)) return fotos.get(caminho);
      let foto = null;
      try {
        const img = new Image();
        img.src = caminho;
        await img.decode();
        const escala = Math.min(1, 760 / img.naturalWidth, 570 / img.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const jpg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.83));
        if (jpg) foto = await doc.embedJpg(await jpg.arrayBuffer());
      } catch {
        // Uma imagem em falta não impede a leitura das instruções na ficha.
      }
      fotos.set(caminho, foto);
      return foto;
    }

    doc.setTitle(titulo);
    doc.setSubject('Exercícios e instruções de execução');
    doc.setCreator('Central de Esportes');
    novaPagina();
    escrever(bloco(titulo, {fonte:negrito, tamanho:23, depois:4}));
    escrever(bloco(linhas.length + (linhas.length === 1 ? ' exercício' : ' exercícios'), {tamanho:10, cor:cinza, depois:15}));

    for (const [i, linha] of linhas.entries()) {
      const foto = await carregarFoto(linha.imagem);
      const tamanhoFoto = foto?.scaleToFit(190, 132);
      const limite = tamanhoFoto ? coluna - tamanhoFoto.width - 20 : coluna;
      const nomeExibido = texto(linha.nome) + (linha.nomePt ? ' · ' + texto(linha.nomePt) : '');
      const cabecalho = bloco((i+1) + '. ' + nomeExibido, {fonte:negrito, tamanho:15, depois:6});
      const intro = [], instrucoes = [];
      for (const [campo, rotulo] of parametros) {
        if (texto(linha[campo])) intro.push(bloco(rotulo + ' · ' + texto(linha[campo]), {tamanho:10, cor:cinza, depois:2, limite}));
      }
      if (linha.grupo) intro.push(bloco(linha.grupo, {tamanho:9, cor:cinza, depois:3, limite}));
      secao(intro, 'Estação relacionada', linha.estacoesNomes?.join(' · '), limite);
      secao(intro, 'Objetivo', linha.objetivo, limite);
      secao(intro, 'Equipamento', linha.equipamento, limite);
      secao(intro, 'Músculos trabalhados', linha.musculos, limite);
      const passos = (linha.passos || []).map(texto).filter(Boolean);
      if (passos.length) {
        instrucoes.push(bloco('Como executar', {fonte:negrito, tamanho:9, cor:verde, antes:4, depois:2}));
        passos.forEach((passo, j) => instrucoes.push(bloco((j+1) + ') ' + passo)));
      }
      secao(instrucoes, 'Dica técnica', linha.dica);
      if (linha.fonte) instrucoes.push(bloco(linha.fonte.nome, {tamanho:8.5, cor:cinza, antes:3}));
      const somar = blocos => blocos.reduce((h, b) => h + b.altura, 0);
      const alturaFoto = tamanhoFoto ? tamanhoFoto.height + 7 : 0;
      const total = cabecalho.altura + Math.max(alturaFoto, somar(intro)) + somar(instrucoes);
      const disponivel = y - fim;
      // Mantenha uma ficha curta inteira quando ela couber em uma página nova.
      const inicioMinimo = Math.min(total + 10, Math.max(95, cabecalho.altura + alturaFoto + 9));
      if (disponivel < inicioMinimo || (i > 0 && total+10 > disponivel && total+10 <= altura-83-fim)) novaPagina();
      pagina.drawLine({start:{x:margem,y}, end:{x:largura-margem,y}, thickness:0.8, color:divisoria});
      y -= 9;
      escrever(cabecalho);
      if (tamanhoFoto && y - fim < alturaFoto) novaPagina();
      const primeiraPagina = pagina, topoFoto = y;
      if (foto) pagina.drawImage(foto, {x:largura-margem-tamanhoFoto.width, y:y-tamanhoFoto.height, ...tamanhoFoto});
      function escreverSecoes(blocos) {
        blocos.forEach((b, j) => {
          if (b.fonte === negrito && j + 1 < blocos.length && y - fim < b.altura + blocos[j+1].entre) novaPagina();
          escrever(b);
        });
      }
      escreverSecoes(intro);
      if (pagina === primeiraPagina) y = Math.min(y, topoFoto - alturaFoto);
      escreverSecoes(instrucoes);
      y -= 13;
    }

    const paginas = doc.getPages();
    paginas.forEach((p, i) => {
      p.drawLine({start:{x:margem,y:40},end:{x:largura-margem,y:40}, color:divisoria, thickness:0.65});
      const numero = (i+1) + ' / ' + paginas.length;
      p.drawText('Guia de treino', {x:margem, y:26, font:normal, size:8.5, color:cinza});
      p.drawText(numero, {x:largura-margem-normal.widthOfTextAtSize(numero,8.5), y:26, font:normal, size:8.5, color:cinza});
    });

    baixarBlob(new Blob([await doc.save()], {type:'application/pdf'}), arquivo(titulo, 'pdf'));
  }

  return {pdf, planilha};
})();
