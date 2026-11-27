import { readings as READ_ALOUD_TEXTS, dictationAudio } from '../data.js';
import { listen, stopListening, stopAudio, speakGerman as playGerman } from '../core/speech.js';
import { dictationAudioId } from '../core/dictation.js';
import { uiTranslate, label, language, appPhrase } from '../core/i18n.js';
export function initReader({
  recordSkillActivity,
  level,
  showDialog
}) {
  let readingIndex = 0;
  function renderReading() {
    stopListening("replaced");
    stopReadingAudio();
    const voiceIndicator = document.getElementById('readingAudioVoice');
    voiceIndicator.textContent = '';
    voiceIndicator.hidden = true;
    hideReadingGloss();
    const item = readingItem(),
      root = document.getElementById('readingText');
    document.getElementById('readingLevel').textContent = level();
    root.lang = "de-DE";
    root.dir = "ltr";
    root.replaceChildren();
    (item.answer.match(/\S+\s*/g) || []).forEach((part, i) => {
      const sp = document.createElement('span');
      sp.className = 'karaoke-word';
      sp.dataset.word = part.trim();
      sp.textContent = part;
      sp.addEventListener('click', () => speakGerman(part.replace(/[^A-Za-zÄÖÜäöüß'-]/g, '')));
      root.append(sp);
    });
    label(document.getElementById('readingStatus'), 'Tap any word to hear it, or start reading aloud.');
    document.getElementById('readingFeedback').classList.add('hidden');
    document.getElementById('readingWords').replaceChildren();
    enhanceReadingWords();
    ensureReadingState(true);
    clearReadingEncouragement();
    readingButtonV8(false);
    paintReading();
  }
  function readingItem() {
    const items = READ_ALOUD_TEXTS[level()] || READ_ALOUD_TEXTS.A1;
    return {
      answer: items[readingIndex % items.length]
    };
  }
  let playbackActive = false;
  let playbackGeneration = 0;
  function playbackButton(active) {
    playbackActive = active;
    const button = document.getElementById('listenReading');
    const key = active ? '■ Stop' : '🔊 Hear it';
    label(button, key);
    button.setAttribute('aria-label', uiTranslate(key));
    button.classList.toggle('recording', active);
  }
  function restoreReadingStatus() {
    if (/^(Playing German audio|Preparing German audio|Downloading German voice)/.test(document.getElementById('readingStatus').dataset.i18n || '')) {
      readingStatusV8(readingVoiceState?.completed ? 'Passage complete. Great reading!' : 'Tap any word to hear it, or start reading aloud.');
    }
  }
  function stopReadingAudio() {
    playbackGeneration++;
    stopAudio();
    playbackButton(false);
    restoreReadingStatus();
  }
  async function speakGerman(text) {
    if (!text.trim()) return;
    const generation = ++playbackGeneration;
    playbackButton(true);
    const indicator = document.getElementById('readingAudioVoice');
    const voicesUsed = new Set();
    indicator.textContent = '';
    indicator.hidden = true;
    try {
      await playGerman(text, key => {
        if (generation === playbackGeneration) readingStatusV8(key);
      }, key => {
        if (generation !== playbackGeneration) return;
        readingStatusV8(key);
        showDialog(key);
      }, {clip:dictationAudio?.[dictationAudioId(text)],preferNatural:true,onVoice: voice => {
        if (generation !== playbackGeneration) return;
        voicesUsed.add(voice);
        indicator.textContent = 'Audio voice: ' + [...voicesUsed].join(' / ');
        indicator.hidden = false;
      }});
    } catch {
      if (generation === playbackGeneration) {
        readingStatusV8('German audio could not be loaded.');
        showDialog('German audio could not be loaded.');
      }
    } finally {
      if (generation === playbackGeneration) {
        playbackButton(false);
        restoreReadingStatus();
      }
    }
  }
  const READING_GLOSS_CACHE_KEY = 'gvt-reading-gloss-cache-v1';
  let readingGlossCache = {};
  try {
    readingGlossCache = JSON.parse(localStorage.getItem(READING_GLOSS_CACHE_KEY)) || {};
  } catch {
    readingGlossCache = {};
  }
  let readingGlossHoverTimer = null;
  let readingGlossRequest = 0;
  function readingGlossWord(raw) {
    return String(raw || '').replace(/^[^A-Za-zÄÖÜäöüß'-]+|[^A-Za-zÄÖÜäöüß'-]+$/g, '').trim();
  }
  function readingGlossCacheKey(word, locale = language.locale) {
    return `${locale}|${word.toLocaleLowerCase('de-DE')}`;
  }
  async function fetchReadingGloss(word, locale = language.locale) {
    const clean = readingGlossWord(word);
    if (!clean) return '';
    const key = readingGlossCacheKey(clean, locale);
    if (readingGlossCache[key]) return readingGlossCache[key];
    const target = locale || 'en';
    let value = '';
    try {
      const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=de&tl=' + encodeURIComponent(target) + '&dt=t&q=' + encodeURIComponent(clean);
      const r = await fetch(u);
      if (r.ok) {
        const d = await r.json();
        value = (d[0] || []).map(x => x?.[0] || '').join('').trim();
      }
    } catch {}
    if (!value) {
      try {
        const p = new URLSearchParams({
          q: clean,
          langpair: `de|${target}`
        });
        const r = await fetch('https://api.mymemory.translated.net/get?' + p.toString());
        const d = await r.json();
        if (r.ok && Number(d?.responseStatus) === 200) value = String(d?.responseData?.translatedText || '').trim();
      } catch {}
    }
    if (!value) value = clean;
    readingGlossCache[key] = value;
    try {
      localStorage.setItem(READING_GLOSS_CACHE_KEY, JSON.stringify(readingGlossCache));
    } catch {}
    return value;
  }
  function readingGlossTooltip() {
    let tip = document.getElementById('readingWordMeaningTooltip');
    if (tip) return tip;
    tip = document.createElement('div');
    tip.id = 'readingWordMeaningTooltip';
    tip.className = 'reading-word-meaning-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.append(tip);
    return tip;
  }
  function positionReadingGloss(span, tip) {
    const r = span.getBoundingClientRect();
    tip.hidden = false;
    const pad = 10;
    const tw = tip.offsetWidth || 180;
    const th = tip.offsetHeight || 50;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - tw - pad));
    let top = r.top - th - 9;
    if (top < pad) top = r.bottom + 9;
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }
  function hideReadingGloss() {
    clearTimeout(readingGlossHoverTimer);
    readingGlossRequest++;
    const tip = document.getElementById('readingWordMeaningTooltip');
    if (tip) tip.hidden = true;
  }
  async function showReadingGloss(span) {
    const word = readingGlossWord(span?.dataset?.word || span?.textContent || '');
    if (!word) return;
    const tip = readingGlossTooltip();
    const request = ++readingGlossRequest;
    tip.dir = language.locale === 'ar' ? 'rtl' : 'ltr';
    tip.lang = language.locale || 'en';
    tip.replaceChildren();
    const w = document.createElement('strong');
    w.textContent = word;
    w.lang = 'de-DE';
    const meaning = document.createElement('span');
    meaning.textContent = '…';
    tip.append(w, meaning);
    positionReadingGloss(span, tip);
    const translated = await fetchReadingGloss(word, language.locale);
    if (request !== readingGlossRequest || tip.hidden) return;
    meaning.textContent = translated;
    positionReadingGloss(span, tip);
  }
  function enhanceReadingWords() {
    const root = document.getElementById('readingText');
    if (!root) return;
    root.lang = 'de-DE';
    root.setAttribute('data-reading-language', 'de-DE');
    document.querySelector('.reading-paper')?.setAttribute('lang', 'de-DE');
    root.querySelectorAll('.karaoke-word').forEach(sp => {
      sp.lang = 'de-DE';
      sp.setAttribute('tabindex', '0');
      sp.setAttribute('aria-describedby', 'readingWordMeaningTooltip');
      if (sp.dataset.meaningBound) return;
      sp.dataset.meaningBound = '1';
      sp.addEventListener('pointerenter', () => {
        clearTimeout(readingGlossHoverTimer);
        readingGlossHoverTimer = setTimeout(() => showReadingGloss(sp), 120);
      });
      sp.addEventListener('pointerleave', hideReadingGloss);
      sp.addEventListener('focus', () => showReadingGloss(sp));
      sp.addEventListener('blur', hideReadingGloss);
    });
  }
  let readingVoiceState = null;
  let readingActive = false;
  let readingGeneration = 0;
  let encouragementKey = null;
  function showReadingEncouragement(key) {
    encouragementKey = key;
    const element = document.getElementById('readingEncouragement');
    element.lang = language.locale;
    element.dir = language.locale === 'ar' ? 'rtl' : 'ltr';
    element.replaceChildren(document.createTextNode(appPhrase(key)));
    const signature = document.createElement('span');
    signature.className = 'signature';
    signature.textContent = appPhrase('signature');
    element.append(signature);
    element.classList.remove('hidden');
  }
  function clearReadingEncouragement() {
    encouragementKey = null;
    const element = document.getElementById('readingEncouragement');
    element.replaceChildren();
    element.classList.add('hidden');
  }
  function readingStatusV8(key, vars = {}) {
    label(document.getElementById('readingStatus'), key, vars);
  }
  function readingButtonV8(active) {
    const b = document.getElementById('startReading');
    if (!b) return;
    const completed = !active && !!readingVoiceState?.completed;
    const key = active ? '■ Stop' : completed ? 'Next' : '🎙 Speak';
    label(b, key);
    b.setAttribute('aria-label', uiTranslate(key));
    b.classList.toggle('recording', !!active);
    b.classList.toggle('voice-answer', !completed);
    b.classList.toggle('reading-next', completed);
    document.getElementById('nextReading').hidden = false;
  }
  function readingNormalize(w) {
    return String(w || '').toLocaleLowerCase('de-DE').replace(/[’'\-]/g, '').replace(/[^a-zäöüß]/g, '');
  }
  function readingWordsV8(text) {
    return (String(text || '').match(/[A-Za-zÄÖÜäöüß'’-]+/g) || []).map(raw => ({
      raw,
      norm: readingNormalize(raw)
    })).filter(x => x.norm && !['äh', 'ähm', 'hm', 'hmm'].includes(x.norm));
  }
  function readingTargets() {
    const spans = [...document.querySelectorAll('#readingText .karaoke-word')],
      words = [];
    spans.forEach((span, spanIndex) => {
      const raw = String(span.dataset.word || span.textContent || '').replace(/[^A-Za-zÄÖÜäöüß'’\-]/g, '');
      const norm = readingNormalize(raw);
      if (norm) words.push({
        raw,
        norm,
        spanIndex
      });
    });
    return {
      spans,
      words
    };
  }
  function readingKey() {
    return `${level()}|${readingIndex}|${readingItem().answer}`;
  }
  function ensureReadingState(force = false) {
    const {
        spans,
        words
      } = readingTargets(),
      key = readingKey();
    if (force || !readingVoiceState || readingVoiceState.key !== key || readingVoiceState.statuses.length !== words.length) {
      readingVoiceState = {
        key,
        cursor: 0,
        statuses: Array(words.length).fill(null),
        heard: [],
        completed: false,
        lastWrongHeard: ''
      };
    }
    return {
      state: readingVoiceState,
      spans,
      words
    };
  }
  function paintReading() {
    const {
      state,
      spans,
      words
    } = ensureReadingState();
    spans.forEach(sp => sp.classList.remove('heard', 'missed', 'current'));
    words.forEach((w, i) => {
      const sp = spans[w.spanIndex];
      if (!sp) return;
      if (state.statuses[i] === 'green') sp.classList.add('heard');else if (state.statuses[i] === 'red') sp.classList.add('missed');
    });
    if (state.cursor < words.length) spans[words[state.cursor].spanIndex]?.classList.add('current');
    const transcript = document.getElementById('readingTranscript');
    if (transcript) {
      const heard = state.heard.join(' ').trim();
      transcript.dataset.heardTranscript = heard;
      transcript.textContent = heard ? uiTranslate('I heard:') + ' ' + heard : '';
    }
    return {
      state,
      spans,
      words
    };
  }
  function resetReading(showStatus = true) {
    stopReading('reset', false);
    ensureReadingState(true);
    clearReadingEncouragement();
    readingButtonV8(false);
    document.getElementById('readingFeedback')?.classList.add('hidden');
    document.getElementById('readingWords')?.replaceChildren();
    paintReading();
    if (showStatus) readingStatusV8('Reading reset. Press Speak to start again.');
  }
  function stopReading(reason, showStatus = true) {
    if (readingActive) stopListening(reason);
    if (!showStatus) return;
    const {
        state,
        words
      } = paintReading(),
      word = words[state.cursor]?.raw || '';
    if (reason === 'manual') readingStatusV8('Paused at “{word}”. Press Speak to continue from here.', {
      word
    });
    if (reason === 'wrong') readingStatusV8('Wrong pronunciation at “{word}”. Press Speak to try this word again.', {
      word
    });
    if (reason === 'wrong') showReadingEncouragement('keepGoing');
    if (reason === 'complete') {
      readingButtonV8(false);
      readingStatusV8('Passage complete. Great reading!');
      showReadingEncouragement('great');
    }
  }
  function scoreReadingAlternative(heardWords, targetWords, cursor) {
    let matched = 0;
    while (matched < heardWords.length && cursor + matched < targetWords.length && heardWords[matched].norm === targetWords[cursor + matched].norm) matched++;
    const complete = cursor + matched >= targetWords.length;
    const mismatch = !complete && matched < heardWords.length;
    return {
      matched,
      complete,
      mismatch
    };
  }
  function processReadingFinal(result, generation) {
    if (!readingActive || generation !== readingGeneration) return;
    const {
      state,
      words
    } = ensureReadingState();
    if (state.completed || state.cursor >= words.length) return;
    const alternatives = [];
    for (let i = 0; i < result.length; i++) {
      const transcript = result[i]?.transcript || '';
      const ws = readingWordsV8(transcript);
      if (ws.length) alternatives.push({
        transcript,
        confidence: Number(result[i]?.confidence) || 0,
        ws
      });
    }
    if (!alternatives.length) return;
    let best = null;
    for (const alt of alternatives) {
      const score = scoreReadingAlternative(alt.ws, words, state.cursor);
      const rank = [score.mismatch ? 0 : 1, score.matched, alt.confidence];
      if (!best || rank[0] > best.rank[0] || rank[0] === best.rank[0] && rank[1] > best.rank[1] || rank[0] === best.rank[0] && rank[1] === best.rank[1] && rank[2] > best.rank[2]) best = {
        ...alt,
        score,
        rank
      };
    }
    if (!best) return;
    for (let i = 0; i < best.score.matched; i++) {
      state.statuses[state.cursor] = 'green';
      state.heard.push(best.ws[i].raw);
      state.cursor++;
    }
    const finished = state.cursor >= words.length || best.score.complete;
    recordSkillActivity(finished ? level() + '|' + readingItem().answer : undefined);
    if (finished) {
      state.completed = true;
      state.cursor = words.length;
      paintReading();
      stopReading('complete');
      return;
    }
    if (best.score.mismatch) {
      state.statuses[state.cursor] = 'red';
      state.lastWrongHeard = best.ws[best.score.matched]?.raw || best.transcript || '';
      state.heard.push(state.lastWrongHeard);
      paintReading();
      stopReading('wrong');
      return;
    }
    paintReading();
  }
  function nextReading() {
    stopReading('manual', false);
    stopReadingAudio();
    readingIndex++;
    renderReading();
  }
  const nextReadingBtn = document.getElementById('nextReading');
  nextReadingBtn.onclick = nextReading;
  const readingButton = document.getElementById('startReading');
  readingButton.onclick = () => {
    if (readingActive) {
      stopReading('manual');
      return;
    }
    const {
      state
    } = ensureReadingState();
    if (state.completed) {
      nextReading();
      return;
    }
    stopReadingAudio();
    clearReadingEncouragement();
    if (state.statuses[state.cursor] === 'red') state.statuses[state.cursor] = null;
    paintReading();
    readingActive = true;
    readingButtonV8(true);
    readingStatusV8('Listening in German…');
    const generation = ++readingGeneration;
    listen({
      keepAlive: true,
      onFinal: r => processReadingFinal(r, generation),
      onError: readingStatusV8,
      onStop() {
        readingActive = false;
        readingButtonV8(false);
      }
    });
  };
  document.getElementById('listenReading').onclick = () => {
    if (playbackActive) stopReadingAudio();
    else speakGerman(readingItem().answer);
  };
  document.getElementById('redoReading').onclick = () => {
    stopReadingAudio();
    resetReading(true);
  };
  return {
    renderReading,
    resetLevel() {
      readingIndex = 0;
    },
    refresh() {
      readingButtonV8(readingActive);
      playbackButton(playbackActive);
      if (encouragementKey) showReadingEncouragement(encouragementKey);
      hideReadingGloss();
    }
  };
}
