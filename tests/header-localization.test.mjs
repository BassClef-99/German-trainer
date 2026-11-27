import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const messages=JSON.parse(read('js/data/i18n/messages.json'));
const locales=['en','ar','kab','fr','de','es','it','pt','tr','nl','ru'];
test('all themes share a header actions group and unclipped language control',()=>{
 const html=read('index.html'),header=html.match(/<header class="site-header">[\s\S]*?<\/header>/)[0];
 assert.match(header,/<div class="header-actions">[\s\S]*?id="quickLanguage"[\s\S]*?id="openSettings"/);
 assert.match(read('styles/header.css'),/#quickLanguage\s*\{[\s\S]*?appearance:none[\s\S]*?max-width:none/);
 assert.match(html,/styles\/header\.css/);
 assert.match(read('service-worker.js'),/styles\/header\.css/);
 for(const file of ['index.html','js/features/dashboard.js','offline/trainer.js'])assert.doesNotMatch(read(file),/darkModeToggle/);
});
test('dictation title, audio controls, library and correction labels cover all locales',()=>{
 const html=read('index.html');
 const section=html.slice(html.indexOf('id="dictationPractice"'),html.indexOf('id="verbPracticeChooser"'));
 const keys=new Set([...section.matchAll(/data-i18n(?:-aria-label|-placeholder)?="([^"]+)"/g)].map(m=>m[1]));
 for(const key of ['Diktat','Sentence {current} / {total}','{count} words','{count} corrections · Review and try again.','Completed','Saved draft','{done} / {total} completed','Check punctuation.','Missing word.','Extra word.','Check capitalization.','Check spelling or word choice.','German audio could not be loaded.'])keys.add(key);
 assert.equal(messages.Diktat.en,'Dictation');
 for(const key of keys)for(const locale of locales)if(locale!=='en')assert.ok(messages[key]?.[locale],`${key} missing in ${locale}`);
 assert.match(read('offline/trainer.js'),/"Diktat":\{"en":"Dictation"/);
});
