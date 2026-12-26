import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
const fonte=new URL('../scripts/publicar-functions.sh',import.meta.url);
function repo(t){
 const dir=mkdtempSync(join(tmpdir(),'leo-functions-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 mkdirSync(join(dir,'scripts'));copyFileSync(fonte,join(dir,'scripts/publicar-functions.sh'));
 for(const fn of ['leo-sync','equipe-auth']){mkdirSync(join(dir,'supabase/functions',fn),{recursive:true});writeFileSync(join(dir,'supabase/functions',fn,'index.ts'),'export const teste=1;\n')}
 mkdirSync(join(dir,'fake-bin'));const log=join(dir,'chamadas.txt');
 writeFileSync(join(dir,'fake-bin/curl'),'#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_CALLS"\nprintf \'{"version":17,"status":"ACTIVE"}\\n\'\n');chmodSync(join(dir,'fake-bin/curl'),0o755);
 git('init','-q');git('config','user.name','Teste');git('config','user.email','teste@example.invalid');git('add','scripts','supabase');git('commit','-qm','base');const base=git('rev-parse','HEAD');
 const mudar=(arquivo,conteudo)=>{mkdirSync(join(dir,arquivo,'..'),{recursive:true});writeFileSync(join(dir,arquivo),conteudo);git('add','scripts','supabase');git('commit','-qm','alteracao');return git('rev-parse','HEAD')};
 const rodar=(...args)=>spawnSync('bash',['scripts/publicar-functions.sh',...args],{cwd:dir,encoding:'utf8',env:{...process.env,SUPABASE_ACCESS_TOKEN:'token-ficticio-teste',TEST_CALLS:log,PATH:join(dir,'fake-bin')+':'+process.env.PATH}});
 const chamadas=()=>{try{return readFileSync(log,'utf8').trim().split('\n').filter(Boolean)}catch{return []}};
 return{dir,git,base,mudar,rodar,chamadas};
}

test('push de leo-sync publica somente leo-sync, sem equipe-auth',t=>{
 const r=repo(t),head=r.mudar('supabase/functions/leo-sync/index.ts','export const teste=2;\n');const p=r.rodar('--changed',r.base,head);
 assert.equal(p.status,0,p.stderr+p.stdout);assert.equal(r.chamadas().length,1);assert.match(r.chamadas()[0],/slug=leo-sync/);assert.doesNotMatch(r.chamadas()[0],/slug=equipe-auth/);
});

test('mudança apenas no script não publica função alguma',t=>{
 const r=repo(t),head=r.mudar('scripts/publicar-functions.sh',readFileSync(fonte,'utf8')+'\n# comentario de teste\n');const p=r.rodar('--changed',r.base,head);
 assert.equal(p.status,0,p.stderr+p.stdout);assert.equal(r.chamadas().length,0);assert.match(p.stdout,/Nenhuma function alterada/);
});

test('mais de um arquivo da mesma função gera apenas um deploy',t=>{
 const r=repo(t);r.mudar('supabase/functions/leo-sync/modulo.ts','export const a=1;\n');const head=r.mudar('supabase/functions/leo-sync/index.ts','export const b=2;\n');const p=r.rodar('--changed',r.base,head);
 assert.equal(p.status,0,p.stderr+p.stdout);assert.equal(r.chamadas().length,1);
});

test('remoção de função no repositório nunca apaga nem republica a função remota',t=>{
 const r=repo(t);rmSync(join(r.dir,'supabase/functions/leo-sync'),{recursive:true});r.git('add','supabase');r.git('commit','-qm','remove');const p=r.rodar('--changed',r.base,r.git('rev-parse','HEAD'));
 assert.equal(p.status,0,p.stderr+p.stdout);assert.equal(r.chamadas().length,0);assert.match(p.stdout,/não será removida|nao sera removida/);
});

test('referência inválida ou ausente bloqueia antes de qualquer deploy',t=>{
 const r=repo(t);for(const base of ['HEAD~999','f'.repeat(40),'--all']){const p=r.rodar('--changed',base,r.base);assert.notEqual(p.status,0);assert.equal(r.chamadas().length,0)}
});

test('mudança em dependência compartilhada exige seleção explícita sem publicar todas por surpresa',t=>{
 const r=repo(t),head=r.mudar('supabase/functions/_shared/seguro.ts','export const a=1;\n');const p=r.rodar('--changed',r.base,head);
 assert.notEqual(p.status,0);assert.equal(r.chamadas().length,0);assert.match(p.stderr+p.stdout,/compartilhada/);
});

test('execução manual sem argumentos mantém publicação completa explícita',t=>{
 const r=repo(t),p=r.rodar();assert.equal(p.status,0,p.stderr+p.stdout);assert.equal(r.chamadas().length,2);assert.match(r.chamadas().join('\n'),/slug=equipe-auth/);assert.match(r.chamadas().join('\n'),/slug=leo-sync/);
});

test('inclui módulos transitivos mesmo com aspas simples',t=>{
 const r=repo(t);
 r.mudar('supabase/functions/leo-sync/base.ts','export const base=1;');
 r.mudar('supabase/functions/leo-sync/fila.ts',"import {base} from './base.ts'; export {base};");
 const head=r.mudar('supabase/functions/leo-sync/index.ts','import {base} from "./fila.ts"; export {base};');
 const p=r.rodar('--changed',r.base,head);
 assert.equal(p.status,0,p.stderr+p.stdout);
 assert.match(r.chamadas()[0],/filename=base.ts/);
 assert.match(r.chamadas()[0],/filename=fila.ts/);
});

test('inclui módulos JavaScript na publicação da função de Marketing',t=>{
 const r=repo(t);
 r.mudar('supabase/functions/leo-sync/marketing.mjs','export const leitura=()=>({ok:true});');
 r.mudar('supabase/functions/leo-sync/util.js','export const n=1;');
 const head=r.mudar('supabase/functions/leo-sync/index.ts','import {leitura} from "./marketing.mjs"; export {leitura};');
 const p=r.rodar('--changed',r.base,head);
 assert.equal(p.status,0,p.stderr+p.stdout);
 assert.equal(r.chamadas().length,1);
 assert.match(r.chamadas()[0],/filename=marketing.mjs/);
 assert.match(r.chamadas()[0],/filename=util.js/);
});

test('alterar só o catálogo ou o domínio do CRM inclui os dois módulos em leo-sync',t=>{
 const r=repo(t);
 r.mudar('supabase/functions/leo-sync/index.ts','import { aplicar } from "../../../publico/placas/crm-dominio.mjs";\n');
 const curl=join(r.dir,'fake-bin/curl');
 const conferir=`for campo do
   case "$campo" in
     file=@*";filename=index.ts;"*)
       arquivo=\${campo#file=@}
       arquivo=\${arquivo%%;*}
       grep -Fq 'from "./crm-dominio.mjs"' "$arquivo" || exit 7
       ;;
   esac
 done`;
 writeFileSync(curl,readFileSync(curl,'utf8').replace('#!/bin/sh','#!/bin/sh\n'+conferir));
 mkdirSync(join(r.dir,'publico/placas'),{recursive:true});
 for(const arquivo of ['crm-dominio.mjs','crm-catalogo.mjs']){
   writeFileSync(join(r.dir,'publico/placas',arquivo),'export const versao=1;\n');
 }
 r.git('add','publico');r.git('commit','-qm','base CRM');
 for(const arquivo of ['crm-dominio.mjs','crm-catalogo.mjs']){
   const base=r.git('rev-parse','HEAD');
   writeFileSync(join(r.dir,'publico/placas',arquivo),'export const versao=2;\n');
   r.git('add','publico');r.git('commit','-qm','nova regra');
   const p=r.rodar('--changed',base,r.git('rev-parse','HEAD'));
   assert.equal(p.status,0,p.stderr+p.stdout);
   const chamada=r.chamadas().at(-1);
   assert.match(chamada,/slug=leo-sync/);
   assert.match(chamada,/filename=crm-dominio\.mjs/);
   assert.match(chamada,/filename=crm-catalogo\.mjs/);
 }
 assert.equal(r.chamadas().length,2);
});

function repoPla(t){
 const r=repo(t);
 const criar=(nome,conteudo)=>{
   const caminho=join(r.dir,nome);
   mkdirSync(join(caminho,'..'),{recursive:true});
   writeFileSync(caminho,conteudo);
 };
 criar('supabase/functions/leo-sync/index.ts','import {aplicar} from "../../../publico/placas/crm-dominio.mjs";');
 criar('supabase/functions/leo-placas-pla/index.ts',"import {criar} from './servico.mjs';");
 criar('supabase/functions/leo-placas-pla/servico.mjs',`import {atender} from './dialogo.mjs';
import {inicial} from "../../../publico/placas/crm-dominio.mjs"; export const criar=inicial;`);
 criar('supabase/functions/leo-placas-pla/dialogo.mjs',`import {aplicar} from '../../../publico/placas/crm-dominio.mjs';
import {catalogo_skus} from '../../../publico/placas/crm-catalogo.mjs'; export const atender=aplicar;`);
 criar('publico/placas/crm-dominio.mjs',"import './crm-catalogo.mjs'; export const inicial=1, aplicar=1;");
 criar('publico/placas/crm-catalogo.mjs','export const catalogo_skus=[];');
 criar('publico/placas/nao-incluir.mjs','export const privado=1;');
 r.git('add','publico','supabase');r.git('commit','-qm','Plá e CRM');
 const curl=join(r.dir,'fake-bin/curl');
 const conferir=`for campo do
  case "$campo" in
   file=@*)
    arquivo=\${campo#file=@}
    arquivo=\${arquivo%%;*}
    test -s "$arquivo" || exit 7
    if grep -Fq '../../../publico/placas/' "$arquivo"; then exit 8; fi
    case "$campo" in
      *";filename=servico.mjs;"*)
       grep -Fq 'from "./crm-dominio.mjs"' "$arquivo" || exit 9
       grep -Fq "from './dialogo.mjs'" "$arquivo" || exit 10 ;;
      *";filename=dialogo.mjs;"*)
       grep -Fq "from './crm-dominio.mjs'" "$arquivo" || exit 11
       grep -Fq "from './crm-catalogo.mjs'" "$arquivo" || exit 12 ;;
    esac ;;
  esac
 done`;
 writeFileSync(curl,readFileSync(curl,'utf8').replace('#!/bin/sh','#!/bin/sh\n'+conferir));
 return r;
}

test('módulo do Plá alterado envia apenas o Plá com imports locais e limpa os temporários',t=>{
 const r=repoPla(t),base=r.git('rev-parse','HEAD');
 const head=r.mudar('supabase/functions/leo-placas-pla/meta.mjs','export const teste=1;');
 const p=r.rodar('--changed',base,head);
 assert.equal(p.status,0,p.stderr+p.stdout);
 assert.equal(r.chamadas().length,1);
 const [chamada]=r.chamadas();
 assert.match(chamada,/slug=leo-placas-pla/);
 for(const nome of ['index.ts','meta.mjs','dialogo.mjs','servico.mjs','crm-dominio.mjs','crm-catalogo.mjs'])
   assert.equal(chamada.split('filename='+nome+';').length,2,nome);
 assert.doesNotMatch(chamada,/nao-incluir/);
 for(const [,arquivo] of chamada.matchAll(/file=@([^;]+);filename=(?:dialogo|servico)\.mjs;/g))
   assert.equal(existsSync(arquivo),false);
 assert.equal(r.git('diff','--name-only'),'');
});

test('cada regra compartilhada atualiza leo-sync e Plá uma só vez no mesmo push',t=>{
 const r=repoPla(t);
 for(const nome of ['crm-dominio.mjs','crm-catalogo.mjs']){
   const base=r.git('rev-parse','HEAD'),inicio=r.chamadas().length;
   writeFileSync(join(r.dir,'publico/placas/',nome),'\n// revisão\n',{flag:'a'});
   r.git('add','publico');r.git('commit','-qm','revisão do CRM');
   const p=r.rodar('--changed',base,r.git('rev-parse','HEAD'));
   assert.equal(p.status,0,p.stderr+p.stdout);
   const chamadas=r.chamadas().slice(inicio);
   assert.deepEqual(chamadas.map(s=>s.match(/slug=([\w-]+)/)[1]).sort(),['leo-placas-pla','leo-sync']);
   for(const chamada of chamadas){
     assert.match(chamada,/filename=crm-dominio\.mjs/);
     assert.match(chamada,/filename=crm-catalogo\.mjs/);
   }
 }
 const p=r.rodar('--changed',r.base,r.git('rev-parse','HEAD'));
 assert.equal(p.status,0,p.stderr+p.stdout);
 assert.equal(r.chamadas().length,6);
});

test('publicação manual completa inclui Plá quando existe e aceita selecionar só o Plá',t=>{
 const r=repoPla(t);
 const tudo=r.rodar();
 assert.equal(tudo.status,0,tudo.stderr+tudo.stdout);
 assert.equal(r.chamadas().length,3);
 assert.equal(r.chamadas().filter(c=>c.includes('slug=leo-placas-pla')).length,1);
 const soPla=r.rodar('leo-placas-pla');
 assert.equal(soPla.status,0,soPla.stderr+soPla.stdout);
 assert.equal(r.chamadas().length,4);
 assert.match(r.chamadas().at(-1),/slug=leo-placas-pla/);
});

test('falta do catálogo impede o envio de um pacote incompleto do Plá',t=>{
 const r=repoPla(t);
 rmSync(join(r.dir,'publico/placas/crm-catalogo.mjs'));
 const p=r.rodar('leo-placas-pla');
 assert.notEqual(p.status,0);
 assert.match(p.stderr,/crm-catalogo\.mjs/);
 assert.equal(r.chamadas().length,0);
});
