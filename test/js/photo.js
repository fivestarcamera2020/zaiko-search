const PHOTO_HOST = 'https://cdn.shopify.com/s/files/';

export function photoSrc(url, width) {
  if (typeof url !== 'string' || !url.startsWith(PHOTO_HOST)) return '';
  return `${url}${url.includes('?') ? '&' : '?'}width=${width}`;
}

export function photoSrcSet(url, widths) {
  return widths.map((w) => [photoSrc(url, w), w]).filter(([src]) => src).map(([src, w]) => `${src} ${w}w`).join(', ');
}
