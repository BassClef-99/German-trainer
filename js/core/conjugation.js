import { lexicon as AUDITED_VERB_LEXICON } from '../data.js';
const AUDIT_HABEN = ['habe', 'hast', 'hat', 'haben', 'habt', 'haben'];
const AUDIT_SEIN = ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'];
const AUDIT_HATTE = ['hatte', 'hattest', 'hatte', 'hatten', 'hattet', 'hatten'];
const AUDIT_WAR = ['war', 'warst', 'war', 'waren', 'wart', 'waren'];
const AUDIT_FUTURE = ['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden'];
const AUDIT_WUERDE = ['würde', 'würdest', 'würde', 'würden', 'würdet', 'würden'];
const AUDIT_REFLEXIVE = ['mich', 'dich', 'sich', 'uns', 'euch', 'sich'];
const AUDIT_SIMPLE_SPECIAL = {
  sein: ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'],
  haben: ['habe', 'hast', 'hat', 'haben', 'habt', 'haben'],
  werden: ['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden'],
  wissen: ['weiß', 'weißt', 'weiß', 'wissen', 'wisst', 'wissen']
};
const AUDIT_K1_SPECIAL = {
  sein: ['sei', 'seiest', 'sei', 'seien', 'seiet', 'seien']
};
const AUDIT_K2_SPECIAL = {
  sein: ['wäre', 'wärst', 'wäre', 'wären', 'wärt', 'wären'],
  haben: ['hätte', 'hättest', 'hätte', 'hätten', 'hättet', 'hätten'],
  werden: AUDIT_WUERDE
};
// -eln: ich entwickle, ich vermittle; -ern: ich fördere.
function auditedCoreStem(inf) {
  return inf.replace(/en$|n$/, '');
}
function auditedPresent(inf, row) {
  if (AUDIT_SIMPLE_SPECIAL[inf]) return AUDIT_SIMPLE_SPECIAL[inf].slice();
  const s = auditedCoreStem(inf);
  const insert = /[td]$/.test(s) || /(?:[fgkptd]n|[dt]m)$/.test(s);
  const ich = inf.endsWith('eln') ? s.slice(0, -2) + 'le' : inf.endsWith('ern') ? s + 'e' : s + 'e';
  const du = row.du !== '-' ? row.du : s + (insert ? 'est' : /[sßzx]$/.test(s) ? 't' : 'st');
  const er = row.er !== '-' ? row.er : s + (insert ? 'et' : 't');
  const ihr = s + (insert ? 'et' : 't');
  return [ich, du, er, inf, ihr, inf];
}
function auditedPast(past) {
  if (past === 'wurde') return ['wurde', 'wurdest', 'wurde', 'wurden', 'wurdet', 'wurden'];
  // Weak and mixed verbs have -te/-ete in the ich form.
  if (past.endsWith('te')) {
    const base = past.slice(0, -1);
    return [past, base + 'est', past, base + 'en', base + 'et', base + 'en'];
  }
  const needsE = /[dt]$/.test(past);
  const du = past + (needsE || /[sßz]$/.test(past) ? 'est' : 'st');
  return [past, du, past, past + 'en', past + (needsE ? 'et' : 't'), past + 'en'];
}
function auditedKonjI(inf) {
  if (AUDIT_K1_SPECIAL[inf]) return AUDIT_K1_SPECIAL[inf].slice();
  const s = auditedCoreStem(inf);
  // German -eln/-ern verbs retain indicative du/ihr forms in Konjunktiv I.
  if (inf.endsWith('eln') || inf.endsWith('ern')) {
    const indicative = auditedPresent(inf, {
      du: '-',
      er: '-'
    });
    return [indicative[0], indicative[1], indicative[0], inf, indicative[4], inf];
  }
  return [s + 'e', s + 'est', s + 'e', inf, s + 'et', inf];
}
function auditedKonjII(ich) {
  const base = ich.slice(0, -1);
  return [ich, base + 'est', ich, base + 'en', base + 'et', base + 'en'];
}
function auditedRecord(verb) {
  let row = AUDITED_VERB_LEXICON[verb];
  if (!row) {
    const bare = verb.replace(/^sich /, '');
    const stem = auditedCoreStem(bare);
    const ending = /[dt]$/.test(stem) ? 'et' : 't';
    const prefix = /^(?:be|emp|ent|er|ge|miss|ver|zer)/.test(bare) || bare.endsWith('ieren') ? '' : 'ge';
    row = {
      split: '-',
      flags: '-',
      aux: 'haben',
      du: '-',
      er: '-',
      k2: '-',
      imp: stem,
      past: stem + ending + 'e',
      part: prefix + stem + ending
    };
  }
  const prefixRule = row.split === '-' ? null : row.split;
  const reflexive = verb.startsWith('sich ');
  const bare = reflexive ? verb.slice(5) : verb;
  const adj = row.flags === 'adj';
  const prefix = prefixRule ? prefixRule.includes(':') ? prefixRule.split(':')[0] : prefixRule : '';
  const core = adj ? 'erscheinen' : prefixRule ? prefixRule.includes(':') ? prefixRule.split(':')[1] : bare.slice(prefix.length) : bare;
  const present = auditedPresent(core, row);
  const past = auditedPast(row.past);
  const k1 = auditedKonjI(core);
  const k2 = AUDIT_K2_SPECIAL[verb] || (row.k2 !== '-' ? auditedKonjII(row.k2) : null);
  return {
    row,
    core,
    prefix,
    reflexive,
    bare,
    adj,
    present,
    past,
    k1,
    k2
  };
}
export function conjugate(verb, tense, person) {
  const rec = auditedRecord(verb);
  if (!rec) return null; // user-created verbs keep the legacy fallback
  const {
    row,
    core,
    prefix,
    reflexive,
    adj,
    present,
    past,
    k1,
    k2
  } = rec;
  const p = person === 6 ? 5 : person;
  const thirdOnly = ['third', 'thirdref', 'adj'].includes(row.flags);
  if (thirdOnly && p !== 2 && p !== 5) return '—';
  if (tense === 'Imperativ') {
    if ([0, 2, 5].includes(person) || thirdOnly || row.flags === 'noimp' || row.imp === '-') return '—';
    const refl = reflexive ? ' ' + AUDIT_REFLEXIVE[p] : '';
    if (core === 'sein') return person === 1 ? 'sei' : person === 3 ? 'seien wir' : person === 4 ? 'seid' : 'seien Sie';
    if (person === 1) return row.imp + refl + (prefix ? ' ' + prefix : '') + (adj ? ' abwegig' : '');
    if (person === 3) return core + ' wir' + (reflexive ? ' uns' : '') + (prefix ? ' ' + prefix : '') + (adj ? ' abwegig' : '');
    if (person === 4) return present[4] + refl + (prefix ? ' ' + prefix : '') + (adj ? ' abwegig' : '');
    if (person === 6) return core + ' Sie' + (reflexive ? ' sich' : '') + (prefix ? ' ' + prefix : '') + (adj ? ' abwegig' : '');
    return '—';
  }
  const refl = reflexive ? ' ' + AUDIT_REFLEXIVE[p] : '';
  const tail = prefix ? ' ' + prefix : '';
  const finite = f => f + refl + tail + (adj ? ' abwegig' : '');
  const aux = row.aux === 'sein' ? AUDIT_SEIN : AUDIT_HABEN;
  const pastAux = row.aux === 'sein' ? AUDIT_WAR : AUDIT_HATTE;
  const participle = (adj ? 'abwegig ' : '') + row.part;
  if (tense === 'Präsens') return finite(present[p]);
  if (tense === 'Präteritum') return finite(past[p]);
  if (tense === 'Konjunktiv I') return finite(k1[p]);
  if (tense === 'Konjunktiv II') return k2 ? finite(k2[p]) : AUDIT_WUERDE[p] + refl + ' ' + verb.replace(/^sich /, '');
  if (tense === 'Perfekt') return aux[p] + refl + ' ' + participle;
  if (tense === 'Plusquamperfekt') return pastAux[p] + refl + ' ' + participle;
  if (tense === 'Futur I') return AUDIT_FUTURE[p] + refl + ' ' + (reflexive ? verb.slice(5) : verb);
  if (tense === 'Futur II') return AUDIT_FUTURE[p] + refl + ' ' + participle + ' ' + row.aux;
  return '';
}
export function auditedAcceptedAnswers(verb, tense, person) {
  const primary = conjugate(verb, tense, person);
  const answers = [primary];
  const row = AUDITED_VERB_LEXICON[verb];
  if (!row || primary === '—') return answers;
  const i = person === 6 ? 5 : person;
  // Valid analytic Konjunktiv II alternatives.
  if (tense === 'Konjunktiv II' && row.k2 !== '-' && row.flags !== 'adj') {
    answers.push(AUDIT_WUERDE[i] + (verb.startsWith('sich ') ? ' ' + AUDIT_REFLEXIVE[i] : '') + ' ' + verb.replace(/^sich /, ''));
  }
  // The synthetic Konjunktiv II of weak verbs matches their Präteritum.
  if (tense === 'Konjunktiv II' && row.k2 === '-' && row.past.endsWith('te')) {
    const rec = auditedRecord(verb);
    answers.push(rec.past[i] + (rec.reflexive ? ' ' + AUDIT_REFLEXIVE[i] : '') + (rec.prefix ? ' ' + rec.prefix : '') + (rec.adj ? ' abwegig' : ''));
  }
  // Accepted short/long variants for verbs in -eln, e.g. vermittle / vermittele.
  const rec = auditedRecord(verb);
  if (rec.core.endsWith('eln')) {
    if (tense === 'Präsens' && i === 0 || tense === 'Konjunktiv I' && (i === 0 || i === 2)) {
      answers.push(rec.core.slice(0, -1) + 'e' + (rec.prefix ? ' ' + rec.prefix : ''));
    }
    if (tense === 'Imperativ' && person === 1) {
      const longBase = rec.core.slice(0, -1);
      answers.push(longBase + (rec.prefix ? ' ' + rec.prefix : ''));
      answers.push(longBase + 'e' + (rec.prefix ? ' ' + rec.prefix : ''));
    }
  }
  if (tense === 'Imperativ' && person === 1 && row.imp !== '-' && !['iss', 'gib', 'nimm', 'sprich', 'hilf', 'triff', 'vergiss', 'lies', 'empfiehl', 'übernimm', 'unternimm', 'widersprich', 'entsprich', 'betriff'].includes(row.imp) && /[bcdfghjklmnpqrstvwxzß]$/.test(row.imp) && !/[td]$/.test(row.imp)) {
    const alt = primary.replace(row.imp, row.imp + 'e');
    if (alt !== primary) answers.push(alt);
  }
  // Depending on meaning, pulling/dragging (ziehen) can use haben or sein.
  if (['ziehen', 'fahren', 'fliegen', 'laufen'].includes(verb) && ['Perfekt', 'Plusquamperfekt', 'Futur II'].includes(tense)) {
    if (tense === 'Perfekt') answers.push((row.aux === 'haben' ? AUDIT_SEIN[i] : AUDIT_HABEN[i]) + ' ' + row.part);
    if (tense === 'Plusquamperfekt') answers.push((row.aux === 'haben' ? AUDIT_WAR[i] : AUDIT_HATTE[i]) + ' ' + row.part);
    if (tense === 'Futur II') answers.push(AUDIT_FUTURE[i] + ' ' + row.part + ' ' + (row.aux === 'haben' ? 'sein' : 'haben'));
  }
  if (tense === 'Konjunktiv II') {
    const alternatives = {
      helfen: 'hälfe',
      gewinnen: 'gewönne',
      beginnen: 'begönne',
      stehen: 'stände',
      aufstehen: 'stände',
      verstehen: 'verstände',
      bestehen: 'bestände',
      entstehen: 'entstände'
    };
    if (alternatives[verb]) answers.push(auditedKonjII(alternatives[verb])[i] + (rec.prefix ? ' ' + rec.prefix : ''));
  }
  if (verb === 'anerkennen' && ['Präsens', 'Präteritum', 'Konjunktiv I', 'Konjunktiv II', 'Imperativ'].includes(tense) && primary.endsWith(' an')) answers.push('an' + primary.slice(0, -3));
  return [...new Set(answers)];
}
function auditedNormalize(s) {
  return s.normalize('NFC').toLocaleLowerCase('de-DE').replace(/[.!]+$/, '').replace(/\s+/g, ' ').trim();
}
export function auditedAnswerMatches(verb, tense, person, answer) {
  if (tense === 'Imperativ' && person === 6 && !/\bSie\b/.test(answer)) return false;
  return auditedAcceptedAnswers(verb, tense, person).some(x => auditedNormalize(x) === auditedNormalize(answer));
}
