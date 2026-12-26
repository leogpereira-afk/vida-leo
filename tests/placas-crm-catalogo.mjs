import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {catalogo_skus, obterSKU, separar, resumoPla} from '../publico/placas/crm-catalogo.mjs';

const exemplo = [
  {sku:'KIT09-30', qtd:2},
  {sku:'PDP12-30', qtd:1},
  {sku:'PDP04-40', qtd:1}
];

test('Catálogo do CRM reproduz apenas os campos públicos da base de 25/12/2026', () => {
  // Calculado a partir das variantes e dos componentes do catalogo.json vigente.
  const soma = createHash('sha256').update(JSON.stringify(catalogo_skus)).digest('hex');
  assert.equal(soma, '87e4bcbf64780d464144baeb1dbfe6102ee483addbedbc5393e8660983711702');
  assert.equal(catalogo_skus.length, 68);
  assert.equal(new Set(catalogo_skus.map(p => p.sku)).size, 68);
  assert.equal(new Set(catalogo_skus.map(p => p.segmento)).size, 8);
  for (const lado of [30, 40]) {
    const ofertas = catalogo_skus.filter(p => p.lado === lado);
    assert.equal(ofertas.filter(p => p.componentes.length === 1).length, 22);
    assert.equal(ofertas.filter(p => p.componentes.length > 1).length, 12);
    for (const p of ofertas) {
      assert.equal(p.sku, p.codigo + '-' + lado);
      assert.equal(p.espessura, 3);
      assert.equal(obterSKU(p.sku), p);
      for (const sku of p.componentes) {
        assert.equal(obterSKU(sku).lado, lado);
        assert.deepEqual(obterSKU(sku).componentes, [sku]);
      }
      assert.deepEqual(separar([{sku:p.sku, qtd:2}]), p.componentes.map(sku => ({sku, qtd:2})));
    }
  }
});

test('Catálogo somente leitura, inclusive os componentes internos dos kits', () => {
  assert.throws(() => catalogo_skus.pop(), TypeError);
  assert.throws(() => { obterSKU('PDA01-30').espessura = 2; }, TypeError);
  assert.throws(() => obterSKU('KIT01-40').componentes.push('PDA01-30'), TypeError);
});

test('Separação física do guia mantém seis placas e distingue as medidas na correção', () => {
  const antes = structuredClone(exemplo);
  assert.deepEqual(separar(exemplo), [
    {sku:'PDP12-30',qtd:3}, {sku:'PDP04-30',qtd:2}, {sku:'PDP04-40',qtd:1}
  ]);
  const revisao = [exemplo[0], {sku:'PDP12-40', qtd:1}, exemplo[2]];
  assert.deepEqual(separar(revisao), [
    {sku:'PDP12-30',qtd:2}, {sku:'PDP04-30',qtd:2},
    {sku:'PDP12-40',qtd:1}, {sku:'PDP04-40',qtd:1}
  ]);
  assert.deepEqual(exemplo, antes);
  assert.deepEqual(separar([]), []);
});

test('Somente SKU oficial, quantidade inteira positiva e espessura de 3 mm', () => {
  for (const sku of ['PDP04-15', 'KIT01-15', 'KIT13-40', 'PDP04', 'pdp04-30', 'PDP04-30 ',
    'PDP04-40-2mm', '__proto__', null, undefined, ['PDP04-30']]) {
    assert.throws(() => obterSKU(sku), /SKU/);
    assert.throws(() => separar([{sku,qtd:1}]), /SKU/);
  }
  for (const qtd of [1.5, 0, -1, NaN, null, '2', true, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => separar([{sku:'KIT01-40',qtd}]));
  }
  assert.throws(() => separar([exemplo[0],exemplo[0]]), /repetido/);
  assert.throws(() => resumoPla([]));
  for (const espessura of [0, 2, null, 4, '2 mm']) {
    assert.throws(() => separar([{...exemplo[0],espessura}]), /revisão humana/i);
    assert.throws(() => resumoPla([{...exemplo[0],espessura_mm:espessura}]), /revisão humana/i);
  }
  assert.throws(() => separar([{...exemplo[0], lado:15}]), /medida/i);
  assert.throws(() => resumoPla(exemplo, {versao:'1\ntexto'}));
});

test('Plá confere kits, medidas, versão e CEP transitório sem copiar dados extras', () => {
  const linhas = exemplo.map(l => ({...l, espessura:3, observacao:'não reproduzir', valor:0}));
  const texto = resumoPla(linhas, {entrega:true,cep:'01234567',versao:2});
  for (const trecho of ['Plá','versão 2','2 × KIT09-30','30 × 30 cm','40 × 40 cm',
    'PDP12-30','PDP04-30','PDP04-40','6 placas','acrílico transparente de 3 mm','01234-567','sob consulta']) {
    assert.ok(texto.includes(trecho), trecho);
  }
  assert.equal(texto, resumoPla(linhas, {entrega:true,cep:'01234-567',versao:2}));
  assert.doesNotMatch(texto, /não reproduzir|R\$|grátis|pago|liberad/i);
  const retirada = resumoPla([exemplo[1]], {cep:'01234567'});
  assert.match(retirada, /1 placa de acrílico/);
  assert.doesNotMatch(retirada, /01234|CEP/);
  for (const cep of ['', '00000-000', '1234567', '01234-567 rua', '123456789', 12345678]) {
    assert.throws(() => resumoPla(linhas, {entrega:true,cep}), /CEP/);
  }
});
