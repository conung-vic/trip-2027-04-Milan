import { randomBytes, createCipheriv } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const privateDir=resolve(root,'private');
const keyPath=resolve(privateDir,'key.txt');
const rawPath=resolve(privateDir,'content.json');
const outPath=resolve(root,'docs','content.enc.json');
const args=process.argv.slice(2);
const rotate=args.includes('--rotate');
const baseArg=args.find(a=>!a.startsWith('--'));
if(args.some(a=>a.startsWith('--')&&a!=='--rotate')||args.filter(a=>!a.startsWith('--')).length>1)throw Error('Usage: node tools/encrypt.mjs [https://username.github.io/repo/] [--rotate]');
let base;
if(baseArg){base=new URL(baseArg);if(base.protocol!=='https:'||base.hash||base.search||base.username||base.password)throw Error('Use an HTTPS site URL without query or fragment.');if(!base.pathname.endsWith('/'))base.pathname+='/';}
const plain=readFileSync(rawPath);
const content=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain).replace(/^\uFEFF/,''));
if(!content.trip||!Array.isArray(content.places)||content.places.some(p=>!p||typeof p.title!=='string'))throw Error('Invalid content.json');
const clear=Buffer.from(JSON.stringify(content),'utf8');
mkdirSync(privateDir,{recursive:true});
if(rotate&&existsSync(keyPath)){
  const archive=resolve(privateDir,'key.backup-'+Date.now()+'.txt');
  writeFileSync(archive,readFileSync(keyPath),{mode:0o600,flag:'wx'});
  console.log('Old key backed up in private folder. Old QR links will stop opening new content after deployment.');
}
const newKey=rotate||!existsSync(keyPath);
const keyText=newKey?randomBytes(32).toString('base64url'):readFileSync(keyPath,'utf8').trim();
if(!/^[A-Za-z0-9_-]{43}$/.test(keyText))throw Error('Invalid private/key.txt');
const key=Buffer.from(keyText,'base64url');
if(key.length!==32||key.toString('base64url')!==keyText)throw Error('Invalid key');
const iv=randomBytes(12);
const cipher=createCipheriv('aes-256-gcm',key,iv);
const encrypted=Buffer.concat([cipher.update(clear),cipher.final(),cipher.getAuthTag()]);
const envelope={version:1,alg:'AES-256-GCM',iv:iv.toString('base64url'),data:encrypted.toString('base64url')};
if(newKey){
  writeFileSync(keyPath+'.tmp',keyText+'\n',{mode:0o600});
  renameSync(keyPath+'.tmp',keyPath);
  try{chmodSync(keyPath,0o600);}catch{}
}
writeFileSync(outPath+'.tmp',JSON.stringify(envelope)+'\n');
renameSync(outPath+'.tmp',outPath);
console.log('Encrypted content created:',outPath);
console.log('Key is stored in private/key.txt. Keep it private.');
if(base){base.hash='key='+keyText; console.log('PRIVATE LINK (do not commit or share publicly):\n'+base.href);}
else console.log('Run again with your GitHub Pages HTTPS URL to print the private link.');
