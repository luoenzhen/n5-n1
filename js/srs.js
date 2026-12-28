// Review schedule. A card is [stage, due(s), last(s), reps, lapses, modified(ms)].
// stage -1 = not learned, 0..8 = waiting for that interval to pass, 9 = mastered.
export const DAYS = [0, 1, 2, 4, 7, 15, 30, 60, 120];
export const DONE = 9;
export const LABEL = ['10 分钟', '1 天', '2 天', '4 天', '7 天', '15 天', '30 天', '60 天', '120 天', '已掌握'];
export const SHORT = ['10分', '1天', '2', '4', '7', '15', '30', '60', '120'];
const H4 = 4 * 3600e3; // a study day runs from 04:00 to 04:00 local time

const pad = n => String(n).padStart(2, '0');
export function dayKey(ms) {
  const d = new Date(ms - H4);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function dayStart(ms, plus = 0) {
  const d = new Date(ms - H4);
  d.setDate(d.getDate() + plus);
  d.setHours(4, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}
// the study day `plus` days from now, counted on the calendar: days are not all 24 hours long
export const dayAt = (ms, plus) => dayKey((dayStart(ms, plus) + 6 * 3600) * 1000);
export function dueFor(stage, ms) {
  if (stage >= DONE) return 0;
  return stage === 0 ? Math.floor(ms / 1000) + 600 : dayStart(ms, DAYS[stage]);
}
export function nextStage(stage, grade) {
  if (grade === 'forget') return 0;
  if (grade === 'vague') return Math.max(0, stage);
  return Math.min(DONE, Math.max(0, stage) + (grade === 'easy' ? 2 : 1));
}
export function learn(ms) { return [0, dueFor(0, ms), Math.floor(ms / 1000), 0, 0, ms]; }
export function rate(card, grade, ms) {
  const s = nextStage(card[0], grade);
  return [s, dueFor(s, ms), Math.floor(ms / 1000), card[3] + 1, card[4] + (grade === 'forget' && card[0] > 0 ? 1 : 0), ms];
}
export const isActive = c => !!c && c[0] >= 0 && c[0] < DONE;
export const isDue = (c, ms) => isActive(c) && c[1] <= ms / 1000;

// Estimated recall: 90% when a review falls due, falling along a stretched exponential.
export function recall(card, ms) {
  const span = card[0] === 0 ? 600 : (card[0] >= DONE ? 240 : DAYS[card[0]]) * 86400;
  const t = Math.max(0, ms / 1000 - card[2]);
  return Math.pow(0.9, Math.pow(t / span, 0.4));
}
// New words slow down, then stop, when today's reviews are far above the normal load (about 8 per new word).
export function newQuota(perDay, load) {
  const base = Math.max(perDay, 5);
  if (load > base * 13) return 0;
  if (load > base * 10) return Math.ceil(perDay / 2);
  return perDay;
}
