import { t } from './i18n.js?v=048ebbe377b2';

export function createSuggest({ input, find, onPick }) {
  const form = input.form;
  const box = document.createElement('ul');
  box.className = 'suggest';
  box.id = `${input.id}-suggest`;
  box.setAttribute('role', 'listbox');
  box.hidden = true;
  form.append(box);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', box.id);
  input.setAttribute('aria-expanded', 'false');

  let list = [];
  let active = -1;

  function setActive(index) {
    active = index;
    [...box.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === index)));
    if (index < 0) input.removeAttribute('aria-activedescendant');
    else {
      input.setAttribute('aria-activedescendant', box.children[index].id);
      box.children[index].scrollIntoView({ block: 'nearest' });
    }
  }

  function close() {
    if (box.hidden) return;
    list = [];
    setActive(-1);
    box.hidden = true;
    box.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
  }

  function fit() {
    if (box.hidden) return;
    const view = window.visualViewport ?? { offsetTop: 0, height: window.innerHeight };
    const room = Math.max(view.offsetTop + view.height - box.getBoundingClientRect().top - 8, 120);
    const rows = [...box.children];
    const last = rows[rows.length - 1];
    const limit = Math.min(room, 8.5 * rows[0].offsetHeight);
    const middle = (li) => li.offsetTop + li.offsetHeight / 2;
    const cut = rows.filter((li) => middle(li) <= limit).pop() ?? rows[0];
    const fits = last.offsetTop + last.offsetHeight + rows[0].offsetTop <= limit + rows[0].offsetHeight / 2 && last.offsetTop + last.offsetHeight <= room;
    box.style.maxHeight = fits ? '' : `${middle(cut)}px`;
  }

  function refresh() {
    list = document.activeElement === input ? find(input.value.slice(0, 100)) : [];
    if (!list.length) { close(); return; }
    box.setAttribute('aria-label', t('suggestLabel'));
    box.replaceChildren(...list.map((s, i) => option(s, `${box.id}-${i}`)));
    setActive(-1);
    box.hidden = false;
    box.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
    fit();
  }

  function pick(index) {
    const { query, pick: picked } = list[index];
    close();
    onPick(query, picked);
  }

  box.addEventListener('mousedown', (e) => e.preventDefault());
  box.addEventListener('click', (e) => {
    const index = [...box.children].indexOf(e.target.closest('[role="option"]'));
    if (index >= 0) pick(index);
  });
  input.addEventListener('keydown', (e) => {
    if (box.hidden || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = active + step;
      setActive(next >= list.length ? -1 : next < -1 ? list.length - 1 : next);
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape') {
      e.preventDefault(); // 検索欄の言葉は消さず、候補だけ閉じる
      close();
    }
  });
  input.addEventListener('input', refresh);
  input.addEventListener('focus', () => { if (input.value.trim()) refresh(); });
  input.addEventListener('blur', close);
  form.addEventListener('submit', close);
  document.addEventListener('pointerdown', (e) => { if (!form.contains(e.target)) close(); }, true);

  window.visualViewport?.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('scroll', fit);

  return { refresh, close };
}

function option(s, id) {
  const li = document.createElement('li');
  li.className = 'suggest-item';
  li.id = id;
  li.setAttribute('role', 'option');
  li.append(part('suggest-name', s.name), part('suggest-local', s.local), part('suggest-count', t('suggestCount', { n: s.count.toLocaleString() })));
  return li;
}

function part(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}
