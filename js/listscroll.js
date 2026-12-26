
export const TOUCH_WIDE = '(min-width: 700px) and (min-height: 500px) and (any-pointer: coarse)';

export function createListScroller({ main, sentinel, onNearEnd, win = window }) {
  const wide = win.matchMedia(TOUCH_WIDE);
  let top = 0; // いま見ている位置（向きを変えたときに引き継ぐ）
  let watcher = null;

  const settled = () => wide.matches === (win.getComputedStyle(main).overflowY !== 'visible');
  main.addEventListener('scroll', () => { if (wide.matches && settled()) top = main.scrollTop; }, { passive: true });
  win.addEventListener('scroll', () => { if (!wide.matches && settled()) top = win.scrollY; }, { passive: true });

  function watch() {
    watcher?.disconnect();
    watcher = new win.IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) onNearEnd();
    }, { root: wide.matches ? main : null, rootMargin: '800px 0px' });
    watcher.observe(sentinel);
  }

  wide.addEventListener('change', () => {
    const keep = top;
    if (wide.matches) main.scrollTop = keep;
    else win.scrollTo({ top: keep });
    watch();
  });
  watch();

  function toTop() {
    top = 0;
    win.scrollTo({ top: 0 });
    if (!wide.matches || !main.scrollTop) return;
    main.style.overflowY = 'hidden';
    main.scrollTop = 0;
    win.setTimeout(() => { main.style.overflowY = ''; }, 100);
  }

  return { toTop };
}
