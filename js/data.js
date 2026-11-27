async function load(name) {
  const url = new URL('./data/' + name + '.json', import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + name);
  return response.json();
}
export const [lexicon, glosses, translations, readings, messages, patterns, teacherNotes, dictations, dictationTitles, dictationAudio, seasonalEvents] = await Promise.all(['verbs-lexicon', 'glosses', 'translations', 'readings', 'i18n/messages', 'i18n/patterns','teacher-notes', 'dictations', 'dictation-titles', 'dictation-audio', 'seasonal-events'].map(load));
export const levels = Object.groupBy ? Object.groupBy(Object.keys(lexicon), verb => lexicon[verb].level) : Object.keys(lexicon).reduce((groups, verb) => {
  (groups[lexicon[verb].level] ||= []).push(verb);
  return groups;
}, {});
