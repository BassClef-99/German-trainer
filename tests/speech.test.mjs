import test from 'node:test';
import assert from 'node:assert/strict';
import {speakGerman,stopAudio} from '../js/core/speech.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup({voices=[],online=true,userAgent='Test',platform='',maxTouchPoints=0,remoteWorks=false}={}) {
  let list=voices;
  const events=new Map(), utterances=[], remote=[];
  const synth={getVoices:()=>list,cancel(){},speak(u){utterances.push(u)},addEventListener(k,f){events.set(k,f)},removeEventListener(k,f){if(events.get(k)===f)events.delete(k)}};
  globalThis.window={speechSynthesis:synth};
  Object.defineProperty(globalThis,'navigator',{value:{onLine:online,userAgent,platform,maxTouchPoints},configurable:true});
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  globalThis.Audio=class{constructor(url){remote.push(url)} play(){if(remoteWorks){queueMicrotask(()=>this.onended?.());return Promise.resolve()}return Promise.reject(Error('blocked'))} pause(){}};
  return {synth,utterances,remote,events,setVoices(v){list=v;events.get('voiceschanged')?.()}};
}
test('Cold click starts native de-DE synchronously even with empty voice list and blocked remote audio',async()=>{
  const {utterances,remote}=setup();
  const errors=[];
  const pending=speakGerman('Guten Morgen.',null,e=>errors.push(e),{preferNatural:true});
  assert.equal(utterances.length,1);
  assert.equal(utterances[0].lang,'de-DE'); assert.equal(utterances[0].voice,undefined);
  utterances[0].onend(); assert.equal(await pending,true);
  assert.deepEqual(remote,[]); assert.deepEqual(errors,[]);
});
test('Failed default voice waits for voiceschanged and retries with a named German voice',async()=>{
  const {utterances,remote,events,setVoices}=setup();
  const pending=speakGerman('Guten Tag.');
  utterances[0].onerror(); await flush();
  assert.equal(events.has('voiceschanged'),true);
  const voice={lang:'de-DE',name:'German Natural',localService:true};
  setVoices([{lang:'en-US',name:'English'},voice]); await flush();
  assert.equal(utterances[1].voice,voice); utterances[1].onend();
  assert.equal(await pending,true); assert.equal(events.size,0); assert.deepEqual(remote,[]);
});
test('Offline named voice selection excludes remote-only voices and prefers German natural',async()=>{
  const local={lang:'de-DE',name:'German Natural',localService:true};
  const {utterances,remote}=setup({online:false,voices:[{lang:'de-DE',name:'German Neural',localService:false},local]});
  const pending=speakGerman('Hallo.'); assert.equal(utterances[0].voice,local);
  utterances[0].onend(); assert.equal(await pending,true); assert.deepEqual(remote,[]);
});
test('Stopping during voice discovery cancels the wait without stale error or fallback',async()=>{
  const {utterances,events,remote}=setup(); const errors=[];
  const pending=speakGerman('Hallo.',null,e=>errors.push(e)); utterances[0].onerror(); await flush();
  stopAudio(); assert.equal(await pending,false); assert.equal(events.size,0); assert.deepEqual(errors,[]); assert.deepEqual(remote,[]);
});
test('Native and both remote failures report one error; offline avoids remote requests',async()=>{
  const voice={lang:'de-DE',name:'German',localService:true};
  for(const online of [true,false]){
    const {utterances,remote}=setup({voices:[voice],online}); const errors=[];
    const pending=speakGerman('Hallo.',null,e=>errors.push(e)); utterances[0].onerror();
    assert.equal(await pending,false); assert.equal(remote.length,online?2:0); assert.deepEqual(errors,['German audio could not be loaded.']);
  }
});

test('Voice diagnostics report the successful named voice and never invent a default name',async()=>{
  const voice={lang:'de-DE',name:'Microsoft German Natural',localService:true};
  for(const voices of [[voice],[]]){
    const {utterances}=setup({voices}); const reported=[];
    const pending=speakGerman('Hallo.',null,null,{onVoice:name=>reported.push(name)});
    assert.deepEqual(reported,[]); utterances[0].onend();
    assert.equal(await pending,true);
    assert.deepEqual(reported,[voices.length?'Microsoft German Natural (de-DE)':'Browser default (de-DE; exact voice name unavailable)']);
  }
});


test('PC restores original natural voice ordering rather than forcing Ingrid',async()=>{
  const katja={lang:'de-DE',name:'Microsoft Katja Natural'};
  const ingrid={lang:'de-AT',name:'Microsoft Ingrid Online (Natural)'};
  const {utterances}=setup({voices:[katja,ingrid],userAgent:'Windows NT'});
  const pending=speakGerman('Hallo.'); assert.equal(utterances[0].voice,katja);
  assert.equal(utterances[0].rate,.94); utterances[0].onend(); assert.equal(await pending,true);
});
test('Android uses an explicit German network voice, never the English default',async()=>{
  const german={lang:'de-DE',name:'de-de-x-dea-network',localService:false};
  const {utterances,remote}=setup({userAgent:'Android',voices:[{lang:'en-US',name:'English Natural',default:true},{lang:'de-DE',name:'de-de-x-dea-local',localService:true},german]});
  const pending=speakGerman('Hallo.'); assert.equal(utterances[0].voice,german);
  assert.equal(utterances[0].lang,'de-DE'); assert.equal(utterances[0].rate,.9);
  utterances[0].onend(); assert.equal(await pending,true); assert.deepEqual(remote,[]);
});
test('iPhone and desktop-mode iPad choose the explicit enhanced German voice',async()=>{
  const anna={lang:'de-DE',name:'Anna (Enhanced)',localService:true};
  for(const device of [{userAgent:'iPhone'},{userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5}]){
    const {utterances}=setup({...device,voices:[{lang:'en-US',name:'Samantha (Premium)'},{lang:'de-DE',name:'Anna'},anna]});
    const pending=speakGerman('Hallo.'); assert.equal(utterances[0].voice,anna); utterances[0].onend(); assert.equal(await pending,true);
  }
});
test('Mobile with only English voices uses German online audio without any native default',async()=>{
  const {utterances,remote}=setup({userAgent:'Android',voices:[{lang:'en-US',name:'English',default:true}],remoteWorks:true});
  const reported=[]; assert.equal(await speakGerman('Guten Morgen.',null,null,{onVoice:v=>reported.push(v)}),true);
  assert.equal(utterances.length,0); assert.equal(new URL(remote[0]).searchParams.get('tl'),'de');
  assert.deepEqual(reported,['Google Translate online audio (de-DE)']);
});
test('Mobile with delayed voices and failed online audio waits for an explicit German voice',async()=>{
  const {utterances,events,setVoices,remote}=setup({userAgent:'Android',voices:[{lang:'en-US',name:'English'}]});
  const pending=speakGerman('Hallo.'); await flush();
  assert.equal(utterances.length,0); assert.equal(remote.length,2); assert.equal(events.has('voiceschanged'),true);
  const german={lang:'de-DE',name:'German Natural'}; setVoices([german]); await flush();
  assert.equal(utterances[0].voice,german); utterances[0].onend(); assert.equal(await pending,true);
});
test('Mobile prefers German online audio over ordinary system voice, falling back to named German only',async()=>{
  const german={lang:'de-DE',name:'German',localService:true};
  const {utterances,remote}=setup({userAgent:'iPhone',voices:[german]});
  const pending=speakGerman('Hallo.'); await flush();
  assert.equal(remote.length,2); assert.equal(utterances[0].voice,german); utterances[0].onend(); assert.equal(await pending,true);
});
test('Offline mobile never uses English or unnamed default even when German is unavailable',async()=>{
  const {utterances,remote,events,setVoices}=setup({userAgent:'Android',online:false,voices:[{lang:'en-US',name:'English'},{lang:'de-DE',name:'German Network',localService:false}]});
  const errors=[]; const pending=speakGerman('Hallo.',null,e=>errors.push(e)); await flush();
  assert.equal(events.has('voiceschanged'),true); assert.equal(await pending,false);
  assert.equal(utterances.length,0); assert.equal(remote.length,0); assert.match(errors[0],/Enable a German text-to-speech voice/);
});
test('Offline mobile chooses local German even if a remote premium voice is listed',async()=>{
  const german={lang:'de-DE',name:'German',localService:true};
  const {utterances,remote}=setup({userAgent:'Android',online:false,voices:[german,{lang:'de-DE',name:'German Natural',localService:false}]});
  const pending=speakGerman('Hallo.'); assert.equal(utterances[0].voice,german); utterances[0].onend(); assert.equal(await pending,true); assert.deepEqual(remote,[]);
});

test('Shared Thorsten clips override native voices on mobile and report the recording',async()=>{
  for(const userAgent of ['Android','iPhone']){
    const {utterances,remote}=setup({userAgent,voices:[{lang:'de-DE',name:'German Natural'}],remoteWorks:true});
    window.GERMAN_TRAINER_AUDIO_BASE='https://example.com/audio/';
    const reported=[];
    assert.equal(await speakGerman('Am Morgen steht Mia um sieben Uhr auf.',null,null,{onVoice:v=>reported.push(v)}),true);
    assert.equal(utterances.length,0);assert.match(remote[0],/^https:\/\/example\.com\/audio\/[a-f0-9]{8}\.mp3$/);
    assert.match(reported[0],/Thorsten/);
  }
});
test('Failed shared clip falls back to the previous explicit German voice',async()=>{
  const {utterances,remote}=setup({userAgent:'Android',voices:[{lang:'de-DE',name:'German Natural'}]});
  window.GERMAN_TRAINER_AUDIO_BASE='assets/audio';
  const pending=speakGerman('sein');await flush();assert.equal(remote.length,1);assert.equal(utterances.length,1);
  utterances[0].onend();assert.equal(await pending,true);
});

test('Published recordings do not override the original PC voice selection',async()=>{
  const original={lang:'de-AT',name:'Microsoft Ingrid Online (Natural)'};
  const {utterances,remote}=setup({userAgent:'Windows NT',voices:[original],remoteWorks:true});
  window.GERMAN_TRAINER_AUDIO_BASE='assets/audio/thorsten';
  const pending=speakGerman('Am Morgen steht Mia um sieben Uhr auf.');
  assert.equal(utterances[0].voice,original);utterances[0].onend();
  assert.equal(await pending,true);assert.deepEqual(remote,[]);
});
