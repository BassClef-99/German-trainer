import { warmPackedAudio } from './core/packed-audio.js';
import { initIcons } from './core/icons.js';
import { initDashboard } from './features/dashboard.js';
import { levels as database, lexicon, glosses as builtinGlosses } from './data.js';
import { language, uiTranslate, label, setLocale, appPhrase } from './core/i18n.js';
import { conjugate, auditedAnswerMatches } from './core/conjugation.js';
import { listen, stopListening, stopAudio, speakGerman } from './core/speech.js';
import { initSkills } from './features/skills.js';
import { initSettings } from './features/settings.js';
const VERB_MEANINGS_EN = Object.fromEntries(Object.entries(lexicon).map(([verb, row]) => [verb, row.gloss]));
const interfaceLanguageSelect = document.getElementById('interfaceLanguage');
const people = ["ich", "du", "er/sie/es", "wir", "ihr", "sie / Sie"];
const tenses = ["Präsens", "Präteritum", "Perfekt", "Plusquamperfekt", "Futur I", "Futur II", "Konjunktiv I", "Konjunktiv II", "Imperativ"];
let level = "A1";
let selectedVerbs = [];
let selectedTenses = [];
let selectedPeople = [...people];
let customLists = {};
let currentExercises = [];
let practiceVerbs = [];
let currentVerbIndex = 0;
let currentTenseIndex = 0;
let verbListsVisible = {};
let customListsVisible = {};

// DIALOGS

function showDialog(message, type = "message", defaultValue = "") {
  return new Promise(resolve => {
    const overlay = document.getElementById("siteDialog");
    const title = document.getElementById("siteDialogTitle");
    const text = document.getElementById("siteDialogMessage");
    const input = document.getElementById("siteDialogInput");
    const choiceBox = document.getElementById("siteDialogChoices");
    const buttons = document.getElementById("siteDialogButtons");
    label(title, type === "confirm" ? "Please confirm" : type === "prompt" ? "Enter information" : "Message");
    label(text, message);
    input.value = defaultValue;
    input.classList.toggle("hidden", type !== "prompt");
    choiceBox.classList.add("hidden");
    buttons.innerHTML = "";
    const close = value => {
      overlay.classList.add("hidden");
      resolve(value);
    };
    if (type !== "message") {
      const cancel = document.createElement("button");
      label(cancel, "Cancel");
      cancel.className = "dialog-cancel";
      cancel.onclick = () => close(type === "prompt" ? null : false);
      buttons.appendChild(cancel);
    }
    const ok = document.createElement("button");
    label(ok, type === "confirm" ? "Yes" : "OK");
    ok.className = "dialog-ok";
    ok.onclick = () => close(type === "prompt" ? input.value : true);
    buttons.appendChild(ok);
    overlay.classList.remove("hidden");
    if (type === "prompt") input.focus();else ok.focus();
  });
}
function showSelectionDialog(message, choices, selected) {
  return new Promise(resolve => {
    const overlay = document.getElementById("siteDialog");
    const text = document.getElementById("siteDialogMessage");
    const input = document.getElementById("siteDialogInput");
    const choiceBox = document.getElementById("siteDialogChoices");
    const buttons = document.getElementById("siteDialogButtons");
    label(document.getElementById("siteDialogTitle"), "Make your selection");
    label(text, message);
    input.classList.add("hidden");
    choiceBox.innerHTML = "";
    choiceBox.classList.remove("hidden");
    buttons.innerHTML = "";
    const close = value => {
      overlay.classList.add("hidden");
      choiceBox.classList.add("hidden");
      resolve(value);
    };
    choices.forEach(choice => {
      const label = document.createElement("label");
      label.className = "selection-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = choice;
      checkbox.checked = selected.includes(choice);
      label.append(checkbox, document.createTextNode(choice));
      choiceBox.appendChild(label);
    });
    const cancel = document.createElement("button");
    label(cancel, "Cancel");
    cancel.className = "dialog-cancel";
    cancel.onclick = () => close(null);
    const save = document.createElement("button");
    label(save, "Save");
    save.className = "dialog-ok";
    save.onclick = () => {
      close([...choiceBox.querySelectorAll("input:checked")].map(x => x.value));
    };
    buttons.append(cancel, save);
    overlay.classList.remove("hidden");
  });
}

// PAGE NAVIGATION

let practiceBackDestination = 2;
function showPage(number) {
  stopListening("replaced");
  stopAudio();
  document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
  const pageId = number === "custom" ? "customPage" : "page" + number;
  document.getElementById(pageId).classList.remove("hidden");
  document.getElementById("practiceEditSettings").hidden = number !== 3;
  window.scrollTo(0, 0);
}

// MAIN VERB LIST

function renderVerbs() {
  const container = document.getElementById("verbList");
  container.innerHTML = "";
  if (verbListsVisible[level] === undefined) verbListsVisible[level] = true;
  const controls = document.createElement("div");
  controls.className = "list-controls";
  const label = document.createElement("label");
  label.className = "verb-item select-all-option";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = database[level].every(v => selectedVerbs.includes(v));
  checkbox.indeterminate = database[level].some(v => selectedVerbs.includes(v)) && !checkbox.checked;
  label.append(checkbox, Object.assign(document.createElement("span"), {
    textContent: uiTranslate("Select all")
  }));
  checkbox.onchange = () => {
    if (checkbox.checked) selectedVerbs = [...new Set([...selectedVerbs, ...database[level]])];else selectedVerbs = selectedVerbs.filter(v => !database[level].includes(v));
    list.querySelectorAll("input").forEach(input => {
      input.checked = checkbox.checked;
    });
  };
  controls.appendChild(label);
  container.appendChild(controls);
  const list = document.createElement("div");
  list.className = "verb-list";
  if (!verbListsVisible[level]) list.classList.add("collapsed");
  database[level].forEach(verb => {
    const label = document.createElement("label");
    label.className = "verb-item";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = selectedVerbs.includes(verb);
    input.onchange = () => {
      if (input.checked) selectedVerbs.push(verb);else selectedVerbs = selectedVerbs.filter(v => v !== verb);
      checkbox.checked = database[level].every(v => selectedVerbs.includes(v));
      checkbox.indeterminate = !checkbox.checked && database[level].some(v => selectedVerbs.includes(v));
    };
    label.append(input, document.createTextNode(" " + verb));
    list.appendChild(label);
  });
  container.appendChild(list);
  const toggle = document.createElement("button");
  toggle.className = "list-toggle";
  toggle.textContent = verbListsVisible[level] ? "▴" : "▾";
  toggle.title = uiTranslate(verbListsVisible[level] ? "Close list" : "Open list");
  toggle.onclick = () => {
    verbListsVisible[level] = !verbListsVisible[level];
    renderVerbs();
  };
  container.insertBefore(toggle, controls);
  annotateVerbLabels(container);
}

// CUSTOM LIST STORAGE

function saveCustomLists() {
  localStorage.setItem("germanVerbTrainerCustomLists", JSON.stringify(customLists));
}
function loadCustomLists() {
  try {
    customLists = JSON.parse(localStorage.getItem("germanVerbTrainerCustomLists")) || {};
  } catch {
    customLists = {};
  }
  Object.keys(customLists).forEach(name => {
    if (!Array.isArray(customLists[name])) customLists[name] = [];
  });
  // Built-in persistent list. Never remove it, even when empty.
  if (!Array.isArray(customLists.Practice)) customLists.Practice = [];
  customLists.Practice = [...new Set(customLists.Practice.filter(v => typeof v === 'string' && v.trim()))];
  saveCustomLists();
}
document.getElementById("addList").onclick = () => {
  document.getElementById("customListForm").classList.remove("hidden");
  document.getElementById("customListName").focus();
};
document.getElementById("cancelCreateList").onclick = () => {
  document.getElementById("customListForm").classList.add("hidden");
  document.getElementById("customListName").value = "";
};
document.getElementById("createList").onclick = createCustomList;
document.getElementById("customListName").onkeydown = e => {
  if (e.key === "Enter") createCustomList();
};
async function createCustomList() {
  const name = document.getElementById("customListName").value.trim();
  if (!name) return showDialog("Enter a list name.");
  if (customLists[name] || name.toLowerCase() === 'practice') return showDialog("This list already exists.");
  customLists[name] = [];
  saveCustomLists();
  document.getElementById("customListName").value = "";
  document.getElementById("customListForm").classList.add("hidden");
  renderCustomLists();
}

// CUSTOM LIST DISPLAY

function renderCustomLists() {
  const container = document.getElementById("customLists");
  container.innerHTML = "";

  // Practice is always first and cannot be deleted.
  Object.keys(customLists).sort((a, b) => a === 'Practice' ? -1 : b === 'Practice' ? 1 : a.localeCompare(b)).forEach(name => {
    const isPractice = name === 'Practice';
    const box = document.createElement("div");
    box.className = "custom-box" + (isPractice ? " practice-default-box" : "");
    const title = document.createElement("h3");
    if (isPractice) label(title, "✦ Practice");else title.textContent = name;
    const count = document.createElement("p");
    count.className = "custom-count";
    label(count, `${customLists[name].length} ${customLists[name].length === 1 ? "verb" : "verbs"}`);
    const open = document.createElement("button");
    open.type = "button";
    label(open, isPractice ? "Manage & practise" : "Open list");
    open.onclick = () => openCustomList(name);
    if (isPractice) {
      const explanation = document.createElement('p');
      explanation.className = 'practice-list-description';
      label(explanation, 'Verbs you miss are saved here automatically.');
      box.append(title, explanation, count, open);
    } else {
      const deleteList = document.createElement("button");
      deleteList.className = "remove";
      label(deleteList, "Delete list");
      deleteList.onclick = async () => {
        if (!(await showDialog(`Delete "${name}"?`, "confirm"))) return;
        delete customLists[name];
        saveCustomLists();
        renderCustomLists();
      };
      box.append(title, count, open, deleteList);
    }
    container.appendChild(box);
  });
}
let activeCustomList = null;
function openCustomList(name) {
  activeCustomList = name;
  renderCustomListSettings();
  showPage("custom");
}

// CUSTOM LIST SETTINGS WITH SELECT ALL AND COLLAPSE

function renderCustomListSettings() {
  const name = activeCustomList;
  if (!name || !customLists[name]) return;
  label(document.getElementById("customPageTitle"), `Configure: ${name}`);
  const verbContainer = document.getElementById("customVerbChoices");
  verbContainer.innerHTML = "";
  // Practice is a dedicated saved list, managed by its search box and chips.
  // The A1–C2 level picker remains available for user-created lists only.
  const isPracticeList = name === "Practice";
  document.getElementById("customPage").classList.toggle("practice-list-mode", isPracticeList);
  if (!isPracticeList) Object.keys(database).forEach(lvl => {
    const heading = document.createElement("h3");
    heading.textContent = lvl;
    verbContainer.appendChild(heading);
    const controls = document.createElement("div");
    controls.className = "list-controls";
    const selectLabel = document.createElement("label");
    selectLabel.className = "verb-item select-all-option";
    const selectAll = document.createElement("input");
    selectAll.type = "checkbox";
    selectAll.checked = database[lvl].every(v => customLists[name].includes(v));
    selectAll.indeterminate = database[lvl].some(v => customLists[name].includes(v)) && !selectAll.checked;
    selectLabel.append(selectAll, Object.assign(document.createElement("span"), {
      textContent: uiTranslate("Select all")
    }));
    selectAll.onchange = () => {
      if (selectAll.checked) {
        customLists[name] = [...new Set([...customLists[name], ...database[lvl]])];
      } else {
        customLists[name] = customLists[name].filter(v => !database[lvl].includes(v));
      }
      saveCustomLists();
      grid.querySelectorAll("input").forEach(box => {
        box.checked = selectAll.checked;
      });
      updateCount();
    };
    controls.appendChild(selectLabel);
    verbContainer.appendChild(controls);
    const grid = document.createElement("div");
    grid.className = "verb-list";
    if (customListsVisible[lvl] === undefined) customListsVisible[lvl] = true;
    if (!customListsVisible[lvl]) grid.classList.add("collapsed");
    database[lvl].forEach(verb => {
      const label = document.createElement("label");
      label.className = "verb-item";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = customLists[name].includes(verb);
      checkbox.onchange = () => {
        if (checkbox.checked) {
          if (!customLists[name].includes(verb)) customLists[name].push(verb);
        } else {
          customLists[name] = customLists[name].filter(v => v !== verb);
        }
        saveCustomLists();
        updateCount();
        selectAll.checked = database[lvl].every(v => customLists[name].includes(v));
        selectAll.indeterminate = !selectAll.checked && database[lvl].some(v => customLists[name].includes(v));
      };
      label.append(checkbox, document.createTextNode(" " + verb));
      grid.appendChild(label);
    });
    verbContainer.appendChild(grid);
    const toggle = document.createElement("button");
    toggle.className = "list-toggle";
    toggle.textContent = customListsVisible[lvl] ? "▴" : "▾";
    toggle.title = uiTranslate(customListsVisible[lvl] ? "Close list" : "Open list");
    toggle.onclick = () => {
      customListsVisible[lvl] = !customListsVisible[lvl];
      renderCustomListSettings();
    };
    verbContainer.insertBefore(toggle, controls);
  });
  function updateCount() {
    label(document.getElementById("customVerbCount"), `${customLists[name].length} ${customLists[name].length === 1 ? "verb" : "verbs"} selected`);
  }
  updateCount();
  renderPracticeManager();
  annotateVerbLabels(verbContainer);
  renderCustomChoices("customTenseChoices", tenses, selectedTenses);
  renderCustomChoices("customPronounChoices", people, selectedPeople);
}

// CUSTOM TENSES AND PRONOUNS

function renderCustomChoices(containerId, choices, selected) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  choices.forEach(choice => {
    const label = document.createElement("label");
    label.className = "tense-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = choice;
    checkbox.checked = selected.includes(choice);
    checkbox.onchange = () => {
      const target = containerId === "customTenseChoices" ? selectedTenses : selectedPeople;
      if (checkbox.checked) {
        if (!target.includes(choice)) target.push(choice);
      } else {
        const index = target.indexOf(choice);
        if (index !== -1) target.splice(index, 1);
      }
    };
    label.append(checkbox, document.createTextNode(" " + choice));
    container.appendChild(label);
  });
}
document.getElementById("startCustomPractice").onclick = async () => {
  if (!activeCustomList || !customLists[activeCustomList].length) return showDialog("Choose at least one verb.");
  if (!selectedTenses.length) return showDialog("Choose at least one tense.");
  if (!selectedPeople.length) return showDialog("Choose at least one pronoun.");
  selectedVerbs = [...customLists[activeCustomList]];
  buildExercises();
};

// TENSE SELECTION

function renderTenses() {
  const container = document.getElementById("tenseList");
  container.innerHTML = "";
  tenses.forEach(tense => {
    const label = document.createElement("label");
    label.className = "tense-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = tense;
    checkbox.checked = selectedTenses.includes(tense);
    checkbox.onchange = () => {
      if (checkbox.checked) {
        if (!selectedTenses.includes(tense)) selectedTenses.push(tense);
      } else {
        selectedTenses = selectedTenses.filter(t => t !== tense);
      }
    };
    label.append(checkbox, document.createTextNode(" " + tense));
    container.appendChild(label);
  });
}
document.getElementById("toPage2").onclick = async () => {
  if (!selectedVerbs.length) return showDialog("Choose at least one verb.");
  renderTenses();
  showPage(2);
};
document.getElementById("toPage3").onclick = async () => {
  if (!selectedTenses.length) return showDialog("Choose at least one tense.");
  buildExercises();
};

// ONE VERB AND ONE TENSE AT A TIME

function buildExercises() {
  warmPackedAudio();
  dashboard.beginPractice();
  selectedPeople = [...new Set(selectedPeople.map(p => p === "sie" || p === "Sie" ? "sie / Sie" : p))];
  practiceVerbs = [...selectedVerbs];
  currentVerbIndex = 0;
  currentTenseIndex = 0;
  renderCurrentVerb();
  practiceBackDestination = document.getElementById("customPage").classList.contains("hidden") ? 2 : "custom";
  showPage(3);
  requestAnimationFrame(() => focusPracticeAnswers());
}
function renderCurrentVerb() {
  stopListening('replaced');
  verbVoiceCursor = 0;
  const keyboard = document.getElementById('specialLetters');
  document.getElementById('exercise').before(keyboard);
  document.getElementById("scoreShareActions")?.classList.add("hidden");
  const container = document.getElementById("exercise");
  const result = document.getElementById("result");
  const navigation = document.getElementById("verbNavigation");
  const actions = document.getElementById("answerActions");
  container.innerHTML = "";
  result.textContent = "";
  result.classList.add("hidden");
  navigation.classList.add("hidden");
  actions.classList.remove("hidden");
  currentExercises = [];
  if (!practiceVerbs.length || currentVerbIndex >= practiceVerbs.length) {
    actions.classList.add("hidden");
    showPage(1);
    return;
  }
  const verb = practiceVerbs[currentVerbIndex];
  const tense = selectedTenses[currentTenseIndex];
  const total = practiceVerbs.length * selectedTenses.length;
  const current = currentVerbIndex * selectedTenses.length + currentTenseIndex + 1;
  label(document.getElementById("verbProgress"), `Exercise ${current} of ${total} | Verb ${currentVerbIndex + 1} of ${practiceVerbs.length} | Tense ${currentTenseIndex + 1} of ${selectedTenses.length}`);
  label(document.getElementById("nextVerb"), current === total ? "Finish practice" : "Next →");
  const title = document.createElement("h2");
  title.className = "practice-verb-title";
  title.textContent = verb;
  container.appendChild(title);
  const section = document.createElement("div");
  section.className = "exercise-tense";
  const heading = document.createElement("h3");
  heading.textContent = tense;
  section.appendChild(heading);
  (tense === "Imperativ" ? selectedPeople.flatMap(p => p === "sie / Sie" ? ["sie", "Sie"] : [p]) : selectedPeople).forEach(person => {
    const index = person === "Sie" ? 6 : person === "sie" ? 5 : people.indexOf(person);
    const unavailable = conjugate(verb, tense, index) === "—";
    const row = document.createElement("div");
    row.className = "exercise-row";
    const label = document.createElement("strong");
    label.textContent = person;
    const input = document.createElement("input");
    input.lang = "de-DE";input.setAttribute("aria-label",person);
    input.dataset.i18nPlaceholder = unavailable ? "Not used with this pronoun" : "Your answer...";
    input.placeholder = uiTranslate(unavailable ? "Not used with this pronoun" : "Your answer...");
    input.autocomplete = "off";
    const status = document.createElement("span");
    status.className = "status";
    if (unavailable) {
      input.disabled = true;
      row.style.opacity = "0.38";
      row.style.filter = "grayscale(1)";
      status.textContent = "—";
    } else {
      currentExercises.push({
        verb,
        tense,
        person,
        index,
        input,
        status
      });
    }
    row.append(label, input, status);
    section.appendChild(row);
  });
  container.appendChild(section);
  const first = section.querySelector('.exercise-row');
  if (first) first.before(keyboard);
  decorateExercise();
  ensureVerbVoiceAll();
  setSkillUiText(document.getElementById("verbVoiceAllStatus"), "");
  if (!currentExercises.length) {
    actions.classList.add('hidden');
    navigation.classList.remove('hidden');
    result.classList.remove('hidden');
    label(result, 'No applicable forms for the selected pronouns.');
  }
}
// RESET

document.getElementById("reset").onclick = () => {
  stopListening("replaced");
  verbVoiceCursor = 0;
  currentExercises.forEach(item => {
    item.input.value = "";
    item.input.disabled = false;
    item.status.textContent = "";
    item.status.className = "status";
  });
  document.getElementById("result").textContent = "";
  document.getElementById("result").classList.add("hidden");
  document.getElementById("verbNavigation").classList.add("hidden");
  document.getElementById("answerActions").classList.remove("hidden");
};

// REDO

document.getElementById("redoVerb").onclick = () => {
  renderCurrentVerb();
  requestAnimationFrame(focusPracticeAnswers);
};

// NEXT

document.getElementById("nextVerb").onclick = () => {
  currentTenseIndex++;
  if (currentTenseIndex >= selectedTenses.length) {
    currentTenseIndex = 0;
    currentVerbIndex++;
  }
  if (currentVerbIndex >= practiceVerbs.length) {
    showPage(1);
    showDialog("All verbs completed!");
    return;
  }
  renderCurrentVerb();
  requestAnimationFrame(focusPracticeAnswers);
};

// EDIT VERBS

document.getElementById("editVerbs").onclick = async () => {
  const allVerbs = [...new Set([...Object.values(database).flat(), ...Object.values(customLists).flat()])];
  const chosen = await showSelectionDialog("Click to select or deselect the verbs you want:", allVerbs, selectedVerbs);
  if (chosen === null) return;
  if (!chosen.length) return showDialog("Choose at least one verb.");
  selectedVerbs = chosen;
  buildExercises();
};

// EDIT TENSES

document.getElementById("editTenses").onclick = async () => {
  const chosen = await showSelectionDialog("Click to select or deselect the tenses you want:", tenses, selectedTenses);
  if (chosen === null) return;
  if (!chosen.length) return showDialog("Choose at least one tense.");
  selectedTenses = chosen;
  buildExercises();
};

// EDIT PRONOUNS

document.getElementById("editPronouns").onclick = async () => {
  const chosen = await showSelectionDialog("Click to select or deselect the pronouns you want:", people, selectedPeople);
  if (chosen === null) return;
  if (!chosen.length) return showDialog("Choose at least one pronoun.");
  selectedPeople = chosen;
  buildExercises();
};
const meaningCacheKey = 'trainerTranslatedGlosses.v3';
let translatedGlossCache = {};
try {
  translatedGlossCache = JSON.parse(localStorage.getItem(meaningCacheKey)) || {};
} catch {}
const translationPending = new Map();
const translationLimits = {
  inFlight: 0,
  queue: []
};
const labelFallback = {
  en: 'English',
  ar: 'English',
  kab: 'English',
  fr: 'English',
  de: 'English',
  es: 'English',
  it: 'English',
  pt: 'English',
  tr: 'English',
  nl: 'English',
  ru: 'English'
};
function storedMeaning(verb, locale = language.locale) {
  const fallback = VERB_MEANINGS_EN[verb] || verb;
  if (locale === 'en') return {
    text: fallback,
    lang: 'en'
  };
  if (locale === 'de') return {
    text: verb,
    lang: 'de'
  };
  const own = builtinGlosses[locale]?.[verb] || translatedGlossCache[locale]?.[verb];
  if (own) return {
    text: own,
    lang: locale === 'kab' && !builtinGlosses.kab?.[verb] ? 'fr' : locale
  };
  return {
    text: fallback,
    lang: 'en'
  };
}

// Public, optional translation fallback (free quotas / browser online needed).
// No user answers are ever sent. Only public German verb infinitives.
function fetchMeaning(verb, locale = language.locale) {
  if (['en', 'de'].includes(locale) || builtinGlosses[locale]?.[verb] || translatedGlossCache[locale]?.[verb] || !navigator.onLine) return;
  const key = `${locale}:${verb}`;
  if (translationPending.has(key)) return;
  const job = new Promise(resolve => {
    translationLimits.queue.push(async () => {
      try {
        const params = new URLSearchParams({
          q: `to ${verb} (German infinitive)`,
          langpair: `en|${locale}`
        });
        // Use the English infinitive gloss rather than German, to avoid inflected translation.
        params.set('q', VERB_MEANINGS_EN[verb] || verb);
        let value = '';
        try {
          const endpoint = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + encodeURIComponent(locale === 'kab' ? 'fr' : locale) + '&dt=t&q=' + encodeURIComponent(VERB_MEANINGS_EN[verb] || verb);
          const response = await fetch(endpoint);
          if (response.ok) {
            const data = await response.json();
            value = (data?.[0] || []).map(x => x?.[0] || '').join('').trim();
          }
        } catch {}
        if (!value) {
          const response = await fetch(`https://api.mymemory.translated.net/get?${params}`);
          const data = await response.json();
          if (response.ok && Number(data.responseStatus) === 200) value = data?.responseData?.translatedText?.trim() || '';
        }
        if (value && !/MYMEMORY|INVALID LANGUAGE|QUOTA|QUERY LENGTH/i.test(value)) {
          (translatedGlossCache[locale] ||= {})[verb] = value;
          try {
            localStorage.setItem(meaningCacheKey, JSON.stringify(translatedGlossCache));
          } catch {}
          refreshMeaningLabels();
        }
      } catch {} finally {
        translationPending.delete(key);
        resolve();
      }
    });
    processTranslationQueue();
  });
  translationPending.set(key, job);
}
function processTranslationQueue() {
  while (translationLimits.inFlight < 2 && translationLimits.queue.length) {
    const run = translationLimits.queue.shift();
    translationLimits.inFlight++;
    run().finally(() => {
      translationLimits.inFlight--;
      processTranslationQueue();
    });
  }
}
function localizedMeaning(verb) {
  const value = storedMeaning(verb);
  return value;
}
function addMeaningNode(verb, large = false) {
  const span = document.createElement(large ? 'p' : 'small');
  span.className = large ? 'verb-meaning' : 'verb-gloss';
  span.dataset.glossVerb = verb;
  fillMeaningNode(span);
  return span;
}
function fillMeaningNode(el) {
  const {
    text,
    lang
  } = localizedMeaning(el.dataset.glossVerb);
  el.replaceChildren(document.createTextNode(text));
  el.lang = lang;
  el.dir = ['ar'].includes(lang) ? 'rtl' : 'auto';
  if (lang !== language.locale && language.locale !== 'en') {
    const tag = document.createElement('span');
    tag.className = 'meaning-tag';
    tag.textContent = `(${lang === 'en' ? 'English' : lang === 'fr' ? 'Français' : lang})`;
    el.append(tag);
  }
}
function refreshMeaningLabels() {
  document.querySelectorAll('[data-gloss-verb]').forEach(fillMeaningNode);
}
function annotateVerbLabels(root) {
  root.querySelectorAll('label.verb-item').forEach(label => {
    if (label.classList.contains('select-all-option') || label.querySelector('.verb-gloss')) return;
    const input = label.querySelector('input');
    if (!input) return;
    const raw = [...label.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.nodeValue).join('').trim();
    if (!VERB_MEANINGS_EN[raw]) return;
    const holder = document.createElement('span');
    holder.style.minWidth = '0';
    holder.style.flex = '1';
    holder.style.display = 'block';
    for (const node of [...label.childNodes]) if (node.nodeType === Node.TEXT_NODE) holder.append(node);
    holder.append(addMeaningNode(raw));
    label.append(holder);
    fetchMeaning(raw);
  });
}
let lastAnswerInput = null;
function decorateExercise() {
  document.getElementById('handwrittenMotivation').classList.add('hidden');
  document.getElementById('handwrittenMotivation').textContent = '';
  lastAnswerInput = null;
  if (currentVerbIndex >= practiceVerbs.length) return;
  const verb = practiceVerbs[currentVerbIndex];
  const container = document.getElementById('exercise');
  const title = container.querySelector('.practice-verb-title');
  if (title) {
    const header = document.createElement('div');
    header.className = 'practice-verb-heading';
    title.before(header);
    header.append(title);
    const say = document.createElement('button');
    say.type = 'button';
    say.className = 'verb-pronounce';
    say.textContent = '🔊  Deutsch';
    say.dataset.i18nTitle = 'Listen to the verb in German';
    say.title = uiTranslate(say.dataset.i18nTitle);
    const audioStatus = document.createElement('span');
    audioStatus.setAttribute('role','status');
    audioStatus.className = 'verb-audio-status';
    say.onclick = () => speakGerman(verb, key => label(audioStatus,key), key => {label(audioStatus,key);showDialog(key);});
    header.append(say,audioStatus);
    header.after(addMeaningNode(verb, true));
  }
  container.querySelectorAll('.exercise-row').forEach(row => {
    const input = row.querySelector('input');
    if (!input || input.disabled) return;
    row.classList.add('with-compact-feedback');
    const field = document.createElement('div');
    field.className = 'answer-field';
    input.before(field);
    field.append(input);
    input.addEventListener('focus', () => {
      lastAnswerInput = input;
    });
    if (!lastAnswerInput) lastAnswerInput = input;
  });
  updateKeyboardLanguage();
  fetchMeaning(verb);
}
;
const basicKeys = ['ä', 'ö', 'ü', 'ß'];
const extraKeysGerman = ['Ä', 'Ö', 'Ü', 'ẞ', 'à', 'é', 'è', 'ê', '-', ' '];
let keyboardExpanded = false;
function drawKeyboard() {
  const keys = document.getElementById('keyboardKeys');
  keys.innerHTML = '';
  [...basicKeys, ...(keyboardExpanded ? extraKeysGerman : [])].forEach(letter => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'letter-key';
    label(button, letter === ' ' ? '␣' : letter);
    button.title = letter === ' ' ? 'Space' : letter;
    button.addEventListener('pointerdown', e => e.preventDefault());
    button.onclick = () => insertIntoAnswer(letter);
    keys.append(button);
  });
  const toggle = document.getElementById('expandKeyboard');
  toggle.textContent = appPhrase(keyboardExpanded ? 'collapse' : 'expand');
  toggle.setAttribute('aria-expanded', String(keyboardExpanded));
}
function insertIntoAnswer(char) {
  const input = lastAnswerInput && !lastAnswerInput.disabled ? lastAnswerInput : currentExercises.find(e => !e.input.disabled)?.input;
  if (!input) return;
  input.focus();
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.setRangeText(char, start, end, 'end');
  input.dispatchEvent(new Event('input', {
    bubbles: true
  }));
}
document.getElementById('expandKeyboard').onclick = () => {
  keyboardExpanded = !keyboardExpanded;
  drawKeyboard();
};
function updateKeyboardLanguage() {
  document.getElementById('keyboardTitle').textContent = appPhrase('keyboard');
  drawKeyboard();
}
function focusPracticeAnswers() {
  const first = currentExercises.find(x => !x.input.disabled)?.input;
  if (!first) return;
  first.scrollIntoView({
    behavior: 'instant',
    block: 'center'
  });
  try {
    first.focus({
      preventScroll: true
    });
  } catch {
    first.focus();
  }
}
// Dismiss edit-verb, edit-tense, edit-pronoun and other dialogs by
// clicking the dimmed background or pressing Escape.
(function enableEasyDialogDismissal() {
  const overlay = document.getElementById('siteDialog');
  if (!overlay) return;
  function dismiss() {
    if (overlay.classList.contains('hidden')) return;
    const cancel = overlay.querySelector('.dialog-cancel');
    if (cancel) {
      cancel.click();
      return;
    }
    const ok = overlay.querySelector('.dialog-ok');
    if (ok) ok.click();
  }
  overlay.addEventListener('pointerdown', event => {
    if (event.target === overlay) dismiss();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !overlay.classList.contains('hidden')) {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  }, true);
})();
function showMotivation() {
  const element = document.getElementById('handwrittenMotivation');
  const correct = currentExercises.filter(x => auditedAnswerMatches(x.verb, x.tense, x.index, x.input.value)).length;
  const ratio = currentExercises.length ? correct / currentExercises.length : 0;
  const message = appPhrase(ratio >= .83 ? 'great' : ratio >= .4 ? 'good' : 'keepGoing');
  element.replaceChildren(document.createTextNode(message));
  const sig = document.createElement('span');
  sig.className = 'signature';
  sig.textContent = appPhrase('signature');
  element.append(sig);
  element.classList.remove('hidden');
}
;
const PRACTICE_NAME = 'Practice';
const sortedVerbs = [...new Set(Object.values(database).flat())].sort((a, b) => a.localeCompare(b, 'de'));
const manager = document.getElementById('practiceListManager');
const input = document.getElementById('practiceVerbInput');
const options = document.getElementById('practiceVerbOptions');
const selected = document.getElementById('practiceSelectedVerbs');
const feedback = document.getElementById('practiceInputMessage');
const toast = document.getElementById('practiceToast');
let toastTimeout = null;
sortedVerbs.forEach(verb => {
  const option = document.createElement('option');
  option.value = verb;
  options.appendChild(option);
});
function practiceFeedback(el, key, verb = '') {
  el.dataset.messageKey = key;
  el.dataset.messageVerb = verb;
  el.textContent = uiTranslate(key) + (verb ? ': ' + verb : '');
}
function textFor(s) {
  return uiTranslate(s);
}
function announce(key, verb) {
  clearTimeout(toastTimeout);
  practiceFeedback(toast, key, verb);
  toast.hidden = false;
  toastTimeout = setTimeout(() => {
    toast.hidden = true;
  }, 5000);
}
function updatePracticeUI() {
  renderCustomLists();
  if (activeCustomList === PRACTICE_NAME) renderCustomListSettings();
}
function addPracticeVerb(verb, notify = false) {
  if (!customLists[PRACTICE_NAME]) customLists[PRACTICE_NAME] = [];
  if (customLists[PRACTICE_NAME].includes(verb)) return false;
  customLists[PRACTICE_NAME].push(verb);
  saveCustomLists();
  updatePracticeUI();
  if (notify) announce('Added to Practice list', verb);
  return true;
}
function removePracticeVerb(verb) {
  customLists[PRACTICE_NAME] = customLists[PRACTICE_NAME].filter(v => v !== verb);
  saveCustomLists();
  updatePracticeUI();
  practiceFeedback(feedback, 'Removed from Practice list', verb);
}
function renderPracticeManager() {
  const visible = activeCustomList === PRACTICE_NAME;
  manager.classList.toggle('hidden', !visible);
  if (!visible) return;
  selected.replaceChildren();
  const verbs = customLists[PRACTICE_NAME] || [];
  if (!verbs.length) {
    const empty = document.createElement('p');
    empty.className = 'practice-empty';
    empty.textContent = textFor('This list is empty. Mistakes will appear here.');
    selected.appendChild(empty);
  }
  verbs.forEach(verb => {
    const item = document.createElement('span');
    item.className = 'practice-verb-chip';
    const name = document.createElement('span');
    name.textContent = verb;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = textFor('Remove verb') + ': ' + verb;
    remove.setAttribute('aria-label', textFor('Remove verb') + ': ' + verb);
    remove.addEventListener('click', () => removePracticeVerb(verb));
    item.append(name, remove);
    selected.appendChild(item);
  });
}
document.getElementById('practiceAddVerb').addEventListener('click', () => {
  const requested = input.value.trim();
  const verb = sortedVerbs.find(v => v.toLocaleLowerCase('de') === requested.toLocaleLowerCase('de'));
  if (!verb) {
    practiceFeedback(feedback, 'Choose a verb from the suggestions.');
    return;
  }
  if (!addPracticeVerb(verb)) {
    practiceFeedback(feedback, 'Already in Practice list', verb);
    return;
  }
  input.value = '';
  practiceFeedback(feedback, 'Added to Practice list', verb);
});
input.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    document.getElementById('practiceAddVerb').click();
  }
});
const dialog = document.getElementById('bugReportDialog');
const description = document.getElementById('bugDescription');
const steps = document.getElementById('bugSteps');
const category = document.getElementById('bugCategory');
const status = document.getElementById('bugReportStatus');
const trigger = document.getElementById('openBugReport');
let previousFocus = null;
function openBugReport() {
  // Close settings before opening the modal.
  document.getElementById('closeSettings').click();
  previousFocus = trigger;
  status.textContent = '';
  dialog.classList.remove('hidden');
  dialog.setAttribute('aria-hidden', 'false');
  description.focus();
}
function closeBugReport() {
  dialog.classList.add('hidden');
  dialog.setAttribute('aria-hidden', 'true');
  trigger.focus();
}
trigger.addEventListener('click', openBugReport);
document.getElementById('closeBugReport').addEventListener('click', closeBugReport);
dialog.addEventListener('pointerdown', event => {
  if (event.target === dialog) closeBugReport();
});
document.addEventListener('keydown', event => {
  if (dialog.classList.contains('hidden')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeBugReport();
  }
  if (event.key === 'Tab') {
    const active = [...dialog.querySelectorAll('input,textarea,select,button')].filter(el => !el.disabled && !el.hidden);
    if (event.shiftKey && document.activeElement === active[0]) {
      event.preventDefault();
      active.at(-1).focus();
    } else if (!event.shiftKey && document.activeElement === active.at(-1)) {
      event.preventDefault();
      active[0].focus();
    }
  }
}, true);
function formatBugReport() {
  const onPractice = !document.getElementById('page3').classList.contains('hidden');
  const verb = onPractice ? practiceVerbs[currentVerbIndex] || '—' : '—';
  const tense = onPractice ? selectedTenses[currentTenseIndex] || '—' : '—';
  return ['GERMAN TRAINER — BUG REPORT', 'Category: ' + category.value, 'Details: ' + description.value.trim(), 'Steps to reproduce: ' + (steps.value.trim() || 'Not provided'), 'Current verb: ' + verb, 'Current tense: ' + tense, 'Interface language: ' + language.locale, 'Reported at: ' + new Date().toISOString()].join('\n');
}
function validateReport() {
  if (description.value.trim()) return true;
  status.textContent = textFor('Please describe the bug first.');
  description.focus();
  return false;
}
const bugReportForm = document.getElementById('bugReportForm');
// A browser-native POST avoids AJAX/CORS failures and displays FormSubmit's
// actual success/activation/error page. It does NOT guarantee inbox delivery;
// the FormSubmit form must first be activated by the recipient.
bugReportForm.addEventListener('submit', event => {
  if (!validateReport()) {
    event.preventDefault();
    return;
  }
  if (window.location.protocol === 'file:') {
    event.preventDefault();
    status.textContent = textFor('To send reports, publish the site or use a local web server. Opening index.html directly will not work.');
    return;
  }
  const onPractice = !document.getElementById('page3').classList.contains('hidden');
  document.getElementById('bugCurrentVerb').value = onPractice ? practiceVerbs[currentVerbIndex] || '—' : '—';
  document.getElementById('bugCurrentTense').value = onPractice ? selectedTenses[currentTenseIndex] || '—' : '—';
  document.getElementById('bugInterfaceLanguage').value = language.locale;
  document.getElementById('bugPageUrl').value = window.location.href;
  document.getElementById('bugReportedAt').value = new Date().toISOString();
  document.getElementById('bugSubject').value = 'German Trainer — ' + category.value + ' bug';
  status.textContent = textFor('Check the FormSubmit tab for confirmation or activation instructions.');
  // Intentionally do not preventDefault(): let the browser send the native form.
});
document.getElementById('copyBugReport').addEventListener('click', async () => {
  if (!validateReport()) return;
  const content = formatBugReport();
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(content);else throw new Error('Clipboard API unavailable');
    status.textContent = textFor('Report copied. Share it with the developer.');
  } catch (error) {
    const hidden = document.createElement('textarea');
    hidden.value = content;
    hidden.style.position = 'fixed';
    hidden.style.opacity = '0';
    document.body.appendChild(hidden);
    hidden.select();
    const copied = !!document.execCommand?.('copy');
    hidden.remove();
    status.textContent = copied ? textFor('Report copied. Share it with the developer.') : textFor('Copy unavailable. Use Email report instead.');
  }
});
const $ = id => document.getElementById(id);
const dashboard = initDashboard({
  tenses,
  showDialog,
  exercise: () => ({
    practiceVerbs,
    currentVerbIndex,
    currentTenseIndex,
    selectedTenses,
    currentExercises
  }),
  launch(verbs, tensesToUse) {
    selectedVerbs = verbs;
    selectedTenses = tensesToUse;
    selectedPeople = [...people];
    buildExercises();
  }
});
function checkCurrentVerb() {
  const actions = $('answerActions');
  if (actions.classList.contains('hidden') || !currentExercises.length) return;
  stopListening('replaced');
  let score = 0;
  for (const item of currentExercises) {
    const correct = auditedAnswerMatches(item.verb, item.tense, item.index, item.input.value);
    if (correct) score++;
    item.status.textContent = correct ? '✓' : '✗ ' + conjugate(item.verb, item.tense, item.index);
    item.status.className = 'status ' + (correct ? 'correct' : 'wrong');
    item.input.disabled = true;
  }
  dashboard.recordResult(score, currentExercises.length);
  if (score < currentExercises.length) addPracticeVerb(practiceVerbs[currentVerbIndex], true);
  label($('result'), `Result: ${score} / ${currentExercises.length} correct`);
  $('result').classList.remove('hidden');
  actions.classList.add('hidden');
  $('scoreShareActions').classList.remove('hidden');
  $('verbNavigation').classList.remove('hidden');
  showMotivation();
  requestAnimationFrame(() => $('verbNavigation').scrollIntoView({
    block: 'end'
  }));
}
$('checkAll').onclick = checkCurrentVerb;
document.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.repeat || event.isComposing || $('page3').classList.contains('hidden') || !document.querySelector('#siteDialog.hidden') || !$('bugReportDialog').classList.contains('hidden') || $('settingsPanel').classList.contains('is-open')) return;
  const index = currentExercises.findIndex(row => row.input === event.target);
  if (index >= 0 && !currentExercises[index].input.disabled) {
    event.preventDefault();
    if (index + 1 < currentExercises.length) currentExercises[index + 1].input.focus();else {
      event.target.blur();
      checkCurrentVerb();
    }
  } else if (!$('verbNavigation').classList.contains('hidden') && !event.target.closest('button,select,textarea,input,a')) {
    event.preventDefault();
    $('nextVerb').click();
  }
});
let verbVoiceCursor = 0;
let verbVoiceActive = false;
function verbVoiceStatus(key) {
  const el = document.getElementById('verbVoiceAllStatus');
  if (el) setSkillUiText(el, key);
}
function verbVoiceButton(active) {
  const button = document.getElementById('verbVoiceAll');
  if (!button) return;
  button.classList.toggle('listening', !!active);
  button.setAttribute('aria-pressed', active ? 'true' : 'false');
  button.setAttribute('aria-label', active ? uiTranslate('■ Stop') : uiTranslate('🎙 Speak'));
  button.textContent = active ? uiTranslate('■ Stop') : uiTranslate('🎙 Speak');
}
function verbVoiceNextEmpty(from = 0) {
  const start = Math.max(0, Number(from) || 0);
  for (let i = start; i < currentExercises.length; i++) {
    const item = currentExercises[i];
    if (item?.input && !item.input.disabled && !item.input.value.trim()) return i;
  }
  for (let i = 0; i < start; i++) {
    const item = currentExercises[i];
    if (item?.input && !item.input.disabled && !item.input.value.trim()) return i;
  }
  return -1;
}
function verbVoiceClean(text, item) {
  let value = String(text || '').trim().replace(/[.!?;,]+$/g, '').replace(/\s+/g, ' ');
  if (!value) return '';
  const lower = value.toLocaleLowerCase('de-DE');
  const person = String(item?.person || '').toLocaleLowerCase('de-DE');
  let pronouns = [];
  if (person === 'er/sie/es') pronouns = ['er', 'sie', 'es'];else if (person === 'sie / sie') pronouns = ['sie'];else if (person) pronouns = [person];
  for (const pronoun of pronouns) {
    if (lower === pronoun) return '';
    if (lower.startsWith(pronoun + ' ')) {
      value = value.slice(pronoun.length).trim();
      break;
    }
  }
  return value;
}
function fillNextVerbVoiceAnswer(transcript) {
  let index = verbVoiceNextEmpty(verbVoiceCursor);
  if (index < 0) {
    stopVerbVoice('complete');
    return;
  }
  const item = currentExercises[index];
  const value = verbVoiceClean(transcript, item);
  if (!value) return;
  item.input.value = value;
  item.input.dispatchEvent(new Event('input', {
    bubbles: true
  }));
  item.status.textContent = '';
  item.status.className = 'status';
  verbVoiceCursor = index + 1;
  const next = verbVoiceNextEmpty(verbVoiceCursor);
  if (next < 0) {
    stopVerbVoice('complete');
    return;
  }
  verbVoiceCursor = next;
  try {
    currentExercises[next].input.focus({
      preventScroll: true
    });
  } catch {
    currentExercises[next].input.focus();
  }
}
function ensureVerbVoiceAll() {
  const actions = document.getElementById('answerActions');
  if (!actions) return null;
  let button = document.getElementById('verbVoiceAll');
  if (!button) {
    button = document.createElement('button');
    button.id = 'verbVoiceAll';
    button.type = 'button';
    button.className = 'secondary voice-answer verb-voice-all';
    const check = document.getElementById('checkAll');
    actions.insertBefore(button, check || actions.firstChild);
  }
  let status = document.getElementById('verbVoiceAllStatus');
  if (!status) {
    status = document.createElement('p');
    status.id = 'verbVoiceAllStatus';
    status.className = 'voice-status verb-voice-status';
    status.setAttribute('aria-live', 'polite');
    actions.insertAdjacentElement('afterend', status);
  }
  // Direct assignment deliberately replaces any older click path.
  button.onclick = startVerbVoice;
  button.removeAttribute('data-bound-v5');
  verbVoiceButton(verbVoiceActive);
  return {
    button,
    status
  };
}
function stopVerbVoice(reason) {
  stopListening(reason);
}
function startVerbVoice() {
  if (verbVoiceActive) {
    stopListening('manual');
    return;
  }
  stopListening('replaced');
  verbVoiceCursor = verbVoiceNextEmpty(verbVoiceCursor);
  if (verbVoiceCursor < 0) {
    verbVoiceStatus('All pronoun fields already have answers.');
    return;
  }
  verbVoiceActive = true;
  verbVoiceButton(true);
  verbVoiceStatus('Listening in German…');
  listen({
    onFinal: result => fillNextVerbVoiceAnswer(result[0].transcript),
    onError: verbVoiceStatus,
    onStop(reason) {
      verbVoiceActive = false;
      verbVoiceButton(false);
      if (reason === 'manual') verbVoiceStatus('Voice paused. Press Speak to continue with the next pronoun.');
      if (reason === 'complete') verbVoiceStatus('All pronoun answers captured. Check them when you are ready.');
    }
  });
}
function setSkillUiText(el, key) {
  label(el, key);
}
loadCustomLists();
initSettings();
const skills = initSkills({
  recordSkillActivity: dashboard.recordSkillActivity,
  showDialog,
  chooseVerbLevel(chosen) {
    level = chosen;
    selectedVerbs = [];
    renderVerbs();
  }
});
function applyLanguage() {
  setLocale(interfaceLanguageSelect.value);
  renderCustomLists();
  renderVerbs();
  if (activeCustomList) renderCustomListSettings();
  refreshMeaningLabels();
  document.querySelectorAll('[data-gloss-verb]').forEach(el => fetchMeaning(el.dataset.glossVerb));
  updateKeyboardLanguage();
  for (const el of document.querySelectorAll("[data-message-key]")) practiceFeedback(el, el.dataset.messageKey, el.dataset.messageVerb);
  if (!$('handwrittenMotivation').classList.contains('hidden')) showMotivation();
  dashboard.refresh();
  skills.refresh();
}
interfaceLanguageSelect.value = language.locale;
interfaceLanguageSelect.addEventListener('change', applyLanguage);
applyLanguage();
dashboard.parseChallenge();
document.querySelectorAll('[data-back-page]').forEach(b => b.addEventListener('click', () => showPage(b.dataset.backPage === 'practice' ? practiceBackDestination : 1)));

if (!location.hash && document.activeElement === document.body) $('learningModesTitle').focus({preventScroll: true});

initIcons();
