
export const B1_ZONES = ['new', 'p50', 'p30', 'p20', 'flat20', 'u20', 'film'];

const FLOOR2 = new Set(['dslr', 'ml', 'fslr', 'rf', 'mf', 'lens', 'other']);

const FLAT_PRICE = 20000;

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
  if (price > FLAT_PRICE) return b1('p20');
  if (price === FLAT_PRICE) return b1('flat20');
  return b1('u20');
}

function b1(zone) {
  return { floor: 'b1', zones: [zone] };
}
