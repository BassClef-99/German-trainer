// Dictation intentionally checks spelling, capitalization and punctuation.
function normalize(text) {
  return String(text ?? '').normalize('NFC').replace(/[’‘]/g,"'").trim().replace(/\s+/gu,' ').replace(/\s+([,.!?;:])/gu,'$1');
}
function tokens(text) { return normalize(text).match(/[\p{L}\p{M}\p{N}]+(?:[-'][\p{L}\p{M}\p{N}]+)*|[^\s]/gu) || []; }
export function gradeDictation(answer, expected) {
  const a=tokens(answer), b=tokens(expected);
  const dp=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=a.length;i>=0;i--) for(let j=b.length;j>=0;j--) {
    if(i===a.length) dp[i][j]=b.length-j;
    else if(j===b.length) dp[i][j]=a.length-i;
    else dp[i][j]=a[i]===b[j]?dp[i+1][j+1]:1+Math.min(dp[i+1][j+1],dp[i+1][j],dp[i][j+1]);
  }
  const corrections=[]; let i=0,j=0;
  while(i<a.length||j<b.length){
    if(i<a.length&&j<b.length&&a[i]===b[j]) {corrections.push({kind:'correct',expected:b[j++]});i++;}
    else if(i<a.length&&j<b.length&&dp[i][j]===1+dp[i+1][j+1]) corrections.push({kind:'replace',actual:a[i++],expected:b[j++]});
    else if(j<b.length&&dp[i][j]===1+dp[i][j+1]) corrections.push({kind:'missing',expected:b[j++]});
    else corrections.push({kind:'extra',actual:a[i++]});
  }
  // Token matching ignores harmless whitespace around punctuation, but not missing spaces between words.
  return {correct:dp[0][0]===0,errors:dp[0][0],corrections};
}
export function nextDictation(items, current, completed, level) {
  if(!items.length)return '';
  const index=items.indexOf(current);
  const ordered=[...items.slice(index+1),...items.slice(0,index+1)];
  return ordered.find(item=>!completed.has(level+'|'+item)) || ordered[0];
}
// The learner can replay a single sentence without hearing the entire passage.
export function dictationParts(text) {
  const source=String(text??'').trim();
  if (!source) return [];
  if (typeof Intl.Segmenter==='function') return [...new Intl.Segmenter('de',{granularity:'sentence'}).segment(source)].map(x=>x.segment.trim()).filter(Boolean);
  return (source.match(/[^.!?]+(?:[.!?]+|$)/gu)||[]).map(x=>x.trim()).filter(Boolean);
}

// Announce punctuation in a single continuous sentence, with natural pauses.
const punctuationNames={',':'Komma','.':'Punkt','!':'Ausrufezeichen','?':'Fragezeichen',':':'Doppelpunkt',';':'Semikolon','…':'Auslassungspunkte','–':'Gedankenstrich','—':'Gedankenstrich','„':'Anführungszeichen unten','“':'Anführungszeichen oben','«':'Anführungszeichen auf','»':'Anführungszeichen zu','(':'Klammer auf',')':'Klammer zu'};
export function spokenDictation(text) {
  const source=String(text).trim();
  return source.replace(/[,.!?:;…–—„“«»()]/gu,(mark,offset)=>{
    const ending=offset===source.length-1;
    return (mark===','?', ':' ')+punctuationNames[mark]+(ending?'.':', ');
  }).replace(/\s+/gu,' ').trim();
}
// Read naturally, then use one measured utterance per punctuation-delimited
// run of words. Commas cue short word boundaries within the same audio stream,
// avoiding a fresh synthesis request (and its leading/trailing silence) per word.
export function dictationPlaybackSteps(sentence) {
  const text=String(sentence??'').trim();
  if(!text)return [];
  const steps=[{text,rate:1,delay:0,kind:'sentence'}];
  const pieces=text.match(/[\p{L}\p{M}\p{N}]+(?:[-’'][\p{L}\p{M}\p{N}]+)*|\.{3}|[,.!?:;…–—„“«»()]/gu)||[];
  let words=[];
  function add(text,kind,rate){
    const previous=steps.at(-1).kind;
    const delay=previous==='sentence'?450:kind==='punctuation'||previous==='punctuation'?200:0;
    steps.push({text,rate,delay,kind});
  }
  function flush(){if(words.length){add(words.join(', '),'words',.86);words=[];}}
  for(const piece of pieces){
    const mark=piece==='...'?punctuationNames['…']:punctuationNames[piece];
    if(mark){flush();add(mark,'punctuation',.94);}
    else {
      // Stay within the existing online speech provider's 200-character limit.
      if(words.length&&[...words,piece].join(', ').length>190)flush();
      words.push(piece);
    }
  }
  flush();
  return steps;
}
export function dictationSentence(sentence) {
  const text=String(sentence??'').trim();
  return {text,spoken:spokenDictation(text),words:(text.match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu)||[]).length};
}
export function dictationAudioId(text) {let h=2166136261;for(const c of text){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
