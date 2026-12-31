const configuredOwner = env => String(env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
const json = (value, status = 200) => Response.json(value, {status, headers:{'Cache-Control':'no-store'}});
const enc = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async text => hex(await crypto.subtle.digest('SHA-256',enc.encode(text)));
async function verifier(password,salt=random()) {
  const key = await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  const result = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-512',salt:enc.encode(salt),iterations:100000},key,256);
  return salt+':'+hex(result);
}
const cookie = (token,age) => '__Host-carflow='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
const passwordOK = p => typeof p==='string' && p.length>=12 && p.length<=128;
const adminPasswordOK = p => typeof p==='string' && p.length>=8 && p.length<=128 && !/[^a-z0-9]/.test(p);
const adminPasswordHint = 'ใช้เฉพาะ a–z และ 0–9 จำนวน 8–128 ตัว';
const usernameOK = u => /^[a-z0-9._-]{3,40}$/.test(u);
const stageLabels={new:'ลูกค้าใหม่',contact:'ติดต่อแล้ว',visit:'นัดดูรถ',offer:'เสนอราคา',won:'ปิดการขาย',lost:'ไม่สำเร็จ'};
const statusLabels={available:'พร้อมขาย',reserved:'จองแล้ว',sold:'ขายแล้ว'};
async function recordAudit(db,actor,action,entityType,entityId,summary,before=null,after=null){
  await db.prepare('INSERT INTO audit_log(at,actor_id,actor_name,action,entity_type,entity_id,summary,before_json,after_json,store_id) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(new Date().toISOString(),actor.id||null,actor.name,action,entityType,String(entityId),summary,before===null?null:JSON.stringify(before),after===null?null:JSON.stringify(after),actor.storeId||'legacy').run();
}
const auditActor=(admin,seller)=>admin?{id:seller?.id||'admin',name:seller?.name||'แอดมิน',storeId:seller?.store_id||'legacy'}:{id:seller.id,name:seller.name,storeId:seller.store_id};
const stockKey=(storeId,stockId)=>storeId==='legacy'?stockId:`${storeId}::${stockId}`;
function asset(path,render) {
  const item=assets[path];
  return Array.isArray(item) ? new Response(render?render(item[1]):item[1],{headers:{'Content-Type':item[0]+'; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}}) : new Response('Not found',{status:404});
}
const legacyFolder = id => id.replace(/[^a-zA-Z0-9_-]/g,'_');
const photoFolder = (store,id) => `car-photos/${encodeURIComponent(store)}/~by-id/${encodeURIComponent(id)}/`;
const staffPhotoFolder = (store,id) => `car-photos/${encodeURIComponent(store)}/~staff/${encodeURIComponent(id)}/`;
async function purgePhotos(env,row) {
  async function deleteListed(keys){
    if(!keys.length)return;
    await env.DB.prepare('INSERT OR IGNORE INTO purge_file_manifest(stock_id,object_key) SELECT ?,value FROM json_each(?)').bind(row.id,JSON.stringify(keys)).run();
    await env.BUCKET.delete(keys);
  }
  const car=JSON.parse(row.car);
  const parent=`car-photos/${encodeURIComponent(row.store_id)}/`;
  const oldPrefix=parent+legacyFolder(car.stock_id)+'/';
  const siblings=await env.DB.prepare("SELECT json_extract(car,'$.stock_id') AS stock FROM inventory WHERE store_id=? AND id<>?").bind(row.store_id,row.id).all();
  const ambiguous=siblings.results.some(other=>legacyFolder(other.stock)===legacyFolder(car.stock_id));
  const prefixes=[photoFolder(row.store_id,car.stock_id),staffPhotoFolder(row.store_id,car.stock_id)];
  if(!ambiguous)prefixes.push(oldPrefix);
  for(const prefix of prefixes){
    // Read the first page repeatedly. A retry can resume after any successful delete.
    const page=await env.BUCKET.list({prefix,limit:500});
    const keys=page.objects.map(o=>o.key).filter(key=>!key.slice(prefix.length).includes('/'));
    await deleteListed(keys);
    if(page.truncated)return false;
  }
  // A car code can be edited while its existing uploads remain under the old
  // object prefix. Delete the exact uploads still referenced by this car too.
  const referenced=new Set();
  for(const url of [...(car.photos||[]),...(car.staffPhotos||[]),car.image_url]){
    if(typeof url!=='string'||!url.startsWith('/media/'))continue;
    let key;
    try{key=decodeURIComponent(url.slice(7));}catch{continue;}
    if(key.startsWith(parent))referenced.add(key);
  }
  const referencedExisting=[];
  for(const key of referenced)if(await env.BUCKET.head(key))referencedExisting.push(key);
  await deleteListed(referencedExisting);
  if(ambiguous){
    const keys=new Set();
    for(const url of [...(car.photos||[]),car.image_url]){
      if(typeof url!=='string'||!url.startsWith('/media/'))continue;
      let key;
      try{key=decodeURIComponent(url.slice(7));}catch{continue;}
      if(key.startsWith(oldPrefix)&&!key.slice(oldPrefix.length).includes('/'))keys.add(key);
    }
    const existing=[];
    for(const key of keys)if(await env.BUCKET.head(key))existing.push(key);
    await deleteListed(existing);
  }
  await env.DB.prepare("UPDATE inventory SET photos_purged=1,purge_finished_at=CURRENT_TIMESTAMP,purge_file_count=(SELECT count(*) FROM purge_file_manifest WHERE stock_id=inventory.id),car=json_remove(car,'$.photos','$.staffPhotos','$.image_url') WHERE id=? AND archived_at IS NOT NULL AND photos_purged=0").bind(row.id).run();
  return true;
}
async function archiveBatch(env){
  const db=env.DB;
  // Eligibility and the write lock are evaluated in one SQLite statement.
  await db.prepare(`UPDATE inventory SET archived_at=CURRENT_TIMESTAMP,trash_until=datetime('now','+'||(SELECT retention_days FROM stores WHERE id=inventory.store_id)||' days'),revision=revision+1 WHERE id IN (
    SELECT i.id FROM inventory i JOIN closed_sales s ON s.stock_id=i.id AND s.store_id=i.store_id
    WHERE EXISTS(SELECT 1 FROM stores WHERE id=i.store_id AND disabled=0) AND i.archived_at IS NULL AND json_extract(i.car,'$.status')='sold'
    AND max(unixepoch(s.created),coalesce(unixepoch(i.car_changed_at),CASE WHEN i.revision>2 THEN (SELECT unixepoch(started_at) FROM archive_runner WHERE id=1) ELSE 0 END),
      coalesce((SELECT max(unixepoch(changed_at)) FROM delivery_checks d WHERE d.stock_id=i.id AND d.store_id=i.store_id),0),
      coalesce((SELECT max(unixepoch(at)) FROM audit_log a WHERE a.store_id=i.store_id AND a.entity_type='car' AND a.entity_id=json_extract(i.car,'$.stock_id')),0)
    )<=unixepoch('now')-604800 LIMIT 8)`).run();
  const rows=await db.prepare("SELECT id,store_id,car FROM inventory WHERE archived_at IS NOT NULL AND photos_purged=0 AND coalesce(trash_until,datetime(archived_at,'+30 days'))<=CURRENT_TIMESTAMP AND EXISTS(SELECT 1 FROM stores WHERE id=inventory.store_id AND disabled=0) ORDER BY archived_at,id LIMIT 8").all();
  let completed=0;
  for(const row of rows.results){
    try{
      if(await purgePhotos(env,row))completed++;
    }catch(error){
      await db.prepare('UPDATE inventory SET purge_failed_at=CURRENT_TIMESTAMP WHERE id=? AND photos_purged=0').bind(row.id).run();
      throw error;
    }
  }
  await db.prepare('UPDATE archive_runner SET last_run=CURRENT_TIMESTAMP WHERE id=1').run();
  return {completed,more:rows.results.length>0};
}
async function runMaintenance(req,env){
  if(req.method!=='POST')return json({},405);
  const token=req.headers.get('Authorization')||'';
  if(!token){
    await env.DB.prepare('INSERT OR IGNORE INTO archive_runner(id,nonce) VALUES(1,lower(hex(randomblob(32))))').run();
    return json({},401);
  }
  if(!/^Bearer [0-9a-f]{64}$/.test(token))return json({},403);
  const used=await env.DB.prepare('UPDATE archive_runner SET nonce=lower(hex(randomblob(32))) WHERE id=1 AND nonce=?').bind(token.slice(7)).run();
  if(!used.meta.changes)return json({},403);
  if(!env.BUCKET)return json({},503);
  return json(await archiveBatch(env));
}
// Register uploads before writing R2 so deletion can drain in-flight writes.
async function putStoreObject(env,storeId,key,file){
  await env.DB.prepare('INSERT INTO store_uploads(object_key,store_id) VALUES(?,?)').bind(key,storeId).run();
  try{
    await env.BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type,cacheControl:'no-store'}});
    const active=await env.DB.prepare('SELECT id FROM stores WHERE id=? AND disabled=0').bind(storeId).first();
    if(!active){await env.BUCKET.delete([key]);throw Error('STORE_DELETING');}
  }finally{
    await env.DB.prepare('DELETE FROM store_uploads WHERE object_key=?').bind(key).run();
  }
}
// Only a generated filename is persisted. The store always supplies its own prefix.
const validBannerFile=name=>typeof name==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(jpg|png|webp)$/.test(name);
const bannerKey=(id,file)=>`store-brand/${id}/banner/${file}`;
const bannerUrl=(id,file)=>validBannerFile(file)?'/media/'+bannerKey(encodeURIComponent(id),file):'';

async function updateBanner(req,env,storeId){
  if(!env.BUCKET)return json({error:'พื้นที่จัดเก็บภาพยังไม่พร้อม'},503);
  const row=await env.DB.prepare('SELECT banner_file FROM stores WHERE id=? AND disabled=0').bind(storeId).first();
  if(!row)return json({error:'ไม่พบร้านที่ใช้งานอยู่'},404);
  let form;
  try{form=await req.formData();}catch{return json({error:'อ่านข้อมูลภาพไม่สำเร็จ'},400);}
  const reset=form.get('action')==='reset';
  const file=form.get('banner');
  if(form.has('storeId')&&form.get('storeId')!==storeId)return json({error:'ร้านไม่ตรงกับบัญชีที่เข้าสู่ระบบ'},403);
  if(form.get('previous')!==bannerUrl(storeId,row.banner_file))return json({error:'รูปมีการเปลี่ยนแปลง กรุณาโหลดหน้าตั้งค่าใหม่'},409);
  let next=null;
  if(!reset){
    if(!(file instanceof File)||file.size<16||file.size>4*1024*1024)return json({error:'เลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 4 MB'},400);
    const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
    const matches=(offset,...values)=>values.every((v,i)=>bytes[i+offset]===v);
    const ext=file.type==='image/jpeg'&&matches(0,255,216,255)?'jpg':
      file.type==='image/png'&&matches(0,137,80,78,71,13,10,26,10)&&matches(12,73,72,68,82)?'png':
      file.type==='image/webp'&&matches(0,82,73,70,70)&&matches(8,87,69,66,80,86,80,56)?'webp':'';
    if(!ext)return json({error:'ไฟล์ภาพไม่ถูกต้อง กรุณาเลือก JPG, PNG หรือ WebP'},400);
    next=crypto.randomUUID()+'.'+ext;
    await putStoreObject(env,storeId,bannerKey(storeId,next),file);
  }
  // Avoid overwriting a newer upload while the file was being transferred.
  const updated=await env.DB.prepare('UPDATE stores SET banner_file=? WHERE id=? AND disabled=0 AND banner_file IS ?')
    .bind(next,storeId,row.banner_file).run();
  if(!updated.meta.changes){
    if(next)await env.BUCKET.delete(bannerKey(storeId,next));
    return json({error:'รูปมีการเปลี่ยนแปลง กรุณาโหลดหน้าตั้งค่าใหม่'},409);
  }
  if(validBannerFile(row.banner_file)){
    try{await env.BUCKET.delete(bannerKey(storeId,row.banner_file));}
    catch{console.warn('store_banner_cleanup_failed');}
  }
  return json({bannerUrl:bannerUrl(storeId,next)});
}


async function deleteStore(req,env,body){
  const db=env.DB, id=body.storeId;
  if(typeof id!=='string'||!id||typeof body.confirmName!=='string')return json({error:'กรุณาพิมพ์ชื่อร้านยืนยัน'},400);
  const store=await db.prepare('SELECT name FROM stores WHERE id=?').bind(id).first();
  if(!store){
    const done=await db.prepare("SELECT store_id FROM store_deletions WHERE store_id=? AND phase='done'").bind(id).first();
    return done?json({done:true}):json({error:'ไม่พบร้านนี้'},404);
  }
  if(body.confirmName!==store.name)return json({error:'ชื่อร้านไม่ตรง กรุณาพิมพ์ชื่อร้านให้ตรงทุกตัวอักษร'},400);
  if(!env.BUCKET)return json({error:'พื้นที่จัดเก็บภาพยังไม่พร้อม กรุณาลองใหม่'},503);
  // D1 batch is atomic: block new writes and revoke every session together.
  await db.batch([
    db.prepare('UPDATE salespeople SET session=NULL,expires=NULL WHERE store_id=? AND EXISTS(SELECT 1 FROM stores WHERE id=? AND disabled<>2)').bind(id,id),
    db.prepare("INSERT OR IGNORE INTO store_deletions(store_id) VALUES(?)").bind(id),
    db.prepare('UPDATE stores SET disabled=2 WHERE id=?').bind(id)
  ]);
  const lock=crypto.randomUUID();
  const claimed=await db.prepare("UPDATE store_deletions SET lease=?,lease_until=unixepoch('now')+120 WHERE store_id=? AND phase<>'done' AND (lease IS NULL OR lease_until<unixepoch('now'))").bind(lock,id).run();
  if(!claimed.meta.changes){
    const finished=await db.prepare("SELECT store_id FROM store_deletions WHERE store_id=? AND phase='done'").bind(id).first();
    return finished?json({done:true}):json({done:false,message:'มีงานลบกำลังทำงาน กรุณาลองต่ออีกสักครู่',retryAfter:3});
  }
  try{
    const upload=await db.prepare("SELECT object_key FROM store_uploads WHERE store_id=? AND started_at>datetime('now','-15 minutes') LIMIT 1").bind(id).first();
    if(upload)return json({done:false,message:'กำลังรอการอัปโหลดที่เริ่มก่อนลบร้านสิ้นสุด',retryAfter:3});
    // Re-read first page: repeat and retry safely after any partial R2 failure.
    for(const prefix of [`car-photos/${encodeURIComponent(id)}/`,`store-brand/${id}/`]){
      const page=await env.BUCKET.list({prefix,limit:100});
      if(page.objects.length){
        await env.BUCKET.delete(page.objects.map(object=>object.key));
        return json({done:false,message:'กำลังลบรูปภาพของร้าน…'});
      }
    }
    const statements=[
      db.prepare('DELETE FROM purge_file_manifest WHERE stock_id IN (SELECT id FROM inventory WHERE store_id=?)').bind(id),
      db.prepare("DELETE FROM login_limits WHERE id IN (SELECT 'name:'||username FROM salespeople WHERE store_id=?)").bind(id),
      ...['delivery_checks','closed_sales','vehicle_history','stock_activity','audit_log','crm_leads','inventory','inventory_imports','push_outbox','push_subscriptions','login_sessions','salespeople','store_uploads'].map(table=>db.prepare(`DELETE FROM ${table} WHERE store_id=?`).bind(id)),
      db.prepare('DELETE FROM stores WHERE id=?').bind(id),
      // Keep only an opaque tombstone: allows retries and prevents legacy resurrection.
      db.prepare("UPDATE store_deletions SET phase='done',lease=NULL,lease_until=NULL WHERE store_id=?").bind(id)
    ];
    await db.batch(statements);
    return json({done:true});
  }catch(error){
    return json({error:'ลบยังไม่เสร็จ ร้านถูกระงับใช้งานแล้ว กดลองลบต่อเพื่อทำงานที่ค้างให้เสร็จ'},503);
  }finally{
    await db.prepare('UPDATE store_deletions SET lease=NULL,lease_until=NULL WHERE store_id=? AND lease=?').bind(id,lock).run();
  }
}
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function validPushEndpoint(value){
  try{const u=new URL(value);return value.length<=2048 && u.protocol==='https:' && !u.username && !u.password && !u.port && !u.hash && (u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname.endsWith('.push.services.mozilla.com')||u.hostname==='web.push.apple.com'||u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com'));}catch{return false;}
}
function pushFailure(code,cause){
  const error=Error(code);error.code=code;
  console.error('push_delivery_failed',JSON.stringify({code,cause:typeof cause?.name==='string'?cause.name:'Error'}));
  return error;
}
function pushErrorMessage(code){
  if(code==='PUSH_CONFIG')return 'การตั้งค่าระบบส่งแจ้งเตือนบนเซิร์ฟเวอร์ไม่ถูกต้อง (PUSH_CONFIG)';
  if(code==='PUSH_SIGN')return 'เซิร์ฟเวอร์สร้างคำขอแจ้งเตือนไม่สำเร็จ (PUSH_SIGN)';
  if(code==='PUSH_TIMEOUT')return 'บริการแจ้งเตือนตอบกลับช้า กรุณาลองใหม่ (PUSH_TIMEOUT)';
  if(code==='PUSH_NETWORK')return 'เซิร์ฟเวอร์เชื่อมต่อบริการแจ้งเตือนไม่สำเร็จ (PUSH_NETWORK)';
  if(code==='PUSH_HTTP_404'||code==='PUSH_HTTP_410')return 'การลงทะเบียนเครื่องนี้หมดอายุ กรุณากดเปิดรับแจ้งเตือนเครื่องนี้อีกครั้ง';
  return 'บริการแจ้งเตือนปฏิเสธคำขอ ('+code+') กรุณาแจ้งรหัสนี้ให้ผู้ดูแลระบบ';
}
async function sendWebPush(env,endpoint){
  if(!validPushEndpoint(endpoint))throw pushFailure('INVALID_ENDPOINT');
  const header=b64url(enc.encode(JSON.stringify({typ:'JWT',alg:'ES256'})));
  const claims=b64url(enc.encode(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:'mailto:'+configuredOwner(env)})));
  let key,signature;
  try{
    const jwk=JSON.parse(env.PUSH_PRIVATE_JWK);
    const publicKey=b64url(Uint8Array.from([4,...Uint8Array.from(atob(jwk.x.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),...Uint8Array.from(atob(jwk.y.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))]));
    if(publicKey!==env.PUSH_PUBLIC_KEY)throw Error('KeyMismatch');
    key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  }catch(error){throw pushFailure('PUSH_CONFIG',error);}
  try{signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(header+'.'+claims));}
  catch(error){throw pushFailure('PUSH_SIGN',error);}
  // Use a standard abort controller; let fetch compute Content-Length from the empty body.
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    return await fetch(endpoint,{method:'POST',redirect:'manual',headers:{Authorization:`vapid t=${header}.${claims}.${b64url(signature)}, k=${env.PUSH_PUBLIC_KEY}`,TTL:'86400',Urgency:'normal'},body:'',signal:controller.signal});
  }catch(error){throw pushFailure(controller.signal.aborted?'PUSH_TIMEOUT':'PUSH_NETWORK',error);}
  finally{clearTimeout(timer);}
}
async function drainPush(env,storeId){
  if(!env.PUSH_PRIVATE_JWK||!env.PUSH_PUBLIC_KEY)return;
  const db=env.DB;
  const jobs=(await db.prepare(`SELECT j.id,p.endpoint FROM push_outbox j JOIN push_subscriptions p ON p.id=j.subscription_id
    JOIN stores s ON s.id=j.store_id JOIN salespeople u ON u.id=p.user_id AND u.store_id=p.store_id
    WHERE j.store_id=? AND s.disabled=0 AND u.disabled=0 AND u.role='store_admin' AND j.lease_until<unixepoch('now')
    ORDER BY j.id LIMIT 20`).bind(storeId).all()).results;
  await Promise.all(jobs.map(async job=>{
    const claimed=await db.prepare("UPDATE push_outbox SET lease_until=unixepoch('now')+60,attempts=attempts+1 WHERE id=? AND lease_until<unixepoch('now')").bind(job.id).run();
    if(!claimed.meta.changes)return;
    try{
      const response=await sendWebPush(env,job.endpoint);
      if(response.ok){await db.prepare('DELETE FROM push_outbox WHERE id=?').bind(job.id).run();}
      else if([404,410].includes(response.status)){await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND store_id=?').bind(job.endpoint,storeId).run();}
      else{await db.prepare('UPDATE push_outbox SET last_status=? WHERE id=?').bind(String(response.status),job.id).run();}
    }catch(error){await db.prepare('UPDATE push_outbox SET last_status=? WHERE id=?').bind(error.code||'PUSH_NETWORK',job.id).run();}
  }));
}
async function pushAPI(path,post,body,env,seller){
  const db=env.DB,storeId=seller.store_id;
  if(path==='/api/push-config'&&!post){
    const total=await db.prepare('SELECT count(*) n FROM push_subscriptions WHERE store_id=? AND user_id=?').bind(storeId,seller.id).first();
    const pending=await db.prepare('SELECT count(*) n FROM push_outbox WHERE store_id=?').bind(storeId).first();
    return json({ready:!!(env.PUSH_PRIVATE_JWK&&env.PUSH_PUBLIC_KEY),publicKey:env.PUSH_PUBLIC_KEY||'',devices:total.n,pending:pending.n});
  }
  if(!post)return json({},405);
  if(path==='/api/push-retry'){await drainPush(env,storeId);return json({ok:true});}
  const endpoint=body.endpoint;
  if(typeof endpoint!=='string'||!validPushEndpoint(endpoint))return json({error:'อุปกรณ์แจ้งเตือนไม่ถูกต้อง'},400);
  if(path==='/api/push-unsubscribe'){
    await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND store_id=? AND user_id=?').bind(endpoint,storeId,seller.id).run();return json({ok:true});
  }
  if(path==='/api/push-status'){
    const found=await db.prepare('SELECT id FROM push_subscriptions WHERE endpoint=? AND store_id=? AND user_id=?').bind(endpoint,storeId,seller.id).first();return json({subscribed:!!found});
  }
  if(!env.PUSH_PRIVATE_JWK||!env.PUSH_PUBLIC_KEY)return json({error:'ระบบแจ้งเตือนยังไม่พร้อม'},503);
  if(path==='/api/push-test'){
    const found=await db.prepare('SELECT id FROM push_subscriptions WHERE endpoint=? AND store_id=? AND user_id=?').bind(endpoint,storeId,seller.id).first();
    if(!found)return json({error:'กรุณาเปิดรับแจ้งเตือนเครื่องนี้ก่อน'},404);
    const limited=await db.prepare("UPDATE push_subscriptions SET last_test=unixepoch('now') WHERE id=? AND last_test<unixepoch('now')-30").bind(found.id).run();
    if(!limited.meta.changes)return json({error:'รอ 30 วินาทีก่อนทดสอบอีกครั้ง'},429);
    try{
      const result=await sendWebPush(env,endpoint);
      if(result.ok)return json({ok:true});
      if([404,410].includes(result.status))await db.prepare('DELETE FROM push_subscriptions WHERE id=?').bind(found.id).run();
      const code='PUSH_HTTP_'+result.status;
      console.error('push_delivery_failed',JSON.stringify({code}));
      return json({error:pushErrorMessage(code),code,expired:[404,410].includes(result.status)},503);
    }catch(error){const code=error.code||'PUSH_NETWORK';return json({error:pushErrorMessage(code),code},503);}
  }
  if(path!=='/api/push-subscribe')return json({},404);
  const existing=await db.prepare('SELECT id,store_id,user_id FROM push_subscriptions WHERE endpoint=?').bind(endpoint).first();
  if(existing&&(existing.store_id!==storeId||existing.user_id!==seller.id))return json({error:'เครื่องนี้ผูกกับบัญชีอื่น กรุณาปิดการแจ้งเตือนของบัญชีเดิมก่อน'},409);
  const total=await db.prepare('SELECT count(*) n FROM push_subscriptions WHERE store_id=?').bind(storeId).first();
  if(!existing&&total.n>=20)return json({error:'ร้านนี้รับแจ้งเตือนได้สูงสุด 20 เครื่อง'},409);
  await db.prepare('INSERT OR IGNORE INTO push_subscriptions(id,store_id,user_id,endpoint) VALUES(?,?,?,?)').bind(crypto.randomUUID(),storeId,seller.id,endpoint).run();
  return json({ok:true});
}

async function handle(req,env,ctx) {
  const url=new URL(req.url), path=url.pathname, post=req.method==='POST';
  const db=env.DB;
  if(path==='/api/maintenance/sold-cars')return runMaintenance(req,env);
  if(!post && ['/pwa.js','/notifications.js'].includes(path))return asset(path);
  if(!post && path==='/showroom.webp')return new Response(Uint8Array.from(atob(assets[path][1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'}});
  if(!post && /^\/app-icon-(32|192|512)\.png$/.test(path))return new Response(Uint8Array.from(atob(assets[path][1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}});
  const pwaRoute=path.match(/^\/s\/([^/]+)\/(manifest.webmanifest|push-worker.js)$/);
  if(!post&&pwaRoute){
    let id;try{id=decodeURIComponent(pwaRoute[1]);}catch{return json({},404);}
    const shop=await db.prepare('SELECT name FROM stores WHERE id=? AND disabled=0').bind(id).first();
    if(!shop)return json({},404);
    if(pwaRoute[2]==='push-worker.js')return new Response(assets['/push-worker.js'][1],{headers:{'Content-Type':'text/javascript','Cache-Control':'no-store','Service-Worker-Allowed':'/s/'+encodeURIComponent(id)+'/'}});
    const base='/s/'+encodeURIComponent(id)+'/';
    return new Response(JSON.stringify({id:base,name:shop.name,short_name:shop.name,start_url:base,scope:base,display:'standalone',background_color:'#10121b',theme_color:'#10121b',icons:[192,512].map(size=>({src:'/app-icon-'+size+'.png?v=motoflow',sizes:size+'x'+size,type:'image/png',purpose:'any'}))}),{headers:{'Content-Type':'application/manifest+json','Cache-Control':'no-store'}});
  }
  const photoUpload=post && path==='/api/car-photos';
  const storeLogoUpload=post && path==='/api/store-logo';
  const backupFileUpload=post && path==='/api/backup/restore-file';
  const storeBanner=post && path==='/api/store-banner';
  const multipart=photoUpload || storeLogoUpload || backupFileUpload || storeBanner;
  const storeLogoDelete=post && path==='/api/store-logo-delete';
  const publicInventoryRoute=path.match(/^\/s\/([^/]+)\/inventory\/?$/);
  const storeRoute=path.match(/^\/s\/([^/]+)\/?$/);
  let requestedStoreId='';
  if(storeRoute||publicInventoryRoute){try{requestedStoreId=decodeURIComponent((publicInventoryRoute||storeRoute)[1]);}catch{return new Response('Not found',{status:404});}}
  const ownerEmail=configuredOwner(env);
  const superAdmin=!!ownerEmail && !!req.headers.get('oai-authenticated-user-id') && req.headers.get('oai-authenticated-user-email')?.toLowerCase()===ownerEmail;
  if (!post && req.method!=='GET') return json({},405);
  const contentType=req.headers.get('content-type')||'';
  if (post && req.headers.get('origin')!==url.origin) return json({},403);
  if (post && !multipart && !contentType.startsWith('application/json')) return json({},403);
  if (multipart && !contentType.startsWith('multipart/form-data')) return json({},400);
  const body=post && !multipart ? await req.json().catch(()=>null) : {};
  if (!body || typeof body!=='object') return json({},400);
  const username=String(body.username??'').trim().toLowerCase();
  if (post && path==='/api/login') {
    if (!usernameOK(username) || typeof body.password!=='string' || body.password.length<8 || body.password.length>128) return json({},401);
    await db.prepare("INSERT OR IGNORE INTO stores(id,name) SELECT 'legacy','ร้านเดิม' WHERE NOT EXISTS(SELECT 1 FROM store_deletions WHERE store_id='legacy')").run();
    const now=Date.now();
    const limitKeys=['name:'+username,'ip:'+(req.headers.get('cf-connecting-ip')||'unknown')];
    await db.prepare('DELETE FROM login_limits WHERE until < ?').bind(now).run();
    const limits=await db.batch(limitKeys.map(k=>db.prepare('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(k,now+900000)));
    if(limits[0].results[0].attempts>10 || limits[1].results[0].attempts>80) return json({},429);
    const loginStoreId=String(body.storeId||'');
    const user=await db.prepare('SELECT p.id,p.verifier FROM salespeople p JOIN stores s ON s.id=p.store_id AND s.disabled=0 WHERE p.username=? AND p.disabled=0 AND (?=\'\' OR s.id=?)').bind(username,loginStoreId,loginStoreId).first();
    const computed=await verifier(body.password,user?.verifier?.split(':')[0]||'missing-account');
    if (!user || computed!==user.verifier) return json({},401);
    const token=random();
    await db.prepare('DELETE FROM login_sessions WHERE expires<=?').bind(now).run();
    const saved=await db.prepare(`INSERT INTO login_sessions(token,user_id,store_id,expires) SELECT ?,p.id,p.store_id,? FROM salespeople p JOIN stores s ON s.id=p.store_id WHERE p.id=? AND p.verifier=? AND p.disabled=0 AND s.disabled=0`).bind(await digest(token),now+28800000,user.id,user.verifier).run();
    if(!saved.meta.changes)return json({},401);
    const response=json({ok:true});response.headers.set('Set-Cookie',cookie(token,28800));return response;
  }
  if(!post && path.startsWith('/media/')){
    if(!env.BUCKET)return new Response('Not found',{status:404});
    let key;
    try{key=path.slice('/media/'.length).split('/').map(decodeURIComponent).join('/');}catch{return new Response('Not found',{status:404});}
    if(!key.startsWith('car-photos/')&&!key.startsWith('store-brand/'))return new Response('Not found',{status:404});
    const mediaStore=key.split('/')[1];
    let mediaStoreId;try{mediaStoreId=decodeURIComponent(mediaStore);}catch{return new Response('Not found',{status:404});}
    if(!await db.prepare('SELECT id FROM stores WHERE id=? AND disabled=0').bind(mediaStoreId).first())return new Response('Not found',{status:404});
    const mediaUrl='/media/'+key.split('/').map(encodeURIComponent).join('/');
    const privatePhoto=key.startsWith(`car-photos/${encodeURIComponent(mediaStoreId)}/~staff/`)||await db.prepare("SELECT 1 FROM inventory i,json_each(json_extract(i.car,'$.staffPhotos')) p WHERE i.store_id=? AND p.value=? LIMIT 1").bind(mediaStoreId,mediaUrl).first();
    const archivedPhoto=key.startsWith('car-photos/') && await db.prepare("SELECT 1 FROM inventory i,json_each(i.car,'$.photos') p WHERE i.store_id=? AND i.archived_at IS NOT NULL AND p.value=? LIMIT 1").bind(mediaStoreId,mediaUrl).first();
    if((privatePhoto||archivedPhoto)&&!superAdmin){
      const mediaSession=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-carflow=([a-f0-9]{64})(?:;|$)/)?.[1];
      const authorized=mediaSession&&await db.prepare('SELECT 1 FROM active_login_sessions a JOIN salespeople p ON p.id=a.user_id AND p.store_id=a.store_id WHERE a.token=? AND a.expires>? AND a.store_id=? AND p.disabled=0').bind(await digest(mediaSession),Date.now(),mediaStoreId).first();
      if(!authorized)return new Response('Not found',{status:404});
    }
    const object=await env.BUCKET.get(key);
    if(!object)return new Response('Not found',{status:404});
    const headers=new Headers({'Content-Type':object.httpMetadata?.contentType||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    if(object.httpEtag)headers.set('ETag',object.httpEtag);
    return new Response(object.body,{headers});
  }
  if(!post && path==='/api/store-brand'){
    const storeId=String(url.searchParams.get('storeId')||'');
    if(!storeId)return json({error:'ไม่พบร้านนี้'},404);
    const store=await db.prepare('SELECT id,name,banner_file,logo_url,logo_light_url,logo_dark_url,header_text,line_url FROM stores WHERE id=? AND disabled=0').bind(storeId).first();
    if(!store)return json({error:'ไม่พบร้านนี้'},404);
    return json({storeId:store.id,storeName:store.name,bannerUrl:bannerUrl(store.id,store.banner_file),lineUrl:store.line_url||'',headerText:store.header_text||'',logoLightUrl:store.logo_light_url||store.logo_url||'',logoDarkUrl:store.logo_dark_url||store.logo_url||''});
  }
  if(post && path==='/api/car-interest'){
    const {storeId,car,ref=''}=body;
    const name=typeof body.name==='string'?body.name.trim():'';
    const phone=typeof body.phone==='string'?body.phone.replace(/[ ()-]/g,'').replace(/^\+66/,'0'):'';
    if(!name || name.length>150 || !/^\d{8,15}$/.test(phone) ||
       ![storeId,car].every(v=>typeof v==='string' && v.length>0 && v.length<=150) ||
       typeof ref!=='string' || ref.length>150)return json({error:'กรุณาตรวจชื่อและเบอร์โทร'},400);
    const now=Date.now();
    const rateKey='interest:'+await digest(req.headers.get('cf-connecting-ip')||'unknown');
    const rate=await db.prepare(`INSERT INTO login_limits(id,attempts,until) VALUES(?,1,?)
      ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN until<=? THEN 1 ELSE attempts+1 END,
      until=CASE WHEN until<=? THEN excluded.until ELSE until END RETURNING attempts`)
      .bind(rateKey,now+600000,now,now).first();
    if(rate.attempts>15)return json({error:'กรุณารอสักครู่แล้วลองอีกครั้ง'},429);
    const stock=await db.prepare(`SELECT i.id FROM inventory i JOIN stores s ON s.id=i.store_id
      WHERE i.id=? AND s.id=? AND s.disabled=0 AND json_extract(i.car,'$.status')<>'sold'`)
      .bind(stockKey(storeId,car),storeId).first();
    if(!stock)return json({error:'รถคันนี้ปิดรับการติดต่อแล้ว'},404);
    const seller=ref?await db.prepare("SELECT id,name FROM salespeople WHERE store_id=? AND id=? AND role='sales' AND disabled=0").bind(storeId,ref).first():null;
    const id=crypto.randomUUID(),day=new Date(now+7*3600000).toISOString().slice(0,10);
    const lead={id,name,phone,car,stage:'new',channel:'หน้ารถออนไลน์',createdDay:day,followup:day,
      assignee:seller?.id||'',origin:{car,sellerId:seller?.id||'',sellerName:seller?.name||'',at:new Date(now).toISOString()}};
    const insertLead=db.prepare(`INSERT INTO crm_leads(id,details,store_id) SELECT ?,?,? WHERE NOT EXISTS
      (SELECT 1 FROM crm_leads WHERE store_id=? AND json_extract(details,'$.phone')=?
      AND json_extract(details,'$.origin.car')=? AND json_extract(details,'$.stage') NOT IN ('won','lost'))`)
      .bind(id,JSON.stringify(lead),storeId,storeId,phone,car);
    await db.batch([insertLead,db.prepare(`INSERT INTO push_outbox(store_id,subscription_id,lead_id) SELECT ?,p.id,? FROM push_subscriptions p JOIN salespeople u ON u.id=p.user_id WHERE p.store_id=? AND u.disabled=0 AND u.role='store_admin' AND EXISTS(SELECT 1 FROM crm_leads WHERE id=? AND store_id=?)`).bind(storeId,id,storeId,id,storeId)]);
    const sending=drainPush(env,storeId).catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(sending);else await sending;
    return json({ok:true});
  }
  if(!post && path==='/api/public-cars'){
    const shopId=String(url.searchParams.get('storeId')||'');
    if(!shopId)return json({error:'ไม่พบร้านนี้'},404);
    const shop=await db.prepare('SELECT id FROM stores WHERE id=? AND disabled=0').bind(shopId).first();
    if(!shop)return json({error:'ไม่พบร้านนี้'},404);
    const rows=await db.prepare("SELECT car FROM inventory WHERE store_id=? AND archived_at IS NULL AND json_extract(car,'$.status')<>'sold' ORDER BY json_extract(car,'$.receivedDay') DESC,rowid DESC").bind(shopId).all();
    const allowed=['stock_id','brand','model','variant','year','registration_year','mileage_km','price_thb','status','photos','image_url','body_type','color','interior_color','condition','fuel','transmission','details','benefits','benefitNotes','priceReducedAt'];
    const cars=rows.results.map(row=>JSON.parse(row.car)).map(car=>Object.fromEntries(allowed.filter(key=>Object.hasOwn(car,key)).map(key=>[key,car[key]]))).map(car=>({...car,image_url:typeof car.image_url==='string'&&/^https:\/\//i.test(car.image_url)?car.image_url:'',status:['available','reserved','sold'].includes(car.status)?car.status:'available',photos:Array.isArray(car.photos)?car.photos.filter(photo=>typeof photo==='string'&&(/^https:\/\//i.test(photo)||photo.startsWith('/media/car-photos/'+shopId+'/'))):[]}));
    return json({cars});
  }
  if (path==='/fonts/inter.woff2' || path==='/fonts/noto-sans-thai.woff2') {
    const bytes=Uint8Array.from(atob(assets[path][1]),char=>char.charCodeAt(0));
    return new Response(bytes,{headers:{'Content-Type':'font/woff2','Cache-Control':'public, max-age=86400'}});
  }
  if (path==='/workspace.css' || path==='/workspace.js' || path==='/tasks.js' || path==='/delivery.js' || path==='/closing.js' || path==='/analytics.js' || path==='/catalogue.js' || path==='/car-form.js' || path==='/backup.js' || path==='/public-inventory.js' || path==='/showroom.css' || path==='/style.css' || path==='/theme.js' || path==='/portal.js' || path==='/super.js' || path==='/super.css') return asset(path);
  const raw=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-carflow=([a-f0-9]{64})(?:;|$)/)?.[1];
  const seller=raw && await db.prepare('SELECT p.id,p.name,p.temporary,p.verifier,a.token AS session,p.store_id,p.role FROM active_login_sessions a JOIN salespeople p ON p.id=a.user_id WHERE a.token=? AND a.expires>?').bind(await digest(raw),Date.now()).first();
  const ownerAdmin=superAdmin || seller?.role==='store_admin';
  const admin=ownerAdmin || seller?.role==='store_manager';
  const storeId=seller?.store_id||null;
  if(publicInventoryRoute){
    const shop=await db.prepare('SELECT id,banner_file FROM stores WHERE id=? AND disabled=0').bind(requestedStoreId).first();
    if(!shop)return new Response('ไม่พบลิงก์คลังรถนี้',{status:404});
    const src=bannerUrl(shop.id,shop.banner_file);
    if(!src)return asset('/public-inventory.html');
    return asset('/public-inventory.html',html=>html
      .replace('href="/showroom.webp"',`href="${src}"`)
      .replace('<section class="hero">',`<section class="hero custom-banner"><img class="store-banner" src="${src}" fetchpriority="high" alt="">`));
  }
  if(storeRoute){
    const shop=await db.prepare('SELECT id FROM stores WHERE id=? AND disabled=0').bind(requestedStoreId).first();
    if(!shop)return new Response('ไม่พบลิงก์ร้านนี้',{status:404});
    if(superAdmin)return Response.redirect(url.origin+'/',302);
    if(seller&&seller.store_id!==shop.id)return new Response('บัญชีนี้ไม่ได้อยู่ในร้านที่ระบุ',{status:403});
    return asset(['store_admin','store_manager'].includes(seller?.role)?'/index.html':'/portal.html');
  }
  if (path==='/' || path==='/index.html') return asset(superAdmin?'/super.html':admin?'/index.html':'/portal.html');
  if(path==='/super.html')return superAdmin?asset('/super.html'):new Response('Forbidden',{status:403});
  if (!superAdmin && !seller) return json({},401);
  if(path==='/api/store-delete'){
    if(!superAdmin)return json({},403);
    if(!post)return json({},405);
    return deleteStore(req,env,body);
  }
  if(path==='/api/store-admin-delete'){
    if(!superAdmin)return json({},403);
    if(!post)return json({},405);
    const {storeId:targetStore,adminId}=body;
    if(typeof targetStore!=='string'||typeof adminId!=='string')return json({},400);
    const result=await db.prepare("DELETE FROM salespeople WHERE id=? AND store_id=? AND role='store_admin'")
      .bind(adminId,targetStore).run();
    return result.meta.changes?json({ok:true}):json({error:'ไม่พบบัญชีผู้ดูแลในร้านนี้'},404);
  }
  if(path==='/api/store-admin-password'){
    if(!superAdmin)return json({},403);
    if(!post)return json({},405);
    const {storeId:targetStore,adminId,password}=body;
    if(typeof targetStore!=='string'||typeof adminId!=='string'||!adminPasswordOK(password))
      return json({error:adminPasswordHint},400);
    const result=await db.prepare(`UPDATE salespeople SET verifier=?,temporary=0,session=NULL,expires=NULL
      WHERE id=? AND store_id=? AND role='store_admin' AND username IS NOT NULL`)
      .bind(await verifier(password),adminId,targetStore).run();
    return result.meta.changes?json({ok:true}):json({error:'ไม่พบบัญชีผู้ดูแลในร้านนี้'},404);
  }
  if(superAdmin && (path==='/api/stores' || path==='/api/store-admin')){
    if(path==='/api/stores' && !post){
      await db.prepare("INSERT OR IGNORE INTO stores(id,name) SELECT 'legacy','ร้านเดิม' WHERE NOT EXISTS(SELECT 1 FROM store_deletions WHERE store_id='legacy')").run();
      const stores=(await db.prepare(`SELECT s.id,s.name,s.created_at,s.disabled,count(DISTINCT p.id) AS users,
        sum(CASE WHEN p.role='store_admin' AND p.disabled=0 THEN 1 ELSE 0 END) AS admins
        FROM stores s LEFT JOIN salespeople p ON p.store_id=s.id GROUP BY s.id ORDER BY s.created_at`).all()).results;
      const managers=(await db.prepare("SELECT id,store_id,name,username,disabled FROM salespeople WHERE role='store_admin' ORDER BY store_id,name").all()).results;
      return json({stores,admins:managers});
    }
    if((path==='/api/stores' && post) || path==='/api/store-admin'){
      const name=String(body.name||'').trim(),user=String(body.username||'').trim().toLowerCase(),password=body.password;
      const storeName=String(body.storeName||'').trim(),targetStore=path==='/api/stores'?crypto.randomUUID():String(body.storeId||'');
      if(!adminPasswordOK(password))return json({error:adminPasswordHint},400);
      if(!name||name.length>100||!usernameOK(user)||(path==='/api/stores'&&!storeName)||(path==='/api/store-admin'&&!targetStore))return json({error:'กรุณากรอกข้อมูลร้านและบัญชีให้ครบถ้วน'},400);
      if(path==='/api/store-admin'&&!await db.prepare('SELECT id FROM stores WHERE id=? AND disabled=0').bind(targetStore).first())return json({error:'ไม่พบร้านนี้'},404);
      const adminId=crypto.randomUUID(),internalEmail=adminId+'@no-email.carflow.invalid',hash=await verifier(password);
      const statements=[];
      if(path==='/api/stores')statements.push(db.prepare('INSERT INTO stores(id,name) VALUES(?,?)').bind(targetStore,storeName));
      statements.push(db.prepare("INSERT INTO salespeople(id,store_id,role,name,email,username,verifier,temporary) VALUES(?,?,'store_admin',?,?,?, ?,0)").bind(adminId,targetStore,name,internalEmail,user,hash));
      try{await db.batch(statements);}catch(error){if(String(error).includes('UNIQUE'))return json({error:'Username นี้ถูกใช้แล้ว'},409);throw error;}
      return json({storeId:targetStore,storeName:path==='/api/stores'?storeName:undefined,admin:{id:adminId,name,username}},201);
    }
  }
  // Owner routes must run after platform authentication and before the store-session gate.
  if(superAdmin && !post && path==='/api/me'){let name=req.headers.get('oai-authenticated-user-full-name')||'';if(req.headers.get('oai-authenticated-user-full-name-encoding')==='percent-encoded-utf-8'){try{name=decodeURIComponent(name);}catch{name='';}}return json({admin:true,ownerAdmin:true,superAdmin:true,name:name.trim()||req.headers.get('oai-authenticated-user-email')});}
  if(post && path==='/api/backup/restore'){
    if(!superAdmin)return json({error:'เฉพาะเจ้าของระบบเท่านั้นที่กู้คืนข้อมูลได้'},403);
    const backup=body.backup,store=backup?.tables?.stores?.[0],storeId=backup?.storeId;
    if(backup?.format!=='carflow-backup-v1'||typeof storeId!=='string'||store?.id!==storeId||typeof store?.name!=='string'||body.confirmName!==store.name)
      return json({error:'ไฟล์สำรองไม่ถูกต้อง หรือชื่อร้านที่ยืนยันไม่ตรง'},400);
    if(body.operation==='prepare'){
      if(store.banner_file!=null&&!validBannerFile(store.banner_file))return json({error:'ชื่อไฟล์แบนเนอร์ไม่ถูกต้อง'},400);
      const deleted=await db.prepare('SELECT phase FROM store_deletions WHERE store_id=?').bind(storeId).first();
      if(deleted)return json({error:'ร้านนี้มีประวัติการลบถาวร ไม่สามารถกู้ด้วยรหัสร้านเดิมได้'},409);
      await db.prepare(`INSERT INTO stores(id,name,logo_url,header_text,created_at,disabled,logo_light_url,logo_dark_url,mobile_phone,line_url,retention_days,banner_file)
        VALUES(?,?,?,?,?,0,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET banner_file=excluded.banner_file,retention_days=excluded.retention_days, name=excluded.name,logo_url=excluded.logo_url,header_text=excluded.header_text,created_at=excluded.created_at,disabled=0,logo_light_url=excluded.logo_light_url,logo_dark_url=excluded.logo_dark_url,mobile_phone=excluded.mobile_phone,line_url=excluded.line_url`)
        .bind(storeId,store.name,store.logo_url||null,store.header_text||null,store.created_at||new Date().toISOString(),store.logo_light_url||null,store.logo_dark_url||null,store.mobile_phone||null,store.line_url||null,Number.isInteger(store.retention_days)&&store.retention_days>=1&&store.retention_days<=365?store.retention_days:30,store.banner_file??null).run();
      const deletes=[
        db.prepare('DELETE FROM purge_file_manifest WHERE stock_id IN (SELECT id FROM inventory WHERE store_id=?)').bind(storeId),
        db.prepare("DELETE FROM login_limits WHERE id IN (SELECT 'name:'||username FROM salespeople WHERE store_id=? AND username IS NOT NULL)").bind(storeId),
        ...['delivery_checks','closed_sales','vehicle_history','stock_activity','audit_log','crm_leads','inventory','inventory_imports','push_outbox','push_subscriptions','login_sessions','salespeople','store_uploads'].map(table=>db.prepare(`DELETE FROM ${table} WHERE store_id=?`).bind(storeId))
      ];
      await db.batch(deletes);
      return json({ok:true,storeId});
    }
    const allowed={
      salespeople:['id','store_id','role','name','email','username','verifier','temporary','disabled','successor'],
      inventory:['id','car','booked_by','revision','action_by','store_id','booking','car_changed_at','archived_at','photos_purged','purge_finished_at','purge_file_count','purge_failed_at','trash_until'],
      crm_leads:['id','details','revision','history','store_id'],
      closed_sales:['stock_id','lead_id','customer','asking','price','deposit','delivery','actor','created','store_id'],
      delivery_checks:['stock_id','item','owner','done','revision','changed_by','changed_at','store_id'],
      vehicle_history:['seq','stock_id','at','kind','actor','customer','store_id'],
      stock_activity:['at','kind','stock_id','store_id'],
      audit_log:['id','at','actor_id','actor_name','action','entity_type','entity_id','summary','before_json','after_json','store_id'],
      inventory_imports:['store_id','imported_at'],
      purge_file_manifest:['stock_id','object_key']
    };
    const table=body.table,columns=allowed[table],rows=body.rows;
    if(body.operation!=='table'||!columns||!Array.isArray(rows)||rows.length>50)return json({error:'ชุดข้อมูลสำหรับกู้คืนไม่ถูกต้อง'},400);
    try{
      const statements=rows.map(row=>{
        if(!row||typeof row!=='object'||(row.store_id!==undefined&&row.store_id!==storeId))throw Error('STORE_MISMATCH');
        const names=columns.filter(column=>Object.hasOwn(row,column));
        if(table!=='purge_file_manifest'&&!names.includes('store_id'))throw Error('MISSING_STORE');
        const values=names.map(column=>column==='store_id'?storeId:row[column]);
        return db.prepare(`INSERT OR REPLACE INTO ${table}(${names.join(',')}) VALUES(${names.map(()=>'?').join(',')})`).bind(...values);
      });
      if(statements.length)await db.batch(statements);
      return json({ok:true,table,count:statements.length});
    }catch(error){return json({error:String(error).includes('STORE_MISMATCH')?'ข้อมูลในไฟล์มีร้านไม่ตรงกัน':'นำเข้าข้อมูล '+table+' ไม่สำเร็จ'},400);}
  }
  if(backupFileUpload){
    if(!superAdmin||!env.BUCKET)return json({error:'เฉพาะเจ้าของระบบเท่านั้นที่กู้คืนไฟล์ได้'},403);
    let form;try{form=await req.formData();}catch{return json({error:'อ่านไฟล์สำรองไม่สำเร็จ'},400);}
    const storeId=String(form.get('storeId')||''),key=String(form.get('key')||''),file=form.get('file');
    if(typeof key!=='string'||!file||!(file instanceof File)||file.size<1||file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))return json({error:'ไฟล์ภาพในชุดสำรองไม่ถูกต้อง'},400);
    if(!storeId||(!key.startsWith(`car-photos/${encodeURIComponent(storeId)}/`)&&!key.startsWith(`store-brand/${storeId}/`))||key.includes('..'))return json({error:'ตำแหน่งไฟล์สำรองไม่ถูกต้อง'},400);
    await env.BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type,cacheControl:'no-store'}});
    return json({ok:true});
  }
  if(superAdmin)return json({},403);
  if(!storeId)return json({},403);
  if(path.startsWith('/api/push-')){
    if(!admin)return json({},403);
    return pushAPI(path,post,body,env,seller);
  }
  if(storeBanner){
    if(!admin)return json({},403);
    return updateBanner(req,env,storeId);
  }
  if(storeLogoUpload){
    if(!admin)return json({},403);
    if(!env.BUCKET)return json({error:'พื้นที่จัดเก็บภาพยังไม่พร้อม'},503);
    let form;try{form=await req.formData();}catch{return json({error:'อ่านไฟล์ไม่สำเร็จ'},400);}
    const file=form.get('logo');
    const theme=String(form.get('theme')||'');
    if(!['light','dark'].includes(theme))return json({error:'กรุณาเลือกธีม Light หรือ Dark'},400);
    if(!(file instanceof File)||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>4*1024*1024)return json({error:'เลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 4 MB'},400);
    const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg',key=`store-brand/${storeId}/${theme}/${crypto.randomUUID()}.${extension}`;
    await putStoreObject(env,storeId,key,file);
    const logoUrl='/media/'+key.split('/').map(encodeURIComponent).join('/');
    await db.prepare(`UPDATE stores SET logo_${theme}_url=? WHERE id=?`).bind(logoUrl,storeId).run();
    return json({logoUrl,theme},201);
  }
  if(photoUpload){
    if(!seller || !storeId)return json({},403);
    if(!env.BUCKET)return json({error:'พื้นที่จัดเก็บภาพยังไม่พร้อม'},503);
    let form;
    try{form=await req.formData();}catch{return json({error:'อ่านไฟล์ไม่สำเร็จ'},400);}
    const stockId=String(form.get('stock_id')||'').trim();
    const collection=String(form.get('collection')||'photos');
    if(!['photos','staffPhotos'].includes(collection))return json({error:'ประเภทภาพไม่ถูกต้อง'},400);
    const files=form.getAll('photos');
    if(!stockId || files.length>20 || !files.every(file=>file instanceof File && ['image/jpeg','image/png','image/webp'].includes(file.type) && file.size>0 && file.size<=8*1024*1024) || files.reduce((sum,file)=>sum+file.size,0)>32*1024*1024)return json({error:'เลือกภาพ JPG, PNG หรือ WebP ได้ไม่เกิน 20 รูป และขนาดไม่เกิน 8 MB ต่อรูป'},400);
    const key=stockKey(storeId,stockId);
    const row=await db.prepare('SELECT car,revision FROM inventory WHERE id=? AND store_id=? AND archived_at IS NULL').bind(key,storeId).first();
    if(!row)return json({error:'ไม่พบรถในคลัง'},404);
    const car=JSON.parse(row.car);
    if(form.has('revision')&&Number(form.get('revision'))!==row.revision)return json({error:'ข้อมูลรถเปลี่ยนแล้ว กรุณาเปิดรถอีกครั้ง'},409);
    const existing=Array.isArray(car[collection])?car[collection]:(collection==='photos'&&car.image_url?[car.image_url]:[]);
    if(existing.length+files.length>20)return json({error:'รถหนึ่งคันเพิ่มภาพได้สูงสุด 20 รูป'},400);
    let layout;
    if(form.has('layout')){
      try{layout=JSON.parse(form.get('layout'));}catch{return json({error:'ลำดับภาพไม่ถูกต้อง'},400);}
      if(!Array.isArray(layout) || layout.length>20 || layout.filter(item=>item===null).length!==files.length)return json({error:'ลำดับภาพไม่ถูกต้อง'},400);
      const remaining=[...existing];
      for(const url of layout.filter(item=>item!==null)){
        const index=remaining.indexOf(url);
        if(index<0)return json({error:'ไม่พบภาพเดิม กรุณาเปิดรถอีกครั้ง'},409);
        remaining.splice(index,1);
      }
    }
    if(!layout && (!files.length || existing.length+files.length>20))return json({error:'รถหนึ่งคันเพิ่มภาพได้สูงสุด 20 รูป'},400);
    const folder=collection==='staffPhotos'?staffPhotoFolder(storeId,stockId):photoFolder(storeId,stockId);
    const uploaded=[];
    try{
      for(const file of files){
        const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
        const objectKey=`${folder}${crypto.randomUUID()}.${extension}`;
        await putStoreObject(env,storeId,objectKey,file);
        uploaded.push('/media/'+objectKey.split('/').map(encodeURIComponent).join('/'));
      }
      let nextFile=0;
      const photos=layout?layout.map(item=>item===null?uploaded[nextFile++]:item):[...existing,...uploaded];
      if(layout&&collection==='photos')delete car.image_url;
      const updated=await db.prepare('UPDATE inventory SET car=?,revision=revision+1 WHERE id=? AND store_id=? AND revision=?').bind(JSON.stringify({...car,[collection]:photos}),key,storeId,row.revision).run();
      if(!updated.meta.changes)throw new Error('REVISION_CONFLICT');
      const removed=existing.filter(url=>!photos.includes(url)&&url.startsWith('/media/car-photos/'+encodeURIComponent(storeId)+'/'));
      await Promise.allSettled(removed.map(url=>env.BUCKET.delete(decodeURIComponent(url.slice('/media/'.length)))));
      await recordAudit(db,auditActor(admin,seller),'updated','car',stockId,collection==='staffPhotos'?`จัดการรูปภาพภายในร้าน ${stockId}`:`จัดการภาพรถ ${stockId}`,{ภาพ:existing.length},{ภาพ:photos.length});
      return json({photos,revision:row.revision+1},201);
    }catch(error){
      await Promise.allSettled(uploaded.map(url=>env.BUCKET.delete(decodeURIComponent(url.slice('/media/'.length)))));
      return json({error:String(error).includes('REVISION_CONFLICT')?'ข้อมูลรถถูกแก้ไขระหว่างอัปโหลด กรุณาลองอีกครั้ง':'อัปโหลดภาพไม่สำเร็จ กรุณาลองอีกครั้ง'},String(error).includes('REVISION_CONFLICT')?409:500);
    }
  }
  if (path==='/api/me') {
    const store=await db.prepare('SELECT name,logo_url,logo_light_url,logo_dark_url,header_text,line_url FROM stores WHERE id=?').bind(storeId).first();
    return json({admin,ownerAdmin,...(admin?{superAdmin:false}:{sellerId:seller.id}),name:seller.name,storeId,storeName:store?.name||'ร้านของฉัน',logoLightUrl:store?.logo_light_url||store?.logo_url||'',logoDarkUrl:store?.logo_dark_url||store?.logo_url||'',lineUrl:store?.line_url||'',headerText:store?.header_text||'',temporary:!!seller.temporary});
  }
  if(!post && path==='/api/backup'){
    if(!ownerAdmin||!storeId)return json({error:'เฉพาะผู้ดูแลร้านเท่านั้นที่สำรองข้อมูลได้'},403);
    if(!env.BUCKET)return json({error:'พื้นที่จัดเก็บรูปและเอกสารยังไม่พร้อม'},503);
    const shop=await db.prepare('SELECT * FROM stores WHERE id=? AND disabled=0').bind(storeId).first();
    if(!shop)return json({error:'ไม่พบร้านที่ใช้งานอยู่'},404);
    const queries={
      salespeople:"SELECT id,store_id,role,name,email,username,verifier,temporary,disabled,successor FROM salespeople WHERE store_id=? ORDER BY id",
      inventory:'SELECT * FROM inventory WHERE store_id=? ORDER BY id',
      crm_leads:'SELECT * FROM crm_leads WHERE store_id=? ORDER BY id',
      closed_sales:'SELECT * FROM closed_sales WHERE store_id=? ORDER BY stock_id',
      delivery_checks:'SELECT * FROM delivery_checks WHERE store_id=? ORDER BY stock_id,item',
      vehicle_history:'SELECT * FROM vehicle_history WHERE store_id=? ORDER BY seq',
      stock_activity:'SELECT * FROM stock_activity WHERE store_id=? ORDER BY rowid',
      audit_log:'SELECT * FROM audit_log WHERE store_id=? ORDER BY id',
      inventory_imports:'SELECT * FROM inventory_imports WHERE store_id=?',
      purge_file_manifest:'SELECT m.* FROM purge_file_manifest m JOIN inventory i ON i.id=m.stock_id WHERE i.store_id=? ORDER BY m.stock_id,m.object_key'
    };
    const tables={stores:[shop]};
    for(const [table,sql] of Object.entries(queries))tables[table]=(await db.prepare(sql).bind(storeId).all()).results;
    const fileKeys=[];
    for(const prefix of [`car-photos/${encodeURIComponent(storeId)}/`,`store-brand/${storeId}/`]){
      let cursor;
      do{
        const page=await env.BUCKET.list({prefix,limit:500,...(cursor?{cursor}:{})});
        fileKeys.push(...page.objects.map(object=>object.key));
        cursor=page.truncated?page.cursor:undefined;
      }while(cursor);
    }
    const source=JSON.parse(assets['/internal-site-source.json'][1]);
    return json({format:'carflow-backup-v1',createdAt:new Date().toISOString(),projectId:'appgprj_6b2b3d304ea88191af2bab203e5da834',storeId,storeName:shop.name,sourceIncluded:true,tables,fileKeys:[...new Set(fileKeys)].sort(),source});
  }
  if(!post && path==='/api/backup/file'){
    if(!ownerAdmin||!storeId||!env.BUCKET)return new Response('Forbidden',{status:403});
    const key=url.searchParams.get('key')||'';
    const allowed=[`car-photos/${encodeURIComponent(storeId)}/`,`store-brand/${storeId}/`].some(prefix=>key.startsWith(prefix));
    if(!allowed||key.includes('..'))return new Response('Not found',{status:404});
    const object=await env.BUCKET.get(key);
    if(!object)return new Response('Not found',{status:404});
    return new Response(object.body,{headers:{'Content-Type':object.httpMetadata?.contentType||'application/octet-stream','Content-Disposition':'attachment','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(!post && path==='/api/inbox'){
    if(!ownerAdmin || !storeId)return json({},403);
    const rows=await db.prepare("SELECT details FROM crm_leads WHERE store_id=? AND json_extract(details,'$.origin.car') IS NOT NULL AND json_extract(details,'$.channel')='หน้ารถออนไลน์' ORDER BY json_extract(details,'$.origin.at') DESC").bind(storeId).all();
    return json(rows.results.map(row=>{const lead=JSON.parse(row.details);return {id:lead.id,name:lead.name,phone:lead.phone,car:lead.car,stage:lead.deletedDeal?"deleted":lead.stage,createdDay:lead.createdDay,origin:lead.origin};}));
  }
  if(path==='/api/store-settings'){
    if(!admin)return json({},403);
    if(!post){
      await db.prepare('UPDATE stores SET logo_light_url=coalesce(logo_light_url,logo_url),logo_dark_url=coalesce(logo_dark_url,logo_url),logo_url=NULL WHERE id=? AND logo_url IS NOT NULL').bind(storeId).run();
      const settings=await db.prepare('SELECT name,banner_file,logo_light_url,logo_dark_url,header_text,mobile_phone,line_url FROM stores WHERE id=?').bind(storeId).first();
      return json({bannerUrl:bannerUrl(storeId,settings?.banner_file),name:settings?.name||'',logoLightUrl:settings?.logo_light_url||'',logoDarkUrl:settings?.logo_dark_url||'',headerText:settings?.header_text||'',mobilePhone:settings?.mobile_phone||'',lineUrl:settings?.line_url||''});
    }
    const logoLightUrl=String(body.logoLightUrl||'').trim(),logoDarkUrl=String(body.logoDarkUrl||'').trim(),headerText=String(body.headerText||'').trim();
    const lineUrl=body.lineUrl===undefined?undefined:String(body.lineUrl).trim();
    if(lineUrl){
      let valid=false;
      try{const url=new URL(lineUrl);valid=lineUrl.length<=2000&&url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&['line.me','lin.ee','www.line.me'].includes(url.hostname);}catch{}
      if(!valid)return json({error:'กรุณาใส่ลิงก์ LINE แบบ HTTPS เช่น https://line.me/ti/p/… หรือ https://lin.ee/…'},400);
    }
    const mobilePhone=body.mobilePhone===undefined?undefined:String(body.mobilePhone).replace(/[ ()-]/g,'').replace(/^\+66/,'0');
    if(mobilePhone!==undefined&&mobilePhone!==''&&!/^0[689][0-9]{8}$/.test(mobilePhone))return json({error:'กรุณาใส่เบอร์มือถือไทย 10 หลัก เช่น 0812345678'},400);
    const validLogo=value=>{const ownUpload=value.startsWith('/media/store-brand/'+storeId+'/')&&/^\/media\/store-brand\/[a-z0-9-]+\/(?:light\/|dark\/)?[a-f0-9-]+\.(?:jpg|png|webp)$/i.test(value);return value.length<=2000&&(!value||/^https:\/\//i.test(value)||ownUpload);};
    if(!validLogo(logoLightUrl)||!validLogo(logoDarkUrl)||headerText.length>60)return json({error:'ใส่ลิงก์โลโก้ HTTPS หรืออัปโหลดไฟล์ และข้อความไม่เกิน 60 ตัวอักษร'},400);
    const updated=await db.prepare('UPDATE stores SET logo_url=NULL,logo_light_url=?,logo_dark_url=?,header_text=?,mobile_phone=coalesce(?,mobile_phone),line_url=coalesce(?,line_url) WHERE id=?').bind(logoLightUrl||null,logoDarkUrl||null,headerText||null,mobilePhone??null,lineUrl??null,storeId).run();
    return json({ok:!!updated.meta.changes,logoLightUrl,logoDarkUrl,headerText,mobilePhone,lineUrl});
  }
  if(storeLogoDelete){
    if(!admin)return json({},403);
    const theme=body.theme;
    if(!['light','dark'].includes(theme))return json({error:'กรุณาเลือกธีม Light หรือ Dark'},400);
    const column=`logo_${theme}_url`,row=await db.prepare(`SELECT ${column} AS logo_url FROM stores WHERE id=?`).bind(storeId).first();
    await db.prepare(`UPDATE stores SET ${column}=NULL,logo_url=NULL WHERE id=?`).bind(storeId).run();
    const oldUrl=row?.logo_url||'';
    if(env.BUCKET&&oldUrl.startsWith('/media/store-brand/'+storeId+'/')){try{const key=oldUrl.slice('/media/'.length).split('/').map(decodeURIComponent).join('/');await env.BUCKET.delete(key);}catch{}}
    return json({ok:true,theme});
  }
  if (!post && path==='/api/audit') {
    if(!admin)return json({},403);
    const limit=Math.min(250,Math.max(1,Number(url.searchParams.get('limit'))||150));
    const auditInboxExclusion=ownerAdmin?'':" AND NOT (entity_type='lead' AND EXISTS (SELECT 1 FROM crm_leads l WHERE l.id=audit_log.entity_id AND l.store_id=audit_log.store_id AND json_extract(l.details,'$.origin.car') IS NOT NULL AND json_extract(l.details,'$.channel')='หน้ารถออนไลน์'))";
    const rows=await db.prepare('SELECT id,at,actor_name,action,entity_type,entity_id,summary,before_json,after_json FROM audit_log WHERE store_id=?'+auditInboxExclusion+' ORDER BY id DESC LIMIT ?').bind(storeId,limit).all();
    return json(rows.results);
  }
  if (seller && post && path==='/api/logout') {
    await db.batch([db.prepare('DELETE FROM login_sessions WHERE token=? AND user_id=?').bind(seller.session,seller.id),db.prepare('UPDATE salespeople SET session=NULL,expires=NULL WHERE id=? AND session=?').bind(seller.id,seller.session)]);
    const response=json({});response.headers.set('Set-Cookie',cookie('',0));return response;
  }
  if (seller && post && path==='/api/password') {
    if (!passwordOK(body.password) || await verifier(body.password,seller.verifier.split(':')[0])===seller.verifier) return json({},400);
    const token=random();
    const hash=await verifier(body.password);
    const [changed]=await db.batch([
      db.prepare(`UPDATE salespeople SET temporary=0,verifier=?,session=NULL,expires=NULL WHERE id=? AND verifier=? AND EXISTS(SELECT 1 FROM active_login_sessions WHERE user_id=? AND token=? AND expires>?)`).bind(hash,seller.id,seller.verifier,seller.id,seller.session,Date.now()),
      db.prepare(`INSERT INTO login_sessions(token,user_id,store_id,expires) SELECT ?,id,store_id,? FROM salespeople WHERE id=? AND verifier=? AND changes()>0`).bind(await digest(token),Date.now()+28800000,seller.id,hash)
    ]);
    if(!changed.meta.changes)return json({},401);
    const response=json({});response.headers.set('Set-Cookie',cookie(token,28800));return response;
  }
  if (!admin && seller.temporary) return json({},403);
  if(path==='/api/photo-cleanup-log' && !post){
    if(!admin || !storeId)return json({},403);
    const result=await db.prepare(`SELECT json_extract(car,'$.stock_id') AS stock,json_extract(car,'$.brand') AS brand,
      json_extract(car,'$.model') AS model,coalesce(purge_finished_at,purge_failed_at,archived_at) AS at,
      photos_purged AS done,purge_failed_at AS failed,purge_file_count AS files
      FROM inventory WHERE store_id=? AND archived_at IS NOT NULL ORDER BY at DESC,id DESC LIMIT 200`).bind(storeId).all();
    return json(result.results);
  }
  if(path==='/api/delivery'){
    const publicStock=post?body.id:url.searchParams.get('id');
    if(typeof publicStock!=='string')return json({},400);
    const stock=stockKey(storeId,publicStock);
    const sale=await db.prepare(`SELECT s.*,i.booked_by,json_extract(l.details,'$.assignee') AS deal_owner FROM closed_sales s JOIN inventory i ON i.id=s.stock_id AND i.store_id=s.store_id JOIN crm_leads l ON l.id=s.lead_id AND l.store_id=s.store_id WHERE s.stock_id=? AND s.store_id=? AND i.archived_at IS NULL`).bind(stock,storeId).first();
    if(!sale)return json({},404);
    const rows=(await db.prepare('SELECT * FROM delivery_checks WHERE stock_id=? AND store_id=?').bind(stock,storeId).all()).results;
    const primary=sale.booked_by || sale.deal_owner || 'admin';
    if(!admin && seller.id!==primary && seller.id!==sale.deal_owner && !rows.some(r=>r.owner===seller.id))return json({},403);
    const labels={payment:'ตรวจรับยอดคงเหลือ',papers:'ตรวจเอกสารโอน',keys:'เตรียมกุญแจสำรอง',delivery:'ส่งมอบรถให้ลูกค้า'};
    const people=(await db.prepare('SELECT id,name,disabled FROM salespeople WHERE store_id=? ORDER BY name').bind(storeId).all()).results;
    const items=Object.entries(labels).map(([key,label])=>{
      const row=rows.find(r=>r.item===key),owner=row?.owner || primary;
      return {key,label,owner,ownerName:people.find(p=>p.id===owner)?.name||'แอดมิน',done:!!row?.done,revision:row?.revision||0,canEdit:admin||owner===seller?.id};
    });
    if(!post)return json({items,admin,people:admin?people.filter(p=>!p.disabled):[],date:sale.delivery,
      customer:sale.customer,remaining:sale.price-sale.deposit});
    const item=items.find(i=>i.key===body.item);
    if(!item || !Number.isInteger(body.revision) || typeof body.done!=='boolean')return json({},400);
    if(!item.canEdit || (!admin && body.owner!==item.owner))return json({},403);
    if(body.owner!==item.owner && body.owner!=='admin' && !people.some(p=>p.id===body.owner && !p.disabled))return json({},400);
    if(item.revision!==body.revision)return json({},409);
    const args=[body.owner,Number(body.done),admin?'แอดมิน':seller.name];
    const result=item.revision
      ? await db.prepare("UPDATE delivery_checks SET owner=?,done=?,changed_by=?,changed_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE stock_id=? AND store_id=? AND item=? AND revision=? AND EXISTS(SELECT 1 FROM inventory WHERE id=delivery_checks.stock_id AND archived_at IS NULL)").bind(...args,stock,storeId,item.key,item.revision).run()
      : await db.prepare("INSERT INTO delivery_checks(owner,done,changed_by,stock_id,item,revision,store_id) SELECT ?,?,?,?,?,1,? WHERE EXISTS(SELECT 1 FROM inventory WHERE id=? AND archived_at IS NULL) ON CONFLICT DO NOTHING").bind(...args,stock,item.key,storeId,stock).run();
    return json({},result.meta.changes?200:409);
  }
  if (!post && path==='/api/cars') {
    const rows=await db.prepare("SELECT inventory.*,salespeople.name,closed_sales.price AS actual_price, (SELECT count(*) FROM delivery_checks dc WHERE dc.stock_id=inventory.id AND dc.store_id=inventory.store_id AND dc.done=1) AS completed, (SELECT count(*) FROM delivery_checks dc WHERE dc.stock_id=inventory.id AND dc.store_id=inventory.store_id AND dc.owner=?) AS assigned, json_extract(crm_leads.details,'$.assignee') AS deal_owner FROM inventory LEFT JOIN closed_sales ON closed_sales.stock_id=inventory.id AND closed_sales.store_id=inventory.store_id LEFT JOIN crm_leads ON crm_leads.id=closed_sales.lead_id AND crm_leads.store_id=inventory.store_id LEFT JOIN salespeople ON booked_by=salespeople.id AND salespeople.store_id=inventory.store_id WHERE inventory.store_id=? AND inventory.archived_at IS NULL ORDER BY json_extract(inventory.car,'$.receivedDay') DESC,inventory.rowid DESC").bind(seller?.id||'',storeId).all();
    return json(rows.results.map(r=>({...JSON.parse(r.car),revision:r.revision,delivery_count:r.actual_price!=null && (admin || r.assigned || r.booked_by===seller?.id || r.deal_owner===seller?.id)?r.completed:null,actual_price:admin?r.actual_price:undefined,booking:(admin || r.booked_by===seller?.id) && r.booking ? JSON.parse(r.booking) : null,booked_name:r.name,mine:!!seller && r.booked_by===seller.id})));
  }
  const activeSeller="EXISTS(SELECT 1 FROM active_login_sessions WHERE user_id=? AND token=? AND store_id=? AND expires>unixepoch('now')*1000)";
  const validDay=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!post && path==='/api/vehicle-history'){
    const stock=stockKey(storeId,url.searchParams.get('id') || '');
    const events=await db.prepare(`SELECT at,kind,actor,customer FROM vehicle_history WHERE stock_id=? AND store_id=?
      UNION ALL SELECT at,kind,NULL,NULL FROM stock_activity a WHERE stock_id=? AND store_id=? AND NOT EXISTS(
        SELECT 1 FROM vehicle_history h WHERE h.stock_id=a.stock_id AND h.store_id=a.store_id AND h.at=a.at AND h.kind=a.kind) ORDER BY at DESC`).bind(stock,storeId,stock,storeId).all();
    const sale=await db.prepare(`SELECT s.*,json_extract(l.details,'$.origin.sellerName') AS referrer FROM closed_sales s LEFT JOIN crm_leads l ON l.id=s.lead_id AND l.store_id=s.store_id JOIN inventory i ON i.id=s.stock_id AND i.store_id=s.store_id WHERE s.stock_id=? AND s.store_id=? AND (? OR i.booked_by=?)`).bind(stock,storeId,admin?1:0,seller?.id||'').first();
    return json({events:events.results,sale:sale||null});
  }
  if(post && path==='/api/close-sale'){
    const {id,leadId,revision,leadRevision,price,delivery}=body;
    const customerInput=typeof body.customer==='string'?body.customer.trim():'';
    const depositInput=body.deposit;
    const amount=n=>Number.isFinite(n) && n>=0 && n<=1000000000 && Math.abs(n*100-Math.round(n*100))<0.001;
    if(typeof id!=='string'||!Number.isInteger(revision)||typeof delivery!=='string'||!validDay(delivery)||!amount(price)||price===0||
       (depositInput!==undefined&&!amount(depositInput))||customerInput.length>150||
       (leadId!==undefined&&(typeof leadId!=='string'||leadId.length>150))||
       (leadRevision!==undefined&&!Number.isInteger(leadRevision)))return json({},400);
    const key=stockKey(storeId,id);
    const carRow=await db.prepare("SELECT id,store_id,car,revision FROM inventory WHERE id=? AND store_id=? AND revision=? AND archived_at IS NULL AND json_extract(car,'$.status') IN ('available','reserved')").bind(key,storeId,revision).first();
    if(!carRow)return json({error:'รถถูกเปลี่ยนสถานะหรือปิดการขายแล้ว กรุณาโหลดข้อมูลใหม่'},409);
    const car=JSON.parse(carRow.car);
    let saleLeadId=typeof leadId==='string'&&leadId.trim()?leadId.trim():String(car.booking?.leadId||'');
    let leadRow=saleLeadId?await db.prepare('SELECT details,revision FROM crm_leads WHERE id=? AND store_id=?').bind(saleLeadId,storeId).first():null;
    const synthetic=!leadRow;
    if(synthetic)saleLeadId=crypto.randomUUID();
    if(leadRow&&leadRevision!==undefined&&leadRow.revision!==leadRevision)return json({error:'ข้อมูลลูกค้าเปลี่ยนแล้ว กรุณาลองใหม่'},409);
    const targetLead=leadRow?JSON.parse(leadRow.details):{id:saleLeadId,name:customerInput||'ลูกค้าทั่วไป',car:id,stage:'offer',assignee:seller?.id||'',channel:'ปิดการขายจากรถ',createdDay:new Date(Date.now()+7*3600000).toISOString().slice(0,10),followup:''};
    const customer=String(targetLead.name||customerInput||'ลูกค้าทั่วไป').trim().slice(0,150)||'ลูกค้าทั่วไป';
    const deposit=depositInput===undefined?Number(car.booking?.deposit||0):depositInput;
    if(deposit>price)return json({error:'เงินมัดจำต้องไม่เกินราคาขาย'},400);
    const inboxLeadGuard=ownerAdmin?'1=1':"NOT (json_extract(l.details,'$.origin.car') IS NOT NULL AND json_extract(l.details,'$.channel')='หน้ารถออนไลน์')";
    const statement=`INSERT INTO closed_sales(stock_id,lead_id,customer,asking,price,deposit,delivery,actor,store_id)
      SELECT i.id,l.id,json_extract(l.details,'$.name'),json_extract(i.car,'$.price_thb'),?,?,?,?,?
      FROM inventory i JOIN crm_leads l ON l.id=? AND l.store_id=i.store_id WHERE i.id=? AND i.store_id=? AND i.revision=? AND l.revision=?
      AND json_extract(i.car,'$.status') IN ('available','reserved')
      AND (?=1 OR i.booking IS NULL OR json_extract(i.booking,'$.leadId')=l.id)
      AND json_extract(l.details,'$.stage') NOT IN ('won','lost')
      AND (${inboxLeadGuard} OR (i.booking IS NOT NULL AND json_extract(i.booking,'$.leadId')=l.id))
      AND (? OR (${activeSeller} AND (json_extract(l.details,'$.assignee')=? OR (i.booking IS NOT NULL AND json_extract(i.booking,'$.leadId')=l.id))))
      ON CONFLICT DO NOTHING`;
    const sid=seller?.id||'';
    const saleStatement=db.prepare(statement).bind(price,deposit,delivery,seller?.name||'แอดมิน',storeId,saleLeadId,key,storeId,revision,leadRow?.revision||1,synthetic?1:0,admin?1:0,sid,seller?.session||'',storeId,sid);
    const archiveStatement=db.prepare("UPDATE inventory SET archived_at=CURRENT_TIMESTAMP,trash_until=datetime('now','+'||(SELECT retention_days FROM stores WHERE id=inventory.store_id)||' days'),revision=revision+1 WHERE id=? AND store_id=? AND archived_at IS NULL AND json_extract(car,'$.status')='sold' AND EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id)").bind(key,storeId);
    const statements=synthetic?[db.prepare('INSERT INTO crm_leads(id,details,store_id) VALUES(?,?,?)').bind(saleLeadId,JSON.stringify(targetLead),storeId),saleStatement,archiveStatement]:[saleStatement,archiveStatement];
    const results=await db.batch(statements);
    const saleResult=results[synthetic?1:0];
    if(saleResult?.meta?.changes){
      if(synthetic)await recordAudit(db,auditActor(admin,seller),'created','lead',saleLeadId,'บันทึกลูกค้าทั่วไปจากการขายรถ '+id,null,{ขั้นตอน:'ปิดการขาย',ผู้ดูแลดีล:seller?.name||'แอดมิน',รถที่สนใจ:id});
      await recordAudit(db,auditActor(admin,seller),'closed','lead',saleLeadId,'ปิดการขายลูกค้า '+customer,{ขั้นตอน:stageLabels[targetLead.stage]||targetLead.stage},{ขั้นตอน:'ปิดการขาย'});
      await recordAudit(db,auditActor(admin,seller),'sold','car',id,'ขายรถ '+id+' ให้ลูกค้า '+customer,{สถานะรถ:statusLabels[car.status]||car.status},{สถานะรถ:'ขายแล้ว',คลัง:'นำออกอัตโนมัติ'});

    }
    return json({},saleResult?.meta?.changes?201:409);
  }
  if(!admin && post && path==='/api/new-lead'){
    const name=String(body.name||'').trim(),phone=String(body.phone||'').replace(/[ ()-]/g,'').replace(/^\+66/,'0');
    const car=String(body.car||''),followup=String(body.followup||'');
    if(!name || name.length>150 || !/^\d{8,15}$/.test(phone) || (followup && !validDay(followup)))return json({},400);
    const id=crypto.randomUUID();
    const lead={id,name,phone,car,followup,createdDay:new Date(Date.now()+7*3600000).toISOString().slice(0,10),stage:'new',assignee:seller.id,channel:String(body.channel||'').slice(0,100)};
    const result=await db.prepare(`INSERT INTO crm_leads(id,details,store_id) SELECT ?,?,? WHERE ${activeSeller}
      AND (?='' OR EXISTS(SELECT 1 FROM inventory WHERE id=? AND store_id=?))
      AND NOT EXISTS(SELECT 1 FROM crm_leads WHERE store_id=? AND json_extract(details,'$.deletedDeal') IS NULL AND replace(replace(replace(replace(replace(json_extract(details,'$.phone'),' ',''),'-',''),'(',''),')',''),'+66','0')=?)`)
      .bind(id,JSON.stringify(lead),storeId,seller.id,seller.session,storeId,car?stockKey(storeId,car):'',car?stockKey(storeId,car):'',storeId,storeId,phone).run();
    if(result.meta.changes)await recordAudit(db,auditActor(admin,seller),'created','lead',id,'เพิ่มลูกค้า '+name,null,{ขั้นตอน:stageLabels.new,ผู้ดูแลดีล:seller.name,รถที่สนใจ:car||'ยังไม่เลือกรถ'});
    return json({id},result.meta.changes?201:409);
  }
  if (!admin && post && path==='/api/reserve') {
    const {id,deposit,expires}=body;
    const walkIn=body.walkInName!==undefined;
    const name=typeof body.walkInName==='string'?body.walkInName.trim():'';
    if(walkIn && (body.leadId || !name || name.length>150))return json({},400);
    const leadId=walkIn?crypto.randomUUID():body.leadId;
    const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    if(typeof id!=='string' || typeof leadId!=='string' || !Number.isFinite(deposit) || deposit<0 || deposit>1000000000 || !validDay(expires) || expires<today)return json({},400);
    const key=stockKey(storeId,id);
    const reserve=db.prepare(`UPDATE inventory SET car=json_set(car,'$.status','reserved'),booked_by=?,action_by=?,revision=revision+1,
      booking=(SELECT json_object('leadId',id,'customer',json_extract(details,'$.name'),'deposit',?,'expires',?,'createdBy',?) FROM crm_leads WHERE id=? AND store_id=?)
      WHERE id=? AND store_id=? AND booked_by IS NULL AND json_extract(car,'$.status')='available' AND ${activeSeller}
      AND EXISTS(SELECT 1 FROM crm_leads WHERE id=? AND store_id=? AND json_extract(details,'$.assignee')=? AND json_extract(details,'$.stage') NOT IN ('won','lost'))`)
      .bind(seller.id,seller.name,deposit,expires,seller.id,leadId,storeId,key,storeId,seller.id,seller.session,storeId,leadId,storeId,seller.id);
    let result;
    if(walkIn){
      const lead={id:leadId,name,car:id,assignee:seller.id,stage:'new',channel:'Walk-in',createdDay:today};
      const createLead=db.prepare(`INSERT INTO crm_leads(id,details,store_id) SELECT ?,?,? WHERE ${activeSeller}
        AND EXISTS(SELECT 1 FROM inventory WHERE id=? AND store_id=? AND booked_by IS NULL AND json_extract(car,'$.status')='available')`)
        .bind(leadId,JSON.stringify(lead),storeId,seller.id,seller.session,storeId,key,storeId);
      [,result]=await db.batch([createLead,reserve]);
    }else{
      result=await reserve.run();
    }
    if(result.meta.changes){
      const customer=await db.prepare("SELECT json_extract(details,'$.name') AS name FROM crm_leads WHERE id=? AND store_id=?").bind(leadId,storeId).first();
      await recordAudit(db,auditActor(admin,seller),'reserved','car',id,'จองรถ '+id+' ให้ลูกค้า '+(customer?.name||leadId),{สถานะรถ:'พร้อมขาย'},{สถานะรถ:'จองแล้ว',ลูกค้า:customer?.name||leadId});
    }
    return json({},result.meta.changes?200:409);
  }
  if(!admin && !post && path==='/api/deal-statuses'){
    const rows=await db.prepare(`SELECT l.id,l.revision,json_extract(details,'$.name') AS name,
      json_extract(details,'$.stage') AS stage,json_extract(details,'$.car') AS car,
      s.name AS owner,coalesce(s.id=?,0) AS mine FROM crm_leads l
      LEFT JOIN salespeople s ON s.id=json_extract(details,'$.assignee') AND s.store_id=l.store_id WHERE l.store_id=? AND json_extract(details,'$.deletedDeal') IS NULL AND NOT (json_extract(details,'$.origin.car') IS NOT NULL AND json_extract(details,'$.channel')='หน้ารถออนไลน์') ORDER BY mine DESC,name`).bind(seller.id,storeId).all();
    return json(rows.results);
  }
  if(!admin && post && path==='/api/deal-stage'){
    if(!['new','contact','visit','offer','lost'].includes(body.stage) || typeof body.id!=='string' || !Number.isInteger(body.revision))return json({},400);
    const old=await db.prepare("SELECT json_extract(details,'$.stage') AS stage,json_extract(details,'$.name') AS name FROM crm_leads WHERE id=? AND store_id=? AND json_extract(details,'$.assignee')=?").bind(body.id,storeId,seller.id).first();
    const changed=await db.prepare("UPDATE crm_leads SET details=json_set(details,'$.stage',?),revision=revision+1 WHERE id=? AND store_id=? AND revision=? AND json_extract(details,'$.deletedDeal') IS NULL AND json_extract(details,'$.assignee')=? AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE lead_id=crm_leads.id AND store_id=crm_leads.store_id)").bind(body.stage,body.id,storeId,body.revision,seller.id).run();
    if(changed.meta.changes && old?.stage!==body.stage)await recordAudit(db,auditActor(admin,seller),'updated','lead',body.id,'เปลี่ยนขั้นตอนลูกค้า '+(old.name||body.id)+' · '+(stageLabels[old.stage]||old.stage)+' → '+stageLabels[body.stage],{ขั้นตอน:stageLabels[old.stage]||old.stage},{ขั้นตอน:stageLabels[body.stage]});
    return json({},changed.meta.changes?200:409);
  }
  if(!admin && post && path==='/api/car-status'){
    if(!['available','reserved'].includes(body.status) || typeof body.id!=='string' || !Number.isInteger(body.revision))return json({},400);
    const key=stockKey(storeId,body.id);
    const old=await db.prepare("SELECT json_extract(car,'$.status') AS status FROM inventory WHERE id=? AND store_id=? AND booked_by=? AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id)").bind(key,storeId,seller.id).first();
    const changed=await db.prepare("UPDATE inventory SET car=json_set(car,'$.status',?),revision=revision+1,action_by=?,booked_by=CASE WHEN ?='available' THEN NULL ELSE booked_by END WHERE id=? AND store_id=? AND revision=? AND booked_by=? AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id)").bind(body.status,seller.name,body.status,key,storeId,body.revision,seller.id).run();
    if(changed.meta.changes && old?.status!==body.status)await recordAudit(db,auditActor(admin,seller),'updated','car',body.id,'เปลี่ยนสถานะรถ '+body.id+' · '+(statusLabels[old.status]||old.status)+' → '+statusLabels[body.status],{สถานะรถ:statusLabels[old.status]||old.status},{สถานะรถ:statusLabels[body.status]});
    return json({},changed.meta.changes?200:409);
  }
  if (!post && path==='/api/leads') {
    const includeContacts=admin && url.searchParams.get('contacts')==='1';
    const query='SELECT details,revision,history FROM crm_leads WHERE store_id=?'+(includeContacts?'':" AND json_extract(details,'$.deletedDeal') IS NULL");
    const ownerOnlyFilter=!ownerAdmin?" AND NOT (json_extract(details,'$.origin.car') IS NOT NULL AND json_extract(details,'$.channel')='หน้ารถออนไลน์')":'';
    const stmt=admin ? db.prepare(query+ownerOnlyFilter).bind(storeId) : db.prepare(query+" AND json_extract(details,'$.assignee')=?"+ownerOnlyFilter).bind(storeId,seller.id);
    const rows=await stmt.all();
    return json(rows.results.map(r=>({...JSON.parse(r.details),revision:r.revision,history:JSON.parse(r.history)})));
  }
  if(post && path==='/api/followup'){
    const {id,revision,result}=body;
    const next=body.next;
    const activityTypes=['followup','call','chat','visit','quote','other'];
    const type=body.type||'followup';
    if(typeof id!=='string' || !Number.isInteger(revision) || typeof result!=='string' || !result.trim() || result.length>3000 || !activityTypes.includes(type) || (next!==null && next!==undefined && (typeof next!=='string' || (next && !validDay(next)))))return json({},400);
    const event={type,result:result.trim(),at:new Date().toISOString(),by:admin?'แอดมิน':seller.name,next:next||''};
    const inboxExclusion=ownerAdmin?'':" AND NOT (json_extract(details,'$.origin.car') IS NOT NULL AND json_extract(details,'$.channel')='หน้ารถออนไลน์')";
    const update="UPDATE crm_leads SET details=CASE WHEN ?=1 THEN json_set(details,'$.followup',?) ELSE details END,history=json_insert(history,'$[#]',json(?)),revision=revision+1 WHERE id=? AND store_id=? AND revision=? AND json_extract(details,'$.deletedDeal') IS NULL"+inboxExclusion;
    const params=[next===null || next===undefined ? 0 : 1,next||'',JSON.stringify(event),id,storeId,revision];
    const stmt=admin ? db.prepare(update).bind(...params) : db.prepare(update+" AND json_extract(details,'$.assignee')=?").bind(...params,seller.id);
    return json({},(await stmt.run()).meta.changes ? 200 : 409);
  }
  if (!admin && !(post && path==='/api/car')) return json({},403);
  if(path==='/api/deal-delete' && post){
    const {id,revision}=body;
    if(typeof id!=='string' || !id.trim() || !Number.isSafeInteger(revision) || revision<1)
      return json({error:'ข้อมูลดีลไม่ถูกต้อง'},400);
    const allowed=ownerAdmin?'':" AND NOT (json_extract(details,'$.origin.car') IS NOT NULL AND json_extract(details,'$.channel')='หน้ารถออนไลน์')";
    const row=await db.prepare("SELECT details FROM crm_leads WHERE store_id=? AND id=? AND revision=? AND json_extract(details,'$.deletedDeal') IS NULL"+allowed).bind(storeId,id,revision).first();
    if(!row)return json({error:'ดีลนี้ถูกลบหรือมีการเปลี่ยนแปลงแล้ว กรุณาตรวจสอบรายการล่าสุด'},409);
    const lead=JSON.parse(row.details),at=new Date().toISOString();
    // Move the deal out of the active workflow. Keep the CRM row and its links to sales and reservations.
    const snapshot={stage:lead.stage,followup:lead.followup||'',at};
    const remove=db.prepare(`UPDATE crm_leads SET details=json_set(json_remove(details,'$.stage','$.followup'),'$.deletedDeal',json(?)),revision=revision+1
      WHERE store_id=? AND id=? AND revision=? AND json_extract(details,'$.deletedDeal') IS NULL`+allowed)
      .bind(JSON.stringify(snapshot),storeId,id,revision);
    const log=db.prepare(`INSERT INTO audit_log(at,actor_id,actor_name,action,entity_type,entity_id,summary,before_json,after_json,store_id)
      SELECT ?,?,?,'deal_deleted','lead',?,?,?,?,? WHERE changes()=1`)
      .bind(at,seller.id,seller.name,id,'ลบดีลของ '+lead.name,JSON.stringify({ขั้นตอน:stageLabels[lead.stage]||lead.stage,รถ:lead.car||'ยังไม่เลือกรถ'}),JSON.stringify({ดีล:'ลบออกจาก Sales Pipeline'}),storeId);
    const [changed]=await db.batch([remove,log]);
    return changed.meta.changes?json({ok:true,deletedDeal:snapshot}):json({error:'ดีลถูกแก้ไขแล้ว กรุณาตรวจสอบอีกครั้ง'},409);
  }
  if(path==='/api/aging-summary'&&!post){
    if(!admin)return json({},403);
    const sold=await db.prepare(`SELECT avg(days) AS average,count(*) AS total FROM (
      SELECT julianday(date(s.created,'+7 hours'))-julianday(json_extract(i.car,'$.receivedDay')) AS days
      FROM closed_sales s JOIN inventory i ON i.id=s.stock_id AND i.store_id=s.store_id WHERE s.store_id=?
    ) WHERE days>=0`).bind(storeId).first();
    const prices=await db.prepare(`SELECT entity_id,at,json_extract(before_json,'$.ราคา') AS old,json_extract(after_json,'$.ราคา') AS price
      FROM audit_log WHERE store_id=? AND entity_type='car' AND action='updated' AND json_valid(before_json) AND json_valid(after_json)
      AND json_extract(before_json,'$.ราคา') IS NOT NULL AND json_extract(after_json,'$.ราคา') IS NOT NULL ORDER BY id DESC LIMIT 250`).bind(storeId).all();
    return json({sold,prices:prices.results});
  }
  if(path==='/api/car-trash'){
    if(!admin)return json({},403);
    if(post){
      if(!ownerAdmin)return json({},403);
      if(!Number.isInteger(body.days)||body.days<1||body.days>365)return json({},400);
      await db.prepare('UPDATE stores SET retention_days=? WHERE id=?').bind(body.days,storeId).run();
      await recordAudit(db,auditActor(admin,seller),'updated','store',storeId,'กำหนดเวลาเก็บรูป '+body.days+' วัน');
      return json({ok:true});
    }
    const settings=await db.prepare('SELECT retention_days FROM stores WHERE id=?').bind(storeId).first();
    const rows=await db.prepare(`SELECT json_extract(i.car,'$.stock_id') stock,json_extract(i.car,'$.brand') brand,json_extract(i.car,'$.model') model,
      i.revision,i.archived_at,i.action_by,s.price,s.actor,i.photos_purged,
      coalesce(i.trash_until,datetime(i.archived_at,'+30 days')) deadline,
      (i.photos_purged=0 AND i.purge_failed_at IS NULL AND coalesce(i.trash_until,datetime(i.archived_at,'+30 days'))>CURRENT_TIMESTAMP) recoverable
      FROM inventory i LEFT JOIN closed_sales s ON s.stock_id=i.id AND s.store_id=i.store_id
      WHERE i.store_id=? AND i.archived_at IS NOT NULL ORDER BY i.archived_at DESC`).bind(storeId).all();
    return json({days:settings.retention_days,rows:rows.results});
  }
  if(path==='/api/car-restore' && post){
    if(!admin)return json({},403);
    const {id,revision,undoSale}=body;
    if(typeof id!=='string'||!Number.isInteger(revision)||typeof undoSale!=='boolean')return json({},400);
    if(undoSale&&!ownerAdmin)return json({},403);
    const key=stockKey(storeId,id), marker=crypto.randomUUID();
    // A unique marker confines every statement to the row claimed by this atomic batch.
    const guard='EXISTS(SELECT 1 FROM inventory WHERE id=? AND store_id=? AND action_by=?)';
    const guarded=(sql,...args)=>db.prepare(sql+' AND '+guard).bind(...args,key,storeId,marker);
    const queries=[db.prepare(`UPDATE inventory SET action_by=? WHERE id=? AND store_id=? AND revision=?
      AND archived_at IS NOT NULL AND photos_purged=0 AND purge_failed_at IS NULL
      AND coalesce(trash_until,datetime(archived_at,'+30 days'))>CURRENT_TIMESTAMP
      AND EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=? AND store_id=?)=?`)
      .bind(marker,key,storeId,revision,key,storeId,Number(undoSale))];
    if(undoSale)queries.push(
      guarded('DELETE FROM delivery_checks WHERE stock_id=? AND store_id=?',key,storeId),
      guarded(`UPDATE crm_leads SET details=json_set(details,'$.stage','offer'),revision=revision+1
        WHERE store_id=? AND id=(SELECT lead_id FROM closed_sales WHERE stock_id=? AND store_id=?) AND json_extract(details,'$.stage')='won'`,storeId,key,storeId),
      guarded("DELETE FROM stock_activity WHERE stock_id=? AND store_id=? AND kind='sold'",key,storeId),
      guarded('DELETE FROM closed_sales WHERE stock_id=? AND store_id=?',key,storeId));
    queries.push(db.prepare(`UPDATE inventory SET archived_at=NULL,trash_until=NULL,revision=revision+1,action_by=?,booking=NULL,booked_by=NULL,
      car=json_set(json_remove(car,'$.booking'),'$.status','available') WHERE id=? AND store_id=? AND action_by=?`).bind(seller.name,key,storeId,marker));
    const result=await db.batch(queries);
    if(!result[0].meta.changes)return json({error:'รายการเปลี่ยนแปลงหรือหมดเวลากู้คืนแล้ว'},409);
    await recordAudit(db,auditActor(admin,seller),'restored','car',id,(undoSale?'ยกเลิกการขายและกู้คืนรถ ':'กู้คืนรถ ')+id);
    return json({ok:true});
  }
  if(path==='/api/car-delete' && post){
    if(!admin || !storeId)return json({},403);
    const {id,revision}=body;
    if(typeof id!=='string' || !id.trim() || id.length>40 || /\s/.test(id) || !Number.isInteger(revision) || revision<0)return json({error:'ข้อมูลรถไม่ถูกต้อง'},400);
    const key=stockKey(storeId,id);
    const previousRow=await db.prepare("SELECT car FROM inventory WHERE id=? AND store_id=? AND revision=? AND archived_at IS NULL AND json_extract(car,'$.status')='available' AND booked_by IS NULL AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id)").bind(key,storeId,revision).first();
    if(!previousRow)return json({error:'ลบได้เฉพาะรถพร้อมขายที่ยังไม่ถูกจอง หรือรถอาจถูกแก้ไขแล้ว'},409);
    const previous=JSON.parse(previousRow.car);
    const changed=await db.prepare("UPDATE inventory SET archived_at=CURRENT_TIMESTAMP,trash_until=datetime('now','+'||(SELECT retention_days FROM stores WHERE id=inventory.store_id)||' days'),revision=revision+1,action_by=? WHERE id=? AND store_id=? AND revision=? AND archived_at IS NULL AND json_extract(car,'$.status')='available' AND booked_by IS NULL AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id)").bind(seller.name,key,storeId,revision).run();
    if(!changed.meta.changes)return json({error:'รถถูกแก้ไขหรือจองจากที่อื่นแล้ว กรุณาโหลดข้อมูลใหม่'},409);
    await recordAudit(db,auditActor(admin,seller),'archived','car',id,'ลบรถออกจากคลัง '+id,{สถานะ:'พร้อมขาย',รถ:previous.brand+' '+previous.model},{สถานะ:'ซ่อนจากคลังและหน้าลูกค้า',ประวัติ:'เก็บไว้'});
    return json({ok:true});
  }
  if(post && path==='/api/disable-seller'){
    const {id,to}=body;
    if(typeof id!=='string' || typeof to!=='string' || id===to)return json({},400);
    const oldMember=await db.prepare("SELECT name,role FROM salespeople WHERE id=? AND store_id=? AND role IN ('sales','store_manager') AND disabled=0").bind(id,storeId).first();
    if(!oldMember)return json({},404);
    if(oldMember.role==='store_manager'&&to)return json({error:'แอดมินร้านไม่มีงานขายที่ต้องโอน'},400);
    const nextMember=to?await db.prepare("SELECT name FROM salespeople WHERE id=? AND store_id=? AND disabled=0 AND role='sales'").bind(to,storeId).first():null;
    const movedLeads=to?(await db.prepare("SELECT id,json_extract(details,'$.name') AS customer FROM crm_leads WHERE store_id=? AND json_extract(details,'$.assignee')=? AND json_extract(details,'$.stage') NOT IN ('won','lost')").bind(storeId,id).all()).results:[];
    const movedCars=to?(await db.prepare("SELECT id FROM inventory WHERE store_id=? AND booked_by=? AND json_extract(car,'$.status')='reserved'").bind(storeId,id).all()).results:[];
    const result=oldMember.role==='store_manager'
      ? await db.prepare(`UPDATE salespeople SET disabled=1,session=NULL,expires=NULL WHERE id=? AND store_id=? AND role='store_manager' AND disabled=0
        AND NOT EXISTS(SELECT 1 FROM crm_leads WHERE store_id=? AND json_extract(details,'$.assignee')=? AND json_extract(details,'$.stage') NOT IN ('won','lost'))
        AND NOT EXISTS(SELECT 1 FROM inventory WHERE store_id=? AND booked_by=? AND json_extract(car,'$.status')='reserved')`).bind(id,storeId,storeId,id,storeId,id).run()
      : await db.prepare(`UPDATE salespeople SET disabled=1,session=NULL,expires=NULL,successor=nullif(?,'')
      WHERE id=? AND store_id=? AND role='sales' AND disabled=0 AND ((?<>'' AND EXISTS(SELECT 1 FROM salespeople WHERE id=? AND store_id=? AND disabled=0 AND role='sales' AND username IS NOT NULL))
      OR (?='' AND NOT EXISTS(SELECT 1 FROM crm_leads WHERE store_id=? AND json_extract(details,'$.assignee')=? AND json_extract(details,'$.stage') NOT IN ('won','lost'))
      AND NOT EXISTS(SELECT 1 FROM inventory WHERE store_id=? AND booked_by=? AND json_extract(car,'$.status')='reserved')))`).bind(to,id,storeId,to,to,storeId,to,storeId,id,storeId,id).run();
    if(result.meta.changes){
      const actor=auditActor(true,seller),from=oldMember?.name||id,destination=nextMember?.name||'ไม่มีผู้ดูแล';
      await recordAudit(db,actor,'updated','team',id,(oldMember.role==='store_manager'?'ปิดบัญชีแอดมิน ':'ปิดบัญชีเซลส์ ')+from,{บัญชี:'ใช้งาน'},{บัญชี:'ปิดใช้งาน'});
      for(const lead of movedLeads)await recordAudit(db,actor,'updated','lead',lead.id,'โอนดีล '+(lead.customer||lead.id)+' ให้ '+destination,{ผู้ดูแลดีล:from},{ผู้ดูแลดีล:destination});
      for(const car of movedCars)await recordAudit(db,actor,'updated','car',car.id,'โอนรถจอง '+car.id+' ให้ '+destination,{ผู้ดูแลรถ:from},{ผู้ดูแลรถ:destination});
    }
    return json({},result.meta.changes?200:409);
  }
  if(post && (path==='/api/lead' || path==='/api/import-leads')){
    const importing=path==='/api/import-leads';
    const leads=importing ? body.leads : [body.lead];
    if(!Array.isArray(leads) || !leads.every(l=>l && typeof l.id==='string' && l.id && typeof l.name==='string' && l.name.trim()))return json({},400);
    const previousRow=!importing?await db.prepare('SELECT details FROM crm_leads WHERE id=? AND store_id=?').bind(leads[0].id,storeId).first():null;
    const previous=previousRow?JSON.parse(previousRow.details):null;
    if(!ownerAdmin && previous?.origin?.car && previous?.channel==='หน้ารถออนไลน์')return json({},403);
    // A deleted deal leaves an editable contact, never a new deal from a stale form.
    if(previous?.deletedDeal){
      const {id,revision,name,phone='',note=''}=leads[0];
      if(!Number.isSafeInteger(revision)||typeof phone!=='string'||typeof note!=='string')return json({},400);
      const saved=await db.prepare("UPDATE crm_leads SET details=json_set(details,'$.name',?,'$.phone',?,'$.note',?),revision=revision+1 WHERE id=? AND store_id=? AND revision=? AND json_extract(details,'$.deletedDeal') IS NOT NULL")
        .bind(name,phone,note,id,storeId,revision).run();
      if(!saved.meta.changes)return json({},409);
      await recordAudit(db,auditActor(true,seller),'updated','lead',id,'แก้ไขข้อมูลติดต่อของ '+name);
      return json({});
    }
    if(!importing && leads[0].assignee && !['won','lost'].includes(leads[0].stage)){
      const active=await db.prepare('SELECT id FROM salespeople WHERE id=? AND store_id=? AND disabled=0 AND role=\'sales\'').bind(leads[0].assignee,storeId).first();
      if(!active)return json({},409);
    }
    if(!importing && leads[0].stage==='won'){
      const old=await db.prepare("SELECT json_extract(details,'$.stage') AS stage FROM crm_leads WHERE id=? AND store_id=?").bind(leads[0].id,storeId).first();
      if(old?.stage!=='won')return json({},409);
    }
    const activeIds=new Set((await db.prepare("SELECT id FROM salespeople WHERE store_id=? AND disabled=0 AND role='sales'").bind(storeId).all()).results.map(member=>member.id));
    const statements=leads.map(lead=>{
      const {revision,history,createdDay,origin,deletedDeal,...details}=lead;
      if(previous?.origin)details.origin=previous.origin;
      const leadId=importing&&storeId!=='legacy'?`${storeId}::${lead.id}`:lead.id;
      details.id=leadId;
      if(importing&&details.assignee&&!activeIds.has(details.assignee))details.assignee='';
      if(!revision && !importing)details.createdDay=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      if(importing && validDay(createdDay))details.createdDay=createdDay;
      if(!importing && revision)return db.prepare("UPDATE crm_leads SET details=json_set(?,'$.createdDay',json_extract(details,'$.createdDay')),revision=revision+1 WHERE id=? AND store_id=? AND revision=? AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE lead_id=crm_leads.id AND store_id=crm_leads.store_id AND (stock_id<>? OR ?<>'won'))").bind(JSON.stringify(details),leadId,storeId,revision,details.car?stockKey(storeId,details.car):'',details.stage);
      return db.prepare('INSERT INTO crm_leads(id,details,store_id) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind(leadId,JSON.stringify(details),storeId);
    });
    let saved=false;
    for(let i=0;i<statements.length;i+=50){
      const results=await db.batch(statements.slice(i,i+50));
      if(!importing){saved=!!results[0].meta.changes;if(!saved)return json({},409);}
    }
    if(!importing && saved){
      const lead=leads[0],row=await db.prepare('SELECT details FROM crm_leads WHERE id=? AND store_id=?').bind(lead.id,storeId).first(),after=JSON.parse(row.details);
      const keys=['stage','assignee','car','followup'];
      const labels={stage:'ขั้นตอน',assignee:'ผู้ดูแลดีล',car:'รถที่สนใจ',followup:'นัดติดตาม'};
      const display=async(key,value)=>{
        if(key==='stage')return stageLabels[value]||value||'ไม่ระบุ';
        if(key==='assignee')return value?(await db.prepare('SELECT name FROM salespeople WHERE id=? AND store_id=?').bind(value,storeId).first())?.name||value:'ยังไม่มอบหมาย';
        return value||'ไม่ระบุ';
      };
      const changed=previous?keys.filter(key=>(previous[key]||'')!==(after[key]||'')):keys;
      if(!previous || changed.length){
        const beforeValues={},afterValues={};
        for(const key of changed){beforeValues[labels[key]]=previous?await display(key,previous[key]):'—';afterValues[labels[key]]=await display(key,after[key]);}
        const summary=previous?'แก้ไขข้อมูลลูกค้า '+(after.name||lead.id)+': '+changed.map(key=>labels[key]).join(', '):'เพิ่มลูกค้า '+(after.name||lead.id);
        await recordAudit(db,auditActor(true,seller),previous?'updated':'created','lead',lead.id,summary,previous?beforeValues:null,afterValues);
      }
    }
    return json({});
  }
  if(path==='/api/analytics' && !post){
    if(!admin)return json({},403);
    const range=url.searchParams.get('range')||'12m';
    if(!['30d','90d','12m','all'].includes(range))return json({},400);
    const endDate=new Date(Date.now()+7*3600000);endDate.setUTCHours(0,0,0,0);endDate.setUTCDate(endDate.getUTCDate()+1);
    const startDate=new Date(endDate);
    if(range==='30d')startDate.setUTCDate(startDate.getUTCDate()-30);
    else if(range==='90d')startDate.setUTCDate(startDate.getUTCDate()-90);
    else if(range==='12m')startDate.setUTCMonth(startDate.getUTCMonth()-12);
    else startDate.setUTCFullYear(1,0,1);
    const from=startDate.toISOString().slice(0,10),to=endDate.toISOString().slice(0,10);
    const saleFilter="s.store_id=? AND date(datetime(s.created,'+7 hours'))>=? AND date(datetime(s.created,'+7 hours'))<?";
    const leadFilter="l.store_id=? AND coalesce(json_extract(l.details,'$.createdDay'),'1970-01-01')>=? AND coalesce(json_extract(l.details,'$.createdDay'),'1970-01-01')<?"+(ownerAdmin?'':" AND NOT (json_extract(l.details,'$.origin.car') IS NOT NULL AND json_extract(l.details,'$.channel')='หน้ารถออนไลน์')");
    const [archived,summary,soldModels,fastModels,interest,channels,stages,stock,agingModels,salesByMonth,closers]=await Promise.all([
      db.prepare(`SELECT json_extract(i.car,'$.stock_id') AS stock,json_extract(i.car,'$.brand') AS brand,json_extract(i.car,'$.model') AS model,s.price FROM closed_sales s JOIN inventory i ON i.id=s.stock_id AND i.store_id=s.store_id WHERE i.archived_at IS NOT NULL AND ${saleFilter} ORDER BY s.created DESC`).bind(storeId,from,to).all(),
      db.prepare(`SELECT count(*) AS units,coalesce(sum(price),0) AS revenue,coalesce(avg(price),0) AS avg_price FROM closed_sales s WHERE ${saleFilter}`).bind(storeId,from,to).first(),
      db.prepare(`SELECT json_extract(i.car,'$.brand') AS brand,json_extract(i.car,'$.model') AS model,count(*) AS units,sum(s.price) AS revenue,avg(s.price) AS avg_price FROM closed_sales s JOIN inventory i ON i.id=s.stock_id AND i.store_id=s.store_id WHERE ${saleFilter} GROUP BY brand,model ORDER BY units DESC,revenue DESC LIMIT 8`).bind(storeId,from,to).all(),
      db.prepare(`SELECT json_extract(i.car,'$.brand') AS brand,json_extract(i.car,'$.model') AS model,count(*) AS units,round(avg(julianday(date(s.created,'+7 hours'))-julianday(json_extract(i.car,'$.receivedDay'))),1) AS avg_days FROM closed_sales s JOIN inventory i ON i.id=s.stock_id AND i.store_id=s.store_id WHERE ${saleFilter} AND julianday(json_extract(i.car,'$.receivedDay')) IS NOT NULL AND date(json_extract(i.car,'$.receivedDay'))<=date(s.created,'+7 hours') GROUP BY brand,model ORDER BY avg_days ASC,units DESC LIMIT 8`).bind(storeId,from,to).all(),
      db.prepare(`SELECT json_extract(i.car,'$.brand') AS brand,json_extract(i.car,'$.model') AS model,count(*) AS customers FROM crm_leads l JOIN inventory i ON i.store_id=l.store_id AND json_extract(i.car,'$.stock_id')=json_extract(l.details,'$.car') WHERE ${leadFilter} GROUP BY brand,model ORDER BY customers DESC LIMIT 8`).bind(storeId,from,to).all(),
      db.prepare(`SELECT coalesce(nullif(trim(json_extract(l.details,'$.channel')),''),'ไม่ระบุ') AS channel,count(*) AS leads FROM crm_leads l WHERE ${leadFilter} GROUP BY channel ORDER BY leads DESC`).bind(storeId,from,to).all(),
      db.prepare(`SELECT coalesce(json_extract(l.details,'$.stage'),'unknown') AS stage,count(*) AS leads FROM crm_leads l WHERE ${leadFilter} AND json_extract(l.details,'$.deletedDeal') IS NULL GROUP BY stage ORDER BY leads DESC`).bind(storeId,from,to).all(),
      db.prepare("SELECT coalesce(json_extract(car,'$.status'),'unknown') AS status,count(*) AS cars FROM inventory WHERE store_id=? GROUP BY status ORDER BY cars DESC").bind(storeId).all(),
      db.prepare("SELECT json_extract(car,'$.brand') AS brand,json_extract(car,'$.model') AS model,count(*) AS units,round(avg(julianday(date('now','+7 hours'))-julianday(json_extract(car,'$.receivedDay'))),1) AS avg_days FROM inventory WHERE store_id=? AND json_extract(car,'$.status') IN ('available','reserved') AND julianday(json_extract(car,'$.receivedDay')) IS NOT NULL AND date(json_extract(car,'$.receivedDay'))<=date('now','+7 hours') GROUP BY brand,model ORDER BY avg_days DESC,units DESC LIMIT 8").bind(storeId).all(),
      db.prepare(`SELECT strftime('%Y-%m',datetime(s.created,'+7 hours')) AS month,count(*) AS units,sum(s.price) AS revenue FROM closed_sales s WHERE ${saleFilter} GROUP BY month ORDER BY month`).bind(storeId,from,to).all(),
      db.prepare(`SELECT s.actor AS name,count(*) AS units,sum(s.price) AS revenue FROM closed_sales s WHERE ${saleFilter} GROUP BY s.actor ORDER BY revenue DESC LIMIT 8`).bind(storeId,from,to).all()
    ]);
    return json({range,from,to,archived:archived.results,summary,soldModels:soldModels.results,fastModels:fastModels.results,agingModels:agingModels.results,interest:interest.results,channels:channels.results,stages:stages.results,stock:stock.results,salesByMonth:salesByMonth.results,closers:closers.results});
  }
  if(path==='/api/stats' && !post){
    const start=url.searchParams.get('from'),end=url.searchParams.get('to');
    if(![start,end].every(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)) || !(Date.parse(end)>Date.parse(start)) || Date.parse(end)-Date.parse(start)>366*86400000)return json({},400);
    const query=`WITH events(at,kind) AS (
      SELECT at,kind FROM stock_activity WHERE store_id=? AND at>=datetime(?,'-7 hours') AND at<datetime(?,'-7 hours')
      UNION ALL
      SELECT datetime(json_extract(j.value,'$.at')),'follow' FROM crm_leads l,json_each(l.history) j WHERE l.store_id=?
    ) SELECT strftime('%Y-%m-%dT%H',at,'+7 hours') AS hour,kind,count(*) AS total
      FROM events WHERE at>=datetime(?,'-7 hours') AND at<datetime(?,'-7 hours') GROUP BY hour,kind`;
    return json((await db.prepare(query).bind(storeId,start,end,storeId,start,end).all()).results);
  }
  if(path==='/api/team' && !post) {
    const demos = [
      ['demo-may','เมย์','may@example.invalid'],
      ['demo-non','นนท์','non@example.invalid'],
      ['demo-fah','ฟ้า','fah@example.invalid']
    ];
    const rows = await db.prepare("SELECT id,name,username,disabled,role FROM salespeople WHERE store_id=? AND role IN ('sales','store_manager') ORDER BY role,name").bind(storeId).all();
    if(storeId!=='legacy' || demos.every(([id])=>rows.results.some(member=>member.id===id)))return json({admin,ownerAdmin:!!ownerAdmin,members:rows.results});
    await db.batch(demos.map(values => db.prepare("INSERT OR IGNORE INTO salespeople(id,name,email,store_id,role) VALUES(?,?,?,'legacy','sales')").bind(...values)));
    return json({admin,ownerAdmin:!!ownerAdmin,members:(await db.prepare("SELECT id,name,username,disabled,role FROM salespeople WHERE store_id=? AND role IN ('sales','store_manager') ORDER BY role,name").bind(storeId).all()).results});
  }
  if(path==='/api/team' && post) {
    const name=String(body.name||'').trim();
    if (!name || name.length>100 || !usernameOK(username) || !passwordOK(body.password)) return json({},400);
    const role=body.id?'':String(body.role||'sales');
    if(!body.id && !['sales','store_manager'].includes(role))return json({},400);
    if(!body.id && role==='store_manager'&&!ownerAdmin)return json({},403);
    const id=body.id || crypto.randomUUID(), internalEmail=id+'@no-email.carflow.invalid', hash=await verifier(body.password);
    try {
      const r=body.id ? await db.prepare("UPDATE salespeople SET username=?,verifier=?,temporary=1,session=NULL WHERE id=? AND store_id=? AND role IN ('sales','store_manager') AND disabled=0").bind(username,hash,id,storeId).run() : await db.prepare("INSERT INTO salespeople(id,name,email,username,verifier,store_id,role) VALUES(?,?,?,?,?,?,?)").bind(id,name,internalEmail,username,hash,storeId,role).run();
      if (!r.meta.changes)return json({},404);
    } catch(e){if(String(e).includes('UNIQUE'))return json({error:'Username นี้มีผู้ใช้แล้ว'},409);throw e}
    await recordAudit(db,auditActor(true,seller),body.id?'updated':'created','team',id,(body.id?'ตั้งค่าบัญชี ':'สร้างบัญชี ')+(body.id?'':role==='store_manager'?'แอดมินร้าน ':'เซลส์ ')+name,body.id?{บัญชี:'ตั้งรหัสผ่านใหม่'}:null,{username,บัญชี:'ต้องเปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบ'});
    return json({id,name,username,role:body.id?undefined:role},201);
  }
  function validCar(c){return c && ['stock_id','brand','model'].every(k=>typeof c[k]==='string' && c[k].trim()) && c.stock_id.length<=40 && !/\s/.test(c.stock_id) && ['available','reserved','sold'].includes(c.status) && Number.isFinite(c.price_thb) && c.price_thb>=0 && (c.registration_year===undefined || Number.isInteger(c.registration_year) && c.registration_year>=1900 && c.registration_year<=2100) && (c.vehicle_manager===undefined || typeof c.vehicle_manager==='string' && c.vehicle_manager.length<=100) && ['body_type','color','interior_color','condition','fuel','transmission'].every(k=>c[k]===undefined || typeof c[k]==='string' && c[k].length<=100) && (c.details===undefined || typeof c.details==='string' && c.details.length<=5000) && (c.staffNote===undefined || typeof c.staffNote==='string' && c.staffNote.length<=2000) && (c.benefitNotes===undefined || typeof c.benefitNotes==='string' && c.benefitNotes.length<=1000) && (c.benefits===undefined || Array.isArray(c.benefits) && c.benefits.length<=10 && c.benefits.every(id=>['warranty_center','insurance_class1','maintenance_package','tax_valid','compulsory_insurance','spare_key','service_history','owners_manual','original_accessories'].includes(id))) && (c.photos===undefined || Array.isArray(c.photos) && c.photos.length<=20 && c.photos.every(photo=>typeof photo==='string' && (photo.startsWith('/media/car-photos/') || /^https:\/\//i.test(photo))))}
  if(path==='/api/import' && post) {
    if (!Array.isArray(body.cars) || !body.cars.length || !body.cars.every(validCar))return json({},400);
    // One transaction, including a one-time marker, prevents a second browser replacing the first import.
    try {
      const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      await db.batch([db.prepare('INSERT INTO inventory_imports(store_id) VALUES(?)').bind(storeId),...body.cars.map(c=>db.prepare('INSERT INTO inventory(id,car,store_id) VALUES(?,?,?)').bind(stockKey(storeId,c.stock_id),JSON.stringify({...c,receivedDay:validDay(c.receivedDay)&&c.receivedDay<=today?c.receivedDay:today}),storeId))]);
    } catch(e){if(!String(e).includes('UNIQUE'))throw e}
    return json({});
  }
  if(path==='/api/car' && post) {
    if(!validCar(body.car))return json({},400);
    const {actual_price,booking,booked_name,mine,...c}=body.car;
    delete c.is_clean;
    if(c.status==='sold' && !c.revision)return json({},409);
    const key=stockKey(storeId,c.stock_id);
    const previousStockId=typeof body.previous_stock_id==='string'?body.previous_stock_id.trim():c.stock_id;
    const previousKey=stockKey(storeId,previousStockId);
    const renaming=Boolean(c.revision&&previousStockId!==c.stock_id);
    if(renaming&&(previousStockId.length>40||!previousStockId||/\s/.test(previousStockId)))return json({error:'รหัสรถไม่ถูกต้อง'},400);
    const previousRow=c.revision?await db.prepare('SELECT car FROM inventory WHERE id=? AND store_id=? AND revision=?').bind(renaming?previousKey:key,storeId,c.revision).first():null;
    const previous=previousRow?JSON.parse(previousRow.car):null;
    if(renaming&&previous){
      const occupied=await db.prepare('SELECT 1 FROM inventory WHERE id=? AND store_id=?').bind(key,storeId).first();
      if(occupied)return json({error:'รหัสรถนี้มีอยู่แล้ว กรุณาใช้รหัสอื่น'},409);
      if(previous.status==='sold'||c.status==='sold')return json({error:'รถที่ขายแล้วไม่สามารถเปลี่ยนรหัสได้ เพื่อรักษาประวัติการขาย'},409);
      const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      const receivedDay=validDay(c.receivedDay)&&c.receivedDay<=today?c.receivedDay:previous.receivedDay||today;
      c.receivedDay=receivedDay;
      delete c.priceReducedAt;
      if(Number.isFinite(previous.priceReducedAt)&&c.price_thb===previous.price_thb)c.priceReducedAt=previous.priceReducedAt;
      const renamed=await db.batch([
        db.prepare("UPDATE inventory SET id=?,car=?,action_by=?,revision=revision+1 WHERE id=? AND store_id=? AND revision=? AND archived_at IS NULL AND json_extract(car,'$.status')<>'sold' AND NOT EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id)").bind(key,JSON.stringify(c),seller.name,previousKey,storeId,c.revision),
        db.prepare('UPDATE stock_activity SET stock_id=? WHERE stock_id=? AND store_id=? AND NOT EXISTS(SELECT 1 FROM inventory WHERE id=? AND store_id=?)').bind(key,previousKey,storeId,previousKey,storeId),
        db.prepare('UPDATE vehicle_history SET stock_id=? WHERE stock_id=? AND store_id=? AND NOT EXISTS(SELECT 1 FROM inventory WHERE id=? AND store_id=?)').bind(key,previousKey,storeId,previousKey,storeId),
        db.prepare("UPDATE crm_leads SET details=json_set(details,'$.car',?),revision=revision+1 WHERE store_id=? AND json_extract(details,'$.car')=? AND json_extract(details,'$.stage') NOT IN ('won','lost') AND NOT EXISTS(SELECT 1 FROM inventory WHERE id=? AND store_id=?)").bind(c.stock_id,storeId,previousStockId,previousKey,storeId)
      ]);
      if(!renamed[0]?.meta?.changes)return json({error:'รถถูกแก้ไขหรือปิดการขายจากที่อื่นแล้ว กรุณาเปิดข้อมูลใหม่'},409);
      await recordAudit(db,auditActor(admin,seller),'updated','car',c.stock_id,'เปลี่ยนรหัสรถ '+previousStockId+' เป็น '+c.stock_id,{รหัสรถ:previousStockId},{รหัสรถ:c.stock_id});
      return json({},200);
    }
    if(!admin){
      if(!previous){
        if(c.revision || c.status!=='available')return json({error:'เซลส์เพิ่มได้เฉพาะรถใหม่ที่มีสถานะพร้อมขาย'},403);
        delete c.booking;delete c.booked_name;delete c.mine;
      }else{
        if(c.status!==previous.status)return json({error:'เซลส์แก้ไขข้อมูลรถได้ แต่เปลี่ยนสถานะรถจากหน้านี้ไม่ได้'},403);
        if(Object.hasOwn(previous,'booking'))c.booking=previous.booking;else delete c.booking;
      }
    }
    delete c.priceReducedAt;
    if(previous && Number.isFinite(previous.price_thb)){
      if(c.price_thb<previous.price_thb)c.priceReducedAt=Date.now();
      else if(c.price_thb===previous.price_thb && Number.isFinite(previous.priceReducedAt))c.priceReducedAt=previous.priceReducedAt;
    }
    const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    const receivedDay=validDay(c.receivedDay)&&c.receivedDay<=today?c.receivedDay:previous?.receivedDay||(!previous?today:null);
    if(receivedDay)c.receivedDay=receivedDay;else delete c.receivedDay;
    const result=c.revision ? await db.prepare("UPDATE inventory SET car=?,action_by=?,revision=revision+1,booked_by=CASE WHEN ? IN ('reserved','sold') THEN booked_by ELSE NULL END WHERE id=? AND store_id=? AND revision=? AND archived_at IS NULL AND (?<>'sold' OR json_extract(car,'$.status')='sold') AND (?='sold' OR NOT EXISTS(SELECT 1 FROM closed_sales WHERE stock_id=inventory.id AND store_id=inventory.store_id))").bind(JSON.stringify(c),seller.name,c.status,key,storeId,c.revision,c.status,c.status).run() : await db.prepare('INSERT INTO inventory(id,car,store_id) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind(key,JSON.stringify(c),storeId).run();
    if(result.meta.changes){
      const fields=['status','price_thb'],labels={status:'สถานะรถ',price_thb:'ราคา'};
      const changed=previous?fields.filter(key=>previous[key]!==c[key]):fields;
      if(!previous || changed.length){
        const format=(key,value)=>key==='status'?statusLabels[value]||value:typeof value==='number'?'฿'+value.toLocaleString('th-TH'):String(value??'—');
        const before=Object.fromEntries(changed.map(key=>[labels[key],previous?format(key,previous[key]):'—']));
        const after=Object.fromEntries(changed.map(key=>[labels[key],format(key,c[key])]));
        await recordAudit(db,auditActor(admin,seller),previous?'updated':'created','car',c.stock_id,previous?'แก้ไขรถ '+c.stock_id+': '+changed.map(key=>labels[key]).join(', '):'เพิ่มรถ '+c.stock_id,before,after);
      }
    }
    return json({},result.meta.changes?200:409);
  }
  return !post && ['/cars.json','/app.js','/stats.js'].includes(path)?asset(path):json({},404);
}
export default {fetch:handle};
