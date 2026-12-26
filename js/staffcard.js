import { t, tIn, getLang, formatYen } from './i18n.js?v=f9f4d0d354db';
import { locateItem } from './location.js?v=f9f4d0d354db';
import { OTHER_MAKER } from './search.js?v=f9f4d0d354db';
import { photoFrame, setName } from './render.js?v=f9f4d0d354db';
import { rankTag } from './rankbadge.js?v=f9f4d0d354db';
import { createQr } from './qr.js?v=f9f4d0d354db';
import { onLongPress } from './longpress.js?v=f9f4d0d354db';

const QR_SECONDS = 30; // 店員が読んで商品を取りに行ったあと、お客様の前に出たままにしない

const HOLD_WORD = { ja: 'スタッフ', en: 'staff', ko: '직원', 'zh-Hans': '店员', 'zh-Hant': '店員', fr: 'personnel' };
const LANG_JA = { en: '英語', ko: '韓国語', 'zh-Hans': '中国語（簡体字）', 'zh-Hant': '中国語（繁体字）', fr: 'フランス語' };

export function staffCardData(item, lang) {
  const local = item.names?.[lang];
  const heading = tIn(lang, 'staffShowTitle');
  const at = heading.indexOf(HOLD_WORD[lang]);
  const end = at + HOLD_WORD[lang].length;
  const type = tIn('ja', 'categories')[item.category] ?? '';
  const maker = item.maker === OTHER_MAKER ? tIn('ja', 'makerOther') : item.maker;
  return {
    heading,
    headingParts: [heading.slice(0, at), heading.slice(at, end), heading.slice(end)], // 真ん中が長押しに反応する言葉
    note: LANG_JA[lang] ? `お客様がこちらの商品をお探しです（お客様の言語：${LANG_JA[lang]}）` : '',
    name: item.name,
    subName: lang !== 'ja' && local && local !== item.name ? local : '',
    kind: [maker, type].filter(Boolean).join('・'),
    rank: item.rank || '',
    price: item.price ?? null,
    serials: (item.serial || '').split('/').map((s) => s.trim()).filter(Boolean),
    where: whereJa(item),
    hasPhoto: Boolean(item.image || item.sample),
  };
}

function whereJa(item) {
  const loc = locateItem(item);
  if (loc?.floor === '2f') return tIn('ja', 'where2F');
  if (loc?.floor !== 'b1') return '';
  const names = tIn('ja', 'zoneWhere');
  return tIn('ja', 'whereB1', { where: loc.zones.map((z) => names[z]).join(' / ') });
}

export function openStaffCard(dialog, item, { link = '' } = {}) {
  const lang = getLang();
  const body = dialog.querySelector('[data-staff-body]');
  body.replaceChildren(...staffParts(item, lang));
  const [before, word, after] = staffCardData(item, lang).headingParts;
  const hold = el('span', 'staff-hold', word);
  if (link) onLongPress(hold, () => showQr(body, link));
  dialog.querySelector('[data-staff-title]').replaceChildren(before, hold, after);

  if (!dialog.open) dialog.showModal();
  body.scrollTop = 0;
  dialog.querySelector('[data-staff-close]').focus({ preventScroll: true });
}

function showQr(body, link) {
  if (body.querySelector('.staff-qr')) return;
  const svg = createQr(link, 'この商品のページを開く QR コード');
  if (!svg) return;
  const photo = body.querySelector('.staff-photo');
  const box = el('div', 'staff-qr');
  box.lang = 'ja';
  const hide = el('button', 'btn', 'QR を消す');
  hide.type = 'button';
  const remove = () => { box.remove(); if (photo) photo.hidden = false; };
  hide.addEventListener('click', remove);
  box.append(svg, el('p', '', '店員用：スマホのカメラで読むと、この商品のページが開きます'), hide);
  if (photo) photo.hidden = true;
  body.prepend(box);
  body.scrollTop = 0;
  setTimeout(remove, QR_SECONDS * 1000);
}

export function staffParts(item, lang) {
  const d = staffCardData(item, lang);
  const info = el('div', 'staff-info');
  info.lang = 'ja';

  if (d.note) info.append(el('p', 'staff-note', d.note));
  const names = el('div', 'staff-names');
  names.append(setName(el('p', 'staff-name'), d.name));
  if (d.subName) {
    const sub = el('p', 'staff-subname', d.subName);
    sub.lang = lang;
    names.append(sub);
  }
  const kind = el('p', 'staff-kind', d.kind);
  if (d.rank) kind.append(rankTag(d.rank, tIn('ja', 'rankWord')));
  names.append(kind);
  info.append(names);

  if (d.serials.length) {
    info.append(serialField(d.serials));
  }
  if (d.price != null) {
    const box = field('値段');
    const price = el('p', 'staff-price', `¥${formatYen(d.price)}`);
    price.append(el('span', 'price-tax', tIn('ja', 'taxIncl')));
    box.append(price);
    info.append(box);
  }
  if (d.where) {
    const box = field('場所');
    box.append(el('p', 'staff-where', d.where));
    info.append(box);
  }

  const parts = [info];
  if (d.hasPhoto) {
    const photo = el('div', 'staff-photo');
    photo.append(photoFrame(item, '(max-width: 999px) 92vw, 460px'));
    if (item.sample) photo.append(el('p', 'detail-sample', t('sampleDetail')));
    parts.unshift(photo);
  }
  return parts;
}

export function serialField(serials) {
  const box = field(tIn('ja', 'serial'), 'staff-serials');
  box.classList.toggle('is-many', serials.length > 1);
  box.append(...serials.map((s) => el('p', 'staff-serial', s)));
  return box;
}

export function closeStaffCard(dialog) {
  if (dialog.open) dialog.close();
}

function field(label, className = '') {
  const box = el('div', `staff-field ${className}`.trim());
  box.append(el('p', 'staff-label', label));
  return box;
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}
