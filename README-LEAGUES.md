# Current audio update: Piper browser TTS

See `PIPER-SETUP.txt` for the current deployment and audio instructions. Older MP3 generation and Azure instructions below are historical and no longer apply.

# German Trainer — weekly study leagues

## Run the site
- Offline: extract the entire ZIP and open `index.html`. The generated offline bundle is included; do not open individual files from the ZIP viewer.
- Static hosting: deploy the website files as usual. Solo leagues, simulated rivals, daily quests, and personal progress work without a server.
- Multiplayer: install Node.js 22+, run `npm start` from the project folder, then open `http://localhost:8080`. This serves the website and its same-origin `/api/league` endpoint. For public access, deploy this Node process on a persistent host behind HTTPS and expose its port (set `PORT` and `HOST` as needed). Set `LEAGUE_DATA` to a persistent writable file path. Do not expose the database file. Join live league to opt in; player name is public to other players in that tier. A device token identifies the player, so clearing browser storage or disconnecting loses access to that profile. There is no cross-device account recovery yet.

## Rules
- Monday 00:00 UTC weekly reset; five tiers: Bronze, Silver, Gold, Sapphire, Diamond.
- Correct verb forms: 2 XP; correct translations: 10 XP; completed readings: 12 XP. Same item counts once per UTC day. Base XP capped at 200/day, plus up to 20 quest XP.
- Daily quests: 25 practice XP (+5); two skills (+10); five correct activities (+5).
- Active top third (maximum three, minimum three active players in a tier) promotes; bottom two demote in groups of five or more. No demotion for inactive weeks. Weekly first place earns a win. Solo opponents are explicitly simulated and their XP increases gradually over the week; live mode contains real opted-in profiles only.
- Local lifetime XP, quest progress and practice activity are personal. Live XP starts when joining. Same-day queued scores can sync on reconnection; previous days do not backfill. Custom verbs not in the built-in lexicon count only toward solo XP. Previous personal quiz score history is retained in browser storage, not converted into league XP.

## Development and production limits
`npm test` checks the rules; `npm run build` regenerates the offline bundle and PWA cache manifest. The included multiplayer backend validates exercise IDs, deduplicates daily events, rate-limits requests and enforces daily XP limits; however the browser still reports whether an exercise was correct. It is not cheat-proof and should be hardened with server-side grading and account authentication before high-stakes or large public competition. The JSON database is for a single server process, not multiple replicas. Back up the data file and use HTTPS for public deployment. New league copy is translated in English, German, French and Arabic; other interface languages use English fallback for new strings.

## Compact dashboard
The dashboard now shows league tier, rank, weekly XP, quest completion, first-place target, countdown, streak and all four skill progress meters. Select the league card to open a responsive modal with full rankings, quests, activity and live account controls. Close with the X, Escape, or outside click; Practise now closes the modal and returns to the practice selector. The old standalone competition section has been removed. Existing local and live league data keys and scoring rules are unchanged.

## Rewards (offline-first)
The dashboard wallet opens the Rewards tab of the existing league dialog. Earn 5 gems for the first accepted practice event each UTC day, 15 more for finishing all three daily quests, and 80/40/20 gems for weekly solo podiums. The live server grants a separate 80/40/20 prize only in a league with at least three active participants. Live prizes are cumulative server counters credited once per player on this device after reconnecting; old live weeks are not retroactively rewarded. Avatar purchases are local cosmetics and do not change XP or league placement; the equipped avatar is shown on the dashboard and on your own leaderboard row. Existing local XP/history is retained; available historical daily records and solo first-place wins are credited on first migration (older pruned days and older non-winning podiums cannot be reconstructed). Six achievement badges include lifetime XP, longest rewarded practice streak, and distinct solo/live champion badges. Local rewards are not cloud-backed and can be lost when browser storage is cleared. New text is translated into Arabic, French and German, with English fallback for other locales. No monetary value or real-world prizes.

### Reading controls update
- Hear it toggles Stop while playback runs, and returns on completion, cancellation, or error.
- Speak changes to Next only when the passage is fully completed. Redo and level changes reset the controls.
- Reading encouragement reuses the translated handwritten study-buddy messages.
- Two additional reading passages per CEFR level ensure Next advances to a different text (the previous bank contained only one per level).
- Run `npm test` for league and mocked-browser reading tests. Real microphone and audio playback require browser/device testing.

## Diktat (fourth practice mode)
48 original German dictations, eight per CEFR level, share the existing level picker and notebook tabs. Hear it toggles Stop; check requires exact words, capitalization and punctuation (normalizes whitespace and Unicode). Corrections mark missing, extra and replaced tokens; successful attempts switch Check to Next and award 10 XP once per UTC day per sentence. Drafts and completions persist in local storage. Diktat counts toward the existing two-skill quest and all reward rules. On completion of the bank, review cycles through sentences again. The updated league server accepts only known dictation keys; live sync retains the same UTC-day restriction. Audio uses the existing German-only TTS; offline playback requires a working installed German voice. No new third-party dependencies.

## Long-form Diktat update
- Replaces the short sentence library with 60 original, titled passages (10 per CEFR level). Approximate word ranges: A1 42–45, A2 58–61, B1 84–90, B2 110–117, C1 134–146, C2 156–167. Difficulty is editorially estimated, not externally certified.
- Select any passage; completed entries have a check mark. Hear the full text or replay individual sentences using previous/next controls. Stop is available during both types of playback. The answer itself stays hidden until checking.
- The larger writing area and scrollable corrections support lengthy texts. Error count is token edits, including punctuation; it is not a percentage. The user must correct all errors before receiving the existing 10 XP award. Draft text and sentence position are stored separately for every new passage. Existing encouragements, XP, rewards and daily caps are unchanged.
- Previous short-sentence completion records and drafts remain in storage, but only the new library counts toward the current Diktat progress meter. The old sentence bank is retained for validating previously queued live events. The new server must be deployed with the website to accept new passages.
- The offline bundle and service worker are regenerated. New interface strings are translated into Arabic, French and German; other locales fall back to English. Audio availability still depends on the existing German playback service or installed German voice. Real browser visual testing is blocked by the environment's browser navigation policy; automated tests include mocked UI controls and storage.

### Diktat library and writing layout

Diktat opens to a level-specific list of ten selectable texts, with word counts and completion or saved-draft indicators. Choosing a text opens the writing page; Back to texts returns to the library without losing the draft or sentence position. Changing levels or re-entering Diktat returns to its library. The writing page shares the Translate copybook component (ruled paper, margin and handwritten-style text). Lowercase and uppercase German keys are grouped in a compact toolbar; they insert at the cursor and respect the keyboard visibility setting. All 60 original passages, XP, rewards and saved draft keys are unchanged. The offline bundle and cache version were regenerated. Automated tests passed; browser navigation was blocked by the test environment, so rendered visual verification remains outstanding.

## Guided Diktat and voice recordings

Diktat keeps all 60 passages and all saved drafts, rewards, and completion keys. Start dictation reads each complete sentence without splitting it, speaks German punctuation (Komma, Punkt, Fragezeichen, etc.), repeats the complete sentence, and moves directly to the next sentence. Three pace settings control pitch-preserving audio speed. Stop cancels both audio and the wait; restarting resumes the saved sentence. Hear full text is a normal read-through; Hear sentence is a slow sentence with punctuation announced. The red-pen review uses the same teacher-style marks as Translate; click it or Edit my answer to return to the original draft. Correction details are collapsible. The additional interface strings have German, French and Arabic translations and English fallback for other languages.

**Voice quality:** No human recordings or paid neural audio files are included in this package. The player prefers prepared MP3s, then available natural/premium German system voices, then the existing online German audio providers and ordinary German device voices. Offline playback requires prepared local files or an installed offline German voice. Browser audio service availability varies. Prepared MP3s are independent of the learner's identity or submitted answers.

To add a real German speaker's recordings:

1. Run `node scripts/prepare-dictation-audio.mjs --list`. The recording script (`scripts/dictation-recording-script.json`, included) lists the exact spoken text and filename for every clip. Record a consenting native speaker reading each entry; do not add punctuation instructions beyond the words in the script. Save MP3s in `assets/dictation-audio/` with their listed filenames.
2. Run `node scripts/prepare-dictation-audio.mjs --index-only` and `npm run build`. The manifest includes only files that exist; absent clips use the fallback. Deploy the entire project including the audio files. The local-file edition can play those files without internet; hosted PWA audio is not precached in this release.

Alternatively, create natural-sounding synthetic audio using Microsoft's official Azure Speech REST API. Set `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` in the build environment, optionally `AZURE_SPEECH_VOICE=de-DE-KatjaNeural` (default) or `de-DE-ConradNeural`, then run `node scripts/prepare-dictation-audio.mjs --generate` and `npm run build`. This is a billable build-time operation, not an API call for each user. It skips existing clips and may be resumed. Use a fresh audio directory if changing voice for consistency. Keys are never written to the manifest or client files. See https://learn.microsoft.com/azure/ai-services/speech-service/rest-text-to-speech and https://learn.microsoft.com/azure/ai-services/speech-service/language-support. Synthetic audio should be described as such, not as a human recording. The script was dry-run only (`--list`); live synthesis has not been tested because no service credentials are available.

Verification: 29 automated tests pass, including punctuation coverage across the entire bank, whole-sentence repetition, wait cancellation, draft and sentence resume, and teacher-style edit behavior. Both local-file and localhost browser navigation were blocked by administrator policy, so manual audio and visual testing remain necessary.

## Whole-sentence dictation

Guided playback reads each complete sentence twice at the selected pace, announces punctuation in German, and advances immediately after the second reading. The ordinary speech chunker is bypassed for Diktat sentences. Full-text listening uses complete sentences or a prepared full-passage recording. Existing drafts keep their saved sentence position; old sub-sentence offsets are ignored. Long sentences use an installed German voice when possible; if a provider refuses a long request and no German voice is available, playback reports an error instead of splitting the sentence. No human or premium audio recordings are bundled.

## Manual two-pass sentence listening (current behavior)
Hear sentence plays the complete sentence at normal speed, then repeats at the original calm rate (0.86). Words between punctuation marks are synthesized together as one comma-separated utterance, so the player does not restart audio for each word. Spoken punctuation uses rate 0.94, with a 200 ms explicit pause before and after it. The gap between passes remains 450 ms. The speech provider controls the precise short word pauses and may add its own silence. No writing countdown or automatic advancement. German audio is selected automatically. Actual audible pacing requires device testing.

## World events / Cultural passport

The compact dashboard strip and list show only active events. There are 29 original German cultural reading passages and 232 comprehension questions (eight per event, not individually CEFR graded). Each of the eleven learning days unlocks its own quiz: two questions on ordinary days, three on the final day. The daily quiz sets are distinct combinations from each event’s question bank, including spaced review. Correct answers and partial daily progress persist on the device. Completing an ordinary daily quiz earns 15 gems, once per event per UTC day. Completing the final day's quiz earns 60 gems for late joiners, or 200 gems and a permanent gold passport stamp if at least five daily quizzes including the finale were completed. A perfect eleven-day event yields 350 gems. Rewards never grant league XP. Missed dates do not block future daily quests. Existing gems and stamps are preserved, including qualifying outstanding gifts from the old reading edition; those are settled at expiry without double-paying the finale. Each newly accepted correct answer triggers a short event-themed celebration (2.8 seconds), with a special finale animation and original Web Audio chimes. No ambient animation, sound on load, or wrong-answer celebration. Reduced-motion preferences are respected; the sound toggle persists on the device. No audio downloads or external speech APIs are required.

The learning window runs from seven days before the chosen calendar anchor through three days after it, inclusive. Overlapping events remain independently available. Anchors for fixed dates recur; dates for movable celebrations are explicitly maintained in `js/data/seasonal-events.json`, currently covering the upcoming 2027 calendar (some 2026 dates are also present). Unscheduled future dates are not guessed. Hanami is a broad spring learning window; Islamic and other lunar observances can vary by local determination; all dates are learning windows rather than official observance periods. Update dated anchors annually. Event navigation has English, German, French and Arabic localization; other locales fall back to English for new labels. German exercise text remains German.

Calendar references consulted: https://www.timeanddate.com/holidays/algeria/2027 ; https://www.timeanddate.com/holidays/india/2027 ; https://www.hebcal.com/holidays/2027 ; https://www.mch.govt.nz/engagement-maori/matariki ; https://www.metrostate.edu/academics/calendar/religious-observance ; https://ich.unesco.org/en/RL/timkat-epiphany-in-ethiopia-01491 ; https://www.timeanddate.com/holidays/brazil/2027 .

Both hosted and local-file builds use active-only filtering. Deploy the entire release, including the service worker and offline bundle, to update older cached versions.

### Compact dashboard shortcuts
Removed the obsolete verb-details panel (progress ring, accuracy panel and daily verb challenge). The four skill summaries and all existing stored progress remain. Random Quiz now launches three distinct verbs in Präsens instead of five verbs in three tenses. Random Quiz, Challenge Friends and Share Progress are always-visible compact buttons directly below the skill summaries. Offline bundle and service worker rebuilt. Browser navigation was blocked by the test environment; layout and sharing still require on-device verification.

### Notebook vector icon refresh
All existing interface emoji tokens, including stored avatar and cultural-passport symbols, have local SVG equivalents. The renderer decorates the UI without changing the saved data, translated labels, or reward IDs. Icons follow the notebook's subdued green, bronze, blue and gold palette, including dark-mode colors. Shared text no longer includes the streak emoji. No external icon service is used. Browser visual testing was blocked by the environment.

## Hand-drawn notebook icons

The 52 local SVG symbols now have irregular pen strokes and lightly tinted fills. Core controls, reward icons, league emblems and cultural symbols share the same ink style. No external icon service is required. Existing icon tokens and saved reward IDs remain unchanged.

### Olive theme
The reference-inspired Olive theme is the default for new visitors and is offered in Settings → Theme. On the first visit to this release, existing Notebook users switch once to Olive; they can switch back to Notebook at any time. Other saved theme choices and learning data are retained. The existing Midnight and light themes remain available. Olive uses a dark botanical palette, soft sage controls, rounded cards, fine outline icons and ruled writing areas. Browser navigation was blocked by the environment, so visual verification remains outstanding.

### Larger typography
Increased root font size to 112.5% and explicit pixel-based font sizes by 18% across themes. Dashboard and tab labels can wrap on narrow screens. No gameplay changes.

### Olive reference styling

The Olive theme now uses colors sampled from the supplied reference, charcoal surfaces, lighter sans-serif typography, three pill button variants, outline icons, a segmented practice navigation, and custom on/off switches. Other themes, handwriting exercises and application data remain unchanged. The source image is a design-system board rather than a German Trainer page, so its controls and aesthetic are adapted to the existing application.

## Aurora Pearl
Optional light iridescent theme in Settings → Appearance. Existing theme and progress preferences are retained. No external artwork or dependencies.

### Header and language update
- Shared responsive header geometry across all seven themes; language and settings controls remain together in a fixed-width group. Language abbreviations have a dedicated text area and separate dropdown indicator.
- Removed the redundant Dark mode switch; Midnight and Olive remain selectable themes.
- Localized the dictation name (English: Dictation) and remaining dictation controls, library metadata and correction messages for all 11 interface languages. German learning content and audio are unchanged. Kabyle wording has not been native-speaker reviewed.
- Rebuilt the local-file bundle and service-worker cache. All 53 automated tests pass. Visual browser checks were blocked by the environment's navigation policy.

### Non-popup advertising placements
The six existing publisher banner IDs and delivery URL are retained, plus the explicitly clicked sponsored link. Desktop wide side margins hold the 160×600 and 160×300 units; the 728×90 / 320×50 slot is selected by available width below the verb-list chooser; the 468×60 and 300×250 units appear at the bottom when they fit. Ads are disabled offline, when opened as a local file, and while practising Translation, Reading, Dictation, or a verb session. Frames lazy-load and use `sandbox="allow-scripts"` only, with no popup, popunder, parent navigation or same-origin permissions. No new publisher codes were fabricated. Some ad creatives require popup permissions to open landing pages; those cannot do so with this configuration. Live delivery and publisher-side activation must be verified against the Adsterra account after deploying. Configure the publisher's content filters and consent obligations before public use.

### Reading/audio reliability update
- On Hear it, native German speech starts immediately when no prepared clip is available. Named German voices are preferred; an unnamed `de-DE` utterance is supported and delayed voice discovery is retried with a bounded `voiceschanged` wait. Remote Google Translate TTS URLs are only fallbacks and can be unavailable. The current prepared-audio map is empty.
- A translated Next text button always allows skipping without microphone access; it cancels playback/recognition and does not grant a completion reward. The existing Speak-to-Next behavior remains after a completed passage.
- Mobile recognition explicitly keeps its session alive across utterance ends; stale callbacks and pending restarts are cancelled on Stop, passage completion, skip, or mode changes.
- Verification: 63 automated tests passed, including mocked browser APIs. Real-device German voice quality, mobile microphone permissions, and production remote TTS HTTP responses have not been verified.

### Ingrid voice preference
German speech now prioritizes Microsoft Ingrid (de-AT), then ranks exposed German voices by natural-quality hints, named female voice hints and regional language. Android network voices are preferred over plain local voices when online; offline filtering is unchanged. Voice similarity is heuristic, not acoustically verified. 67 automated tests passed.

### Mobile German pronunciation repair
Restores the original desktop voice preference from the Voice Indicator release (no forced Ingrid). Android, iPhone and desktop-mode iPad prefer explicitly identified German premium/enhanced/network voices, otherwise try German-language online audio before standard named German voices. Mobile never requests an unnamed or English system voice. If no German source works, it reports that a German device voice must be enabled rather than claiming successful playback. Mobile default speech rate is 0.90; existing explicit dictation rates are preserved. All 72 automated tests passed; the offline bundle and cache version were rebuilt. Physical-device pronunciation and remote audio availability have not been verified. No paid provider or new dependencies are required.

## Free shared German neural audio (Thorsten)
Use the separate Free German Audio Generator kit. It downloads the CC0 Thorsten-Voice Piper-Scratch model and synthesizes the existing 2,381 clip catalog locally. No account, paid service or API key. The male German voice is not Microsoft Ingrid, and the model is experimental: review the preview and pronunciation before publishing.
After generation, merge the contents of `upload-to-website` into this website: `assets/audio/thorsten/` and `js/audio-config.js`. On GitHub Pages use the same repository; external HTTPS audio hosting is optional. The configuration remains disabled until you generate and copy it. Shared clips take priority on all devices; unavailable clips use the existing German audio fallback. Same-origin audio is cached as played (up to 200 recordings).
Voice: Thorsten Müller, https://huggingface.co/Thorsten-Voice/Piper-Scratch, CC0 1.0. Model weights are trained from scratch. No model or recorded MP3s are included here; model download is unavailable in this build environment. Historical Azure instructions above are not needed for this release.


### Eva audio update
Selected `de_DE-eva_k-x_low` (~20.6 MB), with exercise-entry session warm-up and bounded persistent WAV cache. Data saver/2G skips prewarm. Earlier Thorsten models remain in OPFS and are not used by the Eva session. Existing design and desktop fallback preserved.
