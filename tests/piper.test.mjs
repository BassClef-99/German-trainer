import test from 'node:test';
import assert from 'node:assert/strict';
import { piperChunks, warmPiper } from '../js/core/piper.js';
import { speakGerman, stopAudio } from '../js/core/speech.js';
const flush = () => new Promise(resolve => setImmediate(resolve));
const workers = [], messages = [], sources = [], events = [], native = [];
class MockWorker {
  constructor(url, options) {this.url=url; this.options=options; workers.push(this);}
  postMessage(data) {messages.push(data);}
  terminate() {this.terminated=true;}
  reply(data) {this.onmessage?.({data});}
}
class MockContext {
  state='running'; sampleRate=22050; destination={};
  resume() {events.push('resume');return Promise.resolve();}
  createBuffer() {return {silent:true};}
  async decodeAudioData() {return {duration:1};}
  createBufferSource() {
    const source={playbackRate:{value:1},connect(){},disconnect(){},stop(){this.stopped=true;},start(){events.push('start');}};
    sources.push(source);return source;
  }
}
function setup(userAgent='Android') {
  if (globalThis.window) stopAudio(); messages.length=sources.length=events.length=native.length=0;
  globalThis.document={baseURI:'https://studyzone.tech/'};
  globalThis.location={protocol:'https:'};
  globalThis.window={Worker:MockWorker,AudioContext:MockContext,isSecureContext:true,speechSynthesis:{getVoices:()=>[{name:'German Natural',lang:'de-DE'}],cancel(){},speak(u){native.push(u);}}};
  Object.defineProperty(globalThis,'navigator',{value:{userAgent,onLine:true},configurable:true});
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
}
function request(){return messages.filter(m=>m.type==='speak').at(-1);}
function reply(type,extra={}){workers.at(-1).reply({id:request().id,type,...extra});}
test('Piper chunks retain whole sentences and preserve every word',()=>{
  assert.deepEqual(piperChunks(' Guten Morgen.  Wie geht es dir? '),['Guten Morgen.','Wie geht es dir?']);
  assert.deepEqual(piperChunks('Guten Morgen, wie geht es dir?',true),['Guten Morgen, wie geht es dir?']);
  const text=Array(120).fill('Wiederholen').join(' ');
  const chunks=piperChunks(text); assert.equal(chunks.join(' '),text);assert.ok(chunks.every(s=>s.length<=320));
});
test('Mobile unlocks Web Audio before loading Piper and plays the returned WAV',async()=>{
  setup();const status=[],voices=[];
  const promise=speakGerman('Guten Morgen.',s=>status.push(s),null,{onVoice:v=>voices.push(v)});
  assert.deepEqual(events.slice(0,2),['resume','start']);
  assert.equal(workers.at(-1).url.href,'https://studyzone.tech/js/core/piper-worker.js');
  assert.equal(workers.at(-1).options.type,'module');
  assert.equal(request().text,'Guten Morgen.');
  reply('progress',{percent:45});assert.ok(status.includes('Downloading German voice… 45%'));
  reply('audio',{buffer:new ArrayBuffer(16)});await flush();
  assert.equal(sources.at(-1).playbackRate.value,.9);sources.at(-1).onended();
  assert.equal(await promise,true);assert.match(voices[0],/Piper Eva/);assert.equal(native.length,0);
});
test('Stop cancels an outstanding request and ignores late worker replies',async()=>{
  setup();const errors=[];const promise=speakGerman('Hallo.',null,e=>errors.push(e));const id=request().id;
  stopAudio();assert.equal(await promise,false);assert.ok(messages.some(m=>m.type==='cancel'&&m.id===id));
  workers.at(-1).reply({id,type:'audio',buffer:new ArrayBuffer(16)});await flush();
  assert.equal(sources.length,1);assert.deepEqual(errors,[]);
});
test('Mobile inference error never silently selects a system voice',async()=>{
  setup('iPhone');const errors=[];const promise=speakGerman('Hallo.',null,e=>errors.push(e));
  reply('error');assert.equal(await promise,false);assert.equal(native.length,0);assert.match(errors[0],/German neural audio/);
});
test('Desktop Piper reuses the worker and existing native German voice remains a fallback',async()=>{
  setup('Windows NT');const count=workers.length;const promise=speakGerman('Hallo.');
  assert.equal(workers.length,count);reply('error');await flush();assert.equal(native.length,1);
  assert.equal(native[0].voice.lang,'de-DE');native[0].onend();assert.equal(await promise,true);
});
test('Cancelling active playback stops the buffer source immediately',async()=>{
  setup();const promise=speakGerman('Hallo.');reply('audio',{buffer:new ArrayBuffer(16)});await flush();
  const source=sources.at(-1);stopAudio();assert.equal(source.stopped,true);assert.equal(await promise,false);
});

test('Prewarm skips data saver and only posts once per worker',()=>{
  setup();navigator.connection={saveData:true};warmPiper();assert.ok(!messages.some(m=>m.type==='warm'));
  navigator.connection={effectiveType:'4g'};warmPiper();warmPiper();assert.equal(messages.filter(m=>m.type==='warm').length,1);
});

test('Reading sends the next sentence for background synthesis before playback ends',async()=>{
  setup(); const promise=speakGerman('Guten Morgen. Wie geht es dir?');
  assert.equal(request().text,'Guten Morgen.');
  assert.equal(request().nextText,'Wie geht es dir?');
  reply('audio',{buffer:new ArrayBuffer(16)});await flush();
  sources.at(-1).onended();await flush();
  assert.equal(request().text,'Wie geht es dir?');assert.equal(request().nextText,undefined);
  reply('audio',{buffer:new ArrayBuffer(16)});await flush();sources.at(-1).onended();
  assert.equal(await promise,true);
});
test('Dictation passes the following sentence without altering the spoken sentence',async()=>{
  setup();const promise=speakGerman('Ein Satz, mit Komma.',null,null,{wholeSentence:true,prefetchText:'Der nächste Satz.'});
  assert.equal(request().text,'Ein Satz, mit Komma.');assert.equal(request().nextText,'Der nächste Satz.');
  reply('audio',{buffer:new ArrayBuffer(16)});await flush();sources.at(-1).onended();assert.equal(await promise,true);
});
