import assert from 'node:assert/strict';

// Adaptador de teste isolado. Mantém o histórico de chamadas e permite introduzir
// conflitos no intervalo entre a cópia de segurança e a gravação condicional.
export function memoria() {
  const linhas = new Map(), log = [];
  const db = {linhas,log,from(nome) {
    assert.equal(nome,'painel_cache');
    const filtros = new Map();
    let alteracao;
    return {
      eq(k,v){filtros.set(k,v);return this},
      is(k,v){return this.eq(k,v)},
      select(campos){assert.equal(campos,alteracao?'chave':'*');return this},
      update(valor){alteracao=valor;return this},
      async insert(linha){
        const k=linha.chave;
        log.push(['insert',k]);
        db.antes?.('insert',k,linha);
        if (linhas.has(k)) return {error:{code:'23505'}};
        linhas.set(k,structuredClone(linha));
        return {error:null};
      },
      async maybeSingle(){
        const k=filtros.get('chave'),metodo=alteracao?'update':'select';
        assert.ok(k);
        log.push([metodo,k]);
        db.antes?.(metodo,k);
        const linha=linhas.get(k);
        if (!alteracao) return {data:structuredClone(linha??null),error:null};
        assert.ok(filtros.has('atualizado_em'));
        if (linha?.valor?.versao) assert.ok(filtros.has('valor->>versao'));
        for (const [campo,v] of filtros) {
          if ((campo==='valor->>versao'?String(linha?.valor.versao):linha?.[campo])!==v) return {data:null,error:null};
        }
        linhas.set(k,{...linha,...structuredClone(alteracao)});
        return {data:{chave:k},error:null};
      }
    };
  }};
  return db;
}
