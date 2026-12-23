import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker from '../worker.mjs';
const sqlite=new DatabaseSync(':memory:');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){const stmt=sqlite.prepare(sql);const bound=args=>({bind:(...v)=>bound(v),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>{if(stmt.columns().length){const results=stmt.all(...args);return {results,meta:{changes:sqlite.prepare('SELECT changes() n').get().n}};}return {meta:stmt.run(...args)};}});return bound([]);},batch(stmts){sqlite.exec('BEGIN');try{const r=stmts.map(s=>s.run());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const hash=t=>createHash('sha256').update(t).digest('hex');
const enc=new TextEncoder();
async function verifier(password){const salt='test-salt',key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);return salt+':'+Buffer.from(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-512',salt:enc.encode(salt),iterations:100000},key,256)).toString('hex');}
const password=crypto.randomUUID();
const legacy=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
sqlite.exec("INSERT INTO stores(id,name) VALUES('test','Test')");
sqlite.prepare("INSERT INTO salespeople(id,name,email,username,verifier,store_id,role,temporary,session,expires) VALUES('user','Test','test@example.com','tester',?,'test','sales',0,?,?)").run(await verifier(password),hash(legacy),Date.now()+3600000);
const origin='https://test.invalid';
const call=(path,token,body,headers={})=>worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{origin,'content-type':'application/json',...(token?{cookie:'__Host-carflow='+token}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})}),{DB,BUCKET:{list:()=>({objects:[]})}});
const fromCookie=r=>r.headers.get('set-cookie')?.match(/__Host-carflow=([a-f0-9]{64})/)?.[1];
async function login(pass=password){const r=await call('/api/login',null,{username:'tester',password:pass,storeId:'test'});assert.equal(r.status,200);return fromCookie(r);}

const token=await login();
assert.equal((await call('/api/store-settings',token,{lineUrl:'https://lin.ee/test'})).status,403);
sqlite.exec("UPDATE salespeople SET role='store_admin' WHERE id='user'; INSERT INTO stores(id,name,line_url) VALUES('other','Other','https://lin.ee/other')");
const settings={headerText:'Test',logoLightUrl:'',logoDarkUrl:'',mobilePhone:'0812345678'};
for(const lineUrl of ['https://lin.ee/example','https://line.me/ti/p/~example','https://line.me/R/ti/p/@example']){
  assert.equal((await call('/api/store-settings',token,{...settings,lineUrl:' '+lineUrl+' '})).status,200);
  for(const path of ['/api/store-settings','/api/me','/api/store-brand?storeId=test'])assert.equal((await (await call(path,token)).json()).lineUrl,lineUrl);
}
for(const lineUrl of ['javascript:alert(1)','http://lin.ee/a','https://line.me.evil.test/a','https://line.me@evil.test/','https://user:pass@line.me/a','https://example.com'])assert.equal((await call('/api/store-settings',token,{...settings,lineUrl})).status,400);
assert.equal((await call('/api/store-settings',token,settings)).status,200);
assert.equal((await (await call('/api/store-settings',token)).json()).lineUrl,'https://line.me/R/ti/p/@example');
assert.equal((await call('/api/store-settings',token,{...settings,lineUrl:''})).status,200);
assert.equal((await (await call('/api/store-brand?storeId=test')).json()).lineUrl,'');
assert.equal(sqlite.prepare("SELECT line_url FROM stores WHERE id='other'").get().line_url,'https://lin.ee/other');
const {lineContactButton}=await import('../public/catalogue.js');
assert.equal(lineContactButton(''),'');assert.equal(lineContactButton('javascript:alert(1)'),'');
assert.match(lineContactButton('https://lin.ee/example'),/class="line-contact-button"/);
assert.match(lineContactButton('https://line.me/a?x=1&y=2'),/x=1&amp;y=2/);
console.log('PASS: admin permissions, store isolation, save/read/trim/clear/omit, invalid URL rejection, public and member exposure, button visibility and escaping');
