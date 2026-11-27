import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as core from '../js/core/seasonal.js';
import * as league from '../js/core/league.js';

class Element {
  constructor(){this.children=[];this.dataset={};this.listeners={};this.style={setProperty(){}};this.hidden=false;this.open=false;const classes=new Set();this.classList={add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)};}
  addEventListener(name,fn){this.listeners[name]=fn;}
  setAttribute(name,value){this[name]=value;}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  set innerHTML(value){this.children=[];}
  focus(){}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners.close?.();}
  click(){this.listeners.click?.();}
}
const events=JSON.parse(await fs.readFile('js/data/seasonal-events.json','utf8'));
function fixture(){
  const nodes=new Map();
  const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  return {get,document:{getElementById:get,createElement:()=>new Element(),body:new Element(),addEventListener(){}},window:{addEventListener(){}}};
}
const flatten=node=>[node.textContent||'',...node.children.map(flatten)].join(' ');
// Test the actual compiled seasonal module delivered to users who open index.html locally.
const bundle=await fs.readFile('offline/trainer.js','utf8');
const marker='modules["js/features/seasonal.js"] = (() => {';
const start=bundle.indexOf(marker);
assert.ok(start>=0);
const end=bundle.indexOf('\n})();',start)+6;
const code=bundle.slice(start,end);
assert.ok(!code.includes('Explore all cultures'));
assert.ok(!code.includes('archiveIndex'));
for(const [day,expected] of [['2026-11-26',['Thanksgiving']],['2027-01-12',['Yennayer','Timkat']],['2026-11-17',[]]]){
  test('released offline event list on '+day, t=>{
    t.mock.timers.enable({apis:['Date'],now:new Date(day+'T12:00:00Z')});
    const {get,document,window}=fixture();
    const modules={'js/data.js':{seasonalEvents:events},'js/core/league.js':league,'js/core/seasonal.js':core,'js/core/i18n.js':{uiTranslate:(x,values={})=>Object.entries(values).reduce((s,[k,v])=>s.replaceAll('{'+k+'}',v),x),language:{locale:'en'}}};
    vm.runInNewContext(code,{modules,document,window,Date,Intl,setInterval(){}});
    modules['js/features/seasonal.js'].initSeasonal({seasonalState:()=>({})});
    assert.equal(get('openSeasonal').hidden,expected.length===0);
    get('openSeasonal').click();
    assert.equal(get('seasonalDialog').open,expected.length>0);
    if(expected.length){
      const rows=get('seasonalList').children[0].children.slice(1);
      assert.deepEqual(Array.from(rows,row=>row.children[1].children[0].textContent),expected);
      assert.ok(!flatten(get('seasonalList')).includes('Explore all cultures'));
    }
  });
}

test('released offline UI celebrates correct answers only, sound can be muted and daily prize locks',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:new Date('2026-11-26T12:00:00Z')});
  const {get,document,window}=fixture(),state=league.emptyLeague();let notes=0;
  window.AudioContext=class{constructor(){this.state='running';this.currentTime=0;this.destination={};}createOscillator(){return {frequency:{},connect(){},disconnect(){},start(){notes++;},stop(){}};}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}suspend(){return Promise.resolve();}};
  const modules={'js/data.js':{seasonalEvents:events},'js/core/league.js':league,'js/core/seasonal.js':core,'js/core/i18n.js':{uiTranslate:(x,values={})=>Object.entries(values).reduce((s,[k,v])=>s.replaceAll('{'+k+'}',v),x),language:{locale:'en'}}};
  vm.runInNewContext(code,{modules,document,window,Date,Intl,setTimeout,clearTimeout,setInterval(){}});
  modules['js/features/seasonal.js'].initSeasonal({seasonalState:()=>state,recordSeasonal:(...args)=>core.answerEvent(state,...args)});
  const burst=get('seasonBurst');assert.equal(burst.children.length,0);assert.equal(notes,0);
  get('openSeasonal').click();get('seasonalList').children[0].children[1].click();
  const current=events.find(e=>e.id==='thanksgiving'),w=core.eventWindow(current,2026),q=core.questForDay(current,w,new Date());assert.equal(get('seasonalDescription').textContent,current.description);assert.equal(get('seasonalJourney').children.length,11);
  const options=()=>get('seasonalQuestions').children[2].children;
  options().find(b=>b.textContent!==current.questions[q.indices[0]].answer).click();assert.equal(burst.children.length,0);assert.equal(notes,0);
  options().find(b=>b.textContent===current.questions[q.indices[0]].answer).click();assert.ok(burst.classList.contains('is-active'));assert.equal(burst.children.length,26);assert.equal(notes,2);
  t.mock.timers.tick(2800);assert.equal(burst.children.length,0);get('seasonalSound').click();
  options().find(b=>b.textContent===current.questions[q.indices[1]].answer).click();assert.ok(burst.classList.contains('is-active'));assert.equal(notes,2);assert.equal(league.rewards(state).gems,15);assert.match(flatten(get('seasonalQuestions')), /Come back tomorrow/);
  t.mock.timers.tick(2800);assert.equal(burst.children.length,0);assert.equal(burst.classList.contains('is-active'),false);
});
