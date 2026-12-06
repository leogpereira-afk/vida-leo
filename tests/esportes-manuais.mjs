import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';

test('abrir manuais nas modalidades preserva a navegação de Saúde e isola os anexos', () => {
  const {document, Event} = parseHTML('<html><body></body></html>');
  const anexos = [];
  const app = vm.createContext({document, URL, areaArquivos(ref) {
    anexos.push(ref);
    return document.createElement('div');
  }});
  for (const nome of ['saude-esportes-dados','saude-esportes-guias','saude-esportes-forca','saude-esportes-visuais','saude-esportes','esportes-manuais']) {
    const caminho = new URL('../publico/' + nome + '.js', import.meta.url);
    vm.runInContext(readFileSync(caminho, 'utf8'), app, {filename: nome});
  }
  const saude = app.saudeEsportes();
  saude.querySelector('[data-esp-modalidade="corrida"]').click();
  saude.querySelector('[data-esp-tab="glossary"]').click();
  for (const [id, titulo] of [['corrida','Corrida'], ['mtb','Mountain bike'], ['hyrox','HYROX'], ['musculacao','Musculação']]) {
    const manual = app.esportesManual(id);
    assert.ok(manual.querySelector('.esp-titulo-modalidade').textContent.includes(titulo));
    assert.ok(manual.querySelector('[data-esp-item] ol'));
    assert.ok(manual.querySelector('.esp-guia-figura img'));
    assert.equal(manual.querySelector('.esp-voltar'), null);
    manual.querySelector('[data-esp-tab="gear"]').click();
    assert.equal(app.SaudeEsportesUI.modalidade, 'corrida');
    assert.equal(app.SaudeEsportesUI.secao, 'glossary');
    assert.ok(!anexos.includes('esportes-manual-' + id));
    const arquivos = manual.querySelector('details.esp-nota-compartilhada');
    arquivos.open = true;
    arquivos.dispatchEvent(new Event('toggle'));
    arquivos.dispatchEvent(new Event('toggle'));
    assert.equal(anexos.filter(ref => ref === 'esportes-manual-' + id).length, 1);
  }
});
