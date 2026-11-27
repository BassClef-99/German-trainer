// Optional build-time audio. No keys are ever shipped to browsers.
// --list exports a recording script without network or charges.
// --index-only indexes existing human-recorded MP3s.
// --generate uses the official Azure Speech REST endpoint (billable).
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {dictationParts,spokenDictation,dictationPlaybackSteps,dictationAudioId} from '../js/core/dictation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const bank=JSON.parse(await fs.readFile(path.join(root,'js/data/dictations.json'),'utf8'));
const directory=path.join(root,'assets/dictation-audio');
const manifest=path.join(root,'js/data/dictation-audio.json');
const clips=new Map();
function add(text){const id=dictationAudioId(text);if(clips.has(id)&&clips.get(id)!==text)throw Error('Audio ID collision: '+id);clips.set(id,text);}
for(const passages of Object.values(bank))for(const passage of passages){add(passage);for(const sentence of dictationParts(passage)){add(sentence);add(spokenDictation(sentence));for(const step of dictationPlaybackSteps(sentence))add(step.text);}}
const args=new Set(process.argv.slice(2));
if(args.has('--list')){
  await fs.writeFile(path.join(root,'scripts/dictation-recording-script.json'),JSON.stringify([...clips].map(([id,text])=>({file:id+'.mp3',text})),null,2)+'\n');
  console.log(`${clips.size} distinct clips listed. No audio generated.`);
}else if(args.has('--index-only')||args.has('--generate')){
  const generate=args.has('--generate');
  const key=process.env.AZURE_SPEECH_KEY,region=process.env.AZURE_SPEECH_REGION,voice=process.env.AZURE_SPEECH_VOICE||'de-DE-KatjaNeural';
  if(generate&&(!key||!region||!/^[a-z0-9]+$/.test(region)||!/^de-DE-[\w:-]+$/.test(voice)))throw Error('Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION; optional AZURE_SPEECH_VOICE must be a German de-DE voice.');
  const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  await fs.mkdir(directory,{recursive:true});
  const index={};
  let newCount=0;
  try{
    for(const [id,text] of clips){
      const name=id+'.mp3',file=path.join(directory,name);
      let existing=await fs.stat(file).then(s=>s.isFile()&&s.size>0,()=>false);
      if(!existing&&generate){
        const ssml=`<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="de-DE"><voice name="${escape(voice)}">${escape(text)}</voice></speak>`;
        const response=await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,{method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'GermanTrainerAudioBuild'},body:ssml,signal:AbortSignal.timeout(60000)});
        if(!response.ok)throw Error(`Speech service returned HTTP ${response.status} at clip ${id}. Re-run to resume.`);
        const bytes=Buffer.from(await response.arrayBuffer());if(!bytes.length)throw Error('Empty audio for '+id);
        await fs.writeFile(file+'.tmp',bytes);await fs.rename(file+'.tmp',file);existing=true;newCount++;
        if(newCount%25===0)console.log(`${newCount} new clips generated`);
      }
      if(existing)index[id]='assets/dictation-audio/'+name;
    }
  }finally{await fs.writeFile(manifest,JSON.stringify(index,null,2)+'\n');}
  console.log(`${Object.keys(index).length}/${clips.size} clips indexed; ${newCount} newly generated. Run npm run build.`);
}else{console.log('Choose --list, --index-only, or --generate. Generation is billable; no service is called by default.');}
