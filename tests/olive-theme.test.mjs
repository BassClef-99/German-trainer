import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Olive default and alternate themes are available in both editions',()=>{
 const html=read('index.html');
 assert.match(html,/<html[^>]*data-theme="olive"/);
 for(const name of ['olive','notebook','dark','ocean','rose','minimal']) assert.ok(html.includes(`value="${name}"`));
 assert.match(html,/styles\/olive\.css/);
 for(const p of ['js/features/settings.js','offline/trainer.js']) assert.match(read(p),/gvt-olive-introduced/);
 assert.match(read('service-worker.js'),/\.\/styles\/olive\.css/);
});
test('Aurora Pearl is optional, persists through the existing theme selector and is cached offline',()=>{
 assert.match(read('index.html'),/<option value="pearl"/);
 assert.match(read('index.html'),/styles\/pearl\.css/);
 for(const p of ['js/features/settings.js','offline/trainer.js']) assert.match(read(p),/const allowed = \['olive', 'pearl',/);
 assert.match(read('service-worker.js'),/\.\/styles\/pearl\.css/);
 assert.match(read('styles/pearl.css'),/:root\[data-theme="pearl"\]/);
});
