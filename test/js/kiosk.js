// 店頭iPad用（?kiosk=1）：しばらく操作がなければ、最初の画面に戻す。
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart', 'scroll'];

/**
 * getSeconds(): { idle, warn } を返す関数（設定シートの値）
 * onWarn(残り秒数 | null)：予告を出す／消す
 * onTimeout()：最初の画面に戻す
 */
export function createIdleTimer({ getSeconds, onWarn, onTimeout }) {
  let last = Date.now();
  let running = false;
  let warning = false;
  let timer = null;

  const bump = () => {
    last = Date.now();
    if (warning) {
      warning = false;
      onWarn(null);
    }
  };
  ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, bump, { passive: true, capture: true }));

  function tick() {
    if (!running) return;
    const { idle, warn } = getSeconds();
    const remain = Math.ceil(idle - (Date.now() - last) / 1000);
    if (remain <= 0) {
      stop();
      onTimeout();
    } else if (remain <= warn) {
      warning = true;
      onWarn(remain);
    }
  }

  function start() {
    running = true;
    last = Date.now();
    if (!timer) timer = setInterval(tick, 500);
  }

  function stop() {
    running = false;
    if (warning) {
      warning = false;
      onWarn(null);
    }
  }

  return { start, stop };
}
