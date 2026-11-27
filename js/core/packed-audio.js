// Prerecorded Eva audio, grouped into small packs. No model or inference on listeners' devices.
let context, pending, indexPromise;
const packs = new Map();
const MAX_PACK = 24 * 1024 * 1024;
const BASE = 'assets/audio/eva-v1/';
export function packedSupported() {
  return typeof window !== 'undefined' && typeof document !== 'undefined' &&
    typeof (window.AudioContext || window.webkitAudioContext) === 'function' &&
    typeof location !== 'undefined' && location.protocol !== 'file:';
}
export function packedMobile() {
  const n = typeof navigator !== 'undefined' ? navigator : {};
  return /Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent || '') || (/Mac/i.test(n.platform || '') && n.maxTouchPoints > 1);
}
function url(file) {return new URL(BASE+file,document.baseURI).href;}
export function packedText(text) {return String(text||'').replace(/\s+/gu,' ').trim();}
export function packedChunks(text, wholeSentence=false) {
  const clean=packedText(text); if(!clean)return [];
  if(wholeSentence && clean.length<=420)return [clean];
  const out=[];let chunk='';
  for(const sentence of clean.split(/(?<=[.!?])\s+/u)) {
    for(const piece of sentence.match(/\S+(?:\s+|$)/gu)||[]) {
      if(chunk && chunk.length+piece.length>320){out.push(chunk.trim());chunk='';}
      chunk+=piece;
    }
    if(chunk.trim()){out.push(chunk.trim());chunk='';}
  }
  return out;
}
async function fetchWithTimeout(target, options={}, timeout=15000) {
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeout);
  try {const res=await fetch(target,{...options,signal:controller.signal});if(!res.ok)throw Error('Recording unavailable');return await (target.endsWith('.json')?res.json():res.arrayBuffer());}
  finally {clearTimeout(timer);}
}
function index() {
  if(!indexPromise) indexPromise=fetchWithTimeout(url('index.json'),{cache:'no-cache'},8000).then(data=>{
    if(data?.version!==1 || data.voice!=='de_DE-eva_k-x_low' || data.complete!==true || !data.clips || !Array.isArray(data.packs))throw Error('Audio index not ready');
    return data;
  }).catch(error=>{indexPromise=undefined;throw error;});
  return indexPromise;
}
export function warmPackedAudio(){
  if(!packedSupported()||!packedMobile()||navigator.onLine===false||navigator.connection?.saveData)return;
  void index().catch(()=>{});
}
function loadPack(name) {
  if(!/^pack-\d{2}\.bin$/.test(name))return Promise.reject(Error('Bad audio pack name'));
  if(packs.has(name)){const hit=packs.get(name);packs.delete(name);packs.set(name,hit);return hit;}
  const request=fetchWithTimeout(url(name)).then(data=>{if(!data.byteLength||data.byteLength>MAX_PACK)throw Error('Bad pack size');return data;}).catch(error=>{if(packs.get(name)===request)packs.delete(name);throw error;});
  packs.set(name,request);
  while(packs.size>3)packs.delete(packs.keys().next().value);
  return request;
}
export async function packedClip(text) {
  const data=await index(), key=packedText(text);
  const record=Object.hasOwn(data.clips,key)?data.clips[key]:undefined;
  if(!Array.isArray(record)||record.length!==3)return undefined;
  const [pack,offset,length]=record;
  if(!Number.isSafeInteger(pack)||!Number.isSafeInteger(offset)||!Number.isSafeInteger(length)||offset<0||length<1)throw Error('Bad clip index');
  const bytes=await loadPack(data.packs[pack]);
  if(offset+length>bytes.byteLength)throw Error('Incomplete audio pack');
  return bytes.slice(offset,offset+length);
}
export function beginPackedPlayback(){
  if(!packedSupported())return null;
  try {
    if(!context||context.state==='closed')context=new (window.AudioContext||window.webkitAudioContext)();
    const ctx=context,ready=Promise.resolve(ctx.resume()).then(()=>true,()=>false);
    const unlock=ctx.createBufferSource();unlock.buffer=ctx.createBuffer(1,1,ctx.sampleRate);unlock.connect(ctx.destination);unlock.onended=()=>unlock.disconnect();unlock.start();
    return {ctx,ready};
  }catch{return null;}
}
export function cancelPackedAudio(){pending?.(false);}
export function playPackedClip(text,playback,rate=1,nextText){
  cancelPackedAudio();if(!playback)return Promise.resolve(false);
  return new Promise(resolve=>{
    let source,done=false,timer;
    const finish=ok=>{if(done)return;done=true;clearTimeout(timer);if(pending===finish)pending=undefined;if(source){source.onended=null;try{source.stop();}catch{}try{source.disconnect();}catch{}}resolve(ok);};
    pending=finish;timer=setTimeout(()=>finish(false),30000);
    void(async()=>{
      try{
        const bytes=await packedClip(text);if(done||!bytes||!await playback.ready){finish(false);return;}
        if(done)return;
        const buffer=await playback.ctx.decodeAudioData(bytes);if(done)return;
        source=playback.ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=rate;source.connect(playback.ctx.destination);source.onended=()=>finish(true);
        clearTimeout(timer);timer=setTimeout(()=>finish(false),Math.max(5000,buffer.duration/rate*1000+5000));source.start();
        if(nextText && !navigator.connection?.saveData)void packedClip(nextText).catch(()=>{});
      }catch{finish(false);}
    })();
  });
}
