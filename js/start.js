// The Get started form on a phone (Plan: claude/gpm-start-phone-plan.md in the Miloe project): add photos and files,
// paste a link or a picture, and send without leaving the page. The answers go first and are saved; the files follow.
// If this script does not run, the form still posts as usual and the parts only it can do stay hidden.
(function () {
  var form = document.querySelector('.start-form');
  if (!form || !window.fetch || !window.FormData) return;
  var MAX_FILES = 20;
  var MAX_BYTES = 100 * 1024 * 1024;
  var KINDS = /\.(jpe?g|png|webp|gif|heic|heif|pdf|docx?|mp4|mov)$/i;
  var el = function (id) { return document.getElementById(id); };
  var input = el('files');
  var list = el('file-list');
  var note = el('file-note');
  var status = el('send-status');
  var button = form.querySelector('button[type=submit]');
  var picked = [];
  var ticket = '';
  var busy = false;

  function say(node, text) { node.textContent = text; node.hidden = !text; }

  function draw() {
    list.textContent = '';
    picked.forEach(function (p) {
      var li = document.createElement('li');
      var name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = p.file.name;
      var state = document.createElement('span');
      state.className = 'file-state';
      state.textContent = p.error || (p.done ? 'Added' : p.percent == null ? '' : p.percent + '%');
      li.appendChild(name);
      li.appendChild(state);
      if (!busy && !p.done) {
        var remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'file-remove';
        remove.textContent = 'Remove';
        remove.setAttribute('aria-label', 'Remove ' + p.file.name);
        remove.addEventListener('click', function () {
          picked = picked.filter(function (q) { return q !== p; });
          draw();
          if (ticket && !left().length) finish();
        });
        li.appendChild(remove);
      }
      list.appendChild(li);
    });
    list.hidden = !picked.length;
  }

  function left() { return picked.filter(function (p) { return !p.done; }); }

  function add(files) {
    var problem = '';
    Array.prototype.forEach.call(files, function (file) {
      if (!KINDS.test(file.name)) problem = file.name + ' was not added. We take photos, PDFs, Word files and videos.';
      else if (!file.size) problem = file.name + ' was not added. It is empty.';
      else if (file.size > MAX_BYTES) problem = file.name + ' was not added. It is over 100 MB.';
      else if (picked.length >= MAX_FILES) problem = 'Only the first ' + MAX_FILES + ' files were added.';
      else picked.push({ file: file, percent: null, done: false, error: '' });
    });
    say(note, problem);
    draw();
  }

  input.addEventListener('change', function () { add(input.files); input.value = ''; });
  el('add-files').addEventListener('click', function () { input.click(); });
  el('file-field').hidden = false;

  // A picture pasted anywhere on the form is added to the files. Pasted words go where they always do.
  form.addEventListener('paste', function (e) {
    var files = e.clipboardData && e.clipboardData.files;
    if (busy || !files || !files.length || e.clipboardData.getData('text/plain')) return;
    e.preventDefault();
    add(files);
  });

  var paste = el('paste-link');
  if (navigator.clipboard && navigator.clipboard.readText) {
    paste.hidden = false;
    paste.addEventListener('click', function () {
      var box = el('likedSites');
      navigator.clipboard.readText().then(function (text) {
        text = text.trim();
        if (!text) return say(el('paste-note'), 'Nothing to paste. Copy a link first.');
        var value = (box.value.trim() ? box.value.trim() + '\n' : '') + text;
        if (value.length > box.maxLength) return say(el('paste-note'), 'That is too long to add here.');
        box.value = value;
        say(el('paste-note'), '');
      }).catch(function () {
        say(el('paste-note'), 'Your phone did not let us paste. Press and hold in the box, then tap Paste.');
        box.focus();
      });
    });
  }

  function working(on, words) {
    busy = on;
    button.disabled = on;
    button.textContent = words;
    draw();
  }

  function finish() { window.location.href = '/start/thanks/'; }

  function put(p, target) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      x.open('PUT', target.url);
      x.setRequestHeader('x-api-version', '12');
      x.setRequestHeader('x-vercel-blob-access', 'public');
      x.setRequestHeader('x-content-type', target.contentType);
      x.upload.onprogress = function (e) {
        if (e.lengthComputable) { p.percent = Math.min(99, Math.round(100 * e.loaded / e.total)); draw(); }
      };
      x.onload = function () { p.done = x.status >= 200 && x.status < 300; if (!p.done) p.error = 'Did not go through'; resolve(); };
      x.onerror = x.onabort = function () { p.error = 'Did not go through'; resolve(); };
      x.send(p.file);
    });
  }

  function sendFiles() {
    var waiting = left();
    if (!waiting.length || !ticket) return finish();
    waiting.forEach(function (p) { p.error = ''; p.percent = 0; });
    working(true, 'Sending your files');
    say(status, 'We have your answers. Please keep this page open while your files go.');
    return fetch('/api/start-files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket: ticket, files: waiting.map(function (p) { return { name: p.file.name, size: p.file.size }; }) }),
    }).then(function (r) {
      return r.ok ? r.json() : { files: [] };
    }).catch(function () {
      return { files: [] };
    }).then(function (answer) {
      // One at a time: a phone on a weak signal finishes some instead of none.
      return waiting.reduce(function (before, p, i) {
        return before.then(function () {
          var target = answer.files[i];
          if (target && target.url) return put(p, target);
          p.error = (target && target.error) || 'Did not go through';
        });
      }, Promise.resolve());
    }).then(function () {
      if (!left().length) return finish();
      working(false, 'Try the files again');
      say(status, 'We have your answers, but some files did not go through. Try them again, or remove them to finish.');
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    if (ticket) return sendFiles();
    say(status, '');
    var body = new URLSearchParams();
    new FormData(form).forEach(function (value, key) { if (typeof value === 'string') body.append(key, value); });
    working(true, 'Sending');
    fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: body }).then(function (r) {
      return r.json();
    }).then(function (answer) {
      if (!answer.ok) throw { message: answer.message };
      ticket = answer.ticket || '';
      if (picked.length && !ticket) {
        working(false, 'Finish');
        picked = [];
        draw();
        button.type = 'button';
        button.addEventListener('click', finish);
        return say(status, 'We have your answers, but your files could not be sent. You can send them when we are in touch.');
      }
      return sendFiles();
    }).catch(function (err) {
      working(false, 'Send it');
      var own = err && !(err instanceof Error) && err.message;
      say(status, own || 'That did not go through. Check your signal and press Send it again. Everything you typed is still here.');
      // A bot check answer works once, so the next try needs a new one.
      if (window.turnstile) window.turnstile.reset();
    });
  });
})();
