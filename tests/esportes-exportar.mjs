import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {setup} from './helpers/dom.mjs';
import {PDFDocument, decodePDFRawStream} from '../publico/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs';

const exportador = fileURLToPath(new URL('../publico/esportes-exportar.js', import.meta.url));
const treino = {
  titulo: 'Treino A / potência e tração', modalidade: 'mtb',
  linhas: [{
    dia: 'Terça', nome: 'Subida técnica em zigue-zague', intensidade: 'Leve', volume: '2 voltas', pausa: '1 min',
    notas: '=1+1', objetivo: 'Manter a tração.', equipamento: 'Bicicleta',
    passos: ['Escolha a marcha antes da subida.', 'Mantenha a pressão nos pedais.'], dica: 'Olhe para a saída da curva.'
  }]
};

function captura({Image, document} = {}) {
  const app = setup();
  const downloads = [];
  // O import ESM e o exportador compartilham o mesmo realm, como no navegador.
  const carregar = vm.runInThisContext('(function(gerarXlsx, baixarBlob, Image, document){' +
    readFileSync(exportador, 'utf8') + '\nreturn EsportesExportar;})', {
    filename: exportador, importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER
  });
  app.ctx.EsportesExportar = carregar(app.ctx.gerarXlsx, (blob, nome) => downloads.push({blob, nome}), Image, document);
  return {app, downloads};
}

function conteudoPagina(doc, pagina) {
  const bytes = pagina.node.Contents().asArray().map(ref =>
    Buffer.from(decodePDFRawStream(doc.context.lookup(ref)).decode()).toString('ascii')
  ).join(' ');
  return Array.from(bytes.matchAll(/<([0-9A-F]+)> Tj/g), ([, hex]) =>
    new TextDecoder('windows-1252').decode(Buffer.from(hex, 'hex'))
  ).join(' ');
}

test('PDF baixado preserva campos, acentos, instruções e pagina fichas extensas', async () => {
  const {app, downloads} = captura();
  const longa = {...treino.linhas[0], nome: 'Pedalada técnica', passos: [
    ...Array(100).fill('Escolha a trajetória antes de entrar no trecho inclinado.'),
    'Última instrução do treino.'
  ]};
  await app.ctx.EsportesExportar.pdf({...treino, linhas:[...treino.linhas, longa]});
  const [{blob, nome}] = downloads;
  assert.equal(nome, 'Treino A potência e tração.pdf');
  assert.equal(blob.type, 'application/pdf');
  const doc = await PDFDocument.load(await blob.arrayBuffer());
  assert.equal(doc.getTitle(), treino.titulo);
  assert.ok(doc.getPageCount() > 1);
  const paginas = doc.getPages().map(p => conteudoPagina(doc, p));
  const texto = paginas.join(' ');
  for (const palavra of [treino.titulo, 'Mountain Bike', 'Subida técnica em zigue-zague', 'Terça', '2 voltas',
    'Leve', '1 min', '=1+1', 'Manter a tração.', 'Bicicleta', ...treino.linhas[0].passos, treino.linhas[0].dica,
    'Última instrução do treino.']) assert.ok(texto.includes(palavra), palavra);
  paginas.forEach((texto, i) => {
    assert.ok(texto.includes((i+1)+' / '+paginas.length));
    assert.ok(texto.includes('Central de Esportes'));
  });
});

test('XLSX baixado contém abas de treino e execução, com fórmulas do usuário como texto', async () => {
  const {app, downloads} = captura();
  app.ctx.EsportesExportar.planilha(treino);
  const [{blob, nome}] = downloads;
  assert.equal(nome, 'Treino A potência e tração.xlsx');
  app.ctx.bytes = new Uint8Array(await blob.arrayBuffer());
  const zip = await app.run('lerZipAuto(bytes)');
  const xml = arquivo => new TextDecoder().decode(zip[arquivo]);
  assert.match(xml('xl/workbook.xml'), /name="Treino".*name="Execução"/s);
  const primeira = xml('xl/worksheets/sheet1.xml');
  assert.match(primeira, /t="inlineStr"><is><t xml:space="preserve">=1\+1<\/t>/);
  assert.doesNotMatch(primeira, /<f>/);
  assert.match(primeira, /Terça/);
  assert.match(primeira, /Subida técnica em zigue-zague/);
  const segunda = xml('xl/worksheets/sheet2.xml');
  for (const frase of [...treino.linhas[0].passos, treino.linhas[0].objetivo, treino.linhas[0].dica]) {
    assert.ok(segunda.includes(frase));
  }
});

test('uma ficha individual pode ser baixada sem preencher dia, volume ou intensidade', async () => {
  const {app, downloads} = captura();
  const uma = {titulo: 'Remada', modalidade: 'musculacao', linhas:[{nome:'Remada', passos:['Apoie a mão no banco.']}]};
  await app.ctx.EsportesExportar.pdf(uma);
  const doc = await PDFDocument.load(await downloads[0].blob.arrayBuffer());
  const texto = conteudoPagina(doc, doc.getPages()[0]);
  assert.equal(doc.getPageCount(), 1);
  assert.match(texto, /1 exercício/);
  assert.match(texto, /Apoie a mão no banco/);
  assert.doesNotMatch(texto, /undefined|Intensidade ou carga/);
  assert.throws(() => app.ctx.EsportesExportar.planilha({...uma, linhas:[]}), /Escolha/);
});

test('PDF incorpora a foto local uma vez e ignora URLs externas ou arquivos ausentes', async () => {
  const jpg = readFileSync(new URL('../publico/assets/esportes/hyrox/remo.jpg',import.meta.url));
  const quadros = [];
  const caminhos = [];
  class Foto {
    naturalWidth = 1254;
    naturalHeight = 623;
    async decode() {
      caminhos.push(this.src);
      if (this.src.includes('ausente')) throw new Error('Imagem indisponível');
    }
  }
  const document = {createElement(tipo) {
    assert.equal(tipo, 'canvas');
    return {
      getContext() { return {fillRect() {}, drawImage() {}}; },
      toBlob(cb, formato) {
        assert.equal(formato, 'image/jpeg');
        quadros.push([this.width, this.height]);
        cb(new Blob([jpg], {type:formato}));
      }
    };
  }};
  const {app, downloads} = captura({Image:Foto, document});
  const imagem = './assets/esportes/hyrox/remo.jpg';
  const imagens = [imagem, imagem, './assets/esportes/ausente.jpg', 'https://example.org/imagem.jpg'];
  await app.ctx.EsportesExportar.pdf({titulo:'Remada', modalidade:'hyrox', linhas:imagens.map((imagem,i) =>
    ({nome:'Remo '+(i+1), imagem, passos:['Apoie os pés.']}))});
  assert.deepEqual(quadros, [[760, 378]]);
  assert.deepEqual(caminhos, [imagem, './assets/esportes/ausente.jpg']);
  const doc = await PDFDocument.load(await downloads[0].blob.arrayBuffer());
  const xobjects = doc.context.enumerateIndirectObjects().filter(([, obj]) => obj.dict?.toString().includes('/Subtype /Image'));
  assert.equal(xobjects.length, 1);
  assert.match(doc.getPages().map(p => conteudoPagina(doc, p)).join(' '), /Remo 4/);
});
