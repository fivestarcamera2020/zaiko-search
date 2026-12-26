import { t } from './i18n.js?v=a4ca37d1a31d';
import { appendCards } from './render.js?v=a4ca37d1a31d';
import { OTHER_MAKER } from './search.js?v=a4ca37d1a31d';
import { quizStep, QUIZ_LIMIT } from './quiz.js?v=a4ca37d1a31d';

const SWATCH = {
  black: '#1c1c1e', silver: '#c7c7cc', white: '#ffffff', red: '#e5302f', blue: '#2f6fde', pink: '#f49ac1', gold: '#d4af37',
  brown: '#8b5a2b', gray: '#8e8e93', green: '#34a853', orange: '#f39c12', purple: '#8e44ad', yellow: '#f7d63c',
};

let ctx = null; // { dialog, getItems, answers, shown }

export function openQuiz(dialog, getItems) {
  ctx = { dialog, getItems, answers: [], shown: QUIZ_LIMIT };
  render();
  if (!dialog.open) dialog.showModal();
  focusFirst();
}

export function closeQuiz(dialog) {
  if (ctx?.dialog === dialog) ctx.answers = [];
  if (dialog.open) dialog.close();
}

export function quizBack() {
  if (!ctx?.answers.length) return;
  ctx.answers.pop();
  ctx.shown = QUIZ_LIMIT;
  render();
  focusFirst();
}

function choose(question, answer) {
  ctx.answers.push({ q: question, a: answer });
  ctx.shown = QUIZ_LIMIT;
  render();
  focusFirst();
}

function restart() {
  ctx.answers = [];
  ctx.shown = QUIZ_LIMIT;
  render();
  focusFirst();
}

function render() {
  const { dialog, answers } = ctx;
  const body = dialog.querySelector('[data-quiz-body]');
  dialog.querySelector('[data-quiz-back]').classList.toggle('is-hidden', answers.length === 0);
  const step = quizStep(ctx.getItems(), answers);
  body.replaceChildren(...(step.done ? resultView(step) : questionView(step)));
  body.scrollTop = 0;
}

function focusFirst() {
  ctx.dialog.querySelector('[data-quiz-body] button')?.focus({ preventScroll: true });
}

function questionView(step) {
  const { question, options, remain } = step;
  const list = el('div', `quiz-options${question === 'style' || question === 'cond' ? ' is-wide' : ''}`);
  for (const { id, count } of options) list.append(optionButton(question, id, count));
  list.append(optionButton(question, 'any', remain));
  return [
    el('p', 'quiz-remain', t('quizRemain', { n: num(remain) })),
    el('h3', 'quiz-question', t('quizQuestions')[question]),
    list,
  ];
}

function optionButton(question, id, count) {
  const b = el('button', `quiz-option${id === 'any' ? ' is-any' : ''}`);
  b.type = 'button';
  if (question === 'color' && SWATCH[id]) {
    const sw = el('span', 'quiz-swatch');
    sw.style.background = SWATCH[id];
    b.append(sw);
  }
  const [label, hint] = id === 'any' ? [t('quizAny'), null] : labelOf(question, id);
  const text = el('span', 'quiz-option-text');
  text.append(el('span', 'quiz-option-label', label));
  if (hint) text.append(el('span', 'quiz-option-hint', hint));
  b.append(text, el('span', 'quiz-option-count', t('quizCount', { n: num(count) })));
  b.addEventListener('click', () => choose(question, id));
  return b;
}

function labelOf(question, id) {
  switch (question) {
    case 'style': return t('quizStyles')[id];
    case 'budget': return [t('quizBudgets')[id], null];
    case 'maker': return [id === OTHER_MAKER ? t('makerOther') : id, null];
    case 'color': return [t('quizColors')[id], null];
    case 'cond': return t('quizConds')[id];
    default: return [id, null];
  }
}

function resultView(step) {
  const { results } = step;
  const out = [el('h3', 'quiz-question', t('quizResultTitle', { n: num(results.length) }))];

  const chosen = ctx.answers.filter(({ a }) => a !== 'any');
  if (chosen.length) {
    const chips = el('div', 'quiz-chips');
    for (const { q, a } of chosen) chips.append(el('span', 'quiz-chip', labelOf(q, a)[0]));
    out.push(chips);
  }

  if (results.length) out.push(el('p', 'quiz-note', t('quizTryNote')));

  const grid = el('div', 'results is-cards quiz-results');
  appendCards(grid, results, 0, Math.min(ctx.shown, results.length));
  out.push(grid);

  const actions = el('div', 'quiz-actions');
  if (results.length > ctx.shown) {
    const more = el('button', 'btn glass quiz-more', t('quizMore'));
    more.type = 'button';
    more.addEventListener('click', () => {
      const from = ctx.shown;
      ctx.shown += QUIZ_LIMIT;
      appendCards(grid, results, from, Math.min(ctx.shown, results.length));
      if (results.length <= ctx.shown) more.remove();
    });
    actions.append(more);
  }
  const again = el('button', 'btn-primary quiz-restart', t('quizRestart'));
  again.type = 'button';
  again.addEventListener('click', restart);
  actions.append(again);
  out.push(actions);
  return out;
}

function num(n) {
  return n.toLocaleString('ja-JP');
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}
