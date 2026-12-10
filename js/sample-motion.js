// Sample designs: one Pause motion button in the sample strip (WCAG 2.2.2).
// Pausing freezes every CSS animation and sets html[data-motion="off"];
// each page's repeating timers check that flag and skip their turn.
(function () {
  var root = document.documentElement;
  var tag = document.querySelector('.sample-tag');
  if (!tag) return;
  var css = document.createElement('style');
  css.textContent =
    'html[data-motion="off"] *, html[data-motion="off"] *::before, html[data-motion="off"] *::after { animation-play-state: paused !important; }' +
    '.motion-btn { margin: 0 0 0 10px; min-height: 24px; padding: 2px 6px; font: inherit; color: inherit; background: none; border: 0; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }' +
    '.motion-btn:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }';
  document.head.appendChild(css);
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'motion-btn';
  btn.setAttribute('aria-pressed', 'false');
  btn.textContent = 'Pause motion';
  btn.addEventListener('click', function () {
    var off = root.getAttribute('data-motion') !== 'off';
    if (off) root.setAttribute('data-motion', 'off'); else root.removeAttribute('data-motion');
    btn.setAttribute('aria-pressed', off ? 'true' : 'false');
    btn.textContent = off ? 'Play motion' : 'Pause motion';
  });
  tag.appendChild(btn);
})();
