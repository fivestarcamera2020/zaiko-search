import { t, getLang } from './i18n.js?v=a4ca37d1a31d';
import { createCard, appendCards, setName } from './render.js?v=a4ca37d1a31d';
import { locateItem } from './location.js?v=a4ca37d1a31d';
import { createFloorMap, fitMapLabels } from './floormap.js?v=a4ca37d1a31d';
import { findNearby } from './similar.js?v=a4ca37d1a31d';
import { icon } from './icons.js?v=a4ca37d1a31d';

export function openDetail(dialog, item, { items, foreignFor = () => null, onRankGuide, onShowStaff }) {
  const title = dialog.querySelector('[data-detail-title]');
  const body = dialog.querySelector('[data-detail-body]');
  const foreign = foreignFor(item);
  setName(title, foreign?.length ? foreign.join(' / ') : (item.names?.[getLang()] ?? item.name));
  body.replaceChildren();

  const card = createCard(item, foreign, { tappable: false, photoSizes: '(max-width: 640px) 92vw, 380px' });
  card.classList.add('detail-card');
  if (item.rank && onRankGuide) {
    const guide = el('button', 'text-link', t('rankGuideOpen'));
    guide.type = 'button';
    guide.addEventListener('click', onRankGuide);
    card.querySelector('.card-rank').append(' ', guide);
  }
  const about = el('div', 'detail-about'); // 写真・値段と、写真の断り書き
  about.append(card);
  if (item.sample) about.append(el('p', 'detail-sample', t('sampleDetail')));
  if (onShowStaff) {
    const show = el('button', 'btn-primary btn-wide detail-staff');
    show.type = 'button';
    show.append(icon('person'), el('span', '', t('staffShow')));
    show.addEventListener('click', onShowStaff);
    about.append(show);
  }
  body.append(about);

  const where = section('whereTitle');
  const loc = locateItem(item);
  const text = el('p', 'detail-where');
  let map = null;
  if (loc?.floor === 'b1') {
    text.textContent = t('whereB1', { where: loc.zones.map((z) => t('zoneWhere')[z]).join(' / ') });
    map = createFloorMap(loc.zones);
  } else {
    text.textContent = t(loc?.floor === '2f' ? 'where2F' : 'whereAsk');
  }
  where.append(text);
  body.classList.toggle('has-map', Boolean(map)); // 広い画面では、商品の右に地図を並べる
  if (map) {
    const box = el('div', 'detail-map');
    box.append(map);
    where.append(box);
  }
  body.append(where);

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
