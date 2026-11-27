import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const elements=new Map(), saved=new Map();
class Element {
  constructor(){this.dataset={};this.children=[];this.value='';this.listeners={};const classes=new Set();this.classList={add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)};}
  addEventListener(k,fn){this.listeners[k]=fn;}
  setAttribute(k,v){this[k]=v;}
  replaceChildren(...v){this.children=v;}
  append(...v){this.children.push(...v);}
  focus(){}
  click(){return this.listeners.click?.();}
}
const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
globalThis.document={getElementById:get,createElement:()=>new Element(),createTextNode:text=>({textContent:text}),querySelectorAll:()=>[]};
globalThis.localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await fs.readFile(url,'utf8'))});
let currentAudio;
globalThis.Audio=class{constructor(url){this.url=url;currentAudio=this;}play(){this.playing=true;return Promise.resolve();}pause(){this.playing=false;}};
globalThis.window={speechSynthesis:{cancel(){},getVoices:()=>[]}};
const {initDictation}=await import('../js/features/dictation.js');
const {dictations}=await import('../js/data.js');
const {storage}=await import('../js/core/state.js');
let level='A1',awards=[];
const recordSkillActivity=(_a,_b,k)=>{awards.push(k);storage.set('gvt-dictation-completed',[...new Set(awards)]);};
const ui=initDictation({level:()=>level,recordSkillActivity});
const select=i=>{if(get('dictationLibrary').classList.contains('hidden'))get('dictationBack').click();get('dictationList').children[i].children[0].click();};
const write=text=>{get('dictationAnswer').value=text;get('dictationAnswer').listeners.input();};
const label=id=>get(id).dataset.i18n;
test('passage picker, separate drafts, saved sentence position and level restore',()=>{ui.render();assert.equal(get('dictationList').children.length,10);assert.equal(get('dictationExercise').classList.contains('hidden'),true);select(0);write('First draft');get('dictationNextPart').click();assert.equal(JSON.parse(get('dictationPart').dataset.i18nValues).current,2);select(1);write('Second draft');select(0);assert.equal(get('dictationAnswer').value,'First draft');assert.equal(JSON.parse(get('dictationPart').dataset.i18nValues).current,2);level='C2';ui.render();assert.equal(get('dictationList').children.length,10);assert.equal(get('dictationExercise').classList.contains('hidden'),true);select(0);write('C2 draft');level='A1';ui.render();select(0);assert.equal(get('dictationAnswer').value,'First draft');});
test('sentence and full audio can stop or replace each other without stale button state',async()=>{const flush=()=>new Promise(r=>setImmediate(r));get('dictationPlayPart').click();assert.equal(label('dictationPlayPart'),'■ Stop');const old=currentAudio;get('listenDictation').click();await flush();assert.equal(old.playing,false);assert.equal(label('dictationPlayPart'),'▶ Hear sentence');assert.equal(label('listenDictation'),'■ Stop');get('listenDictation').click();await flush();assert.equal(label('listenDictation'),'🔊 Hear full text');assert.equal(currentAudio.playing,false);});
test('long dictation correction, encouragement, completion and next restore drafts',()=>{write('Ich');get('checkDictation').click();assert.equal(get('dictationFeedback').classList.contains('hidden'),false);assert.ok(get('dictationCorrection').children.length>20);write(dictations.A1[0]);get('checkDictation').click();assert.equal(label('checkDictation'),'Next');assert.equal(get('dictationAnswer').readOnly,true);assert.equal(awards.length,1);assert.equal(JSON.parse(get('dictationPosition').dataset.i18nValues).done,1);get('checkDictation').click();assert.equal(get('dictationAnswer').value,'Second draft');select(0);assert.equal(get('dictationAnswer').readOnly,true);get('redoDictation').click();assert.equal(get('dictationAnswer').value,'');assert.equal(get('dictationAnswer').readOnly,false);});

test('back to library stops audio and preserves progress, with all ten passages visible',()=>{write('Saved paragraph');get('dictationNextPart').click();get('dictationPlayPart').click();get('dictationBack').click();assert.equal(get('dictationLibrary').classList.contains('hidden'),false);assert.equal(get('dictationExercise').classList.contains('hidden'),true);assert.equal(label('dictationPlayPart'),'▶ Hear sentence');assert.equal(get('dictationList').children.length,10);select(0);assert.equal(get('dictationAnswer').value,'Saved paragraph');assert.equal(JSON.parse(get('dictationPart').dataset.i18nValues).current,2);});

test('teacher-style corrections show marks, hide editor, and can be edited without losing text',()=>{write('Heute ist mein erste Tag in der Schule');get('checkDictation').click();assert.equal(get('dictationPaper').classList.contains('reviewed'),true);assert.ok(get('dictationCorrection').children.some(x=>x.className==='teacher-word wrong'));assert.ok(get('dictationCorrection').children.some(x=>x.className==='teacher-insert'));get('dictationReview').click();assert.equal(get('dictationPaper').classList.contains('reviewed'),false);assert.equal(get('dictationAnswer').value,'Heute ist mein erste Tag in der Schule');});

test('manual playback reads the full sentence, then continuous word runs and isolated punctuation with pauses',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const flush=()=>new Promise(r=>setImmediate(r));
  const {dictationParts,dictationPlaybackSteps}=await import('../js/core/dictation.js');
  const parts=dictationParts(dictations.A1[0]);
  const steps=dictationPlaybackSteps(parts[0]);
  const audioText=()=>new URL(currentAudio.url).searchParams.get('q');
  get('redoDictation').click();get('dictationPlayPart').click();
  assert.equal(label('dictationPlayPart'),'■ Stop');assert.equal(audioText(),parts[0]);assert.equal(currentAudio.playbackRate,1);
  for(let i=1;i<steps.length;i++){
    const old=currentAudio;old.onended();await flush();
    if(steps[i].delay){t.mock.timers.tick(steps[i].delay-1);await flush();assert.equal(currentAudio,old);t.mock.timers.tick(1);await flush();}assert.notEqual(currentAudio,old);assert.equal(audioText(),steps[i].text);assert.equal(currentAudio.playbackRate,steps[i].rate);assert.equal(label('dictationPlayPart'),'■ Stop');
  }
  assert.equal(audioText(),'Punkt');currentAudio.onended();await flush();
  assert.equal(label('dictationPlayPart'),'▶ Hear sentence');assert.equal(JSON.parse(get('dictationPart').dataset.i18nValues).current,1);
  get('dictationPlayPart').click();assert.equal(audioText(),parts[0]);currentAudio.onended();await flush();
  const stopped=currentAudio;get('dictationNextPart').click();t.mock.timers.tick(5000);await flush();assert.equal(currentAudio,stopped);assert.equal(label('dictationPlayPart'),'▶ Hear sentence');
  get('dictationPlayPart').click();assert.equal(audioText(),parts[1]);get('dictationBack').click();select(0);assert.equal(JSON.parse(get('dictationPart').dataset.i18nValues).current,2);
});
test('dictation player markup has no guided mode, pace or voice selector',async()=>{const html=await fs.readFile('index.html','utf8');for(const id of ['dictationGuided','dictationPace','dictationVoice'])assert.ok(!html.includes('id="'+id+'"'));});

test('long dictation sentence is sent as one audio request, not split by the speech engine',async()=>{const {dictationParts,spokenDictation}=await import('../js/core/dictation.js');const {speakGerman}=await import('../js/core/speech.js');const sentence=dictationParts(dictations.C2[0]).map(spokenDictation).sort((a,b)=>b.length-a.length)[0];assert.ok(sentence.length>95);const run=speakGerman(sentence,()=>{},()=>{},{wholeSentence:true,rate:.8});assert.equal(new URL(currentAudio.url).searchParams.get('q'),sentence);const first=currentAudio;first.onended();assert.equal(await run,true);assert.equal(currentAudio,first);});

test('optional prepared audio plays and failed clips fall back to German audio',async()=>{const {speakGerman}=await import('../js/core/speech.js');const flush=()=>new Promise(r=>setImmediate(r));const clip='assets/dictation-audio/12345678.mp3';const success=speakGerman('Hallo.',null,null,{clip});assert.equal(currentAudio.url,clip);currentAudio.onended();assert.equal(await success,true);const fallback=speakGerman('Hallo.',null,null,{clip});currentAudio.onerror();await flush();assert.equal(new URL(currentAudio.url).searchParams.get('q'),'Hallo.');currentAudio.onended();assert.equal(await fallback,true);});
