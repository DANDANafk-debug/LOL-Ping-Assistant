import type { CardApi, CardState } from '../../shared/aiResultCard';
import { renderMarkdown } from '../teammate/markdown';

declare global {
  interface Window {
    cardApi: CardApi;
  }
}

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
};

const title = el('title');
const save = el<HTMLButtonElement>('save');
const copy = el<HTMLButtonElement>('copy');
const close = el<HTMLButtonElement>('close');
const body = el('body');
const actions = el('actions');
const retry = el<HTMLButtonElement>('retry');
const settings = el<HTMLButtonElement>('settings');

let copiedTimer: number | undefined;
let lastText = '';

function render(s: CardState): void {
  title.textContent = s.title;
  save.hidden = !(s.canSave || s.saved);
  save.textContent = s.saved ? s.labels.saved : s.labels.save;
  save.classList.toggle('saved', s.saved);
  save.disabled = s.saved;
  copy.textContent = s.labels.copy;
  copy.hidden = s.text === '';
  close.title = s.labels.close;
  retry.textContent = s.labels.retry;
  settings.textContent = s.labels.openSettings;

  const waiting = s.status === 'streaming' && s.text === '';
  body.className = s.status === 'error' ? 'error' : waiting ? 'waiting' : '';
  const shown = s.status === 'error' ? s.error
    : waiting ? s.labels.waiting
      : s.status === 'stopped' && s.text === '' ? s.labels.stopped
        : s.text;

  // Keep the reader's place unless they were already at the bottom of a growing answer.
  const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 24;
  const isAnswer = s.status !== 'error' && s.text !== '';
  body.classList.toggle('md', isAnswer);
  if (isAnswer) body.innerHTML = renderMarkdown(shown); // sanitized: no images, forms, scripts or links
  else body.textContent = shown;
  if (s.status === 'streaming' && s.text !== lastText && atBottom) body.scrollTop = body.scrollHeight;
  lastText = s.text;

  retry.hidden = !(s.status === 'error' && s.canRetry);
  settings.hidden = !(s.status === 'error' && s.needsKey);
  actions.hidden = retry.hidden && settings.hidden;
}

copy.addEventListener('click', () => {
  window.cardApi.copy();
  const label = copy.textContent;
  copy.textContent = copy.dataset.copied ?? label;
  window.clearTimeout(copiedTimer);
  copiedTimer = window.setTimeout(() => { copy.textContent = label; }, 1200);
});
save.addEventListener('click', () => { if (!save.disabled) window.cardApi.save(); });
close.addEventListener('click', () => window.cardApi.close());
retry.addEventListener('click', () => window.cardApi.retry());
settings.addEventListener('click', () => window.cardApi.openSettings());

window.cardApi.onState((s) => {
  copy.dataset.copied = s.labels.copied;
  render(s);
});
window.cardApi.ready();
