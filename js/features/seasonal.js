import { seasonalEvents } from '../data.js';
import { dayKey, addDays } from '../core/league.js';
import { activeSeasonEvents, eventProgress, EVENT_GEMS, DAILY_EVENT_GEMS, FINAL_DAY_GEMS, GOLD_DAYS, questForDay, completedEventDays, dailyEventPrize } from '../core/seasonal.js';
import { uiTranslate, language } from '../core/i18n.js';

export function initSeasonal(competition){
  const $=id=>document.getElementById(id),tr=uiTranslate,dialog=$('seasonalDialog'),opener=$('openSeasonal'),burst=$('seasonBurst'),sound=$('seasonalSound');
  let selected=null,feedback='',renderedDay='',audio=null,soundEnabled=true,celebrationTimer;
  try{soundEnabled=localStorage.getItem('gvt-season-sound')!=='off';}catch{}
  const make=(tag,content,cls)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;if(cls)e.className=cls;return e;};
  const format=date=>new Intl.DateTimeFormat(language.locale==='kab'?'fr':language.locale,{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  const activeRows=()=>activeSeasonEvents(seasonalEvents);
  const palettes={winter:['#93c9ec','#f1f6ff','#c9b1ef','#e5b75b'],spring:['#eaa2b4','#a4bd82','#f1cf83','#cf86b4'],summer:['#e8bc56','#e78962','#83bba7','#7cb6df'],autumn:['#df9852','#b86a4a','#d4ae59','#86a27b']};
  const special={yennayer:['#3d9bc1','#68a05f','#e5c15b','#bb4449'],lunar:['#d24a4b','#eac15d','#f4e4ac','#ea9461'],holi:['#ef699a','#edbf47','#48bba3','#8d78dc'],diwali:['#e7b04d','#dc785a','#9a75ca','#f4dba0'],ramadan:['#5e9d8b','#dbc276','#8d8ccd','#e8e4d1'],christmas:['#52876d','#b95550','#e4bb6c','#f1ead6'],hanukkah:['#6c9bd2','#b9d9ef','#e2b963','#f4f1e5'],matariki:['#6e8ac1','#b8a9d9','#e9d594','#9dccdd']};
  function updateSound(){sound.textContent=soundEnabled?'♪':'♪̸';sound.setAttribute('aria-pressed',String(soundEnabled));sound.setAttribute('aria-label',tr(soundEnabled?'Mute celebration sounds':'Enable celebration sounds'));sound.title=tr(soundEnabled?'Mute celebration sounds':'Enable celebration sounds');}
  sound.addEventListener('click',()=>{soundEnabled=!soundEnabled;try{localStorage.setItem('gvt-season-sound',soundEnabled?'on':'off');}catch{}updateSound();if(!soundEnabled&&audio)audio.suspend().catch(()=>{});});
  function chime(result){
    if(!soundEnabled)return;
    try{
      const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return;
      audio ||= new AudioContext();
      // Called in the answer-click gesture; no network, music or autoplay on load.
      const play=()=>{if(!soundEnabled||audio.state!=='running')return;const notes=result.status==='finale'?[523.25,659.25,783.99,1046.50,1318.51]:result.gems?[523.25,659.25,880]:[659.25,880];const start=audio.currentTime+.015;
        notes.forEach((frequency,i)=>{const t=start+i*.095,osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.075,t+.018);gain.gain.exponentialRampToValueAtTime(.0001,t+.38);osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.40);osc.onended=()=>{osc.disconnect();gain.disconnect();};});};
      if(audio.state==='running')play();else audio.resume().then(play).catch(()=>{});
    }catch{}
  }
  function stopCelebration(){clearTimeout(celebrationTimer);burst.classList.remove('is-active');burst.replaceChildren();}
  function celebrate(event,season,result){
    stopCelebration();chime(result);
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const colors=special[event.id]||palettes[season]||palettes.autumn,final=result.status==='finale';
    burst.dataset.finale=String(final);
    const halo=make('div',undefined,'season-celebration-halo');halo.style.setProperty('--accent',colors[0]);
    const medallion=make('div',undefined,'season-celebration-medallion');medallion.style.setProperty('--accent',colors[2]);
    medallion.append(make('span',event.icon,'season-celebration-icon'),make('strong',tr(final?'Finale completed!':result.gems?'Daily prize earned!':'Correct!')),make('small',result.gems?'+'+result.gems+' 💎':event.name));
    burst.append(halo);
    // A radial, event-colored shower with a few illustrated cultural symbols.
    const count=final?40:24;
    for(let i=0;i<count;i++){
      const angle=2*Math.PI*i/count+(Math.random()-.5)*.24,radius=75+Math.random()*85;
      const piece=make('span',i%8===0?event.icon:undefined,'season-confetti'+(i%8===0?' symbol':i%3===0?' dot':''));
      piece.style.setProperty('--dx',`${Math.cos(angle)*radius}px`);piece.style.setProperty('--dy',`${Math.sin(angle)*radius}px`);piece.style.setProperty('--fall',`${Math.sin(angle)*radius+55}px`);piece.style.setProperty('--spin',`${(i%2?1:-1)*(130+Math.random()*250)}deg`);piece.style.setProperty('--color',colors[i%colors.length]);piece.style.setProperty('--delay',`${(i%5)*.035}s`);burst.append(piece);
    }
    burst.append(medallion);void burst.offsetWidth;burst.classList.add('is-active');
    celebrationTimer=setTimeout(stopCelebration,2800);
  }
  function renderSummary(){
    const active=activeRows(),row=active[0];opener.hidden=!row;
    if(!row){if(dialog.open)dialog.close();return;}
    $('seasonalIcon').textContent=row.event.icon;$('seasonalHeadline').textContent=row.event.name;
    const p=eventProgress(competition.seasonalState(),row.window),q=questForDay(row.event,row.window),done=p.days[q.today]?.claimed;
    $('seasonalSubtitle').textContent=active.length>1?tr('{count} active events',{count:active.length}):tr('Day {day}/{total} · {status}',{day:q.day,total:q.total,status:tr(done?'Daily prize collected':q.final?'Final day':'New daily quest')});
    $('seasonalCount').textContent=done?'✓':`${dailyEventPrize(p,q)} 💎`;
  }
  function showList(){
    selected=null;feedback='';$('seasonalList').hidden=false;$('seasonalExercise').hidden=true;$('seasonalList').replaceChildren();
    const rows=activeRows(),state=competition.seasonalState(),group=make('section');group.append(make('h4',tr('Active events')));
    for(const row of rows){const p=eventProgress(state,row.window),q=questForDay(row.event,row.window),done=p.days[q.today]?.claimed,button=make('button',undefined,'seasonal-list-row');button.type='button';const icon=make('span',row.event.icon,'seasonal-icon');icon.setAttribute('aria-hidden','true');const copy=make('span',undefined,'seasonal-copy');copy.append(make('strong',row.event.name),make('small',row.event.region+' · '+tr('Day {day}/{total}',{day:q.day,total:q.total})));const meta=make('span',done?'✓':`${dailyEventPrize(p,q)} 💎`,'seasonal-meta');button.append(icon,copy,meta);button.addEventListener('click',()=>{selected=row.event.id;feedback='';renderExercise();$('seasonalBack').focus();});group.append(button);}
    $('seasonalList').append(group);
  }
  function renderExercise(){
    const row=activeRows().find(r=>r.event.id===selected);if(!row)return showList();
    const {event,window}=row,p=eventProgress(competition.seasonalState(),window),q=questForDay(event,window),today=p.days[q.today]||{answers:[],claimed:false};
    $('seasonalList').hidden=true;$('seasonalExercise').hidden=false;$('seasonalEventTitle').textContent=event.icon+' '+event.name;$('seasonalRegion').textContent=event.region+' · '+tr('Event ends {date}',{date:format(addDays(window.end,-1))});
    const track=$('seasonalJourney');track.replaceChildren();
    for(let i=0;i<q.total;i++){const key=addDays(window.start,i),claimed=p.days[key]?.claimed,step=make('span',claimed?'✓':i===q.total-1?'🎁':String(i+1),'seasonal-day'+(claimed?' claimed':'')+(key===q.today?' today':key>q.today?' future':claimed?'':' missed'));step.title=format(key)+(claimed?' · '+tr('Daily prize collected'):'');if(key===q.today)step.setAttribute('aria-current','date');track.append(step);}
    $('seasonalDescription').textContent=event.description;
    $('seasonalProgress').textContent=tr('Day {day}/{total} · {count} days completed',{day:q.day,total:q.total,count:completedEventDays(p)});
    $('seasonalPrize').textContent=tr('Daily prize: {daily} gems · Finale: {base}–{final} gems',{daily:DAILY_EVENT_GEMS,base:FINAL_DAY_GEMS,final:EVENT_GEMS})+' · '+tr('Complete at least {days} days including the finale for gold.',{days:GOLD_DAYS});
    $('seasonalFeedback').textContent=feedback;
    const questions=$('seasonalQuestions');questions.replaceChildren();
    if(today.claimed){questions.append(make('p',tr(q.final?'Finale completed!':'Daily prize collected. Come back tomorrow.'),'seasonal-reward-ready'));return;}
    const index=q.indices[today.answers.length],question=event.questions[index];if(!question)return;
    questions.append(make('p',tr('Question {number} of {total}',{number:today.answers.length+1,total:q.indices.length})+' · '+dailyEventPrize(p,q)+' 💎','seasonal-meta'),make('p',question.prompt,'seasonal-prompt'));
    const choices=make('div',undefined,'seasonal-options'),options=[...question.options],shift=(event.id.length+index+q.day)%options.length;options.push(...options.splice(0,shift));
    for(const option of options){const b=make('button',option);b.type='button';b.addEventListener('click',()=>{
      if(option!==question.answer){feedback=tr('Try again.');$('seasonalFeedback').textContent=feedback;b.disabled=true;return;}
      const result=competition.recordSeasonal(event,window,index,option);
      if(['correct','daily','finale'].includes(result.status)){feedback=result.gems?tr('You earned {gems} gems!',{gems:result.gems})+(result.gold?' · '+tr('Gold passport stamp'):''):tr('Correct!');celebrate(event,result.season||window.season,result);}else{feedback=tr('Event progress updated.');}
      renderSummary();renderExercise();$('seasonalFeedback').focus();
    });choices.append(b);}questions.append(choices);
  }
  opener.addEventListener('click',()=>{if(!activeRows().length){renderSummary();return;}showList();dialog.showModal();opener.setAttribute('aria-expanded','true');});$('seasonalClose').addEventListener('click',()=>dialog.close());$('seasonalBack').addEventListener('click',()=>{stopCelebration();showList();$('seasonalClose').focus();});dialog.addEventListener('close',()=>{stopCelebration();opener.setAttribute('aria-expanded','false');opener.focus({preventScroll:true});});
  function refresh(){renderedDay=dayKey();updateSound();renderSummary();if(dialog.open){if(selected)renderExercise();else showList();}}
  window.addEventListener('storage',e=>{if(e.key==='gvt-league-v1')refresh();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});setInterval(()=>{if(renderedDay!==dayKey())refresh();},60000);refresh();return {refresh};
}
