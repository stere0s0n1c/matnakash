// Слов в игре почти нет: название в начале и три строки в конце.
const asked = new URLSearchParams(location.search).get('lang');
export const lang = asked === 'en' || asked === 'ru' ? asked : /^(ru|be|uk|kk|ky|hy|uz|tg|az|mo)\b/i.test(navigator.language ?? '') ? 'ru' : 'en';
export const text = {
  ru: { title: 'Матнакаш', meaning: '«тянутый пальцами»', last: 'Двух одинаковых не бывает.', again: 'Ещё раз', sound: 'Звук', page: 'Ночная пекарня в Гюмри. Хлеб, который тянут пальцами.' },
  en: { title: 'Matnakash', meaning: '“pulled by fingers”', last: 'No two are alike.', again: 'Once more', sound: 'Sound', page: 'A night bakery in Gyumri and a bread that is pulled by fingers.' },
}[lang];
