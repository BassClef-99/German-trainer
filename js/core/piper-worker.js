// Runs after entering an audio exercise or requesting pronunciation. Piper's public browser API, pinned.
const VOICE = 'de_DE-eva_k-x_low';
const LIBRARY = 'https://esm.sh/@mintplex-labs/piper-tts-web@1.0.5?deps=onnxruntime-web@1.18.0&target=es2022';
const wasmPaths = {
  onnxWasm: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/',
  piperData: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data',
  piperWasm: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm'
};
let engine, progressId, latest, running = false, queued, lookahead;
// Keep the same cache name and hash format to reuse recordings from the old release.
const persistentName = 'studyzone-piper-eva-wav-v1';
const MAX_CLIP = 2 * 1024 * 1024;
const MAX_DISK = 96 * 1024 * 1024;
const MAX_ENTRIES = 256;
let diskIndex, diskWrites = Promise.resolve();
async function cacheKey(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return new URL('./.piper-audio/' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('') + '.wav', self.location.origin).href;
}
async function recall(text) {
  try { return await (await (await caches.open(persistentName)).match(await cacheKey(text)))?.blob(); } catch { return undefined; }
}
// Serialize writes and bound both total disk size and number of recordings.
// Existing cached WAVs are retained. Cache Storage is optional (private browsing,
// storage quota or OS eviction can remove it without breaking playback).
function persist(text, blob) {
  if (blob.size > MAX_CLIP) return;
  diskWrites = diskWrites.then(async () => {
    const cache = await caches.open(persistentName);
    if (!diskIndex) {
      diskIndex = new Map();
      for (const req of await cache.keys()) {
        const response = await cache.match(req);
        if (!response) continue;
        const size = Number(response.headers.get('Content-Length')) || (await response.blob()).size;
        diskIndex.set(req.url, size);
      }
    }
    const key = await cacheKey(text);
    // Evict old recordings before writing, to stay within the budget.
    let total = [...diskIndex.values()].reduce((a,b)=>a+b,0) - (diskIndex.get(key) || 0);
    for (const [old,size] of diskIndex) {
      if (total + blob.size <= MAX_DISK && diskIndex.size < MAX_ENTRIES) break;
      if (old === key) continue;
      await cache.delete(old); diskIndex.delete(old); total -= size;
    }
    await cache.put(key, new Response(blob, {headers:{'Content-Type':'audio/wav','Content-Length':String(blob.size)}}));
    diskIndex.delete(key); diskIndex.set(key,blob.size);
  }).catch(() => {diskIndex = undefined;});
}
const audioCache = new Map();
let bytes = 0;
function progress(p) {
  const loaded = Number(p?.loaded), total = Number(p?.total);
  self.postMessage({id:progressId, type:'progress', percent:total > 0 && Number.isFinite(loaded) ? Math.min(100, Math.round(loaded*100/total)) : null});
}
async function getEngine() {
  if (!engine) engine = (async () => {
    const tts = await import(LIBRARY);
    // Published API: predict({text, voiceId}, progress). The upstream session
    // API additionally allows us to pin the WASM files to the matching ORT version.
    if (typeof tts.TtsSession?.create === 'function') {
      const session = await tts.TtsSession.create({voiceId:VOICE, progress, wasmPaths});
      return text => session.predict(text);
    }
    if (typeof tts.predict !== 'function') throw Error('Piper API unavailable');
    return text => tts.predict({text,voiceId:VOICE}, progress);
  })().catch(error => {engine = undefined; throw error;});
  return engine;
}
function remember(text, blob) {
  if (blob.size > 16*1024*1024) return;
  if (audioCache.has(text)) bytes -= audioCache.get(text).size;
  audioCache.delete(text); audioCache.set(text,blob); bytes += blob.size;
  while (bytes > 16*1024*1024 || audioCache.size > 32) {
    const key = audioCache.keys().next().value;
    bytes -= audioCache.get(key).size; audioCache.delete(key);
  }
}
// Single inference queue: one foreground request and at most one speculative
// next sentence. No parallel ONNX sessions, no whole-passage pre-generation.
async function getAudio(text, needed, id) {
  let wav = audioCache.get(text) || await recall(text);
  if (!needed()) return undefined;
  if (!wav) {
    const predict = await getEngine();
    if (!needed()) return undefined;
    if (id != null) self.postMessage({id,type:'synthesizing'});
    wav = await predict(text);
    if (!(wav instanceof Blob) || !wav.size) throw Error('Empty Piper audio');
    persist(text,wav);
  }
  remember(text,wav);
  return wav;
}
async function drain() {
  if (running) return;
  running = true;
  try {
    while (queued || lookahead) {
      if (queued) {
        const {id,text,nextText} = queued; queued = undefined; progressId = id;
        try {
          const wav = await getAudio(text, () => id === latest, id);
          if (!wav || id !== latest) continue;
          const buffer = await wav.arrayBuffer();
          if (id !== latest) continue;
          self.postMessage({id,type:'audio',buffer},[buffer]);
          if (typeof nextText === 'string' && nextText.trim() && nextText !== text) lookahead = {id,text:nextText};
        } catch(error) {
          if (id === latest) self.postMessage({id,type:'error',message:String(error?.message || error)});
        }
      } else {
        const {id,text} = lookahead; lookahead = undefined;
        // If the next foreground request arrives during inference for this text,
        // the completed WAV goes into memory and is reused instead of regenerating.
        try { await getAudio(text, () => id === latest || queued?.text === text); } catch {}
      }
    }
  } finally { running = false; }
}
self.onmessage = ({data}) => {
  if (data.type === 'cancel') {
    if (latest === data.id) latest = undefined;
    if (queued?.id === data.id) queued = undefined;
    if (lookahead?.id === data.id) lookahead = undefined;
    return;
  }
  if (data.type === 'warm') { void getEngine().catch(() => {}); return; }
  if (data.type !== 'speak' || typeof data.text !== 'string') return;
  latest = data.id; queued = data; lookahead = undefined;
  progressId = latest;
  void drain();
};
