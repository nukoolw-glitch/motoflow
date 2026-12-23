const encoder=new TextEncoder();
const crcTable=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;}return table;})();
const crc32=bytes=>{let crc=0xffffffff;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;};
const u16=(view,at,value)=>view.setUint16(at,value,true);
const u32=(view,at,value)=>view.setUint32(at,value>>>0,true);
function zip(entries){
  if(entries.length>65535)throw Error('ไฟล์มีจำนวนมากเกินกว่าจะรวมเป็น ZIP ชุดเดียว');
  const locals=[],central=[];let offset=0;
  const now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|Math.floor(now.getSeconds()/2),date=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  for(const entry of entries){
    const name=encoder.encode(entry.name),data=entry.data instanceof Uint8Array?entry.data:new Uint8Array(entry.data),crc=crc32(data);
    if(data.length>0xffffffff||offset>0xffffffff)throw Error('ไฟล์สำรองใหญ่เกินขีดจำกัด ZIP');
    const local=new Uint8Array(30+name.length),lv=new DataView(local.buffer);
    u32(lv,0,0x04034b50);u16(lv,4,20);u16(lv,6,0x0800);u16(lv,8,0);u16(lv,10,time);u16(lv,12,date);u32(lv,14,crc);u32(lv,18,data.length);u32(lv,22,data.length);u16(lv,26,name.length);u16(lv,28,0);local.set(name,30);
    locals.push(local,data);
    const record=new Uint8Array(46+name.length),cv=new DataView(record.buffer);
    u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,8,0x0800);u16(cv,10,0);u16(cv,12,time);u16(cv,14,date);u32(cv,16,crc);u32(cv,20,data.length);u32(cv,24,data.length);u16(cv,28,name.length);u16(cv,30,0);u16(cv,32,0);u16(cv,34,0);u16(cv,36,0);u32(cv,38,0);u32(cv,42,offset);record.set(name,46);central.push(record);offset+=local.length+data.length;
  }
  const centralSize=central.reduce((sum,item)=>sum+item.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
  u32(ev,0,0x06054b50);u16(ev,4,0);u16(ev,6,0);u16(ev,8,entries.length);u16(ev,10,entries.length);u32(ev,12,centralSize);u32(ev,16,offset);u16(ev,20,0);
  return new Blob([...locals,...central,end],{type:'application/zip'});
}
const base64Bytes=value=>{const raw=atob(value),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes;};
const safeName=value=>String(value||'MotoFlow').normalize('NFKD').replace(/[^a-zA-Z0-9ก-๙_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50)||'MotoFlow';
export async function downloadStoreBackup({storeName='MotoFlow',onProgress=()=>{}}={}){
  const response=await fetch('/api/backup',{cache:'no-store'}),backup=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(backup.error||'อ่านข้อมูลสำรองไม่สำเร็จ');
  const entries=[],{source,...manifest}=backup;
  entries.push({name:'backup.json',data:encoder.encode(JSON.stringify(manifest))});
  entries.push({name:'RESTORE.txt',data:encoder.encode('MotoFlow full backup\n\nThis archive contains the store database, uploaded store media, and the exact source files used by this Site build. It includes private customer and staff information. Keep this file private.\n\nTo restore, provide this ZIP to the MotoFlow administrator/Codex. Restore the source files first, then import the store database and media.\n')});
  for(const [path,file] of Object.entries(source?.files||{}))entries.push({name:'source/'+path,data:file.encoding==='base64'?base64Bytes(file.data):encoder.encode(file.data)});
  const total=backup.fileKeys.length;let complete=0;
  for(const key of backup.fileKeys){
    const fileResponse=await fetch('/api/backup/file?key='+encodeURIComponent(key),{cache:'no-store'});
    if(!fileResponse.ok)throw Error('ดาวน์โหลดไฟล์ร้านไม่สำเร็จ: '+key.split('/').pop());
    entries.push({name:'media/'+key,data:new Uint8Array(await fileResponse.arrayBuffer())});
    complete++;onProgress({complete,total,name:key.split('/').pop()});
  }
  const blob=zip(entries),date=new Date().toISOString().slice(0,10),link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);
  link.href=objectUrl;link.download=`MotoFlow-backup-${safeName(storeName)}-${date}.zip`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
  return {files:total,bytes:blob.size};
}
export async function readStoreBackup(file){
  const buffer=await file.arrayBuffer(),view=new DataView(buffer),bytes=new Uint8Array(buffer),min=Math.max(0,bytes.length-65557);let end=-1;
  for(let i=bytes.length-22;i>=min;i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('ไม่พบโครงสร้าง ZIP ที่รองรับ');
  const count=view.getUint16(end+10,true),centralOffset=view.getUint32(end+16,true),decoded=new Map();let at=centralOffset;
  for(let i=0;i<count;i++){
    if(view.getUint32(at,true)!==0x02014b50)throw Error('ไฟล์ ZIP เสียหาย');
    const method=view.getUint16(at+10,true),expectedCrc=view.getUint32(at+16,true),size=view.getUint32(at+20,true),nameLength=view.getUint16(at+28,true),extraLength=view.getUint16(at+30,true),commentLength=view.getUint16(at+32,true),localOffset=view.getUint32(at+42,true);
    if(method!==0)throw Error('ZIP นี้ใช้วิธีบีบอัดที่ยังไม่รองรับ');
    const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+nameLength));
    if(view.getUint32(localOffset,true)!==0x04034b50)throw Error('ข้อมูลไฟล์ ZIP เสียหาย');
    const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true),start=localOffset+30+localNameLength+localExtraLength;
    const contents=new Uint8Array(buffer,start,size);if(crc32(contents)!==expectedCrc)throw Error('ข้อมูลใน ZIP ไม่ครบหรือเสียหาย');
    decoded.set(name,contents);at+=46+nameLength+extraLength+commentLength;
  }
  const manifestBytes=decoded.get('backup.json');if(!manifestBytes)throw Error('ไม่พบข้อมูลร้านในไฟล์ ZIP');
  let backup;try{backup=JSON.parse(new TextDecoder().decode(manifestBytes));}catch{throw Error('ข้อมูลร้านใน ZIP อ่านไม่ได้');}
  if(backup.format!=='carflow-backup-v1'||!Array.isArray(backup.fileKeys)||!backup.tables?.stores?.[0])throw Error('รูปแบบไฟล์สำรองไม่ถูกต้อง');
  for(const key of backup.fileKeys)if(!decoded.has('media/'+key))throw Error('ZIP ขาดไฟล์สื่อ: '+String(key).split('/').pop());
  if(!decoded.has('source/worker.mjs'))throw Error('ZIP ไม่มีซอร์สโค้ดสำหรับสร้างเว็บกลับ');
  return {backup,media:decoded};
}
export async function restoreStoreBackup({backup,media,confirmName,onProgress=()=>{}}){
  if(confirmName!==backup.storeName)throw Error('ชื่อร้านยืนยันไม่ตรงกัน');
  const restoreRef={format:backup.format,storeId:backup.storeId,storeName:backup.storeName,tables:{stores:backup.tables.stores}};
  const send=async(operation,payload={})=>{
    const response=await fetch('/api/backup/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,backup:restoreRef,confirmName,...payload})});
    const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'กู้คืนข้อมูลไม่สำเร็จ');return result;
  };
  await send('prepare');
  const order=['salespeople','closed_sales','inventory','crm_leads','delivery_checks','vehicle_history','stock_activity','audit_log','inventory_imports','purge_file_manifest'];
  let rowsDone=0,rowsTotal=order.reduce((sum,table)=>sum+(backup.tables[table]?.length||0),0);
  for(const table of order){const rows=backup.tables[table]||[];for(let offset=0;offset<rows.length;offset+=50){const part=rows.slice(offset,offset+50);await send('table',{table,rows:part});rowsDone+=part.length;onProgress({phase:'ข้อมูล',complete:rowsDone,total:rowsTotal});}}
  for(let i=0;i<backup.fileKeys.length;i++){
    const key=backup.fileKeys[i];if(!key.startsWith(`car-photos/${encodeURIComponent(backup.storeId)}/`)&&!key.startsWith(`store-brand/${backup.storeId}/`))throw Error('ไฟล์ใน ZIP ไม่ได้เป็นของร้านนี้');
    const bytes=media.get('media/'+key),extension=key.split('.').pop().toLowerCase(),type=extension==='png'?'image/png':extension==='webp'?'image/webp':'image/jpeg';
    const form=new FormData();form.append('storeId',backup.storeId);form.append('key',key);form.append('file',new Blob([bytes],{type}),key.split('/').pop());
    const response=await fetch('/api/backup/restore-file',{method:'POST',body:form});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'กู้คืนไฟล์ร้านไม่สำเร็จ');
    onProgress({phase:'รูปและเอกสาร',complete:i+1,total:backup.fileKeys.length});
  }
  return {rows:rowsTotal,files:backup.fileKeys.length};
}
