import { initSeasonal } from './seasonal.js';
import { initCompetition } from './competition.js';
import { storage } from '../core/state.js';
import { levels as database, translations, readings, dictations } from '../data.js';
import { uiTranslate } from '../core/i18n.js';
export function initDashboard({
  tenses,
  launch,
  exercise,
  showDialog
}) {
  const competition = initCompetition();
  const seasonal = initSeasonal(competition);
  const allVerbs = [...new Set(Object.values(database).flat())];
  const totalVerbs = allVerbs.length;
  const $ = id => document.getElementById(id);
  const localDateKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  const todayKey = () => localDateKey(new Date());
  let session = {
    type: 'practice',
    correct: 0,
    total: 0,
    checked: new Set(),
    started: false
  };
  let featureLaunching = false;
  function beginPractice() {
    if (!featureLaunching) session = {
      type: 'practice',
      correct: 0,
      total: 0,
      checked: new Set(),
      started: true
    };
  }
  let pendingChallenge = null;
  let deferredInstallPrompt = null;
  function tr(s) {
    return typeof uiTranslate === 'function' ? uiTranslate(s) : s;
  }
  function safeSetText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }
  function getCompleted() {
    return new Set(storage.get('gvt-completed-verbs', []));
  }
  function saveCompleted(set) {
    storage.set('gvt-completed-verbs', [...set]);
    updateProgressUI();
  }
  function markCompleted(verb) {
    if (!verb) return;
    const set = getCompleted();
    set.add(verb);
    saveCompleted(set);
  }
  function dateFromKey(k) {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function daysBetween(a, b) {
    return Math.round((dateFromKey(b) - dateFromKey(a)) / 86400000);
  }
  function recordPracticeDay() {
    const today = todayKey();
    let days = storage.get('gvt-practice-days', []).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x));
    if (!days.includes(today)) days.push(today);
    days = [...new Set(days)].sort().slice(-400);
    storage.set('gvt-practice-days', days);
    updateStreakUI();
  }
  function streakValue() {
    const days = storage.get('gvt-practice-days', []).sort();
    if (!days.length) return 0;
    const today = todayKey();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yKey = localDateKey(yesterday);
    let cursor = days.includes(today) ? today : days.includes(yKey) ? yKey : null;
    if (!cursor) return 0;
    let count = 1;
    for (let i = days.indexOf(cursor) - 1; i >= 0; i--) {
      if (daysBetween(days[i], cursor) === 1) {
        count++;
        cursor = days[i];
      } else break;
    }
    return count;
  }
  function answerStats() {
    const stats = storage.get('gvt-answer-stats', {
      correct: 0,
      wrong: 0
    });
    return {
      correct: Number(stats.correct) || 0,
      wrong: Number(stats.wrong) || 0
    };
  }
  function recordAnswerStats(correct, total) {
    const stats = answerStats();
    stats.correct += correct;
    stats.wrong += Math.max(0, total - correct);
    storage.set('gvt-answer-stats', stats);
  }
  function updateProgressUI() {
    refreshSkillSummaries();
  }
  function refreshSkillSummaries(verbsDone = getCompleted().size) {
    const mastered = storage.get('gvt-translation-mastered-v1', {});
    const read = new Set(storage.get('gvt-read-passages', []));
    const counts = { verbs: [verbsDone, totalVerbs], translate: [0, 0], speak: [0, 0], diktat: [0, 0] };
    for (const [level, items] of Object.entries(translations)) {
      const done = new Set(mastered?.[level] || []);
      const prompts = new Set(items.map(item => level + '|' + item.source.trim()));
      counts.translate[1] += prompts.size;
      for (const prompt of prompts) if (done.has(prompt)) counts.translate[0]++;
    }
    for (const [level, items] of Object.entries(readings)) {
      for (const passage of new Set(items)) {
        counts.speak[1]++;
        if (read.has(level + '|' + passage)) counts.speak[0]++;
      }
    }
    const dictated = new Set(storage.get('gvt-dictation-completed', []));
    for (const [level, items] of Object.entries(dictations)) {
      for (const sentence of items) {
        counts.diktat[1]++;
        if (dictated.has(level + '|' + sentence)) counts.diktat[0]++;
      }
    }
    for (const [mode, [done, total]] of Object.entries(counts)) {
      safeSetText('summary-' + mode, uiTranslate('{done} / {total} completed', {done, total}));
      const meter = $('meter-' + mode);
      meter.max = total || 1;
      meter.value = done;
    }
  }
  function recordSkillActivity(completedPassage, translationKey, dictationKey) {
    if (dictationKey) {
      const done = new Set(storage.get('gvt-dictation-completed', []));
      done.add(dictationKey);
      storage.set('gvt-dictation-completed', [...done]);
      competition.record([{mode:'diktat', key:dictationKey}]);
    }
    if (completedPassage) competition.record([{mode:'speak', key:completedPassage}]);
    if (translationKey) competition.record([{mode:'translate', key:translationKey}]);
    if (completedPassage) {
      const done = new Set(storage.get('gvt-read-passages', []));
      done.add(completedPassage);
      storage.set('gvt-read-passages', [...done]);
    }
    recordPracticeDay();
    refreshSkillSummaries();
  }
  function updateStreakUI() {
    safeSetText('streakCount', streakValue());
  }
  function beginFeatureSession(type, verbs, tensesToUse) {
    const selectedVerbs = verbs.filter(v => allVerbs.includes(v));
    const selectedTenses = tensesToUse.filter(t => tenses.includes(t));
    if (!selectedVerbs.length) return;
    session = {
      type,
      correct: 0,
      total: 0,
      checked: new Set(),
      started: true
    };
    featureLaunching = true;
    try {
      launch(selectedVerbs, selectedTenses.length ? selectedTenses : ['Präsens']);
    } finally {
      featureLaunching = false;
    }
  }
  $('startRandomQuiz')?.addEventListener('click', () => {
    const shuffled = [...allVerbs];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    beginFeatureSession('random', shuffled.slice(0, 3), ['Präsens']);
  });
  function currentExerciseKey() {
    const {
      currentVerbIndex,
      currentTenseIndex,
      practiceVerbs,
      selectedTenses
    } = exercise();
    return [currentVerbIndex, currentTenseIndex, practiceVerbs[currentVerbIndex], selectedTenses[currentTenseIndex]].join('|');
  }
  $('nextVerb')?.addEventListener('click', () => {
    const {
      practiceVerbs,
      currentVerbIndex,
      currentTenseIndex,
      selectedTenses,
      currentExercises
    } = exercise();
    const verb = practiceVerbs[currentVerbIndex];
    const wasLastTense = currentTenseIndex === selectedTenses.length - 1;
    if (wasLastTense && currentExercises.length && currentExercises.every(x => x.status.classList.contains('correct')) && selectedTenses.every((t, i) => session.perfect?.has([currentVerbIndex, i, verb, t].join('|')))) markCompleted(verb);
    const wasFinal = wasLastTense && currentVerbIndex === practiceVerbs.length - 1;
    if (wasFinal && session.total > 0) {
      savePersonalScore();
      session.started = false;
      setTimeout(competition.refresh, 0);
    }
    setTimeout(() => {
      if (!$('page3').classList.contains('hidden')) $('scoreShareActions')?.classList.add('hidden');
    }, 0);
  }, true);
  function scorePercent() {
    return session.total ? Math.round(session.correct / session.total * 100) : 0;
  }
  function scoreText() {
    return `${session.correct}/${session.total} (${scorePercent()}%)`;
  }
  function savePersonalScore() {
    const entry = { name: storage.get('gvt-player-name','Learner') || 'Learner', correct:session.correct, total:session.total, percent:scorePercent(), type:session.type, date:new Date().toISOString() };
    const entries = storage.get('gvt-leaderboard', []);
    entries.push(entry);
    entries.sort((a,b)=>b.percent-a.percent || b.correct-a.correct || new Date(b.date)-new Date(a.date));
    storage.set('gvt-leaderboard', entries.slice(0,10));
  }
  async function sharePayload(title, text, url = location.href) {
    try {
      if (navigator.share) {
        await navigator.share({
          title,
          text,
          url
        });
        return true;
      }
      const value = `${text}\n${url}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        if (typeof showDialog === 'function') showDialog(tr('Copied to clipboard.'));
        return true;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return false;
    }
    if (typeof showDialog === 'function') showDialog(tr('Sharing is not available in this browser.'));
    return false;
  }
  $('shareScore')?.addEventListener('click', () => sharePayload('German Trainer', `${tr('My German verb score')}: ${scoreText()} · ${tr('Streak')}: ${streakValue()}`));
  $('shareProgress')?.addEventListener('click', () => sharePayload('German Trainer', `${tr('I completed')} ${getCompleted().size}/${totalVerbs} ${tr('German verbs')} · ${tr('Streak')}: ${streakValue()}`));
  function challengeURL() {
    const {
      practiceVerbs,
      selectedTenses
    } = exercise();
    const verbs = (practiceVerbs?.length ? practiceVerbs : [...allVerbs].sort(() => Math.random() - .5).slice(0, 5)).slice(0, 8);
    const ts = (selectedTenses?.length ? selectedTenses : ['Präsens', 'Präteritum', 'Perfekt']).slice(0, 4);
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('challenge', '1');
    u.searchParams.set('v', verbs.join(','));
    u.searchParams.set('t', ts.join(','));
    return u.toString();
  }
  async function challengeFriends() {
    await sharePayload(tr('German verb challenge'), tr('I challenge you to this German verb quiz!'), challengeURL());
  }
  $('challengeFriends')?.addEventListener('click', challengeFriends);
  $('challengeFriendsHome')?.addEventListener('click', challengeFriends);
  function parseChallenge() {
    const q = new URLSearchParams(location.search);
    if (q.get('challenge') !== '1') return;
    const verbs = (q.get('v') || '').split(',').filter(v => allVerbs.includes(v)).slice(0, 8);
    const ts = (q.get('t') || '').split(',').filter(t => tenses.includes(t)).slice(0, 4);
    if (!verbs.length) return;
    pendingChallenge = {
      verbs,
      tenses: ts.length ? ts : ['Präsens']
    };
    $('friendChallengeBanner')?.classList.remove('hidden');
    safeSetText('friendChallengeText', `${verbs.length} ${tr('verbs are waiting for you.')}`);
  }
  $('startFriendChallenge')?.addEventListener('click', () => {
    if (pendingChallenge) beginFeatureSession('challenge', pendingChallenge.verbs, pendingChallenge.tenses);
  });

  // PWA install prompt. The button appears only when the browser says installation is available.
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const btn = $('installApp');
    if (btn) btn.hidden = false;
  });
  $('installApp')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $('installApp').hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if ($('installApp')) $('installApp').hidden = true;
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) void (async () => {
    try {
      const swUrl = new URL('./service-worker.js', document.baseURI).href;
      const reg = await navigator.serviceWorker.register(swUrl, {
        scope: './'
      });
      try {
        await reg.update();
      } catch {}
    } catch {}
  })();
  function recordResult(score, total) {
    const key = currentExerciseKey();
    competition.record(exercise().currentExercises.filter(item=>item.status.classList.contains('correct')).map(item=>({mode:'verbs',key:[item.verb,item.tense,item.person].join('|')})));
    session.perfect ||= new Set();
    if (score === total) session.perfect.add(key);else session.perfect.delete(key);
    if (!session.checked.has(key)) {
      session.checked.add(key);
      session.correct += score;
      session.total += total;
      recordAnswerStats(score, total);
      recordPracticeDay();
    }
  }
  return {
    recordSkillActivity,
    beginPractice,
    recordResult,
    parseChallenge,
    refresh() {
      updateProgressUI();
      updateStreakUI();
      competition.refresh();
      seasonal.refresh();
    }
  };
}
