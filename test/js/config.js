// 画面の設定。本番とテストで違うのは apiUrl と、端末に保存するときの名前（tools/build-site.mjs が書き換える）。
export const CONFIG = Object.freeze({
  // GAS のウェブアプリのURL（…/exec）。空のときは手元の確認用データ（dev/mock-data.json）を読む。
  apiUrl: 'https://script.google.com/macros/s/AKfycbzhe2o252liNneYIbMnn76tcoa9MQZVTHK1P035Q8Vv2c4bEdaUs-UGJBhyY7695Hqwow/exec',
  mockUrl: 'dev/mock-data.json',
  // 端末に保存するときの名前。本番（/）とテスト（/test/）は同じ github.io の中なので、名前で分ける
  storageKey: 'zaiko-search:test:v1',
  prefsKey: 'zaiko-search:test:prefs',
  // 画面のプログラムの版（tools/build-site.mjs が公開のたびに書き換える）。'dev' のときは版を確かめない
  appVersion: '249359a279e2',
  pageSize: 40,
  recheckMinutes: 60,
  requestTimeoutMs: 20000,
});
