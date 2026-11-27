// Optional same-origin multiplayer host. Run with Node 22+.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {emptyLeague,dayKey,weekKey,weekXP,award,rankRows,finalizeWeek,PODIUM_GEMS} from '../js/core/league.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const readData=name=>JSON.parse(fs.readFileSync(path.join(root,'js','data',name+'.json'),'utf8'));
const lexicon=readData('verbs-lexicon'), translations=readData('translations'), readings=readData('readings'), dictations=readData('dictations');
const validDictation=new Set([dictations,readData('dictations-legacy')].flatMap(bank=>Object.entries(bank).flatMap(([level,items])=>items.map(item=>level+'|'+item))));
const validTranslation=new Set(Object.entries(translations).flatMap(([level,items])=>items.map(item=>level+'|'+item.source.trim())));
const validReading=new Set(Object.entries(readings).flatMap(([level,items])=>items.map(item=>level+'|'+item)));
const tenses=new Set(['Präsens','Präteritum','Perfekt','Plusquamperfekt','Futur I','Futur II','Konjunktiv I','Konjunktiv II','Imperativ']);
const people=new Set(['ich','du','er/sie/es','wir','ihr','sie / Sie']);
function validEvent(e){if(!e||typeof e.key!=='string')return false;if(e.mode==='translate')return validTranslation.has(e.key);if(e.mode==='diktat')return validDictation.has(e.key);if(e.mode==='speak')return validReading.has(e.key);if(e.mode==='verbs'){const [verb,tense,person,...rest]=e.key.split('|');return !rest.length&&Object.hasOwn(lexicon,verb)&&tenses.has(tense)&&people.has(person);}return false;}
const dataFile=process.env.LEAGUE_DATA || path.join(root,'server','league-data.json');
let db={players:{}};
if(fs.existsSync(dataFile)) db=JSON.parse(fs.readFileSync(dataFile,'utf8'));
const hash=s=>createHash('sha256').update(s).digest('hex');
const save=()=>{fs.mkdirSync(path.dirname(dataFile),{recursive:true});fs.writeFileSync(dataFile+'.tmp',JSON.stringify(db),{mode:0o600});fs.renameSync(dataFile+'.tmp',dataFile);};
const sanitizeName=value=>String(value||'Learner').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,24)||'Learner';
function rollover(){const now=weekKey(),players=Object.values(db.players),old=players.filter(p=>p.state.week<now);if(!old.length)return;const snapshots=old.map(p=>({p,week:p.state.week,tier:p.state.tier,xp:weekXP(p.state)}));for(const x of snapshots){const rows=rankRows(snapshots.filter(y=>y.week===x.week&&y.tier===x.tier&&y.xp>0).map(y=>({id:y.p.id,me:y.p===x.p,xp:y.xp})));const rank=rows.findIndex(r=>r.me)+1;if(rows.length>=3&&rank>0&&rank<=3){x.p.livePrize=(x.p.livePrize||0)+PODIUM_GEMS[rank-1];if(rank===1)x.p.liveTitles=(x.p.liveTitles||0)+1;}finalizeWeek(x.p.state,rows,now);}save();}
function board(p){const rows=rankRows(Object.values(db.players).filter(x=>x.state.tier===p.state.tier&&x.state.week===p.state.week&&(weekXP(x.state)>0||x===p)).map(x=>({id:x.id,me:x===p,name:x.name,xp:weekXP(x.state)})));return {week:p.state.week,tier:p.state.tier,xp:weekXP(p.state),wins:p.state.wins,last:p.state.last,livePrize:p.livePrize||0,liveTitles:p.liveTitles||0,rows};}
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'};
const limits=new Map();
function limited(key,max){const t=Date.now(),old=limits.get(key);if(!old||t-old.start>60000){limits.set(key,{start:t,count:1});return false;}return ++old.count>max;}
setInterval(()=>{for(const [k,v] of limits)if(Date.now()-v.start>60000)limits.delete(k);},60000).unref();
const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/league'){
    if(limited('ip:'+req.socket.remoteAddress,180))return json(res,429,{error:'Rate limited'});
    if(req.method==='GET')return json(res,200,{available:true});
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed'});
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>180000)return json(res,413,{error:'Payload too large'});}
    let data;try{data=JSON.parse(raw);}catch{return json(res,400,{error:'Invalid JSON'});}
    rollover();
    if(data.action==='join'){
      if(limited('join:'+req.socket.remoteAddress,5))return json(res,429,{error:'Too many joins'});
      const token=randomBytes(32).toString('hex'),id=randomBytes(12).toString('hex');
      const p={id,name:sanitizeName(data.name),state:emptyLeague()};db.players[hash(token)]=p;save();return json(res,200,{token,board:board(p)});
    }
    const token=req.headers.authorization?.replace(/^Bearer /,'')||'',p=db.players[hash(token)];
    if(!p)return json(res,401,{error:'Invalid session'});
    if(data.action!=='sync'||!Array.isArray(data.events)||data.events.length>500)return json(res,400,{error:'Invalid events'});
    p.name=sanitizeName(data.name);if(data.day===dayKey())award(p.state,data.events.filter(validEvent));save();return json(res,200,board(p));
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
  const relative=decodeURIComponent(url.pathname).replace(/^\/+/, '')||'index.html';
  if(!/^(?:index\.html|manifest\.webmanifest|service-worker\.js|(?:js|styles|assets|offline)\/[\w./-]+)$/.test(relative)||relative.split('/').some(x=>x==='..'||x.startsWith('.'))){res.writeHead(404);return res.end();}
  const file=path.resolve(root,relative);if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
}catch(err){console.error(err);if(!res.headersSent)json(res,500,{error:'Server error'});else res.end();}});
server.listen(Number(process.env.PORT||8080),process.env.HOST||'0.0.0.0',()=>console.log('German Trainer league host listening on '+server.address().port));
