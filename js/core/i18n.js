import { messages, patterns } from '../data.js';
const formats = patterns.map(([source, flags, translations]) => [new RegExp(source, flags), translations]);
export const language = {locale:localStorage.getItem('germanTrainerInterfaceLanguage') || 'en'};
export function uiTranslate(key, values = {}) {
  let text = messages[key]?.[language.locale];
  if (!text) {
    const pattern = formats.find(([re, versions]) => versions[language.locale] && re.test(key));
    text = pattern ? key.replace(pattern[0], pattern[1][language.locale]) : key;
  }
  for (const [name, value] of Object.entries(values)) text = text.replaceAll('{' + name + '}', String(value));
  return text;
}
export function label(element, key, values = {}) {
  element.dataset.i18nValues = JSON.stringify(values);
  element.dataset.i18n = key;
  element.textContent = uiTranslate(key, values);
}
export function setLocale(value) {
  language.locale = ['en', 'ar', 'kab', 'fr', 'de', 'es', 'it', 'pt', 'tr', 'nl', 'ru'].includes(value) ? value : 'en';
  localStorage.setItem('germanTrainerInterfaceLanguage', language.locale);
  document.documentElement.lang = language.locale;
  document.documentElement.dir = language.locale === 'ar' ? 'rtl' : 'ltr';
  for (const attr of ['title', 'placeholder', 'aria-label']) {
    for (const el of document.querySelectorAll('[data-i18n-' + attr + ']')) el.setAttribute(attr, uiTranslate(el.getAttribute('data-i18n-' + attr)));
  }
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = uiTranslate(el.dataset.i18n, JSON.parse(el.dataset.i18nValues || '{}'));
  document.title = uiTranslate('German Trainer');
  for (const id of ['interfaceLanguage', 'quickLanguage']) document.getElementById(id).value = language.locale;
}
const appPhrases = {
  en: ['German letters', 'More letters ⌄', 'Fewer letters ⌃', 'Write by hand', 'Write your answer', 'Clear writing', 'Recognize writing', 'Or use your tablet’s handwriting keyboard here', 'Use this answer', 'Close', 'Handwriting recognition is unavailable here. You can still draw, then use your tablet handwriting keyboard in the text box.', 'No handwriting to recognize yet.', 'Handwriting recognition is not available for German in this browser. Type with your tablet’s handwriting keyboard instead.', 'Speech playback is unavailable in this browser.', 'Wonderful! You are building your German every day.', 'Beautiful effort! Keep writing.', 'Good practice! Progress takes repetition.', '— your study buddy ✦'],
  ar: ['حروف ألمانية', 'حروف إضافية ⌄', 'حروف أقل ⌃', 'اكتب بخط اليد', 'اكتب إجابتك', 'مسح الكتابة', 'التعرف على الكتابة', 'أو استخدم لوحة الكتابة اليدوية في جهازك هنا', 'استخدام الإجابة', 'إغلاق', 'التعرف على الخط غير متاح هنا. يمكنك الرسم ثم إدخال النص بلوحة جهازك.', 'اكتب شيئاً أولاً.', 'التعرف على الكتابة الألمانية غير متاح في هذا المتصفح.', 'الصوت غير متاح في هذا المتصفح.', 'رائع! أنت تتقدم في الألمانية كل يوم.', 'مجهود جميل! استمر في الكتابة.', 'تدريب جيد! التكرار يصنع التقدم.', '— رفيق دراستك ✦'],
  kab: ['Isekkilen n talmanit', 'Ugar n yisekkilen ⌄', 'Drus n yisekkilen ⌃', 'Aru s ufus', 'Aru tiririt-ik', 'Sfeḍ tira', 'Ssen tira', 'Neɣ seqdec tanarit n tira n tfelwit-ik', 'Seqdec tiririt-a', 'Mdel', 'Asenqed n tira ur yelli ara dagi. Tzemreḍ ad taruḍ s ufus, sakin ad tesqedceḍ tanarit n tfelwit.', 'Aru kra n tira uqbel.', 'Asenqed n tira n talmanit ur yelli ara deg yiminig-a.', 'Imesli ur yelli ara deg yiminig-a.', 'Ayuz! Tettnerniḍ deg talmanit yal ass.', 'Aɛraḍ yelhan! Kemmel.', 'Aɛraḍ yelhan! Ales i ulmmud.', '— ameddakel-ik n ulmmud ✦'],
  fr: ['Lettres allemandes', 'Plus de lettres ⌄', 'Moins de lettres ⌃', 'Écrire à la main', 'Écrivez votre réponse', 'Effacer', 'Reconnaître l’écriture', 'Ou utilisez le clavier manuscrit de votre tablette ici', 'Utiliser cette réponse', 'Fermer', 'La reconnaissance manuscrite est indisponible ici. Vous pouvez dessiner puis saisir avec votre clavier manuscrit.', 'Écrivez quelque chose avant.', 'La reconnaissance de l’allemand n’est pas disponible ici.', 'La lecture audio n’est pas disponible.', 'Magnifique ! Vous progressez chaque jour.', 'Bel effort ! Continuez à écrire.', 'Bon entraînement ! La répétition fait progresser.', '— votre partenaire d’étude ✦'],
  de: ['Deutsche Buchstaben', 'Mehr Buchstaben ⌄', 'Weniger Buchstaben ⌃', 'Mit Hand schreiben', 'Schreibe deine Antwort', 'Schrift löschen', 'Handschrift erkennen', 'Oder nutze die Handschrifttastatur deines Tablets', 'Antwort übernehmen', 'Schließen', 'Handschrifterkennung ist hier nicht verfügbar. Du kannst zeichnen und die Tablet-Tastatur benutzen.', 'Schreibe zuerst etwas.', 'Deutsche Handschrifterkennung ist in diesem Browser nicht verfügbar.', 'Sprachausgabe ist nicht verfügbar.', 'Wunderbar! Jeden Tag wirst du besser.', 'Tolle Arbeit! Schreib weiter.', 'Gut geübt! Wiederholung bringt Fortschritt.', '— dein Lernbegleiter ✦'],
  es: ['Letras alemanas', 'Más letras ⌄', 'Menos letras ⌃', 'Escribir a mano', 'Escribe tu respuesta', 'Borrar', 'Reconocer escritura', 'O usa el teclado de escritura de tu tableta', 'Usar esta respuesta', 'Cerrar', 'El reconocimiento de escritura no está disponible aquí. Puedes dibujar y usar tu teclado manuscrito.', 'Escribe algo primero.', 'No hay reconocimiento de alemán en este navegador.', 'El audio no está disponible.', '¡Maravilloso! Mejoras cada día.', '¡Buen esfuerzo! Sigue escribiendo.', '¡Buena práctica! Repetir ayuda.', '— tu compañero de estudio ✦'],
  it: ['Lettere tedesche', 'Altre lettere ⌄', 'Meno lettere ⌃', 'Scrivi a mano', 'Scrivi la risposta', 'Cancella', 'Riconosci la scrittura', 'Oppure usa la tastiera a mano del tablet', 'Usa questa risposta', 'Chiudi', 'Riconoscimento non disponibile qui. Puoi disegnare e usare la tastiera del tablet.', 'Scrivi prima qualcosa.', 'Il riconoscimento del tedesco non è disponibile.', 'Audio non disponibile.', 'Meraviglioso! Migliori ogni giorno.', 'Bel lavoro! Continua a scrivere.', 'Ottima pratica! La ripetizione aiuta.', '— il tuo compagno di studio ✦'],
  pt: ['Letras alemãs', 'Mais letras ⌄', 'Menos letras ⌃', 'Escrever à mão', 'Escreva sua resposta', 'Apagar', 'Reconhecer escrita', 'Ou use o teclado de escrita à mão do tablet', 'Usar esta resposta', 'Fechar', 'O reconhecimento não está disponível. Você pode desenhar e usar o teclado do tablet.', 'Escreva algo primeiro.', 'O reconhecimento de alemão não está disponível neste navegador.', 'Áudio indisponível.', 'Maravilha! Você melhora a cada dia.', 'Bom esforço! Continue escrevendo.', 'Boa prática! Repetir ajuda.', '— seu parceiro de estudos ✦'],
  tr: ['Almanca harfler', 'Daha fazla harf ⌄', 'Daha az harf ⌃', 'Elle yaz', 'Cevabını yaz', 'Temizle', 'Yazıyı tanı', 'Veya tabletin el yazısı klavyesini kullan', 'Bu cevabı kullan', 'Kapat', 'El yazısı tanıma burada kullanılamıyor. Çizip tablet klavyesinden yazabilirsin.', 'Önce bir şey yaz.', 'Bu tarayıcı Almanca el yazısı tanımıyor.', 'Ses oynatma kullanılamıyor.', 'Harika! Her gün gelişiyorsun.', 'Güzel çaba! Yazmaya devam et.', 'İyi çalışma! Tekrar ilerletir.', '— çalışma arkadaşın ✦'],
  nl: ['Duitse letters', 'Meer letters ⌄', 'Minder letters ⌃', 'Met de hand schrijven', 'Schrijf je antwoord', 'Wissen', 'Handschrift herkennen', 'Of gebruik het handschrifttoetsenbord van je tablet', 'Gebruik dit antwoord', 'Sluiten', 'Handschriftherkenning is niet beschikbaar. Je kunt tekenen en je tablettoetsenbord gebruiken.', 'Schrijf eerst iets.', 'Duitse handschriftherkenning is hier niet beschikbaar.', 'Spraak is niet beschikbaar.', 'Geweldig! Elke dag word je beter.', 'Mooi gedaan! Blijf schrijven.', 'Goed geoefend! Herhaling helpt.', '— je studiemaatje ✦'],
  ru: ['Немецкие буквы', 'Больше букв ⌄', 'Меньше букв ⌃', 'Писать от руки', 'Напишите ответ', 'Очистить', 'Распознать почерк', 'Или используйте рукописную клавиатуру планшета', 'Использовать ответ', 'Закрыть', 'Распознавание здесь недоступно. Можно рисовать и вводить текст с клавиатуры планшета.', 'Сначала напишите что-нибудь.', 'Распознавание немецкого почерка недоступно в браузере.', 'Озвучивание недоступно.', 'Прекрасно! Каждый день вы становитесь лучше.', 'Отличная работа! Продолжайте писать.', 'Хорошая практика! Повторение помогает.', '— ваш помощник в учёбе ✦']
};
const appPhraseKeys = ['keyboard', 'expand', 'collapse', 'handwrite', 'handwriteTitle', 'clear', 'recognize', 'tabletInput', 'apply', 'close', 'unsupported', 'empty', 'unsupportedGerman', 'noSpeech', 'great', 'good', 'keepGoing', 'signature'];
export function appPhrase(key) {
  const i = appPhraseKeys.indexOf(key);
  return appPhrases[language.locale]?.[i] || appPhrases.en[i] || key;
}
