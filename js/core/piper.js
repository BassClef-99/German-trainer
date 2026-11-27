// Lazy, local inference. The AudioContext is unlocked synchronously on the tap,
// before waiting for a model download (important on iOS Safari).
let context, worker, pending, warmedWorker, serial = 0;
export function piperSupported() {
  return typeof window !== 'undefined' && typeof document !== 'undefined' &&
    window.isSecureContext && typeof window.Worker === 'function' &&
    typeof (window.AudioContext || window.webkitAudioContext) === 'function' &&
    typeof WebAssembly !== 'undefined' && location.protocol !== 'file:';
}
export function cancelPiper() { pending?.finish(false); }
function makeWorker() {
  if (worker) return worker;
  const instance = new window.Worker(new URL('./js/core/piper-worker.js',document.baseURI),{type:'module'});
  instance.onmessage = ({data}) => { if (pending?.id === data.id) pending.message(data); };
  instance.onerror = () => {
    if (worker !== instance) return;
    worker = undefined; instance.terminate(); pending?.finish(false);
  };
  worker = instance;
  return instance;
}
// Start loading only when the user deliberately enters an audio exercise.
// Respect data-saving settings; the speaker button always loads on demand.
export function warmPiper() {
  if (!piperSupported() || navigator.onLine === false || navigator.connection?.saveData || /^(slow-)?2g$/.test(navigator.connection?.effectiveType || '')) return;
  try {
    const instance = makeWorker();
    if (warmedWorker === instance) return;
    warmedWorker = instance;
    instance.postMessage({type:'warm'});
  } catch {} // An explicit playback request can retry.
}
export function piperChunks(text, wholeSentence = false) {
  const clean = String(text || '').replace(/\s+/g,' ').trim();
  if (!clean) return [];
  // Keep sentences together whenever possible; bound inference on weak phones.
  if (wholeSentence && clean.length <= 420) return [clean];
  const out = []; let chunk = '';
  for (const sentence of clean.split(/(?<=[.!?])\s+/u)) {
    for (const piece of sentence.match(/\S+(?:\s+|$)/gu) || []) {
      if (chunk && chunk.length + piece.length > 320) {out.push(chunk.trim()); chunk = '';}
      chunk += piece;
    }
    if (chunk.trim()) {out.push(chunk.trim()); chunk = '';}
  }
  return out;
}
export function beginPiperPlayback() {
  if (!piperSupported()) return null;
  try {
    if (!context || context.state === 'closed') context = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = context;
    // Call resume and start a silent frame in the original user gesture.
    const ready = Promise.resolve(ctx.resume()).then(() => true, () => false);
    const unlock = ctx.createBufferSource();
    unlock.buffer = ctx.createBuffer(1,1,ctx.sampleRate);
    unlock.connect(ctx.destination); unlock.onended = () => unlock.disconnect(); unlock.start();
    return {ctx,ready};
  } catch { return null; }
}
export function playPiper(text, playback, rate, onStatus, nextText) {
  cancelPiper();
  if (!playback) return Promise.resolve(false);
  return new Promise(resolve => {
    const id = ++serial, {ctx,ready} = playback;
    let done = false, source, timer, instance;
    function finish(ok) {
      if (done) return;
      done = true; clearTimeout(timer);
      if (source) {source.onended = null; try {source.stop();} catch {} try {source.disconnect();} catch {}}
      if (pending?.id === id) pending = undefined;
      if (!ok) try {instance?.postMessage({type:'cancel',id});} catch {}
      resolve(ok);
    }
    function timeout(ms, resetWorker = false) {
      clearTimeout(timer); timer = setTimeout(() => {
        if (resetWorker && worker === instance) {worker = undefined; instance?.terminate();}
        finish(false);
      },ms);
    }
    async function message(data) {
      if (done) return;
      if (data.type === 'error') {finish(false);return;}
      if (data.type === 'progress') {
        onStatus?.(data.percent == null ? 'Downloading German voice…' : 'Downloading German voice… '+data.percent+'%');
        timeout(180000,true); return;
      }
      if (data.type === 'synthesizing') {onStatus?.('Preparing German audio…'); timeout(120000,true);return;}
      if (data.type !== 'audio') return;
      try {
        timeout(30000);
        if (!await ready || done) {finish(false);return;}
        const audio = await ctx.decodeAudioData(data.buffer);
        if (done) return;
        if (ctx.state !== 'running') {await ctx.resume();if (done || ctx.state !== 'running') {finish(false);return;}}
        source = ctx.createBufferSource(); source.buffer = audio;
        source.playbackRate.value = Math.max(.65,Math.min(1.2,rate || .94));
        source.connect(ctx.destination); source.onended = () => finish(true);
        onStatus?.('Playing German audio…');
        timeout(Math.max(30000,audio.duration/source.playbackRate.value*1000+5000)); source.start();
      } catch {finish(false);}
    }
    pending = {id,finish,message};
    try {
      onStatus?.('Preparing German audio…');
      instance = makeWorker(); timeout(180000,true);
      instance.postMessage({type:'speak',id,text,nextText: nextText && nextText !== text ? nextText : undefined});
    } catch {finish(false);}
  });
}
