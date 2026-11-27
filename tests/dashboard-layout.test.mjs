import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('dashboard shortcuts are not inside a collapsed panel and old cards are absent',()=>{
  const html=read('index.html');
  const dashboard=html.slice(html.indexOf('class="study-dashboard"'),html.indexOf('<dialog aria-labelledby="leaderboardTitle"'));
  for(const id of ['startRandomQuiz','challengeFriendsHome','shareProgress']) assert.ok(dashboard.includes(`id="${id}"`));
  assert.doesNotMatch(dashboard,/<details\b|id="(?:startDailyChallenge|answerAccuracyPercent|progressRing|completedVerbCount)"/);
});
test('random quiz has three distinct verbs in a single tense, in source and offline build',()=>{
  for(const file of ['js/features/dashboard.js','offline/trainer.js']){
    const text=read(file);
    assert.match(text,/beginFeatureSession\('random', shuffled\.slice\(0, 3\), \['Präsens'\]\)/);
    assert.doesNotMatch(text,/beginFeatureSession\('daily'/);
  }
});
