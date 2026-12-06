import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReplica} from '../publico/lideranca/replica-local.js';

test('a réplica exige coleções completas antes de substituir a cópia do aparelho', () => {
  const names = ['items','files','settings'];
  const complete = {items:[],files:[],settings:[]};
  assert.doesNotThrow(() => validateReplica(complete,names));
  for (const invalid of [{items:[],files:[]}, {...complete, outro:[]}, {...complete, items:[{id:'repetido'},{id:'repetido'}]},
    {...complete, settings:[{id:'__lideranca_replica_local_v1',value:'externo'}]}]) {
    assert.throws(() => validateReplica(invalid,names));
  }
});

test('anexos chegam inteiros e o histórico mantém sequências numéricas distintas', () => {
  const names = ['files','activity','settings'];
  const complete = {files:[{id:'arquivo',blob:new Blob(['teste'])}],activity:[{sequence:1,id:'evento'}],settings:[]};
  assert.doesNotThrow(() => validateReplica(complete,names));
  for (const invalid of [{...complete,files:[{id:'arquivo',blob:{size:5}}]}, {...complete,activity:[{sequence:'1'}]},
    {...complete,activity:[{sequence:1},{sequence:1}]}]) {
    assert.throws(() => validateReplica(invalid,names));
  }
});
