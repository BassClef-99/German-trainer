import { sharedAudioClip } from '../core/shared-audio.js';
import { dictations, dictationTitles, dictationAudio } from '../data.js';
import { storage } from '../core/state.js';
import { speakGerman, stopAudio } from '../core/speech.js';
import { label, language, appPhrase, uiTranslate } from '../core/i18n.js';
import { gradeDictation, nextDictation, dictationParts, dictationPlaybackSteps, dictationAudioId } from '../core/dictation.js';
export function initDictation({recordSkillActivity, level}) {
  const $=id=>document.getElementById(id);
  const answer=$('dictationAnswer'), hear=$('listenDictation'), check=$('checkDictation'), redo=$('redoDictation');
  const feedback=$('dictationFeedback'), correction=$('dictationCorrection'), encouragement=$('dictationEncouragement');
  const list=$('dictationList'), library=$('dictationLibrary'), exercise=$('dictationExercise'), prev=$('dictationPrevPart'), next=$('dictationNextPart'), play=$('dictationPlayPart');
  const key='gvt-dictation-passage-drafts-v2';
  const review=$('dictationReview'), paper=$('dictationPaper'), mistakes=$('dictationMistakes');
  let libraryOpen=true, sentence='', activeLevel='', playing='', generation=0, passed=false, phrase='', part=0, parts=[];
  function completed(){return new Set(storage.get('gvt-dictation-completed',[]));}
  function itemKey(item){return activeLevel+'|'+item;}
  function save(){if(!sentence)return;const drafts=storage.get(key,{selected:{},items:{}});drafts.selected[activeLevel]=sentence;drafts.items[itemKey(sentence)]={answer:answer.value,passed,part};storage.set(key,drafts);}
  function audioButton(on){playing=on;label(hear,on==='full'?'■ Stop':'🔊 Hear full text');label(play,on==='part'?'■ Stop':'▶ Hear sentence');hear.setAttribute('aria-pressed',String(on==='full'));play.setAttribute('aria-pressed',String(on==='part'));}
  let cancelGap=null;
  function stop(){generation++;cancelGap?.();if(playing)stopAudio();audioButton('');label($('dictationStatus'),'');}
  function clipFor(text){return sharedAudioClip(text)||dictationAudio[dictationAudioId(text)]||undefined;}
  function showEncouragement(value){phrase=value;encouragement.lang=language.locale;encouragement.dir=language.locale==='ar'?'rtl':'ltr';encouragement.replaceChildren(document.createTextNode(appPhrase(value)));const signature=document.createElement('span');signature.className='signature';signature.textContent=appPhrase('signature');encouragement.append(signature);encouragement.classList.remove('hidden');}
  function clearFeedback(){feedback.classList.add('hidden');review.classList.add('hidden');paper.classList.remove('reviewed');correction.replaceChildren();mistakes.replaceChildren();encouragement.classList.add('hidden');phrase='';}
  function editAnswer(){if(passed)return;clearFeedback();answer.focus();}
  review.addEventListener('click',editAnswer);$('dictationEdit').addEventListener('click',editAnswer);review.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();editAnswer();}});
  function controls(){answer.readOnly=passed;label(check,passed?'Next':'Check my German');document.querySelectorAll('#dictationPractice [data-char]').forEach(b=>b.disabled=passed);}
  function position(){const items=dictations[activeLevel]||[];label($('dictationPosition'),'{done} / {total} completed',{done:items.filter(item=>completed().has(itemKey(item))).length,total:items.length});label($('dictationPart'),'Sentence {current} / {total}',{current:parts.length?part+1:0,total:parts.length});prev.disabled=part===0;next.disabled=part>=parts.length-1;play.disabled=!parts.length;}
  function populate(){
    const items=dictations[activeLevel]||[], titles=dictationTitles[activeLevel]||[], done=completed(), drafts=storage.get(key,{items:{}}).items||{};
    list.replaceChildren();
    items.forEach((item,i)=>{
      const li=document.createElement('li'), button=document.createElement('button'), number=document.createElement('span'), main=document.createElement('span'), title=document.createElement('strong'), meta=document.createElement('span'), arrow=document.createElement('span');
      button.type='button';button.className='dictation-list-item';button.dataset.index=String(i);
      number.className='dictation-list-number';number.textContent=String(i+1).padStart(2,'0');number.setAttribute('aria-hidden','true');
      main.className='dictation-list-main';title.lang='de';title.dir='ltr';title.textContent=titles[i]||String(i+1);
      meta.className='dictation-list-meta';meta.textContent=uiTranslate('{count} words',{count:item.split(/\s+/u).length});
      const isDone=done.has(itemKey(item)), hasDraft=!!drafts[itemKey(item)]?.answer?.trim();
      if(isDone||hasDraft){const state=document.createElement('span');state.className=isDone?'dictation-done':'dictation-draft';state.textContent=(isDone?'✓ ':'')+uiTranslate(isDone?'Completed':'Saved draft');meta.append(state);}
      arrow.className='dictation-list-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
      main.append(title,meta);button.append(number,main,arrow);li.append(button);list.append(li);
      button.addEventListener('click',()=>{load(item);$('dictationTextTitle').focus();});
    });
  }
  function showLibrary(focus=false){stop();libraryOpen=true;exercise.classList.add('hidden');library.classList.remove('hidden');populate();position();if(focus){const index=(dictations[activeLevel]||[]).indexOf(sentence);const selected=list.children[index]?.children[0];(selected||$('dictationLibraryTitle')).focus();}}
  function load(item, reset=false){if(!item)return;stop();sentence=item;const saved=reset?{}:storage.get(key,{items:{}}).items[itemKey(item)]||{};parts=dictationParts(item);part=Math.max(0,Math.min(parts.length-1,Number(saved.part)||0));answer.value=saved.answer||'';passed=!!saved.passed&&gradeDictation(answer.value,item).correct;clearFeedback();controls();const items=dictations[activeLevel]||[], index=items.indexOf(item);$('dictationTextTitle').textContent=dictationTitles[activeLevel]?.[index]||'';label($('dictationTextMeta'),'{count} words',{count:item.split(/\s+/u).length});libraryOpen=false;library.classList.add('hidden');exercise.classList.remove('hidden');position();if(passed)showEncouragement('great');save();}
  function render(){stop();activeLevel=level();$('dictationLevel').textContent=activeLevel;sentence='';parts=[];part=0;showLibrary();}
  $('dictationBack').addEventListener('click',()=>showLibrary(true));
  function waitForGap(ms,token){
    if(token!==generation)return Promise.resolve(false);
    if(!ms)return Promise.resolve(true);
    return new Promise(resolve=>{
      const finish=()=>{clearTimeout(timer);cancelGap=null;resolve(token===generation);};
      const timer=setTimeout(finish,ms);cancelGap=finish;
    });
  }
  async function speak(text, token, rate, prefetchText){
    // Keep whole sentences together and prefer available high-quality German audio.
    return speakGerman(text,status=>{if(token===generation)label($('dictationStatus'),status);},error=>{if(token===generation)label($('dictationStatus'),error);},{rate,preferNatural:true,wholeSentence:true,clip:clipFor(text),prefetchText});
  }
  async function playback(mode){
    if(playing===mode){stop();return;}
    stop();if(!parts.length||libraryOpen)return;
    const token=++generation;audioButton(mode);
    try{
      if(mode==='full'){
        // Listen to the story with its original punctuation and natural cadence.
        const clip=clipFor(sentence);
        if(clip){
          if(await speakGerman(sentence,status=>{if(token===generation)label($('dictationStatus'),status);},()=>{},{rate:.94,preferNatural:true,wholeSentence:true,clip}))return;
          if(token!==generation)return;
        }
        for(let i=0;i<parts.length;i++){if(token!==generation||!await speak(parts[i],token,.94,parts[i+1]))break;}
      }else{
        // A natural sentence, then closely spaced words in continuous runs.
        // Punctuation is spoken separately; navigation stays manual.
        const steps=dictationPlaybackSteps(parts[part]);
        for(let i=0;i<steps.length;i++){
          const step=steps[i];
          if(token!==generation||(step.delay&&!await waitForGap(step.delay,token)))break;
          if(token!==generation)break;
          if(!await speak(step.text,token,step.rate,steps[i+1]?.text))break;
        }
      }
    }
    catch{if(token===generation)label($('dictationStatus'),'German audio could not be loaded.');}
    finally{if(token===generation)audioButton('');}
  }
  hear.addEventListener('click',()=>playback('full'));play.addEventListener('click',()=>playback('part'));
  function movePart(delta){stop();part=Math.max(0,Math.min(parts.length-1,part+delta));position();save();}
  prev.addEventListener('click',()=>movePart(-1));next.addEventListener('click',()=>movePart(1));
  
  function submit(){if(!sentence||libraryOpen)return;if(passed){const items=dictations[activeLevel], item=nextDictation(items,sentence,completed(),activeLevel);const alreadyDone=!!storage.get(key,{items:{}}).items[itemKey(item)]?.passed;load(item,alreadyDone);answer.focus();return;}if(!answer.value.trim()){label($('dictationStatus'),'Write or speak an answer first.');answer.focus();return;}stop();const result=gradeDictation(answer.value,sentence);clearFeedback();if(result.correct){passed=true;controls();showEncouragement('great');save();recordSkillActivity(null,null,itemKey(sentence));populate();position();return;}
    label($('dictationResult'),'{count} corrections · Review and try again.',{count:result.errors});feedback.classList.remove('hidden');
    // Same red-pen marks and notebook review as Translate, based on the
    // exact target text rather than a translation or grammar service.
    for(const [i,entry] of result.corrections.entries()){
      const word=entry.actual||entry.expected;
      if(i&&!/^[,.!?;:]$/u.test(word))correction.append(document.createTextNode(' '));
      if(entry.kind==='correct'){correction.append(document.createTextNode(entry.expected));continue;}
      const group=document.createElement('span');
      if(entry.kind==='missing'){
        group.className='teacher-insert';const fix=document.createElement('span'), caret=document.createElement('span');fix.className='teacher-insert-fix';fix.textContent=entry.expected;caret.className='teacher-caret';caret.textContent='⌃';group.append(fix,caret);
      }else{
        group.className='teacher-word wrong'+(entry.kind==='extra'?' teacher-delete':'');const original=document.createElement('span'),fix=document.createElement('span');original.className='teacher-original';original.textContent=entry.actual;fix.className='teacher-fix';fix.textContent=entry.expected||'×';group.append(original,fix);
      }
      correction.append(group);
      const li=document.createElement('li'), change=document.createElement('strong'), note=document.createElement('span');li.className='teacher-explanation-item';change.className='teacher-explanation-change';change.textContent=entry.kind==='missing'?'+ '+entry.expected:entry.actual+' → '+(entry.expected||'×');note.className='teacher-explanation';
      const punctuation=/^[^\p{L}\p{N}]+$/u;
      const reason=punctuation.test(entry.expected||entry.actual)?'Check punctuation.':entry.kind==='missing'?'Missing word.':entry.kind==='extra'?'Extra word.':entry.actual.toLocaleLowerCase('de')===entry.expected.toLocaleLowerCase('de')?'Check capitalization.':'Check spelling or word choice.';
      label(note,reason);li.append(change,note);mistakes.append(li);
    }
    paper.classList.add('reviewed');review.classList.remove('hidden');$('dictationNotes').open=false;
    showEncouragement('keepGoing');save();}
  check.addEventListener('click',submit);
  redo.addEventListener('click',()=>{load(sentence,true);answer.focus();});
  answer.addEventListener('input',()=>{clearFeedback();save();});
  answer.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();submit();}});
  document.querySelectorAll('#dictationPractice [data-char]').forEach(b=>{b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>{if(passed||libraryOpen)return;if(paper.classList.contains('reviewed'))editAnswer();answer.setRangeText(b.dataset.char,answer.selectionStart,answer.selectionEnd,'end');clearFeedback();save();answer.focus({preventScroll:true});});});
  return {render,stop,refresh(){if(!activeLevel)return;if(libraryOpen){populate();position();return;}if(sentence){audioButton(playing);controls();position();if(phrase)showEncouragement(phrase);}}};
}
