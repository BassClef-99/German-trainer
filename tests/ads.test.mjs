import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html'), script=read('js/ads.js');
test('every existing banner key has exactly one dedicated placement; no external top-level ad script',()=>{
  const keys=[...html.matchAll(/data-ad-key="([a-f0-9]+)"/g)].map(m=>m[1]);
  const configured=[...read('assets/ad.js').matchAll(/"([a-f0-9]{32})"\s*:/g)].map(m=>m[1]);
  assert.equal(keys.length,6);assert.equal(new Set(keys).size,6);assert.deepEqual(keys.sort(),configured.sort());
  assert.ok(!/<script[^>]+src="https?:/.test(html));assert.ok(!/target="_blank"/.test(html.match(/<p class="ad-link">.*?<\/p>/)[0]));
});
function simulate(width, online=true, protocol='https:'){
  const make=(names=[],adWidth=0)=>({hidden:false,children:[],dataset:{adWidth:String(adWidth),adHeight:'90',adKey:'test'},classList:{contains:n=>names.includes(n)},get firstElementChild(){return this.children[0]},append(n){this.children.push(n)},replaceChildren(){this.children=[]},setAttribute(k,v){this[k]=v}});
  const home=make(),chooser=make();const areas=[['ad-between',[728,320]],['ad-footer',[468,300]],['ad-rail',[160]],['ad-rail',[160]]].map(([name,widths])=>{const a=make([name]);a.clientWidth=width;a.slots=widths.map(w=>{const s=make([],w);s.closest=()=>a;return s});a.querySelectorAll=()=>a.slots;a.querySelector=()=>name==='ad-footer'?{}:null;return a});
  let sync;const navigator={onLine:online};const window={addEventListener(){}};
  vm.runInNewContext(script,{document:{querySelectorAll:()=>areas,getElementById:id=>id==='page1'?home:chooser,createElement:()=>make()},window,navigator,location:{protocol},matchMedia:()=>({matches:width>=1440,addEventListener(){}}),MutationObserver:class{constructor(fn){sync=fn}observe(){}}});
  return {areas,navigator,chooser,sync,frames:()=>areas.flatMap(a=>a.slots.flatMap(s=>s.children))};
}
test('wide desktop enables rails, safe frames, and only one main banner',()=>{const s=simulate(1600);assert.equal(s.frames().length,5);assert.equal(s.areas[0].slots[1].hidden,true);for(const f of s.frames())assert.equal(f.sandbox,'allow-scripts');});
test('mobile fits smaller ads, never shows rails, removes frames during practice or offline',()=>{const s=simulate(350);assert.equal(s.frames().length,2);assert.ok(s.areas.slice(2).every(a=>a.hidden));s.chooser.classList.contains=n=>n==='hidden';s.sync();assert.equal(s.frames().length,0);s.chooser.classList.contains=()=>false;s.sync();assert.equal(s.frames().length,2);s.navigator.onLine=false;s.sync();assert.equal(s.frames().length,0);assert.equal(simulate(350,true,'file:').frames().length,0);});
