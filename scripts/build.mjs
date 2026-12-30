import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';
const files = {'workspace.css':'text/css','workspace.js':'text/javascript','showroom.css':'text/css','pwa.js':'text/javascript','notifications.js':'text/javascript','push-worker.js':'text/javascript','delivery.js':'text/javascript','closing.js':'text/javascript','stats.js':'text/javascript','analytics.js':'text/javascript','tasks.js':'text/javascript','catalogue.js':'text/javascript','car-form.js':'text/javascript','backup.js':'text/javascript','public-inventory.html':'text/html','public-inventory.js':'text/javascript','theme.js':'text/javascript','index.html':'text/html','app.js':'text/javascript','style.css':'text/css','cars.json':'application/json','portal.html':'text/html','portal.js':'text/javascript','super.js':'text/javascript','super.html':'text/html','super.css':'text/css'};
const assets = Object.fromEntries(Object.entries(files).map(([file,mime]) => ['/'+file,[mime,readFileSync('public/'+file,'utf8')]]));
const sourceFiles={};
function collectSources(folder,prefix=folder){
  for(const name of readdirSync(folder)){
    const path=join(folder,name),key=relative('.',path).replaceAll('\\','/');
    if(statSync(path).isDirectory())collectSources(path,prefix);
    else if(!key.includes('/.git/')&&!key.startsWith('.git/')){
      const bytes=readFileSync(path);
      const binary=/\.(?:png|jpg|jpeg|webp|woff2|ico)$/i.test(key);
      sourceFiles[key]=binary?{encoding:'base64',data:bytes.toString('base64')}:{encoding:'utf8',data:bytes.toString('utf8')};
    }
  }
}
for(const folder of ['public','drizzle','scripts'])collectSources(folder);
for(const file of ['worker.mjs','package.json','.openai/hosting.json','ARCHIVE.md'])sourceFiles[file]={encoding:'utf8',data:readFileSync(file,'utf8')};
assets['/internal-site-source.json']=['application/json',JSON.stringify({format:'carflow-source-v1',files:sourceFiles})];
assets['/showroom.webp']=['image/webp',readFileSync('public/showroom.webp').toString('base64')];
for(const size of [32,192,512])assets['/app-icon-'+size+'.png']=['image/png',readFileSync('public/app-icon-'+size+'.png').toString('base64')];
for (const file of ['motoflow-light.svg','motoflow-dark.svg','oto-icon.svg']) {
  const logo = readFileSync('public/'+file).toString('base64');
  for(const css of ['/style.css','/showroom.css']) assets[css][1] = assets[css][1].replaceAll('url("/'+file+'")', 'url("data:image/svg+xml;base64,'+logo+'")');
}
for (const name of ['inter','noto-sans-thai']) {
  const path = '/fonts/'+name+'.woff2';
  assets[path] = ['font/woff2',readFileSync('public'+path).toString('base64')];
}
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const assets = '+JSON.stringify(assets)+';\n'+readFileSync('worker.mjs','utf8'));
