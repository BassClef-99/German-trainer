import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gradeDictation,nextDictation,dictationParts } from '../js/core/dictation.js';
import {emptyLeague,award,dailyProgress,rewards} from '../js/core/league.js';
const bank=JSON.parse(fs.readFileSync(new URL('../js/data/dictations.json',import.meta.url)));
test('all six levels have ten distinct, progressively longer gradeable passages',()=>{assert.deepEqual(Object.keys(bank),['A1','A2','B1','B2','C1','C2']);for(const items of Object.values(bank)){assert.equal(new Set(items).size,10);for(const item of items){assert.equal(gradeDictation(item,item).correct,true);assert.ok(dictationParts(item).length>=5);assert.ok(item.length+3<=1500);assert.equal(dictationParts(item).join(' '),item); }}});
test('spelling, German noun capitalization and punctuation are checked',()=>{for(const wrong of ['Ich trinke tee.','Ich trinke Tee','Ich trinke Te.','Ich trinke den Tee.','Ich Tee.'])assert.equal(gradeDictation(wrong,'Ich trinke Tee.').correct,false);assert.equal(gradeDictation('  Ich   trinke Tee.  ','Ich trinke Tee.').correct,true);assert.equal(gradeDictation('A\u0308pfel.','Äpfel.').correct,true);assert.equal(gradeDictation('Strasse.','Straße.').correct,false);});
test('corrections distinguish wrong, missing and extra tokens',()=>{assert.deepEqual(gradeDictation('Ich trinke Te.','Ich trinke Tee.').corrections.find(x=>x.kind==='replace'),{kind:'replace',actual:'Te',expected:'Tee'});assert.ok(gradeDictation('Ich Tee.','Ich trinke Tee.').corrections.some(x=>x.kind==='missing'));assert.ok(gradeDictation('Ich trinke den Tee.','Ich trinke Tee.').corrections.some(x=>x.kind==='extra'));});
test('advance prefers uncompleted items, then allows review',()=>{const a=['a','b','c'];assert.equal(nextDictation(a,'a',new Set(['A1|b']),'A1'),'c');assert.equal(nextDictation(a,'c',new Set(a.map(x=>'A1|'+x)),'A1'),'a');});
test('dictation awards XP and counts for quests without same-day duplicate XP',()=>{const now=new Date('2026-11-25T12:00:00Z'),s=emptyLeague(now);const event={mode:'diktat',key:'A1|'+bank.A1[0]};assert.equal(award(s,[event],now),10);assert.equal(rewards(s).gems,5);assert.equal(award(s,[event],now),0);assert.equal(dailyProgress(s,now).modes.diktat,1);award(s,[{mode:'translate',key:'example'}],now);assert.equal(dailyProgress(s,now).values[1],2);});

test('passage lengths grow by CEFR level and titles match',()=>{const titles=JSON.parse(fs.readFileSync(new URL('../js/data/dictation-titles.json',import.meta.url)));let previous=0;for(const [level,items] of Object.entries(bank)){const lengths=items.map(x=>x.split(/\s+/u).length);assert.ok(Math.min(...lengths)>previous);previous=Math.max(...lengths);assert.equal(new Set(titles[level]).size,items.length);}});
test('long passages detect a missing sentence and retain all correction tokens',()=>{const text=bank.C2[0],parts=dictationParts(text);const result=gradeDictation(parts.slice(1).join(' '),text);assert.equal(result.correct,false);assert.ok(result.errors>10);assert.ok(result.corrections.some(x=>x.kind==='missing'));assert.equal(gradeDictation(parts.join('\n'),text).correct,true);});
test('all long passages remain eligible for league XP',()=>{const now=new Date('2026-11-25T12:00:00Z');for(const [level,items] of Object.entries(bank))for(const item of items){const state=emptyLeague(now);assert.equal(award(state,[{mode:'diktat',key:level+'|'+item}],now),10);}});

test('guided sentences stay whole and announce every punctuation mark',async()=>{const {dictationSentence,spokenDictation}=await import('../js/core/dictation.js');assert.equal(spokenDictation('Hallo, wie geht es dir?'),'Hallo, Komma, wie geht es dir Fragezeichen.');for(const texts of Object.values(bank))for(const text of texts)for(const sentence of dictationParts(text)){const group=dictationSentence(sentence);assert.equal(group.text,sentence);assert.equal((group.spoken.match(/Komma/g)||[]).length,(sentence.match(/,/g)||[]).length);assert.equal((group.spoken.match(/Punkt/g)||[]).length,(sentence.match(/\./g)||[]).length);assert.ok(group.words>0);}});

test('two-pass playback uses continuous word runs, preserves rate and separates punctuation',async()=>{
  const {dictationPlaybackSteps}=await import('../js/core/dictation.js');
  const steps=dictationPlaybackSteps('Hallo, wie geht es dir?');
  assert.deepEqual(steps.map(s=>s.text),['Hallo, wie geht es dir?','Hallo','Komma','wie, geht, es, dir','Fragezeichen']);
  assert.deepEqual(steps.map(s=>s.delay),[0,450,200,200,200]);
  assert.deepEqual(steps.map(s=>s.rate),[1,.86,.94,.86,.94]);
  const example=dictationPlaybackSteps('Heute ist mein erster Tag.');
  assert.deepEqual(example.map(s=>s.text),['Heute ist mein erster Tag.','Heute, ist, mein, erster, Tag','Punkt']);
  for(const texts of Object.values(bank))for(const text of texts)for(const sentence of dictationParts(text)){
    const plan=dictationPlaybackSteps(sentence);assert.equal(plan[0].text,sentence);
    assert.equal(plan.filter(s=>s.kind==='punctuation').length,(sentence.match(/[,.]/g)||[]).length);
    const words=plan.filter(s=>s.kind==='words').flatMap(s=>s.text.split(', '));
    assert.deepEqual(words,sentence.match(/[\p{L}\p{M}\p{N}]+(?:[-’'][\p{L}\p{M}\p{N}]+)*/gu)||[]);
    assert.ok(plan.filter(s=>s.kind==='words').every(s=>s.text.length<=190));
  }
});
