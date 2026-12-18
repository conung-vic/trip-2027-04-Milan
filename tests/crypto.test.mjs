import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createDecipheriv,randomBytes,webcrypto} from 'node:crypto';
const source=resolve(dirname(fileURLToPath(import.meta.url)),'..','tools','encrypt.mjs');
function decrypt(e,key){
  const payload=Buffer.from(e.data,'base64url');
  const d=createDecipheriv('aes-256-gcm',key,Buffer.from(e.iv,'base64url'));
  d.setAuthTag(payload.subarray(-16));
  return JSON.parse(Buffer.concat([d.update(payload.subarray(0,-16)),d.final()]).toString('utf8'));
}
test('generates a key, encrypts UTF-8, rejects wrong key and tampering, updates with stable key, rotates',async()=>{
  const root=mkdtempSync(join(tmpdir(),'milano-test-'));
  try{
    for(const dir of ['private','docs','tools'])mkdirSync(join(root,dir));
    copyFileSync(source,join(root,'tools','encrypt.mjs'));
    let sample={trip:{title:'Милан'},places:[{category:'food',title:'Кафе 🇮🇹'}]};
    const p=join(root,'private','content.json'), k=join(root,'private','key.txt'), o=join(root,'docs','content.enc.json');
    const run=(...args)=>{const r=spawnSync(process.execPath,[join(root,'tools','encrypt.mjs'),...args],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);};
    writeFileSync(p,JSON.stringify(sample));run();
    const key=Buffer.from(readFileSync(k,'utf8').trim(),'base64url');
    const first=JSON.parse(readFileSync(o,'utf8'));
    assert.equal(key.length,32);assert.deepEqual(decrypt(first,key),sample);
    const webKey=await webcrypto.subtle.importKey('raw',key,{name:'AES-GCM'},false,['decrypt']);
    const webClear=await webcrypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(first.iv,'base64url'),tagLength:128},webKey,Buffer.from(first.data,'base64url'));
    assert.deepEqual(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(webClear)),sample);
    assert.throws(()=>decrypt(first,randomBytes(32)));
    const damaged=Buffer.from(first.data,'base64url');damaged[0]^=1;
    assert.throws(()=>decrypt({...first,data:damaged.toString('base64url')},key));
    sample.trip.title='Обновлено';writeFileSync(p,JSON.stringify(sample));run();
    const second=JSON.parse(readFileSync(o,'utf8'));
    assert.equal(readFileSync(k,'utf8').trim(),key.toString('base64url'));assert.notEqual(first.iv,second.iv);assert.deepEqual(decrypt(second,key),sample);
    run('--rotate');const third=JSON.parse(readFileSync(o,'utf8'));assert.throws(()=>decrypt(third,key));
    assert.deepEqual(decrypt(third,Buffer.from(readFileSync(k,'utf8').trim(),'base64url')),sample);
  }finally{rmSync(root,{recursive:true,force:true});}
});
