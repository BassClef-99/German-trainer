// Existing publisher banners only. No popunder, overlay, or top navigation permissions.
(() => {
  const areas = [...document.querySelectorAll('[data-ad-area]')];
  const page = document.getElementById('page1');
  const chooser = document.getElementById('verbPracticeChooser');
  if (!page || !chooser) return;
  const slots = areas.flatMap(area => [...area.querySelectorAll('[data-ad-key]')]);
  const visibleHome = () => !page.classList.contains('hidden') && !chooser.classList.contains('hidden');
  const canShow = () => navigator.onLine !== false && visibleHome() && location.protocol !== 'file:';
  const wide = matchMedia('(min-width: 1440px)');
  const fits = slot => {
    const area = slot.closest('[data-ad-area]');
    if (area.classList.contains('ad-rail')) return wide.matches;
    const width = Number(slot.dataset.adWidth);
    const available = area.clientWidth;
    // One primary banner format, chosen by actual space; rectangle and medium banner in footer.
    if (area.classList.contains('ad-between')) return width === (available >= 728 ? 728 : 320) && width <= available;
    return width <= available;
  };
  function mount(slot) {
    if (!canShow() || slot.hidden || slot.closest('[data-ad-area]').hidden || slot.firstElementChild) return;
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    frame.title = 'Advertisement';
    frame.className = 'ad-frame';
    frame.loading = 'lazy';
    frame.width = slot.dataset.adWidth;
    frame.height = slot.dataset.adHeight;
    frame.src = './assets/ad.html#' + encodeURIComponent(slot.dataset.adKey);
    slot.append(frame);
  }
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) mount(entry.target);
  }, {rootMargin:'150px'}) : null;
  function sync() {
    const enabled = canShow();
    for (const area of areas) {
      area.hidden = !enabled || (area.classList.contains('ad-rail') && !wide.matches);
      if (area.hidden) continue;
      const children = [...area.querySelectorAll('[data-ad-key]')];
      for (const slot of children) slot.hidden = !fits(slot);
      if (!children.some(slot => !slot.hidden) && !area.querySelector('.ad-link')) area.hidden = true;
    }
    for (const slot of slots) {
      const inactive = slot.hidden || slot.closest('[data-ad-area]').hidden;
      if (inactive) { observer?.unobserve(slot); slot.replaceChildren(); continue; }
      if (observer) observer.observe(slot); else mount(slot);
    }
  }
  const stateObserver = new MutationObserver(sync);
  for (const el of [page, chooser]) stateObserver.observe(el, {attributes:true, attributeFilter:['class']});
  wide.addEventListener('change',sync);
  window.addEventListener('resize',sync,{passive:true});
  window.addEventListener('online',sync);
  window.addEventListener('offline',sync);
  sync();
})();
