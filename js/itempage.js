import { t, formatDateTime, formatYen } from './i18n.js?v=314958d4a873';
import { isPlainNumber, itemPageState, sameLook } from './itemlink.js?v=314958d4a873';
import { createFloorMap, fitMapLabels } from './floormap.js?v=314958d4a873';
import { locateItem } from './location.js?v=314958d4a873';
import { serialField, staffParts } from './staffcard.js?v=314958d4a873';

export function createItemPage(root, { onLeave, onRetry }) {
  const note = root.querySelector('[data-item-note]');
  const body = root.querySelector('[data-item-body]');
  let number = '';
  let picked = null; // 同じ番号の商品から選んだもの
  let last = null;
  let drawn = '';
  root.querySelector('[data-item-leave]').addEventListener('click', onLeave);

  function draw(now = last) {
    last = now;
    if (root.hidden || !now) return;
    const { items, check, updatedAt } = now;
    const { kind, matches, stale } = itemPageState({ number, items, check });
    const time = updatedAt ? formatDateTime(updatedAt) : '';
    note.textContent = stale ? t('staleNote', { t: time })
      : check === 'checking' && matches.length ? '最新の在庫を確かめています…'
        : check === 'ok' ? t('dataTime', { t: time }) : '';
    note.hidden = !note.textContent;
    note.classList.toggle('is-stale', stale);

    const item = kind === 'one' ? matches[0] : matches.find((it) => sameLook(it) === picked);
    const key = JSON.stringify([number, kind, picked, matches.map((it) => [sameLook(it), it.image])]);
    if (key === drawn) return;
    drawn = key;
    if (item) showItem(item, kind === 'many');
    else if (kind === 'many') showChoices(matches);
    else showMessage(kind);
  }

  function showItem(item, canGoBack) {
    const parts = staffParts(item, 'ja');
    const loc = locateItem(item);
    let map = null;
    if (loc?.floor === 'b1') {
      map = createFloorMap(loc.zones);
      const box = el('div', 'detail-map');
      box.append(map);
      parts.at(-1).append(box);
    }
    if (canGoBack) parts.at(-1).append(button('同じ番号の、ほかの商品を見る', () => pick(null)));
    body.replaceChildren(...parts);
    if (map) fitMapLabels(map);
  }

  function showChoices(matches) {
    const box = el('div', 'staff-info');
    box.append(el('p', 'item-message', `同じ番号の商品が ${matches.length} 点あります。見たい商品を選んでください。`));
    matches.forEach((it) => {
      const b = button('', () => pick(sameLook(it)));
      b.classList.add('item-choice');
      b.append(el('span', 'item-choice-name', it.name), el('span', '', [it.price == null ? '' : `¥${formatYen(it.price)}`, it.rank && `状態 ${it.rank}`].filter(Boolean).join('　')));
      box.append(b);
    });
    body.replaceChildren(box);
  }

  function showMessage(kind) {
    const plain = isPlainNumber(number);
    const box = el('div', 'staff-info');
    const [title, text] = {
      loading: ['在庫を読み込んでいます…', ''],
      gone: ['今の在庫にありません', '売れたか、まだ在庫のデータに入っていない商品です。'],
      offline: ['在庫を読み込めませんでした', `電波を確かめて、もう一度読み込んでください。${plain ? '急ぐときは、下の番号で商品を探せます。' : ''}`],
    }[kind];
    box.append(el('p', 'item-message', title));
    if (text) box.append(el('p', '', text));
    if (plain) box.append(serialField(number.split('/').filter(Boolean)));
    if (kind === 'offline') box.append(button('もう一度読み込む', onRetry));
    body.replaceChildren(box);
  }

  function pick(value) {
    picked = value;
    draw();
    window.scrollTo(0, 0);
  }

  return {
    isOpen: () => !root.hidden,
    open(value) {
      number = value;
      picked = null;
      drawn = '';
      root.hidden = false;
      draw();
      window.scrollTo(0, 0);
    },
    close() { root.hidden = true; },
    update: draw,
  };
}

function button(text, onClick) {
  const b = el('button', 'btn item-button', text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text) n.textContent = text;
  return n;
}
