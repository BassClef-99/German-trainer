import {teacherNotes} from '../data.js';
const {MISTAKE_EXPLANATIONS, ARTICLE_CONTEXTS, ARTICLE_GENDER_FALLBACK, ARTICLE_LABELS}=teacherNotes;
import { language } from './i18n.js';
function normalizeGerman(s) {
  return String(s || '').toLocaleLowerCase('de-DE').replace(/[.,!?;:"„“”'’]/g, '').replace(/\s+/g, ' ').trim();
}
function applyLanguageToolCorrections(text, matches) {
  let out = text;
  [...matches].sort((a, b) => b.offset - a.offset).forEach(m => {
    const rep = m.replacements?.[0]?.value;
    if (rep != null) out = out.slice(0, m.offset) + rep + out.slice(m.offset + m.length);
  });
  return out;
}
async function checkGermanWriting(text) {
  const body = new URLSearchParams({
    text,
    language: 'de-DE'
  });
  const r = await fetch('https://api.languagetool.org/v2/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body
  });
  if (!r.ok) throw new Error('grammar service');
  return (await r.json()).matches || [];
}

  
function mistakeExplanationText(key) {
  const row = MISTAKE_EXPLANATIONS[key] || MISTAKE_EXPLANATIONS.grammar;
  return row[language.locale] || row.en;
}
function classifyTeacherMistake(m, text = '') {
  const id = String(m?.explanationRule || m?.rule?.id || '').toUpperCase(),
    msg = String(m?.message || '').toLowerCase();
  if (/ZERO_ARTICLE|EXTRA_DETERMINER/.test(id) || /no article|remove this determiner/.test(msg)) return 'zero_article';
  if (/ARTICLE|ARTIKEL|DETERMIN|GENUS|GENDER/.test(id) || /article|determiner|gender and case/.test(msg)) return 'article';
  if (/ADJECT|ADJEKTIV/.test(id) || /adjective ending/.test(msg)) return 'adjective';
  if (/ORTHOGRAPH|CAPITAL|UPPERCASE/.test(id) || /capital letter|groß|uppercase/.test(msg)) return 'capitalization';
  if (/PROMPT_AWARE_SPELL|MORFOLOGIK|SPELL|TYPO|GERMAN_SPELLER/.test(id)) return 'spelling';
  if (/WORD_ORDER|WORTSTELL|SENTENCE_ORDER/.test(id) || /move this|word order/.test(msg)) return 'word_order';
  if (/PREPOSITION|REKTION|DATIV|AKKUSATIV|GENITIV|CASE/.test(id)) return 'preposition_case';
  if (/AGREEMENT|KONGRUENZ|SUBJECT_VERB|SUBJECT-VERB/.test(id)) return 'agreement';
  if (/VERB|AUX|MODAL|KONJUG|TENSE/.test(id)) return 'verb';
  if (/PUNCTUATION/.test(id)) return 'punctuation';
  if (/MEANING_DELETE/.test(id)) return /move/.test(msg) ? 'word_order' : 'extra_meaning';
  if (/MEANING_INSERT/.test(id)) return 'missing_meaning';
  if (/MEANING|SEMANTIC/.test(id)) return 'meaning';
  const off = Math.max(0, Number(m?.offset) || 0),
    len = Math.max(0, Number(m?.length) || 0),
    wrong = String(text || '').slice(off, off + len),
    right = String(m?.replacements?.[0]?.value || '');
  if (wrong && right && normalizeGerman(wrong) === normalizeGerman(right) && wrong !== right) return 'capitalization';
  const before = germanWordTokens(String(text || '').slice(0, off)).at(-1)?.clean || '';
  if (['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr'].includes(before)) return 'verb';
  return 'grammar';
}
function attachTeacherExplanations(text, matches, diagnostics = []) {
  return (matches || []).map(m => {
    let best = null,
      bestScore = -1;
    const a0 = Number(m.offset) || 0,
      a1 = a0 + Math.max(1, Number(m.length) || 0);
    for (const d of diagnostics || []) {
      const b0 = Number(d.offset) || 0,
        b1 = b0 + Math.max(1, Number(d.length) || 0);
      const overlap = Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
      const same = a0 === b0 ? 3 : 0;
      const repSame = normalizeGerman(m.replacements?.[0]?.value || '') === normalizeGerman(d.replacements?.[0]?.value || '') ? 2 : 0;
      const score = overlap + same + repSame;
      if (score > bestScore) {
        best = d;
        bestScore = score;
      }
    }
    const merged = best && bestScore > 0 ? {
      ...m,
      explanationRule: best.rule?.id || m.rule?.id,
      diagnosticMessage: best.message || ''
    } : m;
    const key = classifyTeacherMistake(merged, text);
    return {
      ...merged,
      explanationKey: key
    };
  });
}
async function translateGermanBack(text) {
  try {
    const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=de&tl=en&dt=t&q=' + encodeURIComponent(text);
    const r = await fetch(u);
    if (!r.ok) throw 0;
    const d = await r.json();
    return (d[0] || []).map(x => x[0] || '').join('') || '';
  } catch {
    return '';
  }
}
function editDistance(a, b) {
  a = normalizeGerman(a);
  b = normalizeGerman(b);
  const d = Array.from({
    length: a.length + 1
  }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) d[i][0] = i;
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const EN_SYNONYM_GROUPS = [['children', 'child', 'kids', 'kid'], ['drink', 'drinks', 'drinking', 'drank', 'consume', 'consumes', 'consuming'], ['daily', 'everyday', 'day'], ['buy', 'buys', 'bought', 'purchase', 'purchased'], ['shop', 'store'], ['close', 'closes', 'closed', 'shut'], ['walk', 'walked', 'walking', 'stroll'], ['home', 'house'], ['work', 'job'], ['help', 'helped', 'assist', 'assisted'], ['rain', 'raining', 'rained'], ['need', 'needed', 'require', 'required'], ['good', 'fine', 'nice'], ['hike', 'hiking'], ['sure', 'certain'], ['learn', 'learning', 'study', 'studying'], ['move', 'moved', 'relocate', 'relocated'], ['friend', 'friends'], ['decision', 'choice'], ['people', 'persons'], ['takepart', 'participate', 'participates', 'participation'], ['discuss', 'discussed', 'talk', 'talked'], ['problem', 'issue'], ['employee', 'employees', 'worker', 'workers'], ['organize', 'organise', 'arrange'], ['project', 'plan'], ['team', 'group'], ['strategy', 'approach'], ['meeting', 'discussion'], ['question', 'questions', 'issue', 'issues'], ['change', 'changes', 'changed', 'alter', 'altered'], ['consider', 'considered', 'view', 'viewed'], ['proposal', 'suggestion'], ['criticize', 'criticized', 'criticise', 'criticised'], ['consequence', 'consequences', 'effect', 'effects'], ['conclude', 'concluded', 'decide', 'decided'], ['solution', 'answer'], ['reform', 'change'], ['procedure', 'process'], ['uncertainty', 'uncertainties', 'doubt', 'doubts'], ['remark', 'remarks', 'comment', 'comments'], ['confusion', 'confused'], ['argument', 'reasoning'], ['assumption', 'assumptions', 'premise', 'premises'], ['disagreement', 'difference'], ['dispute', 'conflict'], ['warning', 'warnings', 'sign', 'signs'], ['consequence', 'consequences', 'result', 'results'], ['author', 'writer'], ['reader', 'readers'], ['question', 'questioning', 'challenge', 'challenging']];
const EN_CANON = new Map();
EN_SYNONYM_GROUPS.forEach(g => g.forEach(w => EN_CANON.set(w, g[0])));
function englishPrep(s) {
  return String(s || '').toLowerCase().replace(/every\s+day/g, ' daily ').replace(/take\s+part/g, ' takepart ').replace(/go\s+hiking/g, ' hike ').replace(/go(?:es|ing|ne)?\s+for\s+a\s+walk/g, ' walk ').replace(/would\s+like/g, ' want ').replace(/had\s+to/g, ' must ').replace(/going\s+to/g, ' will ').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function englishStem(w) {
  if (EN_CANON.has(w)) return EN_CANON.get(w);
  if (w.length > 5 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);else if (w.length > 4 && w.endsWith('es')) w = w.slice(0, -2);else if (w.length > 3 && w.endsWith('s')) w = w.slice(0, -1);
  if (w.endsWith('ly') && w.length > 5) w = w.slice(0, -2);
  return EN_CANON.get(w) || w;
}
function germanWordTokens(text) {
  const a = [];
  const re = /[A-Za-zÄÖÜäöüß]+(?:['’\-][A-Za-zÄÖÜäöüß]+)*/g;
  let m;
  while (m = re.exec(text)) a.push({
    raw: m[0],
    clean: normalizeGerman(m[0]),
    index: m.index,
    length: m[0].length
  });
  return a;
}
function tokenSubCost(a, b) {
  if (a === b) return 0;
  const d = editDistance(a, b),
    mx = Math.max(a.length, b.length);
  if (d === 1 && mx >= 3) return .24;
  if (d === 2 && mx >= 5) return .48;
  if (d === 3 && mx >= 7) return .72;
  return 9;
}
function bestLexicalMapping(U, T) {
  const pairs = [],
    usedT = new Set(),
    usedU = new Set();
  // Exact words first. This preserves genuinely correct parts even when they are moved.
  U.forEach((u, ui) => {
    let best = -1,
      bias = Infinity;
    T.forEach((t, ti) => {
      if (usedT.has(ti) || u.clean !== t.clean) return;
      const b = Math.abs(ui - ti);
      if (b < bias) {
        bias = b;
        best = ti;
      }
    });
    if (best >= 0) {
      pairs.push({
        ui,
        ti: best,
        cost: 0
      });
      usedU.add(ui);
      usedT.add(best);
    }
  });
  // Then map likely misspellings/wrong inflections, but never force an unrelated real word.
  U.forEach((u, ui) => {
    if (usedU.has(ui)) return;
    let best = -1,
      cost = 9;
    T.forEach((t, ti) => {
      if (usedT.has(ti)) return;
      const c = tokenSubCost(u.clean, t.clean);
      if (c < cost) {
        cost = c;
        best = ti;
      }
    });
    if (best >= 0 && cost < 9) {
      pairs.push({
        ui,
        ti: best,
        cost
      });
      usedU.add(ui);
      usedT.add(best);
    }
  });
  return {
    pairs,
    usedU,
    usedT
  };
}
function weightedIncreasingPairs(pairs) {
  const a = [...pairs].sort((x, y) => x.ui - y.ui),
    n = a.length;
  if (!n) return new Set();
  const dp = Array(n).fill(0),
    prev = Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const w = a[i].cost === 0 ? 2 : 1.35;
    dp[i] = w;
    for (let j = 0; j < i; j++) if (a[j].ti < a[i].ti && dp[j] + w > dp[i]) {
      dp[i] = dp[j] + w;
      prev[i] = j;
    }
  }
  let k = dp.indexOf(Math.max(...dp));
  const keep = new Set();
  while (k >= 0) {
    keep.add(a[k].ui);
    k = prev[k];
  }
  return keep;
}
function insertionOffsetForTarget(ti, U, keptPairs) {
  const after = keptPairs.filter(p => p.ti > ti).sort((a, b) => a.ti - b.ti)[0];
  if (after) return U[after.ui].index;
  const before = keptPairs.filter(p => p.ti < ti).sort((a, b) => b.ti - a.ti)[0];
  if (before) return U[before.ui].index + U[before.ui].length;
  return U[0]?.index || 0;
}
function preferredOrderCorrections(text, item) {
  // Prompt-specific natural-order rules are only applied when the wording is otherwise correct.
  const rules = item.preferredOrder || [];
  const out = [];
  for (const r of rules) {
    const a = text.toLocaleLowerCase('de-DE').indexOf(r.after.toLocaleLowerCase('de-DE')),
      b = text.toLocaleLowerCase('de-DE').indexOf(r.before.toLocaleLowerCase('de-DE'));
    if (a >= 0 && b >= 0 && a < b) {
      const start = a,
        end = b + r.before.length;
      out.push({
        offset: start,
        length: end - start,
        replacements: [{
          value: r.before + ' ' + r.after
        }],
        message: 'Use the more natural German word order here.',
        rule: {
          id: 'WORD_ORDER'
        }
      });
    }
  }
  return out;
}
function isSingleGermanWord(s) {
  return /^[A-Za-zÄÖÜäöüß]+(?:['’\-][A-Za-zÄÖÜäöüß]+)*$/.test(String(s || '').trim());
}
function closeToIntendedWord(a, b) {
  a = normalizeGerman(a);
  b = normalizeGerman(b);
  if (!a || !b) return false;
  const d = editDistance(a, b),
    mx = Math.max(a.length, b.length);
  return d === 0 || d === 1 || d === 2 && mx >= 5 || d === 3 && mx >= 9;
}
function mergeTeacherMatches(matches) {
  const sorted = [...matches].sort((a, b) => a.offset - b.offset || (b.length || 0) - (a.length || 0));
  const out = [];
  for (const m of sorted) {
    if ((m.length || 0) === 0) {
      if (!out.some(x => (x.length || 0) === 0 && x.offset === m.offset && x.replacements?.[0]?.value === m.replacements?.[0]?.value)) out.push(m);
      continue;
    }
    if (out.some(x => (x.length || 0) > 0 && m.offset < x.offset + x.length && m.offset + (m.length || 0) > x.offset)) continue;
    out.push(m);
  }
  return out.sort((a, b) => a.offset - b.offset || (a.length || 0) - (b.length || 0));
}
const SEMANTIC_STOP_ = new Set('a an the to of on at in into from for with by and or but so that this these those is are was were be been being have has had do does did as than then very'.split(' '));
const SEMANTIC_MARKERS_ = [[/\b(?:not|no|never|nothing|nobody|noone)\b/g, '@neg'], [/\bwhere\b/g, '@where'], [/\bwhen\b/g, '@when'], [/\bwhether\b/g, '@whether'], [/\bif\b/g, '@if'], [/\bbecause\b/g, '@because'], [/\balthough|though\b/g, '@although'], [/\bbefore\b/g, '@before'], [/\bafter\b/g, '@after'], [/\bwhile\b/g, '@while'], [/\byesterday\b/g, '@yesterday'], [/\btomorrow\b/g, '@tomorrow'], [/\bevery\s+day|daily\b/g, '@daily'], [/\bcan\b/g, '@can'], [/\bcould\b/g, '@could'], [/\bmust|had\s+to\b/g, '@must'], [/\bshould\b/g, '@should'], [/\bwould\b/g, '@would'], [/\bmay|might\b/g, '@might'], [/\bwould\s+like|want(?:s|ed)?\b/g, '@want'], [/\bprefer(?:red|s)?\b/g, '@prefer'], [/\bstill\b/g, '@still'], [/\bnevertheless|however\b/g, '@however'], [/\bthe\b/g, '@definite'], [/\b(?:a|an)\b/g, '@indefinite'], [/\benough\b/g, '@enough'], [/\bmore\b/g, '@more'], [/\bmost\b/g, '@most'], [/\bfew\b/g, '@few'], [/\bmany\b/g, '@many'], [/\bseveral\b/g, '@several'], [/\bi\b/g, '@i'], [/\bwe\b/g, '@we'], [/\bhe\b/g, '@he'], [/\bshe\b/g, '@she'], [/\bthey\b/g, '@they'], [/\byou\b/g, '@you']];
function semanticTokens(text) {
  const original = String(text || '').toLowerCase(),
    raw = englishPrep(text),
    out = [];
  for (const [re, tag] of SEMANTIC_MARKERS_) {
    if (re.test(raw)) {
      out.push(tag);
      re.lastIndex = 0;
    }
  }
  if (/\?$/.test(String(text || '').trim())) out.push('@question');
  if (/\bwill\b/.test(original)) out.push('@future');
  if (/\bwould\s+have\b/.test(original)) out.push('@conditional-past');
  if (/\b(?:had\s+(?:been|\w+(?:ed|en))|had\s+(?:gone|done|seen|made|found|left|known|come|become|taken|given|written|spoken|eaten|drunk|bought|thought|brought))\b/.test(original)) out.push('@past-perfect');
  const irregularPast = /\b(?:was|were|went|came|saw|knew|made|found|left|took|gave|wrote|spoke|ate|drank|bought|thought|brought|felt|became|began|ran|sat|stood|told|said|got|had|did)\b/;
  if (irregularPast.test(original) || /\b(?:i|you|he|she|it|we|they)\s+(?:\w+ly\s+)?[a-z]+ed\b/i.test(original)) out.push('@past');
  raw.split(' ').filter(Boolean).forEach(w => {
    if (SEMANTIC_STOP_.has(w)) return;
    const st = englishStem(w);
    if (st && st.length > 1 && !out.includes(st)) out.push(st);
  });
  return [...new Set(out)];
}
function semanticReport(back, source, expectedBack = '') {
  const src = semanticTokens(source),
    usr = semanticTokens(back),
    ref = new Set([...src, ...semanticTokens(expectedBack)]);
  if (!src.length || !usr.length) return {
    ok: false,
    coverage: 0,
    extras: usr,
    missing: src
  };
  const need = new Set(src),
    got = new Set(usr);
  const missing = [...need].filter(x => !got.has(x));
  // Grammar/meaning markers (negation, modality, definiteness, question type, time, etc.)
  // are authoritative from the source prompt. A back-translation of the reference answer
  // must never license extra meaning that the learner was not asked to express.
  const extras = [...got].filter(x => x.startsWith('@') ? !need.has(x) : !ref.has(x));
  const criticalMissing = missing.filter(x => x.startsWith('@'));
  const contentNeed = [...need].filter(x => !x.startsWith('@'));
  const contentMissing = missing.filter(x => !x.startsWith('@'));
  const coverage = contentNeed.length ? 1 - contentMissing.length / contentNeed.length : 1;
  const maxMissing = contentNeed.length <= 6 ? 0 : contentNeed.length <= 12 ? 1 : Math.max(1, Math.floor(contentNeed.length * .12));
  const maxExtras = contentNeed.length <= 6 ? 0 : contentNeed.length <= 12 ? 1 : Math.max(1, Math.floor(contentNeed.length * .12));
  return {
    ok: criticalMissing.length === 0 && contentMissing.length <= maxMissing && extras.length <= maxExtras,
    coverage,
    extras,
    missing,
    criticalMissing
  };
}
function normalizedSentenceTokens(s) {
  return germanWordTokens(s).map(x => x.clean);
}
function tokenSequenceDistance(a, b) {
  const A = normalizedSentenceTokens(a),
    B = normalizedSentenceTokens(b),
    d = Array.from({
      length: A.length + 1
    }, () => Array(B.length + 1).fill(0));
  for (let i = 0; i <= A.length; i++) d[i][0] = i;
  for (let j = 0; j <= B.length; j++) d[0][j] = j;
  for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++) {
    const sub = A[i - 1] === B[j - 1] ? 0 : closeToIntendedWord(A[i - 1], B[j - 1]) ? .45 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + sub);
  }
  return d[A.length][B.length];
}
function uniqueTargets(item, autoGerman) {
  const a = [item?.answer, ...(item?.accepted || []), autoGerman].filter(Boolean);
  return [...new Set(a)];
}
function closestTarget(user, targets) {
  return [...targets].sort((a, b) => tokenSequenceDistance(user, a) - tokenSequenceDistance(user, b))[0] || '';
}
function promptArticleCorrections(text, targets) {
  const out = [],
    U = germanWordTokens(text),
    articles = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'kein', 'keine', 'keinen', 'keinem', 'keiner', 'keines', 'mein', 'meine', 'meinen', 'meinem', 'meiner', 'meines', 'dein', 'deine', 'deinen', 'deinem', 'deiner', 'deines', 'sein', 'seine', 'seinen', 'seinem', 'seiner', 'seines', 'ihr', 'ihre', 'ihren', 'ihrem', 'ihrer', 'ihres', 'unser', 'unsere', 'unseren', 'unserem', 'unserer', 'unseres']);
  const phraseBreakers = new Set(['im', 'ins', 'am', 'ans', 'beim', 'zum', 'zur', 'vom', 'durch', 'für', 'gegen', 'ohne', 'um', 'aus', 'bei', 'mit', 'nach', 'seit', 'von', 'zu', 'in', 'an', 'auf', 'hinter', 'neben', 'über', 'unter', 'vor', 'zwischen', 'und', 'oder', 'aber', 'weil', 'dass', 'ob', 'wenn', 'als', 'bevor', 'nachdem']);
  const targetNounSet = new Set(targets.flatMap(germanWordTokens).filter(t => /^[A-ZÄÖÜ]/.test(t.raw)).map(t => t.clean));
  // Find a determiner that actually belongs to this noun phrase. We allow up to two
  // intervening adjective-like words, but never cross a preposition/conjunction boundary
  // or another noun from the intended sentence. This prevents an earlier article from
  // being incorrectly attached to a later noun when the learner forgot capitalization.
  const detBeforeNoun = (tokens, nounIndex) => {
    let crossed = 0;
    for (let k = nounIndex - 1; k >= Math.max(0, nounIndex - 3); k--) {
      const w = tokens[k].clean;
      if (articles.has(w)) return tokens[k];
      if (phraseBreakers.has(w) || targetNounSet.has(w) || /^[A-ZÄÖÜ]/.test(tokens[k].raw)) break;
      crossed++;
      if (crossed > 2) break;
    }
    return null;
  };
  const targetContexts = new Map();
  for (const target of targets) {
    const T = germanWordTokens(target);
    for (let ti = 0; ti < T.length; ti++) {
      const noun = T[ti];
      if (!/^[A-ZÄÖÜ]/.test(noun.raw)) continue;
      const det = detBeforeNoun(T, ti);
      const arr = targetContexts.get(noun.clean) || [];
      arr.push({
        det,
        noun,
        targetTokens: T
      });
      targetContexts.set(noun.clean, arr);
    }
  }
  for (let ui = 0; ui < U.length; ui++) {
    const learnerNoun = U[ui],
      contexts = targetContexts.get(learnerNoun.clean);
    if (!contexts?.length) continue;
    const learnerDet = detBeforeNoun(U, ui);
    const targetDets = contexts.map(c => c.det).filter(Boolean);
    const allowsZero = contexts.some(c => !c.det),
      allowsArticle = targetDets.length > 0;
    // If every valid target uses the noun without an article, an article adds definiteness,
    // quantity or possession that is not present in the source meaning. Delete it.
    if (learnerDet && !allowsArticle && allowsZero) {
      out.push({
        offset: learnerDet.index,
        length: learnerDet.length,
        replacements: [{
          value: ''
        }],
        message: 'Remove this determiner: the prompt requires this noun with no article here.',
        rule: {
          id: 'ZERO_ARTICLE_MEANING_'
        },
        explanationKey: 'zero_article'
      });
      continue;
    }
    if (!allowsArticle) continue;
    // Prefer the determiner from the target closest to the learner sentence.
    const targetDet = targetDets[0];
    if (!learnerDet) {
      out.push({
        offset: learnerNoun.index,
        length: 0,
        replacements: [{
          value: targetDet.raw + ' '
        }],
        message: 'Add the determiner required by the prompt, noun gender and case.',
        rule: {
          id: 'ARTICLE_MISSING_'
        }
      });
      continue;
    }
    if (!targetDets.some(d => d.clean === learnerDet.clean)) {
      out.push({
        offset: learnerDet.index,
        length: learnerDet.length,
        replacements: [{
          value: targetDet.raw
        }],
        message: 'Use the determiner that matches this noun, gender, case and the prompt meaning.',
        rule: {
          id: 'ARTICLE_GENDER_CASE_'
        }
      });
    }
  }
  return mergeTeacherMatches(out);
}
function adjectiveStem(w) {
  return normalizeGerman(w).replace(/(?:em|en|er|es|e)$/, '');
}
function referenceAdjectiveEndingCorrections(text, targets) {
  const U = germanWordTokens(text),
    out = [];
  for (const target of targets) {
    const T = germanWordTokens(target);
    for (let ti = 1; ti < T.length; ti++) {
      const noun = T[ti],
        ta = T[ti - 1];
      if (!/^[A-ZÄÖÜ]/.test(noun.raw) || /^[A-ZÄÖÜ]/.test(ta.raw)) continue;
      const ts = adjectiveStem(ta.clean);
      if (ts.length < 3) continue;
      for (let ui = 1; ui < U.length; ui++) {
        if (U[ui].clean !== noun.clean) continue;
        const ua = U[ui - 1],
          us = adjectiveStem(ua.clean);
        if (us === ts && ua.clean !== ta.clean) {
          out.push({
            offset: ua.index,
            length: ua.length,
            replacements: [{
              value: ta.raw
            }],
            message: 'Use the adjective ending required by gender, case and article.',
            rule: {
              id: 'ADJECTIVE_ENDING_'
            }
          });
        }
      }
    }
  }
  return out;
}
function referenceOrthographyCorrections(text, targets) {
  const U = germanWordTokens(text),
    out = [];
  for (const u of U) {
    const exact = targets.flatMap(germanWordTokens).find(t => t.clean === u.clean && t.raw !== u.raw);
    if (exact && /^[A-ZÄÖÜ]/.test(exact.raw) && /^[a-zäöü]/.test(u.raw)) out.push({
      offset: u.index,
      length: u.length,
      replacements: [{
        value: exact.raw
      }],
      message: 'German nouns and sentence starts need the correct capital letter.',
      rule: {
        id: 'ORTHOGRAPHY_'
      }
    });
  }
  return out;
}
function isSpellingMatch(m) {
  const id = String(m?.rule?.id || '').toUpperCase(),
    issue = String(m?.rule?.issueType || '').toLowerCase();
  return issue === 'misspelling' || /MORFOLOGIK|SPELL|TYPOS|GERMAN_SPELLER/.test(id);
}
function promptAwareGrammarCorrections(text, matches, targets) {
  const targetTokens = targets.flatMap(germanWordTokens),
    targetSet = new Set(targetTokens.map(t => t.clean)),
    out = [];
  for (const m of matches || []) {
    const original = text.slice(m.offset, m.offset + (m.length || 0));
    if (!isSingleGermanWord(original) || !isSpellingMatch(m)) {
      out.push(m);
      continue;
    }
    const oc = normalizeGerman(original),
      primary = String(m.replacements?.[0]?.value || '').trim(),
      pc = normalizeGerman(primary);
    const candidates = targetTokens.map(t => ({
      t,
      d: editDistance(oc, t.clean)
    })).filter(x => closeToIntendedWord(oc, x.t.clean)).sort((a, b) => a.d - b.d);
    const intended = candidates[0]?.t;
    if (targetSet.has(oc) && primary && pc !== oc && !targetSet.has(pc)) continue;
    if (intended) {
      const id = editDistance(oc, intended.clean),
        pd = primary ? editDistance(oc, pc) : 99,
        belongs = primary && targetSet.has(pc);
      if (!primary || !belongs && id <= pd || belongs && id < pd) {
        out.push({
          ...m,
          replacements: [{
            value: intended.raw
          }],
          message: 'Use the spelling/form that matches the requested meaning.',
          rule: {
            ...(m.rule || {}),
            id: 'PROMPT_AWARE_SPELLING_'
          }
        });
        continue;
      }
    }
    // If the service suggests vocabulary that is unrelated to every prompt target, reject it.
    if (primary && !targetSet.has(pc) && candidates.length === 0) continue;
    out.push(m);
  }
  return out;
}
function applyMatches(text, matches) {
  return applyLanguageToolCorrections(text, mergeTeacherMatches(matches));
}
function punctuationAdjusted(text, item) {
  const src = String(item?.source || '').trim(),
    t = String(text || '').trim();
  if (!t) return t;
  if (/[?]$/.test(src) && !/[?]$/.test(t)) return t.replace(/[.!]+$/, '') + '?';
  return t;
}
function teacherDiffMatches(original, corrected) {
  const U = germanWordTokens(original),
    T = germanWordTokens(corrected);
  if (!U.length && !T.length) return [];
  const {
      pairs,
      usedU,
      usedT
    } = bestLexicalMapping(U, T),
    keepU = weightedIncreasingPairs(pairs),
    kept = pairs.filter(p => keepU.has(p.ui)),
    moved = pairs.filter(p => !keepU.has(p.ui)),
    out = [];
  pairs.filter(p => keepU.has(p.ui)).forEach(p => {
    const u = U[p.ui],
      t = T[p.ti];
    if (u.raw !== t.raw) out.push({
      offset: u.index,
      length: u.length,
      replacements: [{
        value: t.raw
      }],
      message: 'Correct this form here.',
      rule: {
        id: 'FINAL_REPAIR_'
      }
    });
  });
  U.forEach((u, ui) => {
    if (!usedU.has(ui) || moved.some(p => p.ui === ui)) out.push({
      offset: u.index,
      length: u.length,
      replacements: [{
        value: ''
      }],
      message: usedU.has(ui) ? 'Move this part.' : 'This does not belong to the requested meaning.',
      rule: {
        id: 'MEANING_DELETE'
      }
    });
  });
  const need = [...T.keys()].filter(ti => !usedT.has(ti) || moved.some(p => p.ti === ti)).sort((a, b) => a - b),
    groups = [];
  for (const ti of need) {
    const off = insertionOffsetForTarget(ti, U, kept),
      last = groups[groups.length - 1];
    if (last && last.off === off && last.lastTi + 1 === ti) {
      last.words.push(T[ti].raw);
      last.lastTi = ti;
    } else groups.push({
      off,
      lastTi: ti,
      words: [T[ti].raw]
    });
  }
  groups.forEach(g => out.push({
    offset: g.off,
    length: 0,
    replacements: [{
      value: g.words.join(' ')
    }],
    message: 'Add the missing/correct meaning here.',
    rule: {
      id: 'MEANING_INSERT'
    }
  }));
  const oTrim = String(original || '').trimEnd(),
    cTrim = String(corrected || '').trimEnd(),
    op = (oTrim.match(/[.!?]$/) || [''])[0],
    cp = (cTrim.match(/[.!?]$/) || [''])[0];
  if (cp && cp !== op) {
    const off = op ? oTrim.length - 1 : oTrim.length;
    out.push({
      offset: off,
      length: op ? 1 : 0,
      replacements: [{
        value: cp
      }],
      message: 'Use the punctuation required by this sentence.',
      rule: {
        id: 'PUNCTUATION_'
      }
    });
  }
  return mergeTeacherMatches(out);
}
async function gradeTranslation(ans, item) {
  const targets = uniqueTargets(item, null);
  const reasons = {
    meaning: false,
    grammar: false,
    order: false,
    natural: false
  };
  const canonical = x => String(x).normalize('NFC').trim().replace(/\s+/g, ' ');
  if (targets.some(x => canonical(x) === canonical(ans))) return {
    corrected: ans,
    targets,
    sem0: {
      ok: true
    },
    reasons,
    finalGrammar: [],
    diagnosticMatches: [],
    grammar0: []
  };
  const [grammar0, back0] = await Promise.all([checkGermanWriting(ans), translateGermanBack(ans)]);
  if (!back0) throw new Error('Translation service unavailable');
  const sem0 = semanticReport(back0, item.source);
  const hard = [...promptArticleCorrections(ans, targets), ...referenceAdjectiveEndingCorrections(ans, targets), ...referenceOrthographyCorrections(ans, targets)];
  const grammarSafe = promptAwareGrammarCorrections(ans, grammar0, targets),
    order = preferredOrderCorrections(ans, item);
  const diagnosticMatches = [...hard, ...grammarSafe, ...order];
  reasons.meaning = !sem0.ok;
  reasons.grammar = hard.length > 0 || grammarSafe.length > 0;
  reasons.order = order.length > 0;
  let corrected = sem0.ok ? applyMatches(ans, diagnosticMatches) : closestTarget(ans, targets) || item.answer;
  corrected = punctuationAdjusted(corrected, item);
  reasons.natural = reasons.meaning || reasons.grammar || reasons.order;
  return {
    corrected,
    targets,
    sem0,
    reasons,
    finalGrammar: grammar0,
    diagnosticMatches,
    grammar0
  };
}


const ARTICLE_DETS = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'kein', 'keine', 'keinen', 'keinem', 'keiner', 'keines', 'mein', 'meine', 'meinen', 'meinem', 'meiner', 'meines', 'dein', 'deine', 'deinen', 'deinem', 'deiner', 'deines', 'sein', 'seine', 'seinen', 'seinem', 'seiner', 'seines', 'ihr', 'ihre', 'ihren', 'ihrem', 'ihrer', 'ihres', 'unser', 'unsere', 'unseren', 'unserem', 'unserer', 'unseres']);

function articleFamily(a) {
  a = normalizeGerman(a);
  if (['der', 'die', 'das', 'den', 'dem', 'des'].includes(a)) return 'def';
  if (/^kein/.test(a)) return 'neg';
  if (/^ein/.test(a)) return 'indef';
  return 'poss';
}
function articleNounContext(m, text, item) {
  const U = germanWordTokens(text),
    T = germanWordTokens(item?.answer || ''),
    off = Number(m?.offset) || 0,
    rep = normalizeGerman(m?.replacements?.[0]?.value || '');
  let ui = U.findIndex(t => off >= t.index && off <= t.index + t.length);
  if (ui < 0) ui = U.findIndex(t => t.index >= off);
  let noun = null;
  for (let j = Math.max(0, ui + 1); j < Math.min(U.length, ui + 5); j++) {
    const cand = U[j];
    if (ARTICLE_GENDER_FALLBACK[cand.clean] || T.some(t => t.clean === cand.clean && /^[A-ZÄÖÜ]/.test(t.raw))) {
      noun = cand;
      break;
    }
  }
  if (!noun) {
    for (const t of T) {
      if (ARTICLE_GENDER_FALLBACK[t.clean]) {
        const k = T.indexOf(t);
        const prev = T.slice(Math.max(0, k - 4), k).reverse().find(x => ARTICLE_DETS.has(x.clean));
        if (prev && (!rep || prev.clean === rep)) {
          noun = t;
          break;
        }
      }
    }
  }
  if (!noun) return null;
  const hint = ARTICLE_CONTEXTS[item?.source || '']?.[noun.clean];
  const gender = hint?.[0] || ARTICLE_GENDER_FALLBACK[noun.clean] || '';
  const kase = hint?.[1] || '';
  const reason = hint?.[2] || '';
  const targetDet = (() => {
    const k = T.findIndex(t => t.clean === noun.clean);
    if (k < 0) return m?.replacements?.[0]?.value || '';
    for (let x = k - 1; x >= Math.max(0, k - 4); x--) {
      if (ARTICLE_DETS.has(T[x].clean)) return T[x].raw;
    }
    return m?.replacements?.[0]?.value || '';
  })();
  return {
    noun: noun.raw.replace(/^[a-zäöü]/, c => c.toLocaleUpperCase('de-DE')),
    gender,
    case: kase,
    reason,
    article: targetDet || m?.replacements?.[0]?.value || '',
    family: articleFamily(targetDet || m?.replacements?.[0]?.value || '')
  };
}
function articleReasonText(ctx, loc) {
  const n = ctx.noun,
    c = ARTICLE_LABELS[loc] || ARTICLE_LABELS.en,
    g = c[ctx.gender] || ctx.gender,
    k = c[ctx.case] || ctx.case,
    a = ctx.article;
  const reason = {
    en: {
      subject: `Here “${n}” is the subject of the clause — the person or thing that is doing something or is in a state — so German uses the ${k}.`,
      passive_subject: `Here “${n}” is the grammatical subject of the passive clause, so German uses the ${k}.`,
      direct: `Here “${n}” is the direct object — the thing directly affected by the verb — so German uses the ${k}.`,
      predicate: `After a form of “sein/werden/bleiben”, this noun phrase is a predicate complement, so it stays in the ${k}.`,
      prep_zu: `The preposition “zu” always requires the ${k}.`,
      prep_auf: `Here “auf” belongs to a structure that takes the ${k}.`,
      prep_in_location: `Here “in” describes a location, not movement toward a destination, so it takes the ${k}.`,
      prep_direction: `Here “in” expresses movement toward a destination, so it takes the ${k}.`,
      verb_dative: `The verb/structure requires “${n}” as a dative complement, so the ${k} is used.`
    },
    de: {
      subject: `„${n}“ ist hier das Subjekt des Satzteils – also die Person oder Sache, die etwas tut oder sich in einem Zustand befindet. Deshalb steht es im ${k}.`,
      passive_subject: `„${n}“ ist hier das grammatische Subjekt des Passivsatzes. Deshalb steht es im ${k}.`,
      direct: `„${n}“ ist hier das direkte Objekt – also das, worauf die Handlung direkt wirkt. Deshalb steht es im ${k}.`,
      predicate: `Nach einer Form von „sein/werden/bleiben“ ist diese Nominalgruppe ein Prädikativ und bleibt deshalb im ${k}.`,
      prep_zu: `Die Präposition „zu“ verlangt immer den ${k}.`,
      prep_auf: `„auf“ gehört hier zu einer Struktur, die den ${k} verlangt.`,
      prep_in_location: `„in“ beschreibt hier einen Ort und keine Bewegung zu einem Ziel. Deshalb steht die Nominalgruppe im ${k}.`,
      prep_direction: `„in“ bezeichnet hier eine Bewegung zu einem Ziel. Deshalb steht die Nominalgruppe im ${k}.`,
      verb_dative: `Das Verb bzw. die Struktur verlangt „${n}“ als Dativ-Ergänzung. Deshalb steht es im ${k}.`
    },
    fr: {
      subject: `Ici, « ${n} » est le sujet de la proposition : c’est la personne ou la chose qui fait l’action ou se trouve dans cet état. On utilise donc le ${k}.`,
      passive_subject: `Ici, « ${n} » est le sujet grammatical de la proposition passive. On utilise donc le ${k}.`,
      direct: `Ici, « ${n} » est le complément d’objet direct, donc l’allemand emploie le ${k}.`,
      predicate: `Après « sein/werden/bleiben », ce groupe nominal est un attribut et reste donc au ${k}.`,
      prep_zu: `La préposition « zu » exige toujours le ${k}.`,
      prep_auf: `Ici, « auf » fait partie d’une construction qui exige le ${k}.`,
      prep_in_location: `Ici, « in » indique un lieu et non un déplacement vers une destination ; il exige donc le ${k}.`,
      prep_direction: `Ici, « in » indique un déplacement vers une destination ; il exige donc le ${k}.`,
      verb_dative: `Le verbe ou la construction exige « ${n} » comme complément au datif ; on utilise donc le ${k}.`
    },
    es: {
      subject: `Aquí «${n}» es el sujeto de la oración, por eso se usa el ${k}.`,
      passive_subject: `Aquí «${n}» es el sujeto gramatical de la pasiva, por eso se usa el ${k}.`,
      direct: `Aquí «${n}» es el objeto directo, por eso se usa el ${k}.`,
      predicate: `Después de «sein/werden/bleiben», este grupo nominal funciona como predicativo y permanece en ${k}.`,
      prep_zu: `La preposición «zu» siempre exige ${k}.`,
      prep_auf: `Aquí «auf» forma parte de una estructura que exige ${k}.`,
      prep_in_location: `Aquí «in» indica ubicación, no movimiento hacia un destino, por eso usa ${k}.`,
      prep_direction: `Aquí «in» indica movimiento hacia un destino, por eso usa ${k}.`,
      verb_dative: `El verbo o la estructura exige «${n}» como complemento en dativo, por eso se usa ${k}.`
    },
    it: {
      subject: `Qui «${n}» è il soggetto della proposizione, quindi si usa il ${k}.`,
      passive_subject: `Qui «${n}» è il soggetto grammaticale della frase passiva, quindi si usa il ${k}.`,
      direct: `Qui «${n}» è l’oggetto diretto, quindi si usa il ${k}.`,
      predicate: `Dopo «sein/werden/bleiben» questo gruppo nominale è un complemento predicativo e resta al ${k}.`,
      prep_zu: `La preposizione «zu» richiede sempre il ${k}.`,
      prep_auf: `Qui «auf» fa parte di una struttura che richiede il ${k}.`,
      prep_in_location: `Qui «in» indica una posizione, non un movimento verso una destinazione, quindi richiede il ${k}.`,
      prep_direction: `Qui «in» indica movimento verso una destinazione, quindi richiede il ${k}.`,
      verb_dative: `Il verbo o la struttura richiede «${n}» come complemento al dativo, quindi si usa il ${k}.`
    },
    pt: {
      subject: `Aqui, “${n}” é o sujeito da oração, por isso se usa o ${k}.`,
      passive_subject: `Aqui, “${n}” é o sujeito gramatical da oração passiva, por isso se usa o ${k}.`,
      direct: `Aqui, “${n}” é o objeto direto, por isso se usa o ${k}.`,
      predicate: `Depois de “sein/werden/bleiben”, este grupo nominal é predicativo e permanece no ${k}.`,
      prep_zu: `A preposição “zu” exige sempre o ${k}.`,
      prep_auf: `Aqui, “auf” faz parte de uma estrutura que exige o ${k}.`,
      prep_in_location: `Aqui, “in” indica localização, não movimento para um destino, por isso usa o ${k}.`,
      prep_direction: `Aqui, “in” indica movimento para um destino, por isso usa o ${k}.`,
      verb_dative: `O verbo ou a estrutura exige “${n}” como complemento no dativo, por isso se usa o ${k}.`
    },
    tr: {
      subject: `Burada “${n}” yan cümlenin öznesidir; bu yüzden ${k} kullanılır.`,
      passive_subject: `Burada “${n}” edilgen cümlenin dilbilgisel öznesidir; bu yüzden ${k} kullanılır.`,
      direct: `Burada “${n}” doğrudan nesnedir; bu yüzden ${k} kullanılır.`,
      predicate: `“sein/werden/bleiben” sonrasında bu isim grubu yüklem tamamlayıcısıdır ve ${k} olarak kalır.`,
      prep_zu: `“zu” edatı her zaman ${k} ister.`,
      prep_auf: `Burada “auf” ${k} isteyen bir yapının parçasıdır.`,
      prep_in_location: `Burada “in” bir konumu anlatır, bir hedefe hareketi değil; bu yüzden ${k} kullanılır.`,
      prep_direction: `Burada “in” bir hedefe doğru hareketi anlatır; bu yüzden ${k} kullanılır.`,
      verb_dative: `Fiil/yapı “${n}” için datif bir tümleç ister; bu yüzden ${k} kullanılır.`
    },
    nl: {
      subject: `Hier is “${n}” het onderwerp van de bijzin; daarom gebruikt het Duits de ${k}.`,
      passive_subject: `Hier is “${n}” het grammaticale onderwerp van de passieve zin; daarom staat het in de ${k}.`,
      direct: `Hier is “${n}” het lijdend voorwerp; daarom gebruikt het Duits de ${k}.`,
      predicate: `Na “sein/werden/bleiben” is deze naamwoordgroep een naamwoordelijk deel en blijft hij in de ${k}.`,
      prep_zu: `Het voorzetsel “zu” vereist altijd de ${k}.`,
      prep_auf: `Hier hoort “auf” bij een constructie die de ${k} vereist.`,
      prep_in_location: `Hier geeft “in” een locatie aan en geen beweging naar een bestemming; daarom gebruikt het de ${k}.`,
      prep_direction: `Hier geeft “in” beweging naar een bestemming aan; daarom gebruikt het de ${k}.`,
      verb_dative: `Het werkwoord/de constructie vereist “${n}” als datiefcomplement; daarom gebruikt het Duits de ${k}.`
    },
    ru: {
      subject: `Здесь «${n}» — подлежащее, поэтому используется ${k}.`,
      passive_subject: `Здесь «${n}» — грамматическое подлежащее пассивной конструкции, поэтому используется ${k}.`,
      direct: `Здесь «${n}» — прямое дополнение, поэтому используется ${k}.`,
      predicate: `После «sein/werden/bleiben» эта именная группа является именной частью сказуемого и остаётся в форме ${k}.`,
      prep_zu: `Предлог «zu» всегда требует ${k}.`,
      prep_auf: `Здесь «auf» входит в конструкцию, которая требует ${k}.`,
      prep_in_location: `Здесь «in» обозначает местонахождение, а не движение к цели, поэтому требуется ${k}.`,
      prep_direction: `Здесь «in» обозначает движение к цели, поэтому требуется ${k}.`,
      verb_dative: `Глагол/конструкция требует «${n}» как дополнение в дательном падеже, поэтому используется ${k}.`
    },
    ar: {
      subject: `هنا «${n}» هو فاعل الجملة، أي الشيء أو الشخص الذي يقوم بالفعل أو يكون في الحالة المذكورة؛ لذلك نستخدم ${k}.`,
      passive_subject: `هنا «${n}» هو الفاعل النحوي في المبني للمجهول؛ لذلك نستخدم ${k}.`,
      direct: `هنا «${n}» هو المفعول به المباشر، أي الشيء الذي يقع عليه الفعل مباشرة؛ لذلك نستخدم ${k}.`,
      predicate: `بعد sein/werden/bleiben يكون هذا الاسم خبراً/مكملاً اسميًا، ولذلك يبقى في ${k}.`,
      prep_zu: `حرف الجر «zu» يفرض دائمًا ${k}.`,
      prep_auf: `هنا تأتي «auf» ضمن تركيب يفرض ${k}.`,
      prep_in_location: `هنا «in» تدل على مكان ثابت وليس حركة نحو وجهة؛ لذلك نستخدم ${k}.`,
      prep_direction: `هنا «in» تدل على حركة نحو وجهة؛ لذلك نستخدم ${k}.`,
      verb_dative: `الفعل أو التركيب يطلب «${n}» كمتمم في الداتيف؛ لذلك نستخدم ${k}.`
    },
    kab: {
      subject: `Dagi “${n}” d ameskar n tefyirt; ihi yettuseqdac ${k}.`,
      passive_subject: `Dagi “${n}” d ameskar ajerruman n tefyirt passive; ihi yettuseqdac ${k}.`,
      direct: `Dagi “${n}” d asemmad usrid; ihi yettuseqdac ${k}.`,
      predicate: `Deffir “sein/werden/bleiben”, agraw-a n yisem yettɣama deg ${k}.`,
      prep_zu: `Tanzeɣt “zu” tesra yal tikelt ${k}.`,
      prep_auf: `Dagi “auf” d aḥric n talɣa i yesran ${k}.`,
      prep_in_location: `Dagi “in” temmal adeg, mačči amussu ɣer yir; ihi yettuseqdac ${k}.`,
      prep_direction: `Dagi “in” temmal amussu ɣer yir; ihi yettuseqdac ${k}.`,
      verb_dative: `Amyag/talɣa tesra “${n}” d asemmad deg Dativ; ihi yettuseqdac ${k}.`
    }
  };
  const pack = reason[loc] || reason.en;
  return pack[ctx.reason] || pack.subject;
}
function articleFormText(ctx, loc) {
  const c = ARTICLE_LABELS[loc] || ARTICLE_LABELS.en,
    g = c[ctx.gender] || ctx.gender,
    k = c[ctx.case] || ctx.case,
    a = ctx.article,
    n = ctx.noun;
  const fam = ctx.family;
  const texts = {
    en: `“${n}” is ${g}. In the ${k}, the correct ${fam === 'def' ? 'definite article' : fam === 'indef' ? 'indefinite article' : fam === 'neg' ? 'negative article' : 'possessive determiner'} here is “${a}”. That is why “${a}” is used instead of an article with the wrong gender/case.`,
    de: `„${n}“ ist ${g}. Im ${k} lautet ${fam === 'def' ? 'der bestimmte Artikel' : fam === 'indef' ? 'der unbestimmte Artikel' : fam === 'neg' ? 'der Negativartikel' : 'der Possessivbegleiter'} hier „${a}“. Deshalb steht „${a}“ und nicht eine Form mit falschem Genus oder Kasus.`,
    fr: `« ${n} » est ${g}. Au ${k}, ${fam === 'def' ? "l’article défini" : fam === 'indef' ? "l’article indéfini" : fam === 'neg' ? "l’article négatif" : "le déterminant possessif"} correct ici est « ${a} ». C’est pourquoi on emploie « ${a} » et non une forme correspondant à un autre genre ou cas.`,
    es: `«${n}» es ${g}. En ${k}, la forma correcta del determinante es «${a}». Por eso se usa «${a}» y no una forma de otro género o caso.`,
    it: `«${n}» è ${g}. Al ${k}, la forma corretta del determinante è «${a}». Per questo si usa «${a}» e non una forma di un altro genere o caso.`,
    pt: `“${n}” é ${g}. No ${k}, a forma correta do determinante é “${a}”. Por isso usamos “${a}”, e não uma forma de outro gênero ou caso.`,
    tr: `“${n}” ${g} bir isimdir. ${k} durumunda doğru belirleyici biçimi “${a}” olur. Bu yüzden başka cinsiyet/hâl biçimi değil “${a}” kullanılır.`,
    nl: `“${n}” is ${g}. In de ${k} is de juiste vorm van het lidwoord/de bepaler “${a}”. Daarom gebruik je “${a}” en niet een vorm met een ander geslacht of een andere naamval.`,
    ru: `«${n}» — существительное ${g}. В форме ${k} правильный артикль/определитель здесь — «${a}». Поэтому используется «${a}», а не форма другого рода или падежа.`,
    ar: `الاسم «${n}» ${g}. وفي ${k} تكون صيغة الأداة الصحيحة هنا هي «${a}». لذلك نستخدم «${a}» وليس أداة تخص جنسًا أو حالة إعرابية مختلفة.`,
    kab: `“${n}” d isem ${g}. Deg ${k}, talɣa tameɣtut n umagrad/determiner d “${a}”. Ihi nettseqdac “${a}”, mačči talɣa n tewsit neɣ waddad-nniḍen.`
  };
  let out = texts[loc] || texts.en;
  if (ctx.family === 'def') {
    let contrast = '';
    if (ctx.gender === 'm' && ctx.case === 'nom') contrast = 'der ≠ die / das';else if (ctx.gender === 'f' && (ctx.case === 'nom' || ctx.case === 'acc')) contrast = 'die ≠ der / das';else if (ctx.gender === 'n' && (ctx.case === 'nom' || ctx.case === 'acc')) contrast = 'das ≠ der / die';
    if (contrast) {
      const extra = {
        en: ` In short: ${contrast}.`,
        de: ` Kurz: ${contrast}.`,
        fr: ` En bref : ${contrast}.`,
        es: ` En resumen: ${contrast}.`,
        it: ` In breve: ${contrast}.`,
        pt: ` Resumindo: ${contrast}.`,
        tr: ` Kısaca: ${contrast}.`,
        nl: ` Kort: ${contrast}.`,
        ru: ` Коротко: ${contrast}.`,
        ar: ` باختصار: ${contrast}.`,
        kab: ` S tewzel: ${contrast}.`
      };
      out += extra[loc] || extra.en;
    }
  }
  return out;
}
function teacherExplanation(m, text, item) {
  const key = m.explanationKey || classifyTeacherMistake(m, text);
  if (key !== 'article') return {
    text: mistakeExplanationText(key),
    context: {
      key
    }
  };
  const ctx = articleNounContext(m, text, item);
  if (!ctx || !ctx.case || !ctx.gender) return {
    text: mistakeExplanationText('article'),
    context: {
      key: 'article'
    }
  };
  const loc = language.locale || 'en';
  return {
    text: articleReasonText(ctx, loc) + ' ' + articleFormText(ctx, loc),
    context: {
      key: 'article',
      ...ctx
    }
  };
}
function articleExplanationFromContext(ctx) {
  if (!ctx || ctx.key !== 'article' || !ctx.case || !ctx.gender) return mistakeExplanationText('article');
  const loc = language.locale || 'en';
  return articleReasonText(ctx, loc) + ' ' + articleFormText(ctx, loc);
}
export { gradeTranslation, teacherDiffMatches, attachTeacherExplanations, classifyTeacherMistake, teacherExplanation, mistakeExplanationText, articleExplanationFromContext };
