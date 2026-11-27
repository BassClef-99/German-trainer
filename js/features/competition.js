import { answerEvent, settleSeasonalRewards } from '../core/seasonal.js';
import { storage } from '../core/state.js';
import { uiTranslate } from '../core/i18n.js';
import { TIERS, QUESTS, DAILY_CAP, XP, emptyLeague, dayKey, weekKey, addDays, weekXP, dailyProgress, award, soloRows, rollSolo, rewards, redeemReward, creditLiveRewards, REWARD_ITEMS } from '../core/league.js';
export function initCompetition(){
  const $=id=>document.getElementById(id), tr=uiTranslate;
  const KEY='gvt-league-v1', AUTH='gvt-league-auth-v1', QUEUE='gvt-league-queue-v1';
  const state=()=>rollSolo(storage.get(KEY,null)||emptyLeague());
  let auth=storage.get(AUTH,null), online=null, busy=false, available=false;
  const name=$('leaderboardName'); name.value=storage.get('gvt-player-name','');
  name.addEventListener('change',()=>{storage.set('gvt-player-name',name.value.trim().slice(0,24)); if(auth) sync(); render();});
  const dialog=$('competition'), opener=$('openLeague');
  let returnToPractice=false, lastOpener=opener, view='rankings';
  const rewardOpener=$('openRewards');
  function showView(next){view=next;const isReward=view==='rewards';$('rankingsView').hidden=isReward;$('rewardsView').hidden=!isReward;$('showRankings').setAttribute('aria-pressed',String(!isReward));$('showRewards').setAttribute('aria-pressed',String(isReward));$('leaderboardTitle').textContent=tr(isReward?'Reward collection':'Study leagues');dialog.querySelector('.league-dialog-body').scrollTop=0;}
  function openLeague(next='rankings',trigger=opener){if(!dialog.open){returnToPractice=false;lastOpener=trigger;showView(next);dialog.showModal();trigger.setAttribute('aria-expanded','true');}}
  opener.addEventListener('click',()=>openLeague());rewardOpener.addEventListener('click',()=>openLeague('rewards',rewardOpener));
  $('showRankings').addEventListener('click',()=>showView('rankings'));$('showRewards').addEventListener('click',()=>showView('rewards'));
  $('closeLeague').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{opener.setAttribute('aria-expanded','false');rewardOpener.setAttribute('aria-expanded','false');if(returnToPractice){returnToPractice=false;const title=$('learningModesTitle');title.focus({preventScroll:true});title.scrollIntoView({block:'start',behavior:'auto'});}else lastOpener.focus({preventScroll:true});});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.querySelector('.league-practice-link').addEventListener('click',e=>{e.preventDefault();returnToPractice=true;dialog.close();});
  const openFromHash=()=>{if(location.hash==='#competition')openLeague();};
  window.addEventListener('hashchange',openFromHash);
  const api=new URL('./api/league',document.baseURI).href;
  const hosted=/^https?:$/.test(location.protocol);
  function text(id,value){$(id).textContent=value;}
  function local(){const s=state();rewards(s);const gift=settleSeasonalRewards(s);if(gift){const toast=$('leagueToast');toast.textContent=tr('Seasonal gift: +{gems} gems',{gems:gift});toast.classList.add('visible');clearTimeout(local.giftTimer);local.giftTimer=setTimeout(()=>toast.classList.remove('visible'),4500);}if(auth&&online){const me=online.rows?.find(r=>r.me);if(me)creditLiveRewards(s,me.id,online.livePrize,online.liveTitles);} storage.set(KEY,s);return s;}
  function renderRewards(s,progress,completed){const r=rewards(s);text('dashboardGems',r.gems);text('rewardGems',r.gems);const avatar=REWARD_ITEMS.find(x=>x.id===r.equipped)||REWARD_ITEMS[0];text('dashboardRewardAvatar',avatar.icon);text('rewardDailyStatus',tr(progress.base>0?'Collected':'Available today'));text('rewardQuestStatus',tr(completed===QUESTS.length?'Collected':'Available today'));
    const shop=$('rewardShop');const focusId=shop.contains(document.activeElement)?document.activeElement.dataset.rewardId:null;shop.replaceChildren();for(const item of REWARD_ITEMS){const card=document.createElement('div');card.className='reward-item';const icon=document.createElement('span');icon.className='reward-icon';icon.textContent=item.icon;const title=document.createElement('strong');title.textContent=tr(item.name);const button=document.createElement('button');button.type='button';button.dataset.rewardId=item.id;const owned=r.owned.includes(item.id),equipped=r.equipped===item.id;button.textContent=equipped?tr('Equipped'):owned?tr('Equip'):item.cost+' 💎';button.disabled=equipped||(!owned&&r.gems<item.cost);button.setAttribute('aria-label',tr(item.name)+' · '+button.textContent);button.addEventListener('click',()=>{const fresh=local();if(redeemReward(fresh,item.id)){storage.set(KEY,fresh);render();text('rewardFeedback',tr('{item} equipped',{item:tr(item.name)}));}});card.append(icon,title,button);shop.append(card);}
    if(focusId){const b=shop.querySelector('[data-reward-id="'+focusId+'"]');if(b&&!b.disabled)b.focus({preventScroll:true});else $('showRewards').focus({preventScroll:true});}
    const badges=$('rewardBadges');badges.replaceChildren();const items=[['🌱','First steps',s.total,50],['⭐','Dedicated learner',s.total,500],['🔥','7-day practice streak',r.longest,7],['🏅','30-day practice streak',r.longest,30],['🏆','Solo league champion',s.wins,1],['👑','Live league champion',r.liveWins,1]];for(const [icon,name,value,target] of items){const card=document.createElement('div');card.className='reward-item reward-badge'+(value>=target?' unlocked':'');const pict=document.createElement('span');pict.className='reward-icon';pict.textContent=icon;const title=document.createElement('strong');title.textContent=tr(name);const meter=document.createElement('progress');meter.max=target;meter.value=Math.min(value,target);meter.setAttribute('aria-label',tr(name));const status=document.createElement('small');status.textContent=value>=target?'✓ '+tr('Unlocked'):Math.min(value,target)+' / '+target;card.append(pict,title,meter,status);badges.append(card);}}

  function renderStamps(s){const list=$('seasonalStamps');list.replaceChildren();const stamps=Object.values(s.seasonal||{}).filter(x=>(x.version===2||x.version===3)?(x.paid||x.legacyStamp):x.completed);if(!stamps.length){const p=document.createElement('p');p.textContent=tr('Complete a world event to earn your first stamp.');list.append(p);}for(const stamp of stamps){const card=document.createElement('div');card.className='reward-item reward-badge unlocked';const icon=document.createElement('span');icon.className='reward-icon';icon.textContent=stamp.icon; if(stamp.paid)card.classList.add('gold-passport-stamp');const title=document.createElement('strong');title.textContent=stamp.name;const year=document.createElement('small');year.textContent=String(stamp.year)+(stamp.paid?' · '+tr('Gold passport stamp'):'');card.append(icon,title,year);list.append(card);}}
  function recordSeasonal(event,window,index,answer){const s=local();const result=answerEvent(s,event,window,index,answer);storage.set(KEY,s);render();return result;}
  function formatCountdown(end){const ms=Math.max(0,new Date(end+'T00:00:00Z')-Date.now());return tr('{days}d {hours}h {minutes}m left',{days:Math.floor(ms/86400000),hours:Math.floor(ms/3600000)%24,minutes:Math.floor(ms/60000)%60});}
  function render(){
    const s=local(), live=!!(auth&&online&&online.week===weekKey()), board=live?online:null;
    const progress=dailyProgress(s), rows=board?.rows||soloRows(s), tier=board?.tier??s.tier, xp=board?.xp??weekXP(s);
    const rank=rows.findIndex(r=>r.me)+1;
    text('leagueTitle',tr('{tier} League',{tier:tr(TIERS[tier])}));
    text('leaderboardStatus',live?tr('Live players'):tr('Solo league · simulated rivals'));
    text('leagueTime',formatCountdown(addDays(weekKey(),7)));
    text('leagueXP',xp+' XP');text('dashboardLeagueXP',xp+' XP');text('leagueRank',rank?'#'+rank:'—');text('leagueWins',board?.wins??s.wins);
    text('leagueTotal',s.total+' XP'); text('leagueDaily',tr('{xp} / {cap} practice XP today',{xp:progress.base,cap:DAILY_CAP}));
    const first=rows[0]?.xp||0;
    text('leagueTarget',rank===1&&xp>0?tr('You are in first place!'):tr('{xp} XP to take first place',{xp:Math.max(1,first-xp+1)}));
    text('dashboardLeagueTitle',$('leagueTitle').textContent);
    text('dashboardLeagueStatus',$('leaderboardStatus').textContent);
    text('dashboardLeagueRank',$('leagueRank').textContent);
    text('dashboardLeagueTarget',$('leagueTarget').textContent);
    text('dashboardLeagueTime',$('leagueTime').textContent);
    text('dashboardLeagueEmblem',['🥉','🥈','🥇','💠','💎'][tier]);
    dialog.querySelector('.league-emblem').textContent=$('dashboardLeagueEmblem').textContent;
    const completed=QUESTS.filter((q,i)=>progress.values[i]>=q.target).length;
    renderRewards(s,progress,completed);renderStamps(s);text('leaderboardTitle',tr(view==='rewards'?'Reward collection':'Study leagues'));
    text('dashboardLeagueQuests',completed+'/'+QUESTS.length);
    $('dashboardQuestMeter').value=completed;
    const last=board?.last||(!live?s.last:null);
    text('leagueLast',last?tr('Last active week: #{rank} · {xp} XP',{rank:last.rank,xp:last.xp}):tr('A fresh league starts every Monday (UTC).'));
    const track=$('leagueTierTrack');track.replaceChildren();TIERS.forEach((label,i)=>{const step=document.createElement('span');step.textContent=tr(label);step.className=i===tier?'active':i<tier?'passed':'';if(i===tier)step.setAttribute('aria-current','step');track.append(step);});
    const days=$('leagueWeekDays');days.replaceChildren();for(let i=0;i<7;i++){const key=addDays(weekKey(),i),day=document.createElement('span'),active=!!s.weeks[weekKey()]?.[key]?.base;day.textContent=new Intl.DateTimeFormat(document.documentElement.lang||'en',{weekday:'narrow',timeZone:'UTC'}).format(new Date(key+'T00:00:00Z'));day.className=(active?'active ':'')+(key===dayKey()?'today':'');day.title=key+(active?' ✓':'');days.append(day);}
    const quests=$('leagueQuests');quests.replaceChildren();
    QUESTS.forEach((q,i)=>{const value=Math.min(q.target,progress.values[i]);const row=document.createElement('div');row.className='league-quest';const title=document.createElement('span');title.textContent=tr(q.key);const reward=document.createElement('b');reward.textContent=value===q.target?'✓ +'+q.reward+' XP':'+'+q.reward+' XP';const meter=document.createElement('progress');meter.max=q.target;meter.value=value;meter.setAttribute('aria-label',tr(q.key));const count=document.createElement('small');count.textContent=value+'/'+q.target;row.append(title,reward,meter,count);quests.append(row);});
    const list=$('leaderboardList');list.replaceChildren();
    rows.forEach((r,i)=>{const li=document.createElement('li');li.classList.toggle('league-me',!!r.me);const pos=document.createElement('span');pos.className='league-position';pos.textContent=['🥇','🥈','🥉'][i]||String(i+1);const who=document.createElement('span');who.textContent=r.me?((REWARD_ITEMS.find(x=>x.id===rewards(s).equipped)?.icon||'📚')+' '+(name.value.trim()||tr('You'))+(name.value.trim()?' · '+tr('You'):'')):r.number?tr(r.name,{number:r.number}):r.name;const points=document.createElement('strong');points.textContent=r.xp+' XP';li.append(pos,who,points);list.append(li);});
    $('leagueJoin').hidden=!available||!!auth; $('leagueLeave').hidden=!auth;
    text('leagueConnection',live?tr('Live XP starts when you join. Daily quests shown here track your personal progress.'):auth?tr('Live league unavailable. Showing solo progress; queued scores sync on reconnect today.'):available?tr('Join to compete against real learners.'):tr('Solo mode works offline. Live competition requires the league server.'));
  }
  async function request(method='GET',body){const res=await fetch(api,{method,signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('League unavailable');return res.json();}
  async function sync(){if(!hosted||busy)return;busy=true;try{if(auth){const pending=storage.get(QUEUE,[]).filter(item=>item.day===dayKey()).slice(0,12);const sent=pending.map(item=>item.id);const activeAuth=auth;const result=await request('POST',{action:'sync',day:dayKey(),name:name.value.trim(),events:pending.flatMap(item=>item.events)});if(auth!==activeAuth)return;online=result;storage.set(QUEUE,storage.get(QUEUE,[]).filter(item=>item.day===dayKey()&&!sent.includes(item.id)));available=true;}else{const result=await request();available=result.available===true;}}catch{online=null;available=false;}finally{busy=false;render();}}
  $('leagueJoin').addEventListener('click',async()=>{if(busy)return;busy=true;try{const data=await request('POST',{action:'join',name:name.value.trim()||'Learner'});auth=data.token;storage.set(AUTH,auth);online=data.board;available=true;}catch{available=false;}finally{busy=false;render();}});
  $('leagueLeave').addEventListener('click',()=>{if(busy)return;auth=null;online=null;storage.set(AUTH,null);storage.set(QUEUE,[]);render();sync();});
  function record(events){const s=local();const before=rewards(s).gems;const gained=award(s,events);const gems=rewards(s).gems-before;storage.set(KEY,s);if(auth&&events.length){const queue=storage.get(QUEUE,[]).filter(item=>item.day===dayKey());queue.push({id:Date.now()+'-'+Math.random(),day:dayKey(),events});storage.set(QUEUE,queue);sync();}if(gained){const toast=$('leagueToast');toast.textContent='+'+gained+' XP'+(gems?'  ·  +'+gems+' 💎':'');toast.classList.add('visible');clearTimeout(record.timer);record.timer=setTimeout(()=>toast.classList.remove('visible'),2400);}render();return gained;}
  window.addEventListener('online',sync);window.addEventListener('storage',e=>{if(e.key===KEY)render();});document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();sync();}});setInterval(()=>{render();sync();},60000);
  render();sync();openFromHash();return {record,refresh:render,seasonalState:state,recordSeasonal};
}
