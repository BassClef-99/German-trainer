import { piperSupported, beginPiperPlayback, playPiper, cancelPiper, piperChunks } from './piper.js';
import { sharedAudioClip } from './shared-audio.js';
let active = null;
export function stopListening(reason = 'manual') {
  const session = active;
  if (!session) return;
  active = null;
  clearTimeout(session.timer);
  const recognition = session.recognition;
  if (recognition) {
    recognition.onend = recognition.onresult = recognition.onerror = null;
    try {
      recognition.abort();
    } catch {}
  }
  session.options.onStop?.(reason);
}
export function listen(options) {
  stopListening('replaced');
  stopAudio();
  const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Engine || !window.isSecureContext) {
    options.onStop?.('error');
    options.onError(Engine ? 'Microphone access requires HTTPS.' : 'Voice input is not supported by this browser. Try Chrome or Edge.');
    return;
  }
  const session = {
    options,
    recognition: null,
    timer: null,
    keepAlive: options.keepAlive !== false
  };
  active = session;
  const errors = {
    'not-allowed': 'Microphone permission was denied.',
    'service-not-allowed': 'Microphone permission was denied.',
    'audio-capture': 'No microphone was detected.',
    network: 'Speech recognition stopped because of a browser error.'
  };
  function fail(code) {
    if (active !== session) return;
    stopListening('error');
    options.onError(errors[code] || 'I could not capture that. Try again.');
  }
  function launch() {
    if (active !== session) return;
    try {
      const r = new Engine();
      session.recognition = r;
      r.lang = 'de-DE';
      r.interimResults = !!options.interim;
      r.continuous = !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      r.maxAlternatives = 5;
      r.onresult = event => {
        if (active !== session || session.recognition !== r) return;
        for (let i = event.resultIndex; i < event.results.length && active === session; i++) {
          const result = event.results[i];
          if (result.isFinal) options.onFinal(result);else options.onInterim?.(result[0].transcript);
        }
      };
      r.onerror = event => {
        if (active === session && session.recognition === r && !['no-speech', 'aborted'].includes(event.error)) fail(event.error);
      };
      r.onend = () => {
        if (active !== session || session.recognition !== r) return;
        r.onend = r.onresult = r.onerror = null;
        session.recognition = null;
        if (session.keepAlive) session.timer = setTimeout(launch, 150);
        else stopListening('end');
      };
      r.start();
    } catch (error) {
      fail(error.name === 'NotAllowedError' ? 'not-allowed' : error.name);
    }
  }
  launch();
}
let cancelAudio;
let audioGeneration = 0;
export function stopAudio() {
  audioGeneration++;
  cancelPiper();
  const cancel = cancelAudio;
  cancelAudio = null;
  cancel?.();
  window.speechSynthesis?.cancel();
}
function germanTtsChunks(text, max = 95) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const out = [];
  let rest = clean;
  while (rest.length > max) {
    let cut = Math.max(rest.lastIndexOf('. ', max), rest.lastIndexOf('! ', max), rest.lastIndexOf('? ', max), rest.lastIndexOf(', ', max), rest.lastIndexOf(' ', max));
    if (cut < 35) cut = max;else if (/[.!?,]/.test(rest[cut])) cut++;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}
function germanAudioUrls(text, mobile = false) {
  const q = encodeURIComponent(text);
  const lang = mobile ? 'de' : 'de-DE';
  return ['https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=' + lang + '&q=' + q, 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + lang + '&q=' + q];
}
function playClip(url, rate = 1) {
  return new Promise((resolve, reject) => {
    const audio = new Audio(url);
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    let timer, done = false;
    function finish(error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      audio.onended = audio.onerror = audio.ontimeupdate = null;
      if (cancelAudio === cancel) cancelAudio = null;
      audio.pause();
      if (error) reject(error); else resolve();
    }
    function arm() {
      clearTimeout(timer);
      timer = setTimeout(() => finish(new Error('Audio stalled')), 8000);
    }
    const cancel = () => finish(new Error('Cancelled'));
    cancelAudio = cancel;
    audio.onended = () => finish();
    audio.onerror = () => finish(new Error('Audio unavailable'));
    audio.ontimeupdate = arm;
    arm();
    try { Promise.resolve(audio.play()).catch(finish); } catch (error) { finish(error); }
  });
}
function readVoices(synth) {
  try { return synth?.getVoices() || []; } catch { return []; }
}
function germanVoices(synth, offline) {
  return readVoices(synth).filter(v => /^de(?:[-_]|$)/i.test(v.lang) && (!offline || v.localService !== false));
}
// Preserve the original desktop voice selection. Mobile engines can report a
// successful utterance while silently using their English default, so never
// send an unnamed utterance on mobile.
function preferredVoice(voices) {
  return voices.find(v => /natural|neural|premium|enhanced|google deutsch|google german/i.test(v.name)) || voices.find(v => /^de-DE$/i.test(v.lang)) || voices[0] || null;
}
function mobileDevice() {
  const n = typeof navigator !== 'undefined' ? navigator : {};
  return /Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent || '') || (/Mac/i.test(n.platform || '') && n.maxTouchPoints > 1);
}
function qualityVoice(v) {
  return /natural|neural|premium|enhanced|(?:^|[-\s])network(?:$|[-\s])/i.test(`${v.name || ''} ${v.voiceURI || ''}`);
}
function mobileVoices(voices) {
  const score = v => (qualityVoice(v) ? 100 : 0)
    + (/google deutsch|google german|\banna\b|\bpetra\b/i.test(`${v.name || ''} ${v.voiceURI || ''}`) ? 20 : 0)
    + (/^de-DE$/i.test(v.lang) ? 10 : 0);
  return [...voices].sort((a, b) => score(b) - score(a));
}
// Warm up the asynchronous system voice list before the first button tap.
if (typeof window !== 'undefined') readVoices(window.speechSynthesis);
// Wait for delayed voice discovery only if the immediate, gesture-preserving
// native attempt failed. Do not replace another component's voiceschanged handler.
function getGermanVoices(synth, offline, token) {
  const initial = germanVoices(synth, offline);
  if (initial.length || !synth || token !== audioGeneration) return Promise.resolve(initial);
  return new Promise(resolve => {
    let timer, done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', changed);
      if (cancelAudio === finish) cancelAudio = null;
      resolve(germanVoices(synth, offline));
    };
    const changed = () => { if (germanVoices(synth, offline).length) finish(); };
    cancelAudio = finish;
    synth.addEventListener?.('voiceschanged', changed);
    timer = setTimeout(finish, 800);
    changed(); // Cover a voice-list update between registration and the first read.
  });
}
function speakDevice(synth, chunk, voice, rate, token) {
  if (!synth?.speak || typeof SpeechSynthesisUtterance !== 'function' || token !== audioGeneration) return Promise.resolve(false);
  return new Promise(resolve => {
    let utterance;
    try {
      utterance = new SpeechSynthesisUtterance(chunk);
      if (voice) utterance.voice = voice;
      utterance.lang = (voice?.lang || 'de-DE').replace(/_/g, '-');
      utterance.rate = rate;
    } catch { resolve(false); return; }
    let done = false, timer;
    const finish = success => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      utterance.onend = utterance.onerror = null;
      if (cancelAudio === cancel) cancelAudio = null;
      resolve(success);
    };
    const cancel = () => finish(false);
    cancelAudio = cancel;
    timer = setTimeout(() => { finish(false); if (token === audioGeneration) synth.cancel(); }, Math.max(30000, chunk.length * 140));
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);
    try { synth.speak(utterance); } catch { finish(false); }
  });
}
export async function speakGerman(text, onStatus, onError, options = {}) {
  stopListening('replaced');
  stopAudio();
  const token = audioGeneration;
  const mobile = mobileDevice();
  const rate = Number(options.rate) || (mobile ? .90 : .94);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const synth = window.speechSynthesis;
  const canSpeak = !!synth?.speak && typeof SpeechSynthesisUtterance === 'function';
  const valid = () => token === audioGeneration;
  // Prefer browser-local German neural synthesis on supported HTTPS browsers.
  // No device language or external speech endpoint is involved.
  if (piperSupported()) {
    const playback = beginPiperPlayback();
    const chunks = piperChunks(text, options.wholeSentence);
    let completed = 0;
    const upcoming = options.prefetchText ? piperChunks(options.prefetchText, options.wholeSentence)[0] : undefined;
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (!valid() || !await playPiper(chunk, playback, rate, onStatus, chunks[i + 1] || upcoming)) break;
      completed++;
    }
    if (!valid()) return false;
    if (chunks.length && completed === chunks.length) {
      options.onVoice?.('Piper Eva (de-DE) — on-device neural voice');
      onStatus?.('German audio finished.');
      return true;
    }
    // Never silently use a mobile OS voice, which may pronounce German in English.
    // After partial playback, don't repeat the beginning with another voice.
    if (mobile || completed) {
      onError?.('German neural audio could not be loaded. Try again with an internet connection.');
      return false;
    }
    // Preserve the original desktop engine as a fallback on constrained devices.
  }
  onStatus?.('Playing German audio…');
  // Use generated German recordings on mobile only; preserve the existing PC voice.
  // The deployment sets the base only after all recordings are ready.
  const shared = mobile ? sharedAudioClip(text) : undefined;
  if (shared) {
    try {
      await playClip(shared, Number(options.rate) || 1);
      if (!valid()) return false;
      options.onVoice?.('Thorsten (German neural AI) — shared recording');
      onStatus?.('German audio finished.');
      return true;
    } catch { if (!valid()) return false; }
  }
  // Exact prepared clips, if available, are preferred (especially for dictation).
  if (options.clip && options.clip !== shared) {
    try {
      await playClip(options.clip, rate);
      if (!valid()) return false;
      options.onVoice?.('Prepared audio clip');
      onStatus?.('German audio finished.');
      return true;
    } catch { if (!valid()) return false; }
  }
  const chunks = options.wholeSentence ? [String(text).trim()].filter(Boolean) : germanTtsChunks(text);
  for (const chunk of chunks) {
    if (!valid()) return false;
    let played = false;
    // A prepared clip or explicitly German online audio does not depend on
    // the phone's default speech language. Try it before low-quality mobile
    // system voices; a named premium/network German voice gets first choice.
    async function onlineGerman() {
      if (offline || !valid()) return false;
      // Keep short sentences intact; bound long online requests to avoid
      // provider length errors. Native dictation still uses complete sentences.
      const pieces = mobile ? germanTtsChunks(chunk, 175) : [chunk];
      for (const piece of pieces) {
        let ok = false;
        for (const url of germanAudioUrls(piece, mobile)) {
          if (!valid()) return false;
          try {
            await playClip(url, mobile || options.rate ? rate : 1);
            if (!valid()) return false;
            ok = true; break;
          } catch {}
        }
        if (!ok) return false;
      }
      options.onVoice?.('Google Translate online audio (de-DE)');
      return true;
    }
    async function namedVoice(voice) {
      if (!voice || !/^de(?:[-_]|$)/i.test(voice.lang) || !valid()) return false;
      const ok = await speakDevice(synth, chunk, voice, rate, token);
      if (ok && valid()) options.onVoice?.(`${voice.name} (${voice.lang})`);
      return ok && valid();
    }
    if (mobile) {
      const initial = canSpeak ? mobileVoices(germanVoices(synth, offline)) : [];
      const tried = new Set();
      // Start a confirmed high-quality German voice (or the online audio)
      // immediately in the tap handler. Never use the unnamed OS default.
      if (initial[0] && (qualityVoice(initial[0]) || offline)) {
        tried.add(initial[0]);
        played = await namedVoice(initial[0]);
      }
      if (!played && !offline && valid()) played = await onlineGerman();
      if (!played && canSpeak && valid()) {
        const loaded = mobileVoices(await getGermanVoices(synth, offline, token));
        for (const voice of loaded) {
          if (!valid()) return false;
          if (tried.has(voice)) continue;
          played = await namedVoice(voice);
          if (played) break;
        }
      }
    } else {
      // Original PC behavior and ranking, including native cold-start fallback.
      if (canSpeak) {
        const voices = germanVoices(synth, offline);
        const first = preferredVoice(voices);
        played = await speakDevice(synth, chunk, first, rate, token);
        if (!valid()) return false;
        if (played) options.onVoice?.(first ? `${first.name} (${first.lang})` : 'Browser default (de-DE; exact voice name unavailable)');
        if (!played) {
          const loaded = voices.length ? voices : await getGermanVoices(synth, offline, token);
          for (const voice of [...new Set([preferredVoice(loaded), ...loaded])].filter(v => v && v !== first)) {
            if (!valid()) return false;
            played = await namedVoice(voice);
            if (played) break;
          }
        }
      }
      if (!played && !offline && valid()) played = await onlineGerman();
    }
    if (!valid()) return false;
    if (!played) { onError?.(mobile ? 'German audio unavailable. Enable a German text-to-speech voice in your device settings and try again.' : 'German audio could not be loaded.'); return false; }
  }
  if (valid()) onStatus?.('German audio finished.');
  return valid();
}
