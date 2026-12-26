import { t, rankText, formatYen, getLang } from './i18n.js?v=d077a903445f';
import { OTHER_MAKER } from './search.js?v=d077a903445f';
import { rankTag } from './rankbadge.js?v=d077a903445f';
import { icon } from './icons.js?v=d077a903445f';
import { photoSrc, photoSrcSet } from './photo.js?v=d077a903445f';
import { nameParts } from './viewrules.js?v=d077a903445f';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export const cardItem = new WeakMap();

const CARD_PHOTO_SIZES = '(max-width: 560px) 92vw, 320px';
const LIST_PHOTO_SIZES = '120px'; // リスト表示の小さい写真（スマホだけ）

export function setPhotoSizes(container, isList) {
  container.querySelectorAll('.card-image').forEach((img) => { img.sizes = isList ? LIST_PHOTO_SIZES : CARD_PHOTO_SIZES; });
}

export function setName(node, name) {
  node.replaceChildren(...nameParts(name).flatMap((p) => {
    const text = p.keep ? el('span', 'name-keep', p.text) : document.createTextNode(p.text);
    return p.breakAfter ? [text, document.createElement('wbr')] : [text];
  }));
  return node;
}

function photoFrame(item, sizes) {
  const sample = item.image ? null : item.sample;
  const url = sample ? sample.url : item.image;
  const frame = el('div', 'card-photo');
  const none = () => {
    frame.classList.remove('is-sample');
    frame.classList.add('is-none');
    frame.replaceChildren(icon('camera', 'card-photo-icon'), el('span', '', t('noPhoto')));
  };
  const src = photoSrc(url, 640);
  if (!src) {
    none();
    return frame;
  }
  const img = el('img', 'card-image');
  img.alt = ''; // 商品名はすぐ下に文字で出ている
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', none, { once: true });
  img.sizes = sizes;
  img.srcset = photoSrcSet(url, [320, 640, 960]);
  img.src = src;
  frame.append(img);
  if (sample) {
    frame.classList.add('is-sample');
    frame.append(el('span', 'sample-mark', t('sampleMark')), el('span', 'sample-note', t(sample.otherColor ? 'sampleColor' : 'sampleSame')));
  }
  return frame;
}

export function createCard(item, foreign = null, { tappable = true, photoSizes = CARD_PHOTO_SIZES } = {}) {
  const card = el('article', 'card');
  if (tappable) {
    card.classList.add('is-tappable');
    card.tabIndex = 0;
    card.setAttribute('role', 'button'); // 読み上げの名前はカードの中身（値段・状態も読まれる）
    cardItem.set(card, item);
  }

  if (item.image !== null) {
    card.classList.add('has-photo');
    card.append(photoFrame(item, photoSizes));
  }

  const body = el('div', 'card-body');
  const head = el('div', 'card-head');
  const maker = el('span', 'card-maker', item.maker === OTHER_MAKER ? t('makerOther') : item.maker);
  if (item.category) maker.append(el('span', 'card-type', ` · ${t('categories')[item.category] ?? ''}`));
  head.append(maker);
  if (item.rank) head.append(rankTag(item.rank, t('rankWord')));
  if (foreign?.length) {
    const big = setName(el('h3', 'card-name card-name-foreign'), foreign.join(' / '));
    big.lang = 'en';
    body.append(head, big, el('p', 'card-local', `${t('localName')}: ${item.name}`));
  } else {
    body.append(head, setName(el('h3', 'card-name'), item.names?.[getLang()] ?? item.name));
  }
  if (item.rank) body.append(el('p', 'card-rank', rankText(item.rank)));
  if (item.description) body.append(el('p', 'card-extra', item.description));
  if (item.accessories) body.append(el('p', 'card-extra', `${t('accessories')}: ${item.accessories}`));

  const priceBox = el('div', 'card-price');
  if (item.price != null) {
    const main = el('p', 'price');
    main.append(el('span', 'price-yen', '¥'), el('span', 'price-num', formatYen(item.price)), el('span', 'price-tax', t('taxIncl')));
    priceBox.append(main, el('p', 'price-taxfree', `${t('taxFree')} ¥${formatYen(item.taxFree)}`));
  } else {
    priceBox.append(el('p', 'price-ask', t('priceAsk')));
  }
  body.append(priceBox);
  if (item.serial) body.append(el('p', 'card-serial', `${t('serial')} ${item.serial}`));

  card.append(body);
  return card;
}

export function appendCards(container, results, from, to, foreignFor = () => null) {
  const frag = document.createDocumentFragment();
  const photoSizes = container.classList.contains('is-list') ? LIST_PHOTO_SIZES : CARD_PHOTO_SIZES;
  for (let i = from; i < to; i++) frag.append(createCard(results[i], foreignFor(results[i]), { photoSizes }));
  container.append(frag);
}
