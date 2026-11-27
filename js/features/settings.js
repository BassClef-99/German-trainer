export function initSettings() {
  // Theme selection, remembered between visits.
  (function () {
    const select = document.getElementById('themeSelect');
    const allowed = ['olive', 'pearl', 'notebook', 'dark', 'ocean', 'rose', 'minimal'];
    let saved = 'olive';
    try {
      saved = localStorage.getItem('gvt-theme') || 'olive';
      if (!localStorage.getItem('gvt-olive-introduced')) {
        if (saved === 'notebook') saved = 'olive';
        localStorage.setItem('gvt-olive-introduced', '1');
      }
    } catch (e) {}
    if (!allowed.includes(saved)) saved = 'olive';
    function apply(value) {
      document.documentElement.dataset.theme = value;
      select.value = value;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', value === 'pearl' ? '#dedde9' : value === 'olive' ? '#4b534b' : value === 'dark' ? '#0b1018' : '#f4eedf');
      try {
        localStorage.setItem('gvt-theme', value);
      } catch (e) {}
    }
    select.addEventListener('change', () => apply(select.value));
    apply(saved);
  })();

  // Central settings panel, preserving existing theme/language/edit handlers.
  (function () {
    const panel = document.getElementById('settingsPanel');
    const backdrop = document.getElementById('settingsBackdrop');
    const trigger = document.getElementById('openSettings');
    const close = document.getElementById('closeSettings');
    let previousFocus = null;
    let isOpen = false;
    panel.inert = true;
    function open() {
      if (isOpen) return;
      isOpen = true;
      previousFocus = document.activeElement;
      panel.inert = false;
      panel.setAttribute('aria-hidden', 'false');
      trigger.setAttribute('aria-expanded', 'true');
      backdrop.classList.add('is-open');
      panel.classList.add('is-open');
      document.body.classList.add('settings-open');
      requestAnimationFrame(() => {
        if (isOpen) close.focus({
          preventScroll: true
        });
      });
    }
    function dismiss() {
      if (!isOpen) return;
      isOpen = false;
      panel.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      panel.setAttribute('aria-hidden', 'true');
      panel.inert = true;
      document.body.classList.remove('settings-open');
      requestAnimationFrame(() => previousFocus?.focus({
        preventScroll: true
      }));
    }
    trigger.addEventListener('click', open);
    close.addEventListener('click', dismiss);
    backdrop.addEventListener('click', dismiss);
    document.addEventListener('keydown', e => {
      if (!panel.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        dismiss();
        return;
      }
      if (e.key === 'Tab') {
        const els = [...panel.querySelectorAll('button,select,input')].filter(el => !el.disabled);
        const first = els[0],
          last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
    ['editVerbs', 'editTenses', 'editPronouns'].forEach(id => document.getElementById(id).addEventListener('click', dismiss));
    const kb = document.getElementById('settingKeyboard'),
      large = document.getElementById('settingLargeText');
    const read = (key, fallback) => {
      try {
        return localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    };
    function apply() {
      document.body.classList.toggle('hide-german-keyboard', !kb.checked);
      document.body.classList.toggle('large-answer-text', large.checked);
      try {
        localStorage.setItem('gvt-show-keyboard', String(kb.checked));
        localStorage.setItem('gvt-large-text', String(large.checked));
      } catch {}
    }
    kb.checked = read('gvt-show-keyboard', 'true') !== 'false';
    large.checked = read('gvt-large-text', 'false') === 'true';
    apply();
    kb.addEventListener('change', apply);
    large.addEventListener('change', apply);
    document.getElementById('resetSettings').addEventListener('click', () => {
      kb.checked = true;
      large.checked = false;
      apply();
      document.getElementById('themeSelect').value = 'olive';
      document.getElementById('themeSelect').dispatchEvent(new Event('change'));
      document.getElementById('interfaceLanguage').value = 'en';
      document.getElementById('interfaceLanguage').dispatchEvent(new Event('change'));
      dismiss();
    });
  })();

  // Keep the header language shortcut synchronized with the full settings selector.
  (function () {
    const quick = document.getElementById('quickLanguage');
    const full = document.getElementById('interfaceLanguage');
    if (!quick || !full) return;
    const sync = () => {
      if (quick.value !== full.value) quick.value = full.value;
    };
    quick.addEventListener('change', () => {
      full.value = quick.value;
      full.dispatchEvent(new Event('change', {
        bubbles: true
      }));
    });
    full.addEventListener('change', sync);
    sync();
    window.addEventListener('pageshow', sync);
  })();
}
