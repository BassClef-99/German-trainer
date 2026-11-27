import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { iconName } from '../js/core/icons.js';
import { REWARD_ITEMS } from '../js/core/league.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('every existing avatar and cultural passport symbol has a vector equivalent',()=>{
  const events=JSON.parse(read('js/data/seasonal-events.json'));
  for(const item of [...events,...REWARD_ITEMS])assert.ok(iconName(item.icon),`${item.name}: ${item.icon}`);
  for(const symbol of ['🥇','🥈','🥉','💎','💠','🎙','🔊','▶','■','🎁','🔥'])assert.ok(iconName(symbol),symbol);
});
test('vector renderer ships in both hosted and offline versions without an external icon service',()=>{
  assert.match(read('js/app.js'),/initIcons\(\);/);
  assert.match(read('offline/trainer.js'),/modules\["js\/core\/icons\.js"\]/);
  assert.match(read('offline/trainer.js'),/createElementNS\('http:\/\/www\.w3\.org\/2000\/svg'/);
  assert.match(read('service-worker.js'),/\.\/js\/core\/icons\.js/);
  assert.match(read('styles/notebook.css'),/\.gt-icon-source\{/);
});
