// 商品の詳しい画面（設計書「商品の詳しい画面」）。
// 商品・この商品の場所（地図）・性能が近い商品（店に入ってきたのが古い順）を、<dialog data-detail> に出す。
import { t, getLang } from './i18n.js?v=475314e53c43';
import { createCard, appendCards } from './render.js?v=475314e53c43';
import { locateItem } from './location.js?v=475314e53c43';
import { createFloorMap, fitMapLabels } from './floormap.js?v=475314e53c43';
import { findNearby } from './similar.js?v=475314e53c43';

/**
 * dialog の中身を item で作り直して開く（開いていれば中身だけ替えて、いちばん上に戻す）
 * foreignFor：海外名で探したときの海外名（一覧のカードと同じ。なければ null）
 */
export function openDetail(dialog, item, { items, foreignFor = () => null }) {
  const title = dialog.querySelector('[data-detail-title]');
  const body = dialog.querySelector('[data-detail-body]');
  const foreign = foreignFor(item);
  title.textContent = foreign?.length ? foreign.join(' / ') : (item.names?.[getLang()] ?? item.name);
  body.replaceChildren();

  const card = createCard(item, foreign, { tappable: false });
  card.classList.add('detail-card');
  body.append(card);

  // この商品の場所
  const where = section('whereTitle');
  const loc = locateItem(item);
  const text = el('p', 'detail-where');
  let map = null;
  if (loc?.floor === 'b1') {
    text.textContent = t('whereB1', { where: loc.zones.map((z) => t('zoneWhere')[z]).join(' / ') });
    map = createFloorMap(loc.maybeTry ? [...loc.zones, 'try'] : loc.zones);
  } else {
    text.textContent = t(loc?.floor === '2f' ? 'where2F' : 'whereAsk');
  }
  where.append(text);
  if (loc?.maybeTry) where.append(el('p', 'detail-where-note', t('whereMaybeTry')));
  if (map) {
    const box = el('div', 'detail-map');
    box.append(map);
    where.append(box);
  }
  body.append(where);

  // 性能が近い商品（店に入ってきたのが古い順）
  const near = section('nearbyTitle');
  const list = findNearby(items, item);
  if (list.length) {
    const grid = el('div', 'results is-cards detail-nearby');
    appendCards(grid, list, 0, list.length);
    near.append(grid);
  } else {
    near.append(el('p', 'detail-none', t('nearbyNone')));
  }
  body.append(near);

  if (!dialog.open) dialog.showModal();
  body.scrollTop = 0;
  dialog.querySelector('[data-detail-close]')?.focus({ preventScroll: true });
  if (map) fitMapLabels(map);
}

export function closeDetail(dialog) {
  if (dialog.open) dialog.close();
}

function section(titleKey) {
  const s = el('section', 'detail-section');
  s.append(el('h3', 'detail-heading', t(titleKey)));
  return s;
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}
