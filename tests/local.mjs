import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
export const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
  for(const sql of readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint'))
    if(sql.trim())sqlite.exec(sql);
const DB={
  prepare(sql){
    const stmt=sqlite.prepare(sql);
    const bound=args=>({
      bind:(...v)=>bound(v),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),
      run:()=>stmt.columns().length?{results:stmt.all(...args),meta:{changes:sqlite.prepare('SELECT changes() n').get().n}}:{meta:stmt.run(...args)}
    });
    return bound([]);
  },
  batch(stmts){
    sqlite.exec('BEGIN');
    try{const r=stmts.map(s=>s.run());sqlite.exec('COMMIT');return r;}
    catch(e){sqlite.exec('ROLLBACK');throw e;}
  }
};
export const files=new Map();
const BUCKET={
  async put(k,stream,metadata){files.set(k,{body:Buffer.from(await new Response(stream).arrayBuffer()),...metadata});},
  get:k=>files.get(k),head:k=>files.get(k),
  delete:keys=>[keys].flat().forEach(k=>files.delete(k)),
  list:({prefix})=>({objects:[...files.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})
};
export const env={DB,BUCKET,SUPER_ADMIN_EMAIL:'local-owner@example.invalid'};
export const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.SUPER_ADMIN_EMAIL};
export const respond=(req,bindings=env)=>worker.fetch(req,bindings);
export const paths=new Map();
export async function query(path,headers={},data,expected=200,bindings=env){
  const origin='https://local.invalid',body=data instanceof FormData?data:JSON.stringify(data);
  const res=await respond(new Request(origin+path,{method:body?'POST':'GET',headers:{origin,...(typeof body==='string'?{'content-type':'application/json'}:{}),...headers},body}),bindings);
  const route=path.split('?')[0];
  if(route.startsWith('/api/'))paths.set(route,[...new Set([...(paths.get(route)||[]),res.status])]);
  if(res.status!==expected)throw Error(path+' expected '+expected+' got '+res.status+' '+(await res.text()).slice(0,95));
  return res;
}
