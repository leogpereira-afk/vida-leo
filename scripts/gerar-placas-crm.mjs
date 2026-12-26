// node scripts/gerar-placas-crm.mjs [caminho/do/catalogo.json] [--check]
// A base integral da empresa fica fora da árvore pública da Central.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';

const args = process.argv.slice(2);
const origem = args.find(s => s !== '--check') ??
  new URL('../../../outputs/Inteligencia-Placas/03-Catalogo/catalogo.json', import.meta.url);
const destino = new URL('../publico/placas/crm-catalogo.mjs', import.meta.url);
const produtos = JSON.parse(await readFile(origem, 'utf8'));
assert(Array.isArray(produtos) && produtos.length === 34, 'A base deve ter 34 ofertas.');
assert.equal(new Set(produtos.map(p => p.codigo)).size, 34, 'Código repetido.');
const avulsas = new Set(produtos.filter(p => p.tipo === 'avulsa').map(p => p.codigo));
assert.equal(avulsas.size, 22, 'Confira as 22 placas avulsas.');
assert.equal(produtos.filter(p => p.tipo === 'kit').length, 12, 'Confira os 12 kits.');

const linhas = produtos.map(p => {
  const kit = p.tipo === 'kit';
  assert.match(p.codigo, kit ? /^KIT(0[1-9]|1[0-2])$/ : /^PD[A-Z]{1,2}\d{2}$/);
  assert.equal(p.material, 'Acrílico transparente');
  assert.equal(p.espessura_mm, 3, 'Espessura incompatível com a operação.');
  for (const campo of [p.nome, p.segmento]) assert.match(campo, /^[\p{L}][\p{L} -]{1,80}$/u);
  assert(Array.isArray(p.composicao) && p.composicao.every(c => avulsas.has(c)));
  assert.equal(p.composicao.length, p.quantidade);
  assert.equal(new Set(p.composicao).size, p.quantidade);
  if (kit) assert(p.quantidade >= 2 && p.quantidade <= 5);
  else assert.deepEqual(p.composicao, [p.codigo]);
  assert.deepEqual(p.variantes.map(v => v.lado_cm).sort(), [30, 40]);
  for (const v of p.variantes) {
    assert.equal(v.sku, p.codigo + '-' + v.lado_cm);
    assert.deepEqual(v.componentes, p.composicao.map(c => c + '-' + v.lado_cm));
  }
  return '  ' + JSON.stringify([p.codigo, p.nome, p.segmento, p.composicao]) + ',';
});

const atual = await readFile(destino, 'utf8');
const inicio = '  // Início dos dados públicos\n';
const fim = '  // Fim dos dados públicos';
const a = atual.indexOf(inicio), b = atual.indexOf(fim);
assert(a !== -1 && b > a, 'Não foi possível localizar os dados do catálogo no módulo.');
const novo = atual.slice(0, a + inicio.length) + linhas.join('\n') + '\n' + atual.slice(b);
if (args.includes('--check')) assert(novo === atual, 'O catálogo do CRM diverge do arquivo oficial.');
else if (novo !== atual) await writeFile(destino, novo);
console.log('Catálogo conferido com 34 ofertas, 68 variações e acrílico transparente de 3 mm.');
