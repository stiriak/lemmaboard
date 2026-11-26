// Runs before the page is drawn: sets <html data-theme="light|dark"> from the choice
// saved on this device ("system", "light" or "dark"). Keep in step with src/theme/theme.ts.
/* global document, window, localStorage */
(function () {
  var choice = 'system';
  try {
    choice = localStorage.getItem('lemmaboard.theme') || 'system';
  } catch {
    // Storage blocked (private mode): follow the system.
  }
  var dark =
    choice === 'dark' ||
    (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
