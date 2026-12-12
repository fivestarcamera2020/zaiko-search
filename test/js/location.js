// 商品がどの棚にあるか（設計書「商品の詳しい画面」）。
// 在庫表に棚の列はないので、種類・値段・ランクから決める。地下1階の棚は値段ごとに分かれている。

// 地下1階の棚（地図 floormap.js の MAP_GROUPS と同じ名前）
export const B1_ZONES = ['new', 'p50', 'p30', 'p20', 'u20', 'film'];

// 2階にある種類（店内のフロアガイドより）
const FLOOR2 = new Set(['dslr', 'fslr', 'rf', 'mf', 'lens', 'other']);

// お試しコーナーは全品この値段（値段だけでは、奥の壁の商品と見分けられない）
const TRY_PRICE = 20000;

/**
 * 商品 → 場所
 *   { floor: 'b1', zones: [棚], maybeTry } ／ { floor: '2f' } ／ null（分からない。スタッフに聞いてもらう）
 */
export function locateItem(item) {
  const category = item?.category;
  if (FLOOR2.has(category)) return { floor: '2f' };
  if (category === 'cfilm') return b1('film');
  if (category !== 'cdigi') return null;
  if (item.rank === 'N') return b1('new');
  const price = item.price;
  if (typeof price !== 'number' || !Number.isFinite(price)) return null;
  if (price >= 50000) return b1('p50');
  if (price >= 30000) return b1('p30');
  if (price >= 20000) return b1('p20', price === TRY_PRICE);
  return b1('u20');
}

function b1(zone, maybeTry = false) {
  return { floor: 'b1', zones: [zone], maybeTry };
}
