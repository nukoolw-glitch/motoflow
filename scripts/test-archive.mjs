import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.mjs';

const sqlite=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
  sqlite.exec(readFileSync('drizzle/'+file,'utf8'));
const DB={prepare(sql){
  const statement=sqlite.prepare(sql);
  function bound(args){
    return {bind:(...values)=>bound(values),first:()=>statement.get(...args),
      all:()=>({results:statement.all(...args)}),run:()=>({meta:statement.run(...args)})};
  }
  return bound([]);
}};
const photoKeys=new Set(['car-photos/legacy/A/old.jpg','car-photos/legacy/~by-id/A/current.jpg','car-photos/legacy/B/keep.jpg','store-brand/legacy/logo.png']);
let failDelete=false;
const BUCKET={list:({prefix})=>({objects:[...photoKeys].filter(k=>k.startsWith(prefix)).map(key=>({key}))}),
  delete(keys){if(failDelete)throw Error('simulated storage failure');for(const key of keys)photoKeys.delete(key);}};
const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
sqlite.exec("INSERT INTO stores(id,name) VALUES('legacy','Test')");
sqlite.prepare("INSERT INTO salespeople(id,name,email,role,temporary,expires,session) VALUES('manager','manager','test@example.com','store_admin',0,?,?)").run(Date.now()+3600000,createHash('sha256').update(token).digest('hex'));
const origin='https://test.example';
const request=(route,options={})=>worker.fetch(new Request(origin+route,{...options,headers:{cookie:'__Host-carflow='+token,origin,'content-type':'application/json',...options.headers}}),{DB,BUCKET});
const report=async()=>{const r=await request('/api/analytics?range=all');assert.equal(r.status,200);return r.json();};
const list=async()=> (await (await request('/api/cars')).json()).map(c=>c.stock_id);
const nonce=()=>sqlite.prepare('SELECT nonce FROM archive_runner').get().nonce;
const run=()=>request('/api/maintenance/sold-cars',{method:'POST',headers:{Authorization:'Bearer '+nonce()}});
for(const id of ['A','B','C','D']){
  const car={stock_id:id,brand:'Test',model:id,status:id==='D'?'sold':'available',price_thb:200000};
  sqlite.prepare('INSERT INTO inventory(id,car) VALUES(?,?)').run(id,JSON.stringify(car));
  if(id==='D')continue;
  sqlite.prepare("INSERT INTO crm_leads(id,details) VALUES(?,'{}')").run(id);
  sqlite.prepare("INSERT INTO closed_sales(stock_id,lead_id,customer,asking,price,deposit,delivery,actor,created) VALUES(?,?,'Buyer',200000,200000,0,'2026-11-30','manager',datetime('now','-8 days'))").run(id,id);
}
sqlite.exec("UPDATE inventory SET car_changed_at=datetime('now','-6 days','-23 hours','-59 minutes') WHERE id='A'");
sqlite.exec("UPDATE inventory SET car_changed_at=datetime('now','-8 days') WHERE id IN ('B','C')");
assert.equal((await request('/api/maintenance/sold-cars',{method:'POST'})).status,401);
assert.equal((await request('/api/delivery',{method:'POST',body:JSON.stringify({id:'B',item:'keys',owner:'admin',done:true,revision:0})})).status,200);
sqlite.exec("UPDATE inventory SET car=json_set(car,'$.details','changed') WHERE id='C'");
const before=await report();
assert.equal(before.summary.revenue,600000);
await run();
assert.equal((await list()).length,4);
assert.equal(photoKeys.size,4);
sqlite.exec("UPDATE inventory SET car_changed_at=datetime('now','-7 days') WHERE id='A'");
assert.equal((await request('/api/delivery?id=A')).status,200);
assert.ok((await list()).includes('A'));
await run();
assert.equal(photoKeys.size,4);
assert.equal(sqlite.prepare("SELECT photos_purged FROM inventory WHERE id='A'").get().photos_purged,0);
sqlite.exec("UPDATE inventory SET trash_until=datetime('now','-1 minute') WHERE id='A'");
failDelete=true;
await assert.rejects(run(),/storage failure/);
const cleanupLogs=async()=> (await request('/api/photo-cleanup-log')).json();
assert.ok((await cleanupLogs())[0].failed);
failDelete=false;
assert.equal((await (await run()).json()).completed,1);
assert.deepEqual(new Set(await list()),new Set(['B','C','D']));
// All four fixtures are sold. Add an unsold car to check the public filter as well.
sqlite.prepare('INSERT INTO inventory(id,car) VALUES(?,?)').run('E',JSON.stringify({stock_id:'E',brand:'Test',model:'E',status:'available',price_thb:200000}));
const pub=await (await request('/api/public-cars?storeId=legacy')).json();
assert.deepEqual(new Set(pub.cars.map(c=>c.stock_id)),new Set(['E']));
assert.deepEqual([...photoKeys],['car-photos/legacy/B/keep.jpg','store-brand/legacy/logo.png']);
assert.equal((await (await run()).json()).more,false);
const after=await report();
assert.deepEqual(after.summary,before.summary);
assert.equal(after.archived[0].stock,'A');
const history=await (await request('/api/vehicle-history?id=A')).json();
assert.equal(history.sale.price,200000);
assert.ok(history.events.some(e=>e.kind==='sold'));
console.log('PASS: boundary, read-only access, delivery and car edits, status without sale, retry, both listings, owned uploads, history and revenue (600000 before and after).');

const [log]=await cleanupLogs();
assert.equal(log.stock,'A');
assert.equal(log.done,1);
assert.equal(log.files,2);
assert.ok(log.failed);
sqlite.exec("INSERT INTO inventory(id,car,store_id,archived_at) VALUES('other::A','{}','other',CURRENT_TIMESTAMP)");
assert.equal((await cleanupLogs()).length,1);
sqlite.exec("UPDATE salespeople SET role='sales' WHERE id='manager'");
assert.equal((await request('/api/photo-cleanup-log')).status,403);
console.log('PASS: store isolation, admin authorization, failure/retry and confirmed count of 2 files.');
