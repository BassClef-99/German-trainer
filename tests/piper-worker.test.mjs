import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
const code=fs.readFileSync(new URL('../js/core/piper-worker.js',import.meta.url),'utf8').replace('await import(LIBRARY)','await mockLibrary()');
const flush=()=>new Promise(r=>setTimeout(r,5));
async function until(check){for(let i=0;i<400;i++){if(check())return;await flush();}throw Error('condition not met');}
function harness(existing=new Map()){
  const output=[],calls=[],waiting=new Map();let sessions=0;
  const self={location:{origin:'https://studyzone.tech'},postMessage:m=>output.push(m)};
  const cache={match:async key=>existing.get(typeof key==='string'?key:key.url)?.clone(),put:async(key,res)=>existing.set(key,res.clone()),keys:async()=>[...existing.keys()].map(url=>({url})),delete:async key=>existing.delete(key)};
  const context=vm.createContext({self,URL,Blob,Response,TextEncoder,crypto:webcrypto,caches:{open:async()=>cache},mockLibrary:async()=>({TtsSession:{create:async()=>{sessions++;return {predict:text=>{calls.push(text);return new Promise(resolve=>waiting.set(text,()=>resolve(new Blob(['audio:'+text],{type:'audio/wav'}))));}};}}})});
  vm.runInContext(code,context);
  return {output,calls,existing,send:data=>self.onmessage({data}),resolve:text=>waiting.get(text)(),sessions:()=>sessions};
}
const audio=(h,id)=>h.output.some(m=>m.type==='audio'&&m.id===id);
test('Worker pipelines a single next sentence and reuses in-flight synthesis',async()=>{
  const h=harness();h.send({type:'speak',id:1,text:'Eins.',nextText:'Zwei.'});
  await until(()=>h.calls.length===1);h.resolve('Eins.');await until(()=>audio(h,1)&&h.calls.length===2);
  h.send({type:'speak',id:2,text:'Zwei.',nextText:'Drei.'});h.resolve('Zwei.');
  await until(()=>audio(h,2)&&h.calls.length===3);h.resolve('Drei.');
  assert.deepEqual(h.calls,['Eins.','Zwei.','Drei.']);assert.equal(h.sessions(),1);
  await until(()=>h.existing.size===3);
  h.send({type:'speak',id:3,text:'Drei.'});await until(()=>audio(h,3));assert.equal(h.calls.length,3);
});
test('A new worker can play cached audio without initializing the voice model',async()=>{
  const h=harness();h.send({type:'speak',id:1,text:'Hallo.'});await until(()=>h.calls.length===1);h.resolve('Hallo.');await until(()=>h.existing.size===1&&audio(h,1));
  const fresh=harness(h.existing);fresh.send({type:'speak',id:2,text:'Hallo.'});await until(()=>audio(fresh,2));assert.equal(fresh.sessions(),0);assert.deepEqual(fresh.calls,[]);
});
test('Cancelling foreground generation prevents speculative playback and stale audio',async()=>{
  const h=harness();h.send({type:'speak',id:1,text:'Eins.',nextText:'Zwei.'});await until(()=>h.calls.length===1);
  h.send({type:'cancel',id:1});h.resolve('Eins.');await until(()=>h.existing.size===1);
  assert.equal(audio(h,1),false);assert.deepEqual(h.calls,['Eins.']);
  h.send({type:'speak',id:2,text:'Eins.'});await until(()=>audio(h,2));assert.equal(h.calls.length,1);
});
