import { dayKey, addDays, rewards } from './league.js';
export const EVENT_GEMS = 200;

export function seasonFromDate(now=new Date()){
  const month=now.getUTCMonth()+1;
  if(month===12||month<=2)return 'winter';
  if(month<=5)return 'spring';
  if(month<=8)return 'summer';
  return 'autumn';
}

export function eventWindow(event, year) {
  const anchor=typeof event.anchor==='string'?event.anchor:event.anchor[year];
  if(!anchor)return null;
  const date=year+'-'+anchor;
  return {id:event.id+'-'+year,year,date,start:addDays(date,-7),end:addDays(date,4),season:seasonFromDate(new Date(date+'T00:00:00Z'))};
}
export function eventSchedule(events, now=new Date()) {
  const today=dayKey(now), year=now.getUTCFullYear();
  return events.map(event=>{
    const windows=[year-1,year,year+1].map(y=>eventWindow(event,y)).filter(Boolean);
    const active=windows.find(w=>w.start<=today&&today<w.end);
    const next=windows.find(w=>w.start>today);
    return {event,window:active||next||null,active:!!active};
  }).sort((a,b)=>Number(b.active)-Number(a.active)||(a.window?.start||'9999').localeCompare(b.window?.start||'9999')||a.event.name.localeCompare(b.event.name));
}
export function activeSeasonEvents(events, now=new Date()){
  return eventSchedule(events, now).filter(row => row.active);
}
// Daily cultural quests: UTC learning windows, no replay rewards.
export const DAILY_EVENT_GEMS = 15;
export const FINAL_DAY_GEMS = 60;
export const GOLD_DAYS = 5;
const dayDistance=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
export function questForDay(event,window,now=new Date()){
  const today=dayKey(now);
  if(!window||today<window.start||today>=window.end)return null;
  const day=dayDistance(window.start,today),total=dayDistance(window.start,window.end),final=day===total-1;
  // Rotate through distinct pairs for the ten ordinary days; finale revisits three key ideas.
  const pairs=[[0,1],[2,3],[4,5],[6,7],[0,3],[1,4],[2,5],[3,6],[4,7],[0,6]];
  const indices=final?[1,5,7]:pairs[day%pairs.length];
  return {today,day:day+1,total,final,indices};
}
export function eventProgress(state,window){
  const old=window&&state.seasonal?.[window.id];
  if(old?.version===3)return old;
  return {version:3,days:{},completed:false,paid:!!old?.paid,legacyStamp:!!(old?.legacyStamp||old?.paid||old?.completed&&old?.version!==2),legacyDue:old?.version===2&&old.completed&&!old.paid?EVENT_GEMS:0};
}
export function completedEventDays(progress){return Object.values(progress.days||{}).filter(d=>d.claimed).length;}
export function dailyEventPrize(progress,quest){
  if(!quest.final)return DAILY_EVENT_GEMS;
  return completedEventDays(progress)+1>=GOLD_DAYS?EVENT_GEMS:FINAL_DAY_GEMS;
}
export function answerEvent(state,event,window,questionIndex,answer,now=new Date()){
  const expected=window&&eventWindow(event,window.year),quest=questForDay(event,expected,now);
  if(!expected||expected.id!==window.id||!quest)return {status:'inactive',gems:0};
  const previous=eventProgress(state,expected),day=previous.days[quest.today]||{answers:[],claimed:false};
  if(day.claimed)return {status:'today',gems:0};
  if(questionIndex!==quest.indices[day.answers.length]||event.questions[questionIndex]?.answer!==answer)return {status:'wrong',gems:0};
  const answers=[...day.answers,questionIndex],finished=answers.length===quest.indices.length;
  const gems=finished?dailyEventPrize(previous,quest):0,gold=finished&&quest.final&&gems===EVENT_GEMS;
  const entry={...previous,version:3,days:{...previous.days,[quest.today]:{answers,claimed:finished,gems}},completed:previous.completed||finished&&quest.final,paid:previous.paid||gold,legacyDue:Math.max(0,(previous.legacyDue||0)-(finished&&quest.final?gems:0)),name:event.name,icon:event.icon,year:expected.year,season:expected.season,end:expected.end};
  (state.seasonal ||= {})[expected.id]=entry;
  if(gems){const r=rewards(state);r.gems+=gems;r.earned+=gems;}
  return {status:finished?(quest.final?'finale':'daily'):'correct',gems,gold,season:expected.season};
}
// Honor prizes promised by the earlier, all-at-once reading edition without paying them twice.
export function settleSeasonalRewards(state,now=new Date()){
  const today=dayKey(now);let gems=0;
  for(const entry of Object.values(state.seasonal||{})){
    if(!entry.end||today<entry.end)continue;
    if(entry.version===2&&entry.completed&&!entry.paid){entry.paid=true;gems+=EVENT_GEMS;}
    if(entry.version===3&&entry.legacyDue>0){gems+=entry.legacyDue;entry.legacyDue=0;entry.paid=true;}
  }
  if(gems){const r=rewards(state);r.gems+=gems;r.earned+=gems;}
  return gems;
}
