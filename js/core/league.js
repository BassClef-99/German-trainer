// Shared, deterministic competition rules. All league boundaries use UTC.
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Sapphire', 'Diamond'];
export const MODES = ['verbs', 'translate', 'speak', 'diktat'];
export const XP = {verbs: 2, translate: 10, speak: 12, diktat: 10};
export const DAILY_CAP = 200;
export const QUESTS = [
  {key:'Earn 25 practice XP', target:25, reward:5},
  {key:'Practise 2 different skills', target:2, reward:10},
  {key:'Complete 5 correct activities', target:5, reward:5}
];
export const PODIUM_GEMS = [80,40,20];
export const REWARD_ITEMS = [
  {id:'book',icon:'📚',name:'Bookworm',cost:0},
  {id:'owl',icon:'🦉',name:'Night owl',cost:60},
  {id:'fox',icon:'🦊',name:'Clever fox',cost:100},
  {id:'rocket',icon:'🚀',name:'Rocket learner',cost:150},
  {id:'crown',icon:'👑',name:'Champion crown',cost:220},
  {id:'dragon',icon:'🐉',name:'Legendary dragon',cost:350}
];
export const DAILY_GEMS = 5, QUEST_GEMS = 15;
function allQuests(d){return d.base>=25 && Object.keys(d.modes).length>=2 && Object.keys(d.events).length>=5;}
export function rewards(state){
  if(!state.rewards){
    const days=Object.values(state.weeks).flatMap(Object.values);
    const earned=days.reduce((n,d)=>n+(d.base>0?DAILY_GEMS:0)+(allQuests(d)?QUEST_GEMS:0),0)+state.wins*PODIUM_GEMS[0]+(state.last?.rank>1?PODIUM_GEMS[state.last.rank-1]||0:0);
    state.rewards={gems:earned,earned,owned:['book'],equipped:'book',liveCredits:{},liveWins:0,longest:0};
  }
  const r=state.rewards; let run=0,prev=null;
  const days=Object.entries(state.weeks).flatMap(([w,ds])=>Object.entries(ds)).filter(([k,d])=>d.base>0).map(([k])=>k).sort();
  for(const day of days){run=prev&&addDays(prev,1)===day?run+1:1; r.longest=Math.max(r.longest,run);prev=day;}
  return r;
}
function grant(r,n){r.gems+=n;r.earned+=n;}
export function redeemReward(state,id){const r=rewards(state),item=REWARD_ITEMS.find(x=>x.id===id);if(!item)return false;if(!r.owned.includes(id)){if(r.gems<item.cost)return false;r.gems-=item.cost;r.owned.push(id);}r.equipped=id;return true;}
export function creditLiveRewards(state,id,amount,wins){const r=rewards(state);if(typeof id!=='string'||!id||!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(wins)||wins<0)return 0;const old=r.liveCredits[id]||{amount:0,wins:0};const delta=Math.max(0,amount-old.amount);grant(r,delta);r.liveWins+=Math.max(0,wins-old.wins);r.liveCredits[id]={amount:Math.max(amount,old.amount),wins:Math.max(wins,old.wins)};return delta;}
export function dayKey(now = new Date()) { return now.toISOString().slice(0,10); }
export function weekKey(now = new Date()) { const d = new Date(now); d.setUTCHours(0,0,0,0); d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7); return dayKey(d); }
export function addDays(key, n) { const d = new Date(key+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return dayKey(d); }
export function emptyLeague(now = new Date()) { return {week:weekKey(now), tier:0, total:0, wins:0, weeks:{}, last:null}; }
export function weekXP(state, week = state.week) { return Object.values(state.weeks[week] || {}).reduce((sum,d)=>sum+d.base+d.bonus,0); }
export function dailyProgress(state, now = new Date()) { const d=state.weeks[weekKey(now)]?.[dayKey(now)] || {base:0,bonus:0,events:{},modes:{}}; return {base:d.base,bonus:d.bonus,values:[d.base,Object.keys(d.modes).length,Object.keys(d.events).length],modes:d.modes}; }
export function award(state, events, now = new Date()) {
  const week=weekKey(now), day=dayKey(now);
  if(state.week!==week) return 0;
  const w=state.weeks[week] ||= {};
  const d=w[day] ||= {base:0,bonus:0,events:{},modes:{}};
  const r=rewards(state),hadPractice=d.base>0,hadQuests=allQuests(d);
  let earned=0;
  for(const e of events){
    if(!e || !MODES.includes(e.mode) || typeof e.key!=='string' || !e.key || e.key.length>1500) continue;
    const key=e.mode+'|'+e.key;
    if(Object.hasOwn(d.events,key) || d.base>=DAILY_CAP) continue;
    const points=Math.min(XP[e.mode],DAILY_CAP-d.base);
    d.events[key]=true; d.modes[e.mode]=(d.modes[e.mode]||0)+1; d.base+=points; earned+=points;
  }
  const values=[d.base,Object.keys(d.modes).length,Object.keys(d.events).length];
  const bonus=QUESTS.reduce((sum,q,i)=>sum+(values[i]>=q.target?q.reward:0),0);
  earned+=bonus-d.bonus; d.bonus=bonus; state.total+=earned;
  if(!hadPractice&&d.base>0)grant(r,DAILY_GEMS);
  if(!hadQuests&&allQuests(d))grant(r,QUEST_GEMS);
  rewards(state);
  return earned;
}
export function rankRows(rows) { return [...rows].sort((a,b)=>b.xp-a.xp || String(a.id).localeCompare(String(b.id))); }
export function soloRows(state, now = new Date(), week = state.week) {
  const elapsed=Math.max(0,Math.min(7,(now-new Date(week+'T00:00:00Z'))/86400000));
  const targets=[170,240,315,380,450,535,650,790];
  return rankRows([{id:'solo-you',me:true,xp:weekXP(state,week)},...targets.map((target,i)=>({id:'rival-'+i,me:false,name:'Practice rival {number}',number:i+1,xp:Math.floor((target+state.tier*100)*elapsed/7)}))]);
}
export function finalizeWeek(state, rows, nextWeek) {
  const r=rewards(state); const xp=weekXP(state); const rank=rows.findIndex(r=>r.me)+1;
  if(xp>0 && rank>0){
    const before=state.tier;
    if(rank===1) state.wins++;
    grant(r,PODIUM_GEMS[rank-1]||0);
    if(rows.length>=3 && rank<=Math.min(3,Math.ceil(rows.length/3))) state.tier=Math.min(TIERS.length-1,state.tier+1);
    else if(rows.length>=5 && rank>rows.length-2) state.tier=Math.max(0,state.tier-1);
    state.last={week:state.week,rank,xp,before,tier:state.tier};
  }
  state.week=nextWeek;
  for(const key of Object.keys(state.weeks).sort().slice(0,-12)) delete state.weeks[key];
}
export function rollSolo(state, now = new Date()) { const week=weekKey(now); if(state.week<week) finalizeWeek(state,soloRows(state,new Date(addDays(state.week,7)+'T00:00:00Z')),week); return state; }
