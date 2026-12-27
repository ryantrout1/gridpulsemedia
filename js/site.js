// The parts the home page and the property management page share: cards that rise in, phone folding, the phone
// check bar and the glass menu. Change it here and both pages change. Runs before scrollcraft.js mounts.
(function () {
  var all = document.querySelectorAll('.included-grid > .inc-card, .outcome-cards > .inc-card');
  // Cards rise in as they scroll into view.
  if (!('IntersectionObserver' in window)) { Array.prototype.forEach.call(all, function (c) { c.classList.add('is-in'); }); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      io.unobserve(en.target);
    });
  }, { threshold: 0.2 });
  Array.prototype.forEach.call(all, function (c, i) { c.style.setProperty('--d', (i % 4) * 0.08 + 's'); io.observe(c); });
})();

(function () {
  var phone = window.matchMedia('(max-width: 900px)').matches;

  // Phones: nothing is pinned. Strip the scroll acts before the engine mounts.
  if (phone) {
    document.querySelectorAll('[data-sc-act]').forEach(function (el) { el.removeAttribute('data-sc-act'); el.removeAttribute('data-sc-span'); });
    document.querySelectorAll('.familiar [data-sc-cue]').forEach(function (el) { el.removeAttribute('data-sc-cue'); });
    document.querySelectorAll('[data-sc-parallax]').forEach(function (el) { el.removeAttribute('data-sc-parallax'); });
  }

  // See more: each long part folds on phones and opens with one tap: its own block when marked data-fold, else its section.
  document.querySelectorAll('.m-more').forEach(function (btn) {
    var label = btn.getAttribute('data-more');
    btn.addEventListener('click', function () {
      var sec = btn.closest('[data-fold], section'); var open = !sec.classList.contains('m-open');
      sec.classList.toggle('m-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? 'Show less' : label;
      if (!open) sec.scrollIntoView({ block: 'start' });
    });
  });

  // Phones: the free check stays one tap away once the hero is gone, and steps aside for the close.
  var bar = document.querySelector('.m-bar'), hero = document.querySelector('.hero'), book = document.getElementById('book');
  if (bar && hero && 'IntersectionObserver' in window) {
    var heroOn = true, bookOn = false;
    var set = function () { bar.classList.toggle('is-on', !heroOn && !bookOn); };
    new IntersectionObserver(function (es) { heroOn = es[0].isIntersecting; set(); }).observe(hero);
    if (book) new IntersectionObserver(function (es) { bookOn = es[0].isIntersecting; set(); }).observe(book);
  }

  // Glass menu (Dec 23 2026): it floats over the page, turns light over light sections, and on phones the
  // page links tuck away while you scroll down and come back when you scroll up.
  var top = document.querySelector('.site-header.glass');
  if (top) {
    var light = function (el) {
      var t = el.querySelector('h1, h2, p, a'); if (!t) return true;
      var c = getComputedStyle(t).color.match(/[\d.]+/g).map(Number);
      return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) < 128;
    };
    var parts = [].map.call(document.querySelectorAll('main > section, .site-footer'), function (el) { return { el: el, light: light(el) }; });
    var last = window.scrollY, queued = false;
    var look = function () {
      queued = false;
      var y = window.scrollY, r = top.getBoundingClientRect(), mid = r.top + r.height / 2;
      for (var i = 0; i < parts.length; i++) {
        var b = parts[i].el.getBoundingClientRect();
        if (b.top <= mid && b.bottom > mid) { top.classList.toggle('on-light', parts[i].light); break; }
      }
      if (y < 80 || y < last - 6) top.classList.remove('is-tucked');
      else if (y > last + 6) top.classList.add('is-tucked');
      if (Math.abs(y - last) > 6) last = y;
    };
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(look); } }, { passive: true });
    window.addEventListener('resize', look);
    look();
  }
})();
