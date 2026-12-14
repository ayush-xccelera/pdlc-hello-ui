// Guestbook page logic. All visitor text is rendered with textContent, never as HTML.
(function () {
  'use strict';

  var NAME_MAX = 60;
  var MESSAGE_MAX = 500;

  var form = document.getElementById('note-form');
  var nameInput = document.getElementById('name');
  var messageInput = document.getElementById('message');
  var trapInput = document.getElementById('website');
  var sendButton = document.getElementById('send');
  var formStatus = document.getElementById('form-status');
  var count = document.getElementById('count');
  var list = document.getElementById('messages');
  var feedStatus = document.getElementById('feed-status');
  var refreshButton = document.getElementById('refresh');

  function chars(text) {
    return Array.from(text).length;
  }

  function setFormStatus(text, isError) {
    formStatus.textContent = text;
    formStatus.classList.toggle('is-error', Boolean(isError));
  }

  function setFeedStatus(text, isError) {
    feedStatus.textContent = text;
    feedStatus.classList.toggle('is-error', Boolean(isError));
  }

  function formatTime(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    var seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (seconds < 45) return 'just now';
    var rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat
      ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
      : null;
    var minutes = Math.round(seconds / 60);
    var hours = Math.round(minutes / 60);
    if (rtf && minutes < 60) return rtf.format(-minutes, 'minute');
    if (rtf && hours < 24) return rtf.format(-hours, 'hour');
    return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  function renderMessage(row, isNew) {
    var item = document.createElement('li');
    item.className = isNew ? 'message is-new' : 'message';

    var meta = document.createElement('div');
    meta.className = 'message-meta';

    var name = document.createElement('span');
    name.className = 'message-name';
    name.textContent = row.name;

    var time = document.createElement('time');
    time.className = 'message-time';
    time.dateTime = row.created_at;
    time.title = new Date(row.created_at).toLocaleString();
    time.textContent = formatTime(row.created_at);

    var text = document.createElement('p');
    text.className = 'message-text';
    text.textContent = row.message;

    meta.append(name, time);
    item.append(meta, text);
    return item;
  }

  function renderList(rows, newId) {
    list.replaceChildren.apply(list, rows.map(function (row) {
      return renderMessage(row, row.id === newId);
    }));
    setFeedStatus(rows.length === 0 ? 'No messages yet. Be the first to say hello.' : '', false);
  }

  var loading = false;
  function loadMessages(newId) {
    if (loading) return Promise.resolve();
    loading = true;
    refreshButton.disabled = true;
    if (list.children.length === 0) setFeedStatus('Loading messages…', false);
    return fetch('/api/messages?limit=50', { headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('status ' + res.status);
        return res.json();
      })
      .then(function (rows) {
        renderList(Array.isArray(rows) ? rows : [], newId);
      })
      .catch(function () {
        setFeedStatus('Could not load messages. Try Refresh in a moment.', true);
      })
      .finally(function () {
        loading = false;
        refreshButton.disabled = false;
      });
  }

  function validate() {
    var name = nameInput.value.trim();
    var message = messageInput.value.trim();
    nameInput.removeAttribute('aria-invalid');
    messageInput.removeAttribute('aria-invalid');

    if (!name) return { field: nameInput, error: 'Please enter your name.' };
    if (chars(name) > NAME_MAX) return { field: nameInput, error: 'Your name can be at most ' + NAME_MAX + ' characters.' };
    if (!message) return { field: messageInput, error: 'Please write a message.' };
    if (chars(message) > MESSAGE_MAX) return { field: messageInput, error: 'Your message can be at most ' + MESSAGE_MAX + ' characters.' };
    return { name: name, message: message };
  }

  function updateCount() {
    count.textContent = chars(messageInput.value) + ' / ' + MESSAGE_MAX;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var check = validate();
    if (check.error) {
      check.field.setAttribute('aria-invalid', 'true');
      check.field.focus();
      setFormStatus(check.error, true);
      return;
    }

    sendButton.disabled = true;
    setFormStatus('Sending…', false);

    fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: check.name, message: check.message, website: trapInput.value })
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data && data.error ? data.error : 'Could not send your message.');
          return data;
        });
      })
      .then(function (row) {
        messageInput.value = '';
        updateCount();
        setFormStatus('Thanks, your message is up.', false);
        return loadMessages(row && row.id);
      })
      .catch(function (err) {
        var text = err && err.message && err.message !== 'Failed to fetch'
          ? err.message
          : 'Could not send your message. Check your connection and try again.';
        setFormStatus(text.charAt(0).toUpperCase() + text.slice(1).replace(/\.?$/, '.'), true);
      })
      .finally(function () {
        sendButton.disabled = false;
      });
  });

  messageInput.addEventListener('input', updateCount);
  refreshButton.addEventListener('click', function () { loadMessages(); });

  updateCount();
  loadMessages();
})();
