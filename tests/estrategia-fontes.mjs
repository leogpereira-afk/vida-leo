import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lerFontesEstrategia} from '../supabase/functions/leo-sync/estrategia-fontes.mjs'

const person = (id, extras={})=>({id,colecao:'colaboradores',apagado:false,registro:{nome:'Pessoa '+id, statusId:'presente',empresa:'Impresilk', salario:10.11, ...extras}})
function fixture() {
  return {
    registros:[
      {id:'presente',colecao:'status',apagado:false,registro:{contaComoAtivo:true}},
      {id:'licenca',colecao:'status',apagado:false,registro:{contaComoAtivo:true}},
      {id:'saiu',colecao:'status',apagado:false,registro:{contaComoAtivo:false}},
      person('a',{statusId:'licenca',areaId:'area',cargoId:'cargo',conta:'privado',cpf:'privado'}),person('b'),
      person('z',{empresa:'Outra'}),person('w',{empresa:''}),person('diretoria',{ehDirecao:true}),
      person('ex',{dataDesligamento:'2030-01-01'}),person('fora',{statusId:'saiu'}),{...person('apagada'),apagado:true},
      {id:'area',colecao:'areas',apagado:false,registro:{nome:'Setor de teste'}},
      {id:'cargo',colecao:'cargos',apagado:false,registro:{nome:'Função de teste'}}
    ],
    painel_registros:[{colecao:'bancos',id:'p',registro:{banco:'Banco de teste',agencia:'1',conta:'10',titular:'Impresilk',pix:'privado',telefone:'privado'}}],
    leo_estado:[{id:true,dados:{empresasPJ:[{id:'empresa',nome:'Impresilk',cnpj:'00000000000000'},{id:'outra',nome:'Outra'}],bancos:[
      {id:'vinculada',empresaId:'empresa',origemGestao:'p',banco:'Banco de teste',agencia:'1',conta:'10',saldo:99},
      {id:'outra-empresa',empresaId:'outra',titular:'Impresilk'}, {id:'pessoal',titular:'Impresilk',grupo:'PF'},
      {id:'doc-diverge',empresaId:'empresa',titular:'Impresilk',doc:'00000000000001'}
    ]}}]
  }
}
function server(tables, fault) {
  const requests=[]
  function from(table) {
    let source=tables[table], selection=''
    function result(start,end) {
      if (!source || fault===table) return {error:{message:'detalhe interno'}}
      const rows=source.slice(start,end===undefined?undefined:end+1)
      return {data:rows.map(row=>Object.fromEntries(selection.split(',').map(part=>{
        if (!part.includes(':'))return [part,row[part]]
        const [name,path]=part.split(':'),[col,key]=path.split('->')
        return [name,row[col]?.[key]??null]
      })))}
    }
    return {
      select(s){selection=s;requests.push({table,s});return this},eq(k,v){source=source?.filter(x=>x[k]===v);return this},
      in(k,list){source=source?.filter(x=>list.includes(x[k]));requests.push({table,ids:list});return Promise.resolve(result(0))},
      order(){return this},range(i,j){return Promise.resolve(result(i,j))},maybeSingle(){const res=result(0);return Promise.resolve(res.error?res:{data:res.data[0]})}
    }
  }
  return {from,requests}
}
test('Estratégia lê só salários do quadro confirmado e soma a base em centavos',async()=>{
  const db=server(fixture()), r=await lerFontesEstrategia(db)
  assert.equal(r.people.status,'ok')
  assert.equal(r.people.count,2)
  assert.equal(r.people.unassignedCompanyCount,1)
  assert.equal(r.people.salaryTotal,20.22)
  assert.deepEqual(db.requests.find(q=>q.ids).ids,['a','b'])
  assert.equal(r.people.rows[0].sector,'Setor de teste')
  assert.equal(r.people.rows[0].role,'Função de teste')
  assert.equal(r.people.rows[0].salary,10.11)
  assert.equal(r.banks.rows.length,1)
  assert.equal(r.banks.rows[0].balance,null)
  assert.equal(r.banks.rows[0].id,'central:vinculada')
  assert.ok(!/privado|cpf|saldo|telefone/i.test(JSON.stringify(r)))
})
test('Estratégia distingue salário ausente, zero informado e fonte indisponível',async()=>{
  const data=fixture()
  data.registros.find(row=>row.id==='a').registro.salario=null
  data.registros.find(row=>row.id==='b').registro.salario=0
  const partial=await lerFontesEstrategia(server(data))
  assert.equal(partial.people.status,'partial')
  assert.equal(partial.people.knownSalaryTotal,0)
  assert.equal(partial.people.salaryTotal,null)
  assert.equal(partial.people.missingSalaryCount,1)
  const fail=await lerFontesEstrategia(server(data,'registros'))
  assert.equal(fail.people.count,null)
  assert.equal(fail.people.knownSalaryTotal,null)
  assert.equal(fail.banks.status,'ok')
  assert.doesNotMatch(JSON.stringify(fail),/detalhe interno/)
})
test('Estratégia exige ficha PJ inequívoca e ignora identificadores bancários conflitantes',async()=>{
  const data=fixture()
  data.leo_estado[0].dados.empresasPJ.push({id:'duplicada',nome:'IMPRESILK'})
  const ambiguous=await lerFontesEstrategia(server(data))
  assert.equal(ambiguous.banks.status,'unavailable')
  assert.equal(ambiguous.people.status,'ok')
})
test('Estratégia não encerra o quadro na primeira página nem duplica complementos bancários',async()=>{
  const data=fixture()
  data.registros.push(...Array.from({length:415},(_,i)=>person('more-'+i)))
  const r=await lerFontesEstrategia(server(data))
  assert.equal(r.people.count,417)
  assert.equal(r.people.rows.length,417)
})
