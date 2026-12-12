// 商品カードを描く。在庫表の文字は必ず textContent で入れる（HTML として扱わない）。
import { t, rankText, formatYen, getLang } from './i18n.js?v=475314e53c43';
import { OTHER_MAKER } from './search.js?v=475314e53c43';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// カード → 商品（タップで詳しい画面を開くときに使う）
export const cardItem = new WeakMap();

/**
 * foreign：海外名で探したときに大きく出す海外名（なければ null。そのときは商品名を大きく出す）
 * tappable：タップで詳しい画面を開くカードにする（詳しい画面の中の、いま見ている商品だけ false）
 */
export function createCard(item, foreign = null, { tappable = true } = {}) {
  const card = el('article', 'card');
  if (tappable) {
    card.classList.add('is-tappable');
    card.tabIndex = 0;
    card.setAttribute('role', 'button'); // 読み上げの名前はカードの中身（値段・状態も読まれる）
    cardItem.set(card, item);
  }

  if (item.image) {
    const img = el('img', 'card-image');
    img.src = item.image;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    card.append(img);
  }

  const body = el('div', 'card-body');
  const head = el('div', 'card-head');
  const maker = el('span', 'card-maker', item.maker === OTHER_MAKER ? t('makerOther') : item.maker);
  if (item.category) maker.append(el('span', 'card-type', ` · ${t('categories')[item.category] ?? ''}`));
  head.append(maker);
  if (item.rank) head.append(el('span', 'rank-badge', item.rank));
  if (foreign?.length) {
    const big = el('h3', 'card-name card-name-foreign', foreign.join(' / '));
    big.lang = 'en';
    body.append(head, big, el('p', 'card-local', `${t('localName')}: ${item.name}`));
  } else {
    body.append(head, el('h3', 'card-name', item.names?.[getLang()] ?? item.name));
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

/** results[from, to) を container の末尾に足す */
export function appendCards(container, results, from, to, foreignFor = () => null) {
  const frag = document.createDocumentFragment();
  for (let i = from; i < to; i++) frag.append(createCard(results[i], foreignFor(results[i])));
  container.append(frag);
}
