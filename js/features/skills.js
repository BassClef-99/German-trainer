import { storage } from '../core/state.js';
import { gradeTranslation, teacherDiffMatches, attachTeacherExplanations, classifyTeacherMistake, teacherExplanation, mistakeExplanationText, articleExplanationFromContext } from '../core/translation.js';
import { initDictation } from './dictation.js';
import { initReader } from './reader.js';
import { translations as TRANSLATION_PRACTICE } from '../data.js';
import { language, uiTranslate, label, appPhrase } from '../core/i18n.js';
import { warmPackedAudio } from '../core/packed-audio.js';
import { listen, stopListening, stopAudio } from '../core/speech.js';
export function initSkills({
  showDialog,
  chooseVerbLevel,
  recordSkillActivity
}) {
  let learningMode = 'verbs',
    skillLevel = 'A1',
    activeTranslationItem = null;
  const reader = initReader({
    showDialog,
    recordSkillActivity,
    level: () => skillLevel
  });
  const dictation = initDictation({recordSkillActivity, level: () => modeLevels.diktat});
  const {
    renderReading
  } = reader;
  const modeLevels = {
    verbs: 'A1',
    translate: 'A1',
    speak: 'A1',
    diktat: 'A1'
  };
  const savedLevels = storage.get('gvt-skill-levels', {});
  for (const mode of Object.keys(modeLevels)) {
    if (Object.hasOwn(TRANSLATION_PRACTICE, savedLevels?.[mode])) modeLevels[mode] = savedLevels[mode];
  }
  if (modeLevels.verbs !== 'A1') chooseVerbLevel(modeLevels.verbs);
  const TRANSLATION_MASTERED_KEY = 'gvt-translation-mastered-v1';
  let translationMastered = {};
  try {
    translationMastered = JSON.parse(localStorage.getItem(TRANSLATION_MASTERED_KEY)) || {};
  } catch {
    translationMastered = {};
  }
  function translationItemKey(item, level = skillLevel) {
    return level + '|' + String(item?.source || '').trim();
  }
  function masteredTranslationSet(level = skillLevel) {
    return new Set(Array.isArray(translationMastered[level]) ? translationMastered[level] : []);
  }
  function availableTranslationItems(level = skillLevel) {
    const done = masteredTranslationSet(level);
    return (TRANSLATION_PRACTICE[level] || []).filter(item => !done.has(translationItemKey(item, level)));
  }
  function markTranslationMastered(item, level = skillLevel) {
    if (!item) return;
    const key = translationItemKey(item, level),
      done = masteredTranslationSet(level);
    done.add(key);
    translationMastered[level] = [...done];
    try {
      localStorage.setItem(TRANSLATION_MASTERED_KEY, JSON.stringify(translationMastered));
    } catch {}
  }
  const LOCALE_TO_TRANSLATE = {
    en: 'en',
    ar: 'ar',
    kab: 'kab',
    fr: 'fr',
    de: 'de',
    es: 'es',
    it: 'it',
    pt: 'pt',
    tr: 'tr',
    nl: 'nl',
    ru: 'ru'
  };
  const TRANSLATION_COMPLETE_COPY = {
    en: {
      label: 'Level complete',
      message: 'You completed every translation at this level. Choose another level to continue.'
    },
    ar: {
      label: 'اكتمل المستوى',
      message: 'أكملت جميع تمارين الترجمة في هذا المستوى. اختر مستوى آخر للمتابعة.'
    },
    kab: {
      label: 'Aswir yemmed',
      message: 'Tfukkeḍ akk iɛraḍen n tsuqilt n uswir-a. Fren aswir-nniḍen akken ad tkemmleḍ.'
    },
    fr: {
      label: 'Niveau terminé',
      message: 'Vous avez terminé toutes les traductions de ce niveau. Choisissez un autre niveau pour continuer.'
    },
    de: {
      label: 'Stufe abgeschlossen',
      message: 'Du hast alle Übersetzungen dieser Stufe abgeschlossen. Wähle eine andere Stufe, um weiterzumachen.'
    },
    es: {
      label: 'Nivel completado',
      message: 'Has completado todas las traducciones de este nivel. Elige otro nivel para continuar.'
    },
    it: {
      label: 'Livello completato',
      message: 'Hai completato tutte le traduzioni di questo livello. Scegli un altro livello per continuare.'
    },
    pt: {
      label: 'Nível concluído',
      message: 'Você concluiu todas as traduções deste nível. Escolha outro nível para continuar.'
    },
    tr: {
      label: 'Seviye tamamlandı',
      message: 'Bu seviyedeki tüm çevirileri tamamladın. Devam etmek için başka bir seviye seç.'
    },
    nl: {
      label: 'Niveau voltooid',
      message: 'Je hebt alle vertalingen van dit niveau voltooid. Kies een ander niveau om verder te gaan.'
    },
    ru: {
      label: 'Уровень завершён',
      message: 'Вы выполнили все переводы этого уровня. Выберите другой уровень, чтобы продолжить.'
    }
  };
  async function localizedPrompt(text) {
    if (language.locale === 'en') return text;
    if (language.locale === 'de') return text; // German UI users can still translate the source meaning; source remains available in English to avoid giving away the answer.
    try {
      const tl = LOCALE_TO_TRANSLATE[language.locale] || 'en';
      const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + encodeURIComponent(tl) + '&dt=t&q=' + encodeURIComponent(text);
      const r = await fetch(u);
      if (!r.ok) throw 0;
      const d = await r.json();
      return (d[0] || []).map(x => x[0] || '').join('') || text;
    } catch {
      return text;
    }
  }
  const skillUiTranslationCache = new Map();
  async function localizedSkillUiText(text) {
    if (!text || language.locale === 'en') return text || '';
    const fixed = uiTranslate(text);
    if (fixed !== text) return fixed;
    const key = language.locale + '|' + text;
    if (skillUiTranslationCache.has(key)) return skillUiTranslationCache.get(key);
    try {
      const tl = LOCALE_TO_TRANSLATE[language.locale] || 'en';
      const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + encodeURIComponent(tl) + '&dt=t&q=' + encodeURIComponent(text);
      const r = await fetch(u);
      if (!r.ok) throw 0;
      const d = await r.json();
      const out = (d[0] || []).map(x => x[0] || '').join('') || text;
      skillUiTranslationCache.set(key, out);
      return out;
    } catch {
      return text;
    }
  }
  function currentSkillItem() {
    if (activeTranslationItem) return activeTranslationItem;
    const items = availableTranslationItems(skillLevel);
    if (!items.length) return null;
    activeTranslationItem = items[0];
    return activeTranslationItem;
  }
  let translationRenderToken = 0;
  function renderTranslation() {
    const token = ++translationRenderToken,
      locale = language.locale;
    const item = currentSkillItem(),
      sourceEl = document.getElementById('translationSource'),
      ta = document.getElementById('translationAnswer'),
      checkBtn = document.getElementById('checkTranslation'),
      nextBtn = document.getElementById('nextTranslation'),
      voiceBtn = document.getElementById('voiceAnswer');
    document.getElementById('translationLevel').textContent = skillLevel;
    document.getElementById('translationFeedback').classList.add('hidden');
    document.querySelector('.translation-copybook')?.classList.remove('reviewed');
    document.getElementById('translationInlineReview')?.classList.add('hidden');
    ta.classList.remove('teacher-reviewed');
    label(document.getElementById('voiceStatus'),'');
    if (!item) {
      const doneCopy = TRANSLATION_COMPLETE_COPY[language.locale] || TRANSLATION_COMPLETE_COPY.en;
      document.getElementById('translationType').textContent = doneCopy.label;
      sourceEl.textContent = doneCopy.message;
      ta.value = '';
      ta.placeholder = '✓';
      ta.disabled = true;
      checkBtn.disabled = true;
      nextBtn.disabled = true;
      voiceBtn.disabled = true;
      document.getElementById('translationExpected').textContent = '';
      document.getElementById('translationTip').textContent = '';
      return;
    }
    ta.disabled = false;
    checkBtn.disabled = false;
    nextBtn.disabled = false;
    voiceBtn.disabled = false;
    ta.placeholder = typeof uiTranslate === 'function' ? uiTranslate('Write your German translation…') : 'Write your German translation…';
    document.getElementById('translationType').textContent = uiTranslate(item.type);
    // Paint the exercise immediately; remote localization happens only after it is usable.
    sourceEl.textContent = item.source;
    ta.value = '';
    document.getElementById('translationExpected').textContent = item.answer;
    const tipEl = document.getElementById('translationTip');
    tipEl.textContent = typeof uiTranslate === 'function' ? uiTranslate(item.tip) : item.tip;
    Promise.all([localizedPrompt(item.source), localizedSkillUiText(item.tip)]).then(([prompt, tip]) => {
      if (token !== translationRenderToken || item !== activeTranslationItem || locale !== language.locale) return;
      sourceEl.textContent = prompt || item.source;
      tipEl.textContent = tip || item.tip;
    }).catch(() => {});
  }
  function syncModeLevelPicker(mode) {
    const chosen = modeLevels[mode] || 'A1';
    for (const button of document.querySelectorAll('#practiceLevelPicker .mode-level')) {
      const selected = button.dataset.level === chosen;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
  }
  const markers = [...document.querySelectorAll('.page-markers [role="tab"]')];
  const openedPages = new Set();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let finishTransition;
  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) finishTransition?.();
  });
  function fadeExercises(previous, next) {
    previous.inert = true;
    previous.classList.add('fading-out');
    const timing = { duration: 180, easing: 'ease-out', fill: 'both' };
    const outgoing = previous.animate([{ opacity: 1 }, { opacity: 0 }], timing);
    const incoming = next.animate([
      { opacity: 0, transform: 'translateY(4px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], timing);
    function finish() {
      clearTimeout(deadline);
      incoming.onfinish = null;
      previous.classList.remove('fading-out');
      previous.inert = false;
      outgoing.cancel();
      incoming.cancel();
      finishTransition = null;
    }
    const deadline = setTimeout(finish, 230);
    incoming.onfinish = finish;
    finishTransition = finish;
  }
  function setLearningMode(mode) {
    if (mode === 'speak' || mode === 'diktat') warmPackedAudio();
    if (mode === learningMode && openedPages.has(mode)) return;
    finishTransition?.();
    const previous = document.querySelector('.exercise-pages [role="tabpanel"]:not(.hidden)');
    const animate = openedPages.size && !reducedMotion.matches && previous?.animate;
    stopListening('replaced');
    if (learningMode === 'diktat') dictation.stop();
    stopAudio();
    learningMode = mode;
    for (const marker of markers) {
      const selected = marker.dataset.mode === mode;
      marker.setAttribute('aria-selected', String(selected));
      marker.tabIndex = selected ? 0 : -1;
      marker.classList.toggle('active', selected);
      document.getElementById(marker.getAttribute('aria-controls')).classList.toggle('hidden', !selected);
    }
    const marker = document.getElementById('marker-' + mode);
    if (mode !== 'verbs') skillLevel = modeLevels[mode];
    syncModeLevelPicker(mode);
    if (!openedPages.has(mode)) {
      if (mode === 'translate') renderTranslation();
      if (mode === 'speak') renderReading();
      openedPages.add(mode);
    }
    if (mode === 'diktat') dictation.render();
    if (animate) fadeExercises(previous, document.getElementById(marker.getAttribute('aria-controls')));
  }
  for (const button of document.querySelectorAll('[data-open-skill]')) {
    button.addEventListener('click', () => {
      setLearningMode(button.dataset.openSkill);
      const marker = document.getElementById('marker-' + button.dataset.openSkill);
      marker.focus({preventScroll: true});
      document.querySelector('.practice-notebook').scrollIntoView({block: 'start'});
    });
  }
  markers.forEach((marker, index) => {
    marker.addEventListener('click', () => setLearningMode(marker.dataset.mode));
    marker.addEventListener('keydown', event => {
      const direction = document.documentElement.dir === 'rtl' ? -1 : 1;
      const last = markers.length - 1;
      const destination = {
        ArrowRight: (index + direction + markers.length) % markers.length,
        ArrowLeft: (index - direction + markers.length) % markers.length,
        Home: 0, End: last
      }[event.key];
      if (destination === undefined) return;
      event.preventDefault();
      markers[destination].focus();
      setLearningMode(markers[destination].dataset.mode);
    });
  });
  document.querySelectorAll('.mode-level').forEach(b => b.addEventListener('click', () => {
    const mode = learningMode,
      chosen = b.dataset.level;
    if (modeLevels[mode] === chosen) return;
    modeLevels[mode] = chosen;
    storage.set('gvt-skill-levels', modeLevels);
    syncModeLevelPicker(mode);
    if (mode === 'verbs') {
      chooseVerbLevel(chosen);
      return;
    }
    skillLevel = chosen;
    if (mode === 'speak') reader.resetLevel();
    if (mode === 'translate') activeTranslationItem = null;
    stopListening("replaced");
    if (mode === 'translate') renderTranslation();else if (mode === 'speak') renderReading();else if (mode === 'diktat') dictation.render();
  }));
  syncModeLevelPicker(learningMode);


  // Translation meaning is checked BEFORE spelling. This keeps a real German word from
  // being accepted when it expresses the wrong idea for the source prompt.
  const EN_STOP = new Set('a an the to of on at in into from for with by and or but so because that this these those is are was were be been being have has had do does did can could will would should may might must as than then very some any enough more most much many few several there it its'.split(' '));

  // LanguageTool is useful for grammar, but its first spelling suggestion is NOT allowed
  // to change the intended vocabulary of the translation.  Example: for the prompt
  // “I drink coffee every day”, a typo such as "tinke" must resolve to "trinke",
  // never to an unrelated dictionary word such as "Dinge".

  function showInlineTranslationReview() {
    const sheet = document.querySelector('.translation-copybook'),
      review = document.getElementById('translationInlineReview');
    sheet?.classList.add('reviewed');
    review?.classList.remove('hidden');
  }
  function editTranslationAgain() {
    const sheet = document.querySelector('.translation-copybook'),
      review = document.getElementById('translationInlineReview'),
      ta = document.getElementById('translationAnswer');
    sheet?.classList.remove('reviewed');
    review?.classList.add('hidden');
    requestAnimationFrame(() => ta?.focus());
  }
  document.getElementById('translationInlineReview')?.addEventListener('click', editTranslationAgain);
  document.getElementById('translationInlineReview')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      editTranslationAgain();
    }
  });
  document.querySelectorAll('#translationPractice .translation-umlauts [data-char]').forEach(b => b.addEventListener('click', () => {
    const ta = document.getElementById('translationAnswer');
    if (document.querySelector('.translation-copybook')?.classList.contains('reviewed')) editTranslationAgain();
    const ch = b.dataset.char || '',
      a = ta.selectionStart ?? ta.value.length,
      z = ta.selectionEnd ?? a;
    ta.setRangeText(ch, a, z, 'end');
    ta.focus();
  }));
  /* Translation checker v4: meaning first, then German grammar, then naturalness.
     External spelling suggestions are never trusted on their own. */

  document.getElementById('checkTranslation')?.addEventListener('click', async () => {
    const ta = document.getElementById('translationAnswer'),
      ans = ta.value.trim(),
      f = document.getElementById('translationFeedback'),
      list = document.getElementById('translationMistakes'),
      natural = document.getElementById('naturalGermanBlock'),
      enc = document.getElementById('translationEncouragement');
    if (!ans) {
      setSkillUiText(document.getElementById('voiceStatus'), 'Write or speak an answer first.');
      return;
    }
    const item = currentSkillItem(),
      token = translationRenderToken,
      gradingLevel = skillLevel;
    if (!item || document.getElementById('checkTranslation').disabled) return;
    stopListening('replaced');
    const button = document.getElementById('checkTranslation');
    button.disabled = true;
    const stale = () => token !== translationRenderToken || item !== activeTranslationItem || ta.value.trim() !== ans;
    f.classList.remove('hidden');
    list.replaceChildren();
    natural.classList.add('hidden');
    enc.textContent = 'Checking your German…';
    try {
      const grade = await gradeTranslation(ans, item);
      if (stale()) return;
      const rawMatches = teacherDiffMatches(ans, grade.corrected),
        matches = attachTeacherExplanations(ans, rawMatches, [...(grade.diagnosticMatches || []), ...(grade.grammar0 || [])]);
      renderTeacherCorrections(ans, matches);
      showInlineTranslationReview();
      requestAnimationFrame(() => learningMode === 'translate' && document.querySelector('.translation-writing-wrap')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      }));
      const wrong = matches.length > 0 || !grade.sem0.ok;
      if (!wrong) markTranslationMastered(item, gradingLevel);
      recordSkillActivity(undefined, wrong ? undefined : translationItemKey(item, gradingLevel));
      if (wrong || grade.reasons.natural) {
        natural.classList.remove('hidden');
        document.getElementById('translationExpected').textContent = item.answer;
      } else natural.classList.add('hidden');
      const key = wrong ? 'good' : 'great';
      enc.className = 'handwritten-motivation translation-motivation';
      enc.replaceChildren(document.createTextNode(appPhrase(key)));
      const sig = document.createElement('span');
      sig.className = 'signature';
      sig.textContent = appPhrase('signature');
      enc.append(sig);
    } catch (err) {
      if (stale()) return;
      console.warn('Translation check failed', err);
      f.classList.add('hidden');
      label(document.getElementById('voiceStatus'), 'The translation checker is unavailable. Your answer is saved in the editor.');
    } finally {
      if (token === translationRenderToken) button.disabled = false;
    }
  });
  function renderTeacherCorrections(text, matches) {
    const root = document.getElementById('translationCorrected');
    const notes = document.getElementById('translationMistakes');
    root.replaceChildren();
    if (notes) notes.replaceChildren();
    const sorted = [...(matches || [])].sort((a, b) => a.offset - b.offset || (a.length || 0) - (b.length || 0));
    let pos = 0;
    const appendInsert = m => {
      const wrap = document.createElement('span');
      wrap.className = 'teacher-insert';
      const caret = document.createElement('span');
      caret.className = 'teacher-caret';
      caret.textContent = '⌃';
      const fix = document.createElement('span');
      fix.className = 'teacher-insert-fix';
      fix.textContent = m.replacements?.[0]?.value || '';
      wrap.append(fix, caret);
      root.append(wrap);
    };
    for (const m of sorted) {
      const len = Math.max(0, Number(m.length) || 0),
        off = Math.max(0, Number(m.offset) || 0);
      if (len === 0) {
        if (off < pos) continue;
        if (off > pos) {
          root.append(document.createTextNode(text.slice(pos, off)));
          pos = off;
        }
        appendInsert(m);
        continue;
      }
      if (off < pos) continue;
      if (off > pos) root.append(document.createTextNode(text.slice(pos, off)));
      const original = text.slice(off, off + len) || ' ';
      const wrap = document.createElement('span');
      wrap.className = 'teacher-word wrong' + (/MEANING_DELETE|ZERO_ARTICLE/.test(String(m.rule?.id || '')) ? ' teacher-delete' : '');
      const originalSpan = document.createElement('span');
      originalSpan.className = 'teacher-original';
      originalSpan.textContent = original;
      wrap.append(originalSpan);
      const rep = m.replacements?.[0]?.value;
      const fix = document.createElement('span');
      fix.className = 'teacher-fix';
      fix.textContent = rep === '' ? '×' : rep || '';
      wrap.append(fix);
      root.append(wrap);
      pos = off + len;
    }
    if (pos < text.length) root.append(document.createTextNode(text.slice(pos)));
    if (!sorted.length) root.textContent = text;
    if (notes) {
      if (!sorted.length) {
        notes.classList.add('hidden');
      } else {
        notes.classList.remove('hidden');
        const ol = document.createElement('ol');
        ol.className = 'teacher-explanation-list';
        sorted.forEach(m => {
          const li = document.createElement('li');
          li.className = 'teacher-explanation-item';
          const change = document.createElement('strong');
          change.className = 'teacher-explanation-change';
          const off = Math.max(0, Number(m.offset) || 0),
            len = Math.max(0, Number(m.length) || 0);
          const before = len ? String(text || '').slice(off, off + len) : '';
          const after = String(m.replacements?.[0]?.value ?? '');
          if (len === 0) change.textContent = '+ ' + after;else if (after === '') change.textContent = before + ' → ×';else change.textContent = before + ' → ' + after;
          const e = document.createElement('span');
          e.className = 'teacher-explanation';
          e.dataset.explanationKey = m.explanationKey || classifyTeacherMistake(m, text);
          const detail = teacherExplanation(m, text, currentSkillItem());
          e.textContent = detail.text;
          e.dataset.explanationDetail = JSON.stringify(detail.context || {});
          li.append(change, e);
          ol.append(li);
        });
        notes.append(ol);
      }
    }
  }

  /* v7: contextual article teaching — explain WHY the case and article form are used. */

  function refreshTeacherExplanationLocale() {
    document.querySelectorAll('.teacher-explanation[data-explanation-key]').forEach(el => {
      let ctx = {};
      try {
        ctx = JSON.parse(el.dataset.explanationDetail || '{}');
      } catch {}
      el.textContent = ctx?.key === 'article' ? articleExplanationFromContext(ctx) : mistakeExplanationText(el.dataset.explanationKey);
    });
  }
  ;
  function setSkillUiText(element, source) {
    if (!element) return;
    label(element,source);
  }
  function refreshSkillUiLocale() {
    syncModeLevelPicker(learningMode);
    const ta = document.getElementById('translationAnswer');
    if (ta) ta.placeholder = uiTranslate('Write your German translation…');
    const item = activeTranslationItem;
    if (item) {
      const type = document.getElementById('translationType');
      if (type) type.textContent = uiTranslate(item.type);
      const locale = language.locale;
      localizedPrompt(item.source).then(v => {
        if (language.locale === locale && activeTranslationItem === item) {
          const el = document.getElementById('translationSource');
          if (el) el.textContent = v;
        }
      });
      localizedSkillUiText(item.tip).then(v => {
        if (language.locale === locale && activeTranslationItem === item) {
          const el = document.getElementById('translationTip');
          if (el) el.textContent = v;
        }
      });
    }
    const heard = document.getElementById('readingTranscript');
    if (heard?.dataset.heardTranscript) heard.textContent = uiTranslate('I heard:') + ' ' + heard.dataset.heardTranscript;
  }
  let translatingVoice = false;
  const mic = document.getElementById('voiceAnswer'),
    voiceStatus = document.getElementById('voiceStatus');
  mic.onclick = () => {
    if (translatingVoice) {
      stopListening('manual');
      return;
    }
    let prefix = document.getElementById('translationAnswer').value.trim();
    const ta = document.getElementById('translationAnswer');
    translatingVoice = true;
    label(mic, '■ Stop');
    mic.setAttribute('aria-pressed', 'true');
    label(voiceStatus, 'Listening… press Stop when you are finished.');
    listen({
      interim: true,
      onFinal(result) {
        prefix = [prefix, result[0].transcript.trim()].filter(Boolean).join(' ');
        ta.value = prefix;
      },
      onInterim(text) {
        ta.value = [prefix, text].filter(Boolean).join(' ');
      },
      onError: key => label(voiceStatus, key),
      onStop(reason) {
        translatingVoice = false;
        label(mic, '🎙 Speak answer');
        mic.setAttribute('aria-pressed', 'false');
        if (reason === 'manual') label(voiceStatus, 'Voice paused. Press Speak to continue.');
      }
    });
  };
  function nextTranslation() {
    stopListening('replaced');
    const bank = TRANSLATION_PRACTICE[skillLevel];
    const index = bank.indexOf(activeTranslationItem),
      remaining = availableTranslationItems();
    activeTranslationItem = bank.slice(index + 1).find(item => remaining.includes(item)) || remaining[0] || null;
    renderTranslation();
  }
  document.getElementById('nextTranslation').onclick = nextTranslation;
  setLearningMode('verbs');
  return {
    refresh() {
      refreshSkillUiLocale();
      refreshTeacherExplanationLocale();
      reader.refresh();
      dictation.refresh();
    }
  };
}
