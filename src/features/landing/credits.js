// Pravila kreditov so v aplikaciji definirana na enem mestu; javne strani jih
// samo preberejo, da se besedilo ne razhaja z dejanskim delovanjem.
export {
  TOKEN_CAP,
  TOKEN_START,
  TOKEN_DAILY,
  TUTOR_COST,
  EXTRACT_COST,
} from '../study/shared/content.js';

// Slovenski sklon za »porabi N kreditov« (tožilnik) in »N krediti« (imenovalnik).
export function creditsLabel(n) {
  const mod100 = n % 100;
  if (mod100 === 1) return `${n} kredit`;
  if (mod100 === 2) return `${n} kredita`;
  if (mod100 === 3 || mod100 === 4) return `${n} kredite`;
  return `${n} kreditov`;
}

export function conversionsLabel(n) {
  const mod100 = n % 100;
  if (mod100 === 1) return `${n} pretvorba`;
  if (mod100 === 2) return `${n} pretvorbi`;
  if (mod100 === 3 || mod100 === 4) return `${n} pretvorbe`;
  return `${n} pretvorb`;
}

export function messagesLabel(n) {
  const mod100 = n % 100;
  if (mod100 === 1) return `${n} sporočilo`;
  if (mod100 === 2) return `${n} sporočili`;
  if (mod100 === 3 || mod100 === 4) return `${n} sporočila`;
  return `${n} sporočil`;
}
