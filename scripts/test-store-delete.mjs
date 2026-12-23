import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker from '../worker.mjs';
const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+f,'utf8'));
let failData=false;
const DB={prepare(sql){const stmt=sqlite.prepare(sql);function bound(args){return {bind:(...v)=>bound(v),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>{if(failData&&sql==='DELETE FROM stores WHERE id=?')throw Error('injected DB failure');return {meta:stmt.run(...args)};}};}return bound([]);},batch(stmts){sqlite.exec('BEGIN');try{const result=stmts.map(s=>s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const keys=new Set();let failStorage=false;
const BUCKET={list({prefix,limit}){const found=[...keys].filter(k=>k.startsWith(prefix));return {objects:found.slice(0,limit).map(key=>({key})),truncated:found.length>limit};},delete(items){for(const key of items){keys.delete(key);if(failStorage)throw Error('injected partial R2 deletion');}},get(key){return keys.has(key)?{body:'image'}:null;}};
const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''),hash=createHash('sha256').update(token).digest('hex');
for(const id of ['target','target-extra','legacy']){
 sqlite.prepare('INSERT INTO stores(id,name) VALUES(?,?)').run(id,'ร้าน '+id);
 sqlite.prepare("INSERT INTO salespeople(id,name,email,username,role,store_id,session,expires) VALUES(?,?,?,?,'store_admin',?,?,?)").run(id,id,id+'@test.invalid',id,id,hash,Date.now()+60000);
 sqlite.prepare('INSERT INTO inventory(id,car,store_id) VALUES(?,?,?)').run(id,JSON.stringify({stock_id:'CAR',status:'available'}),id);
 sqlite.prepare("INSERT INTO crm_leads(id,details,store_id) VALUES(?,'{}',?)").run(id,id);
 sqlite.prepare("INSERT INTO closed_sales(stock_id,lead_id,customer,asking,price,deposit,delivery,actor,store_id) VALUES(?,?,'buyer',1,1,0,'','actor',?)").run(id,id,id);
 sqlite.prepare("INSERT INTO delivery_checks(stock_id,item,owner,done,revision,changed_by,changed_at,store_id) VALUES(?,'key','admin',1,1,'actor','now',?)").run(id,id);
 sqlite.prepare("INSERT INTO audit_log(at,actor_name,action,entity_type,entity_id,summary,store_id) VALUES('now','actor','edit','car',?,'test',?)").run(id,id);
 sqlite.prepare('INSERT INTO inventory_imports(store_id) VALUES(?)').run(id);
 sqlite.prepare('INSERT INTO purge_file_manifest VALUES(?,?)').run(id,'car-photos/'+id+'/orphan.jpg');
 sqlite.prepare('INSERT INTO login_limits VALUES(?,1,9999999999999)').run('name:'+id);
 for(let n=0;n<205;n++)keys.add(`car-photos/${id}/nested/${n}.jpg`);
 keys.add(`store-brand/${id}/light/logo.png`);
}
const origin='https://test.invalid';
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.invalid'};
const request=(path,body,headers=owner,method=body?'POST':'GET')=>worker.fetch(new Request(origin+path,{method,headers:{origin,'content-type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})}),{DB,SUPER_ADMIN_EMAIL:'owner@example.invalid',BUCKET});
const remove=(id='target',name='ร้าน '+id)=>request('/api/store-delete',{storeId:id,confirmName:name});
assert.equal((await request('/api/store-delete',{storeId:'target',confirmName:'ร้าน target'},{})).status,401);
assert.equal((await request('/api/store-delete',{storeId:'target',confirmName:'ร้าน target'},{cookie:'__Host-carflow='+token})).status,403);
assert.equal((await request('/api/store-delete')).status,405);
assert.equal((await remove('target','wrong')).status,400);
assert.equal(sqlite.prepare("SELECT disabled FROM stores WHERE id='target'").get().disabled,0);
failStorage=true;assert.equal((await remove()).status,503);
assert.equal(sqlite.prepare("SELECT disabled FROM stores WHERE id='target'").get().disabled,2);
assert.equal(sqlite.prepare("SELECT session FROM salespeople WHERE id='target'").get().session,null);
assert.equal((await request('/api/public-cars?storeId=target')).status,404);
assert.equal((await request('/media/car-photos/target/nested/2.jpg')).status,404);
assert.throws(()=>sqlite.prepare("INSERT INTO crm_leads VALUES('late','{}',1,'[]','target')").run(),/STORE_DELETING/);
assert.throws(()=>sqlite.prepare("UPDATE inventory SET car='{}' WHERE id='target'").run(),/STORE_DELETING/);
assert.throws(()=>sqlite.prepare("INSERT INTO store_uploads(object_key,store_id) VALUES('late','target')").run(),/STORE_DELETING/);
failStorage=false;
sqlite.exec("UPDATE store_deletions SET lease='other',lease_until=unixepoch('now')+120 WHERE store_id='target'");
assert.equal((await (await remove()).json()).retryAfter,3);
sqlite.exec("UPDATE store_deletions SET lease_until=0 WHERE store_id='target'");
for(let n=0;n<4;n++)assert.equal((await (await remove()).json()).done,false);
failData=true;assert.equal((await remove()).status,503);
assert.ok(sqlite.prepare("SELECT id FROM inventory WHERE store_id='target'").get());
failData=false;assert.equal((await (await remove()).json()).done,true);
assert.equal((await (await remove()).json()).done,true);
for(const table of ['salespeople','inventory','crm_leads','closed_sales','delivery_checks','audit_log','vehicle_history','stock_activity','inventory_imports','store_uploads']){
 assert.equal(sqlite.prepare(`SELECT count(*) n FROM ${table} WHERE store_id='target'`).get().n,0,table);
 if(!['store_uploads'].includes(table))assert.ok(sqlite.prepare(`SELECT count(*) n FROM ${table} WHERE store_id='target-extra'`).get().n,table+' other');
}
assert.equal(sqlite.prepare("SELECT count(*) n FROM purge_file_manifest WHERE stock_id='target'").get().n,0);
assert.equal([...keys].filter(k=>k.startsWith('car-photos/target/')||k.startsWith('store-brand/target/')).length,0);
assert.equal([...keys].filter(k=>k.startsWith('car-photos/target-extra/')||k.startsWith('store-brand/target-extra/')).length,206);
// An upload already in flight delays purge; interrupted uploads expire and retry.
sqlite.exec("INSERT INTO store_uploads(object_key,store_id) VALUES('pending','legacy')");
assert.equal((await (await remove('legacy')).json()).retryAfter,3);
sqlite.exec("DELETE FROM store_uploads WHERE object_key='pending'");
for(let i=0;i<6;i++){const r=await remove('legacy');assert.equal(r.status,200);if((await r.json()).done)break;}
assert.equal((await request('/api/stores')).status,200);
assert.equal(sqlite.prepare("SELECT id FROM stores WHERE id='legacy'").get(),undefined);
assert.throws(()=>sqlite.prepare("INSERT INTO stores(id,name) VALUES('legacy','resurrect')").run(),/STORE_DELETING/);
console.log('PASS: owner authorization, POST only, exact name, partial R2 failure, pagination, lease recovery, atomic DB rollback/retry, repeat completion, blocked writes/uploads, public hiding, upload drain, tenant isolation and legacy tombstone. No production data used.');
