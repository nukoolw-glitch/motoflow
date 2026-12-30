(() => {
  const key = 'carflow-theme';
  function apply(value) {
    const theme = value === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    for (const button of document.querySelectorAll('[data-theme-choice]')) {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    }
    document.dispatchEvent(new CustomEvent('card-themechange',{detail:{theme}}));
  }
  const fallback = document.currentScript?.dataset.default || 'dark';
  let initial;
  try { initial = localStorage.getItem(key); } catch {}
  apply(initial || fallback);
  document.addEventListener('DOMContentLoaded', () => apply(document.documentElement.dataset.theme));
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-theme-choice]');
    if (!button) return;
    const value = button.dataset.themeChoice;
    apply(value);
    try { localStorage.setItem(key,value); } catch {}
  });
  window.addEventListener('storage', event => {
    if (event.key === key) apply(event.newValue || fallback);
  });
})();
