import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

// Exercise the real reader and shared speech module with deterministic browser API substitutes.
const elements = new Map();
class Element {
  constructor() {
    this.dataset = {}; this.children = []; this.style = {}; this.textContent = '';
    const classes = new Set();
    this.classList = {add: (...v) => v.forEach(x => classes.add(x)), remove: (...v) => v.forEach(x => classes.delete(x)), contains: v => classes.has(v), toggle: (v, on) => on ? classes.add(v) : classes.delete(v)};
  }
  setAttribute(k,v) { this[k] = v; }
  addEventListener() {}
  replaceChildren(...v) { this.children = v; }
  append(...v) { this.children.push(...v); }
  querySelectorAll() { return this.children; }
}
const get = id => { if (!elements.has(id)) elements.set(id,new Element()); return elements.get(id); };
globalThis.document = {getElementById:get,createElement:()=>new Element(),createTextNode:text=>({textContent:text}),querySelectorAll:()=>get('readingText').children,querySelector:()=>new Element()};
globalThis.localStorage = {getItem:()=>null,setItem(){}};
globalThis.fetch = async url => ({ok:true,json:async()=>JSON.parse(await fs.readFile(url,'utf8'))});
let currentAudio, currentMic;
class AudioMock {
  constructor() { currentAudio = this; }
  play() { this.playing = true; return Promise.resolve(); }
  pause() { this.playing = false; }
}
class RecognitionMock {
  constructor() { currentMic = this; }
  start() { this.started = true; }
  abort() { this.started = false; }
  result(text) { const result = [{transcript:text,confidence:1}]; result.isFinal=true; this.onresult({resultIndex:0,results:[result]}); }
}
globalThis.Audio = AudioMock;
globalThis.window = {SpeechRecognition:RecognitionMock,isSecureContext:true,speechSynthesis:{cancel(){},getVoices:()=>[]}};
if (!globalThis.navigator) globalThis.navigator = {userAgent:'Test'};
const {initReader} = await import('../js/features/reader.js');
const {stopAudio} = await import('../js/core/speech.js');
const {language} = await import('../js/core/i18n.js');
const {readings} = await import('../js/data.js');
const flush = () => new Promise(resolve=>setImmediate(resolve));
const click = id => get(id).onclick();
const button = id => get(id).dataset.i18n;
const completed = [];
let level='A1', errors=[];
const reader=initReader({level:()=>level,recordSkillActivity:key=>{if(key)completed.push(key);},showDialog:key=>errors.push(key)});

test('Hear it stops playback; natural completion, external cancellation and failure restore it',async()=>{
  reader.renderReading();
  assert.equal(button('listenReading'),'🔊 Hear it');
  click('listenReading'); assert.equal(button('listenReading'),'■ Stop'); assert.equal(currentAudio.playing,true);
  const old=currentAudio;
  click('listenReading'); assert.equal(button('listenReading'),'🔊 Hear it'); assert.equal(old.playing,false);
  click('listenReading'); await flush(); assert.equal(button('listenReading'),'■ Stop');
  for(let i=0;button('listenReading')==='■ Stop' && i<30;i++){currentAudio.onended(); await flush();}
  assert.equal(button('listenReading'),'🔊 Hear it');
  assert.equal(get('readingAudioVoice').hidden,false);
  assert.match(get('readingAudioVoice').textContent,/Google Translate online audio/);
  click('listenReading'); stopAudio(); await flush(); assert.equal(button('listenReading'),'🔊 Hear it');
  click('listenReading'); currentAudio.onerror(); await flush(); currentAudio.onerror(); await flush();
  assert.equal(button('listenReading'),'🔊 Hear it'); assert.equal(errors.at(-1),'German audio could not be loaded.');
});

test('Speak pauses and resumes, encourages after an error, becomes Next only on full passage completion',async()=>{
  reader.renderReading();
  const first=readings.A1[0];
  const words=first.match(/[A-Za-zÄÖÜäöüß'’-]+/g);
  click('listenReading'); click('startReading');
  assert.equal(currentAudio.playing,false); assert.equal(button('listenReading'),'🔊 Hear it');
  assert.equal(button('startReading'),'■ Stop');
  currentMic.result(words[0]);
  click('startReading'); assert.equal(button('startReading'),'🎙 Speak');
  click('startReading'); currentMic.result('falscheswort');
  assert.equal(button('startReading'),'🎙 Speak');
  assert.equal(get('readingEncouragement').classList.contains('hidden'),false);
  click('startReading'); currentMic.result(words.slice(1).join(' '));
  assert.equal(button('startReading'),'Next'); assert.equal(currentMic.started,false);
  assert.equal(completed.at(-1),'A1|'+first);
  assert.equal(get('readingEncouragement').children[0].textContent,'Wonderful! You are building your German every day.');
  language.locale='de'; reader.refresh(); assert.equal(button('startReading'),'Next'); assert.equal(get('readingEncouragement').lang,'de'); language.locale='en';
  click('startReading'); assert.equal(button('startReading'),'🎙 Speak');
  assert.equal(get('readingEncouragement').classList.contains('hidden'),true);
  assert.notEqual(get('readingText').children.map(s=>s.textContent).join(''),first);
  assert.equal(completed.length,1);
});

test('Redo and level changes reset completed state and stop playback',async()=>{
  reader.renderReading();
  click('startReading'); currentMic.result(readings.A1[1]);
  assert.equal(button('startReading'),'Next');
  click('listenReading'); click('redoReading');
  assert.equal(currentAudio.playing,false); assert.equal(button('listenReading'),'🔊 Hear it'); assert.equal(button('startReading'),'🎙 Speak');
  assert.equal(get('readingEncouragement').classList.contains('hidden'),true);
  click('listenReading'); level='A2'; reader.resetLevel(); reader.renderReading(); await flush();
  assert.equal(button('listenReading'),'🔊 Hear it'); assert.equal(button('startReading'),'🎙 Speak');
});

test('Independent Next text works after denied microphone and cancels playback without granting completion',async()=>{
  level='A1'; reader.resetLevel(); reader.renderReading();
  const before=completed.length;
  click('startReading'); currentMic.onerror({error:'not-allowed'});
  assert.equal(button('startReading'),'🎙 Speak');
  assert.equal(get('nextReading').hidden,false);
  click('listenReading'); assert.equal(currentAudio.playing,true);
  click('nextReading'); await flush();
  assert.equal(currentAudio.playing,false);
  assert.equal(get('readingText').children.map(s=>s.textContent).join(''),readings.A1[1]);
  assert.equal(completed.length,before);
  assert.equal(button('listenReading'),'🔊 Hear it');
});

test('Mobile recognition restarts after sentence end, preserves cursor and cancels pending restart',async()=>{
  Object.defineProperty(globalThis,'navigator',{value:{userAgent:'Android',onLine:true},configurable:true});
  level='A1'; reader.resetLevel(); reader.renderReading();
  const words=readings.A1[0].match(/[A-Za-zÄÖÜäöüß'’-]+/g);
  click('startReading'); const first=currentMic;
  assert.equal(first.continuous,false);
  first.result(words[0]); first.onend();
  await new Promise(resolve=>setTimeout(resolve,180));
  assert.notEqual(currentMic,first); assert.equal(currentMic.started,true);
  currentMic.result(words[1]);
  assert.equal(get('readingText').children[1].classList.contains('heard'),true);
  const second=currentMic; second.onend(); click('startReading');
  await new Promise(resolve=>setTimeout(resolve,180));
  assert.equal(currentMic,second); assert.equal(button('startReading'),'🎙 Speak');
});
