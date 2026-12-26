const HOLD_MS = 1000;
const MOVE_PX = 12;

export function onLongPress(target, run) {
  let timer = null;
  let from = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  target.addEventListener('pointerdown', (e) => {
    cancel();
    if (!e.isPrimary || e.button !== 0) return;
    from = [e.clientX, e.clientY];
    timer = setTimeout(() => { timer = null; run(); }, HOLD_MS);
  });
  target.addEventListener('pointermove', (e) => {
    if (timer && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > MOVE_PX) cancel();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => target.addEventListener(type, cancel));
}
