/* =============================================================
   chat.js – Cyberpunk chatbot with word-by-word typing effect
   ============================================================= */

/* ----------------------------------------------------------
   1. CSRF helper – reads Django's csrftoken cookie
   ---------------------------------------------------------- */
function getCookie(name) {
  let cookieValue = null;
  if (document.cookie && document.cookie !== '') {
    document.cookie.split(';').forEach(function (raw) {
      const cookie = raw.trim();
      if (cookie.startsWith(name + '=')) {
        cookieValue = decodeURIComponent(cookie.slice(name.length + 1));
      }
    });
  }
  return cookieValue;
}

/* ----------------------------------------------------------
   2. Session management – auto-creates a session if needed
   ---------------------------------------------------------- */
async function ensureSession() {
  if (window.activeSessionId) return; // already have one

  const resp = await fetch('/api/session/create/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRFToken': getCookie('csrftoken')
    }
  });

  if (!resp.ok) {
    throw new Error('Session creation failed: HTTP ' + resp.status);
  }

  const data = await resp.json();
  if (!data.success) {
    throw new Error('Session creation failed: ' + (data.error || 'unknown'));
  }
  window.activeSessionId = data.session_id;

  // If there is a temporary unsaved sidebar entry, convert it to a persisted session
  if (window.unsavedTempId) {
    const tempBtn = document.querySelector(`.session-item[data-temp-id="${window.unsavedTempId}"]`);
    if (tempBtn) {
      // assign the real session id and remove temp marker
      tempBtn.dataset.id = data.session_id;
      tempBtn.removeAttribute('data-temp-id');
      tempBtn.classList.remove('unsaved');
      // ensure the click handler loads the session
      tempBtn.addEventListener('click', async () => {
        window.activeSessionId = data.session_id;
        document.querySelectorAll('.session-item.active').forEach(n => n.classList.remove('active'));
        tempBtn.classList.add('active');
        const chatContainer = document.getElementById('chatContainer');
        if (chatContainer) chatContainer.innerHTML = '';
        await loadSession(data.session_id).catch(err => console.warn('Failed to load session:', err));
      });
      // Update visible title if provided
      if (data.title) {
        tempBtn.querySelector('.title') && (tempBtn.querySelector('.title').textContent = data.title);
      }
      // Replace the temporary delete handler with a server-backed delete button
      const wrapper = tempBtn.parentElement;
      if (wrapper) {
        const oldDel = wrapper.querySelector('.delete-session');
        if (oldDel) {
          const newDel = document.createElement('button');
          newDel.className = oldDel.className;
          newDel.textContent = '✕';
          newDel.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!confirm('Delete this chat?')) return;
            try {
              const resp = await fetch(`/api/session/${data.session_id}/delete/`, { method: 'POST', headers: { 'X-CSRFToken': getCookie('csrftoken') } });
              const res = await resp.json();
              if (res.success) {
                wrapper.remove();
                if (window.activeSessionId == data.session_id) {
                  window.activeSessionId = null;
                  const chatContainer = document.getElementById('chatContainer');
                  if (chatContainer) chatContainer.innerHTML = '';
                }
              } else {
                alert('Delete failed: ' + (res.error || 'unknown'));
              }
            } catch (err) {
              console.error(err);
              alert('Delete failed: ' + err.message);
            }
          });
          oldDel.replaceWith(newDel);
        }
      }
    }
    window.unsavedTempId = null;
  } else {
    // Add the new session to the sidebar and bind its click handler
    addSessionItem(data.session_id, data.title || 'New Chat');
  }
  // newly created session is now persisted
  window.sessionIsUnsaved = false;
  return data;
}

/* ----------------------------------------------------------
   3. Typing animation – streams text word-by-word into a
      container, then renders full Markdown at the end.
   ---------------------------------------------------------- */
function typeOutResponse(container, markdownText, speed = 25) {
  // Clear any previous typing animation
  if (window.currentTypeTimer) {
    clearInterval(window.currentTypeTimer);
    window.currentTypeTimer = null;
  }

  container.innerHTML = '';
  const outputSpan = document.createElement('span');
  container.appendChild(outputSpan);
  const cursor = document.createElement('span');
  cursor.className = 'typing-cursor';
  cursor.textContent = '▋';
  container.appendChild(cursor);

  function scrollDown() { container.scrollIntoView({ behavior: 'smooth', block: 'end' }); }

  const tokens = markdownText.split(/(\s+)/); // preserve whitespace tokens
  let idx = 0;

  // store current output state so Stop can finish it
  window.currentTypeState = { outputSpan, cursor, tokens, markdownText, container };

  window.currentTypeTimer = setInterval(() => {
    if (idx >= tokens.length) {
      clearInterval(window.currentTypeTimer);
      window.currentTypeTimer = null;
      try { cursor.remove(); } catch (e) {}

      // Render full Markdown now that all text is ready
      if (typeof marked !== 'undefined') {
        outputSpan.innerHTML = marked.parse(outputSpan.textContent);
      }

      // Syntax-highlight code blocks
      outputSpan.querySelectorAll('pre code').forEach(block => {
        if (typeof hljs !== 'undefined') {
          hljs.highlightElement(block);
        } else if (typeof Prism !== 'undefined') {
          Prism.highlightElement(block);
        }
      });

      scrollDown();
      window.currentTypeState = null;
      return;
    }

    outputSpan.textContent += tokens[idx];
    idx++;
    scrollDown();
  }, speed);
}

function stopTyping() {
  // Stop typing animation and render the full text immediately
  if (window.currentTypeTimer && window.currentTypeState) {
    clearInterval(window.currentTypeTimer);
    window.currentTypeTimer = null;
    const { outputSpan, cursor, markdownText, container } = window.currentTypeState;
    try { cursor.remove(); } catch (e) {}
    if (typeof marked !== 'undefined') {
      outputSpan.innerHTML = marked.parse(markdownText);
    } else {
      outputSpan.textContent = markdownText;
    }
    // highlight code blocks
    outputSpan.querySelectorAll && outputSpan.querySelectorAll('pre code').forEach(block => {
      if (typeof hljs !== 'undefined') hljs.highlightElement(block);
    });
    container.scrollIntoView({ behavior: 'smooth', block: 'end' });
    window.currentTypeState = null;
  }
  // stop any speaking
  if (window.speechSynthesis) {
    try { speechSynthesis.cancel(); } catch (e) {}
  }
}

/* ----------------------------------------------------------
   4. sendMessage – main form submit handler
   ---------------------------------------------------------- */
async function sendMessage(event) {
  event.preventDefault();

  const form = event.target;
  const input = form.querySelector('input[name="message"]');
  const userText = input ? input.value.trim() : '';
  if (!userText) return;

  const chatContainer = document.getElementById('chatContainer');

  // --- User bubble ---
  const userBubble = document.createElement('div');
  userBubble.className = 'chat-bubble user';
  userBubble.textContent = userText;
  chatContainer.appendChild(userBubble);
  form.reset();

  // --- AI bubble with spinner ---
  const aiBubble = document.createElement('div');
  aiBubble.className = 'chat-bubble ai';
  const spinner = document.createElement('div');
  spinner.className = 'spinner-border spinner-border-sm';
  spinner.setAttribute('role', 'status');
  aiBubble.appendChild(spinner);
  chatContainer.appendChild(aiBubble);
  aiBubble.scrollIntoView({ behavior: 'smooth' });

  try {
    // If session is unsaved, create it now (only when user actually sends first message)
    if (window.sessionIsUnsaved) {
      await ensureSession();
      window.sessionIsUnsaved = false;
    }

    const payload = {
      message: userText,
      session_id: window.activeSessionId
    };

    const response = await fetch('/api/message/send/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCookie('csrftoken')
      },
      body: JSON.stringify(payload)
    });

    // Parse response (even on error, Django returns JSON)
    let data;
    try {
      data = await response.json();
    } catch (_) {
      const rawText = await response.text().catch(() => 'No response body');
      throw new Error('HTTP ' + response.status + ': ' + rawText);
    }

    spinner.remove();

    if (response.ok && data.success) {
      typeOutResponse(aiBubble, data.message);
      // If backend provided a generated title update, reflect it in the sidebar
      if (data.title_updated && data.new_title) {
        updateSessionTitle(window.activeSessionId, data.new_title);
      }
      // If TTS is enabled, speak the AI response
      if (window.ttsEnabled) speakText(data.message);
    } else {
      aiBubble.textContent = '⚠️ ' + (data.error || 'Error fetching response.');
    }

  } catch (err) {
    console.error('[Chat Error]', err);
    spinner.remove();
    aiBubble.textContent = '⚠️ ' + err.message;
  }
}

/* ----------------------------------------------------------
   5. New Chat button
   ---------------------------------------------------------- */
function bindNewChatButton() {
  const btn = document.getElementById('newChatBtn');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    // If there is already an unsaved session open, focus its input instead of opening another
    if (window.sessionIsUnsaved) {
      const input = document.querySelector('#chatForm input[name="message"]');
      if (input) input.focus();
      return;
    }

    // Start a new unsaved session in the UI: create a temporary sidebar entry labeled "New Chat"
    window.activeSessionId = null;
    window.sessionIsUnsaved = true;
    // ensure only one unsaved temp exists
    const existingTemp = document.querySelector('.session-item[data-temp-id]');
    if (existingTemp) existingTemp.remove();

    const tempId = 'tmp-' + Date.now();
    window.unsavedTempId = tempId;

    // clear active highlight
    document.querySelectorAll('.session-item.active').forEach(n => n.classList.remove('active'));
    const chatContainer = document.getElementById('chatContainer');
    if (chatContainer) chatContainer.innerHTML = '';

    // create temporary session button
    const chatList = document.getElementById('chatList');
    if (chatList) {
      const wrapper = document.createElement('div');
      wrapper.className = 'd-flex align-items-start justify-content-between';

      const item = document.createElement('button');
      item.className = 'session-item mb-2 unsaved';
      item.dataset.tempId = tempId;
      item.innerHTML = `<span class="title">New Chat</span><div class="small text-muted meta"></div>`;
      item.addEventListener('click', () => {
        // focus the input when clicking the unsaved tab
        const input = document.querySelector('#chatForm input[name="message"]');
        if (input) input.focus();
        // mark active visually
        document.querySelectorAll('.session-item.active').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        window.activeSessionId = null;
      });

      const del = document.createElement('button');
      del.className = 'btn btn-sm btn-outline-danger ms-2 delete-session';
      del.textContent = '✕';
      del.addEventListener('click', (e) => { e.stopPropagation(); wrapper.remove(); window.sessionIsUnsaved = false; window.unsavedTempId = null; });

      wrapper.appendChild(item);
      wrapper.appendChild(del);
      chatList.prepend(wrapper);
    }

    const input = document.querySelector('#chatForm input[name="message"]');
    if (input) input.focus();
  });
}

/* ----------------------------------------------------------
   6. Bootstrap on DOM ready
   ---------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  const chatForm = document.getElementById('chatForm');
  if (chatForm) {
    chatForm.addEventListener('submit', sendMessage);
  }

  bindNewChatButton();

  // Bind existing session items and load the most recent session if present
  bindSessionItems();
  if (window.initialSessionId) {
    window.activeSessionId = window.initialSessionId;
    loadSession(window.activeSessionId).catch(err => console.warn('Failed to load initial session:', err));
  } else {
    // No existing sessions - start with an unsaved window session until the user types
    window.sessionIsUnsaved = true;
  }

  // Theme selector: apply saved theme or default
  const themeSelect = document.getElementById('themeSelect');
  function applyTheme(name) {
    document.documentElement.classList.remove('theme-dark', 'theme-indigo');
    if (name === 'dark') document.documentElement.classList.add('theme-dark');
    if (name === 'indigo') document.documentElement.classList.add('theme-indigo');
    localStorage.setItem('chat_theme', name);
  }
  const saved = localStorage.getItem('chat_theme') || 'light';
  if (themeSelect) { themeSelect.value = saved; applyTheme(saved); themeSelect.addEventListener('change', e => applyTheme(e.target.value)); }

  // Bind Stop button
  const stopBtn = document.getElementById('stopBtn');
  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      stopTyping();
    });
  }
});


/* ----------------------------------------------------------
   Session helpers: add/bind/load/update
   ---------------------------------------------------------- */

function addSessionItem(sessionId, title) {
  const chatList = document.getElementById('chatList');
  if (!chatList) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'd-flex align-items-start justify-content-between';

  const item = document.createElement('button');
  item.className = 'session-item mb-2';
  item.classList.remove('active'); // ensure no active class initially
  item.dataset.id = sessionId;
  item.dataset.title = title || 'New Chat';
  item.innerHTML = `<span class="title">${title || 'New Chat'}</span><div class="small text-muted meta"></div>`;
  item.addEventListener('click', async () => {
    window.activeSessionId = sessionId;
    document.querySelectorAll('.session-item.active').forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    const chatContainer = document.getElementById('chatContainer');
    if (chatContainer) chatContainer.innerHTML = '';
    await loadSession(sessionId).catch(err => console.warn('Failed to load session:', err));
  });

  const del = document.createElement('button');
  del.className = 'btn btn-sm btn-outline-danger ms-2 delete-session';
  del.textContent = '✕';
  del.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!confirm('Delete this chat?')) return;
    try {
      const resp = await fetch(`/api/session/${sessionId}/delete/`, { method: 'POST', headers: { 'X-CSRFToken': getCookie('csrftoken') } });
      const data = await resp.json();
      if (data.success) {
        wrapper.remove();
        if (window.activeSessionId == sessionId) {
          window.activeSessionId = null;
          const chatContainer = document.getElementById('chatContainer');
          if (chatContainer) chatContainer.innerHTML = '';
        }
      } else {
        alert('Delete failed: ' + (data.error || 'unknown'));
      }
    } catch (err) {
      console.error(err);
      alert('Delete failed: ' + err.message);
    }
  });

  wrapper.appendChild(item);
  wrapper.appendChild(del);
  chatList.prepend(wrapper);
}

function bindSessionItems() {
  document.querySelectorAll('.session-item').forEach(btn => {
    if (btn._bound) return; // avoid double-binding
    btn._bound = true;
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!id) return;
      window.activeSessionId = id;
      // update visual active state
      document.querySelectorAll('.session-item.active').forEach(n => n.classList.remove('active'));
      btn.classList.add('active');
      const chatContainer = document.getElementById('chatContainer');
      if (chatContainer) chatContainer.innerHTML = '';
      await loadSession(id).catch(err => console.warn('Failed to load session:', err));
    });
  });
}

function bindDeleteButtons() {
  document.querySelectorAll('.delete-session').forEach(btn => {
    if (btn._boundDel) return;
    btn._boundDel = true;
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      if (!id) return;
      if (!confirm('Delete this chat?')) return;
      try {
        const resp = await fetch(`/api/session/${id}/delete/`, {
          method: 'POST',
          headers: { 'X-CSRFToken': getCookie('csrftoken') }
        });
        const data = await resp.json();
        if (data.success) {
          // remove from DOM
          const parent = btn.parentElement;
          if (parent) parent.remove();
          // clear if it was active
          if (window.activeSessionId == id) {
            window.activeSessionId = null;
            const chatContainer = document.getElementById('chatContainer');
            if (chatContainer) chatContainer.innerHTML = '';
          }
        } else {
          alert('Delete failed: ' + (data.error || 'unknown'));
        }
      } catch (err) {
        console.error(err);
        alert('Delete failed: ' + err.message);
      }
    });
  });
}

async function loadSession(sessionId) {
  const resp = await fetch(`/api/session/${sessionId}/messages/`, { method: 'GET' });
  if (!resp.ok) throw new Error('Failed to fetch messages: ' + resp.status);
  const data = await resp.json();
  if (!data.success) throw new Error(data.error || 'Unknown error');
  renderMessages(data.messages || []);
  // mark the loaded session active in the sidebar
  document.querySelectorAll('.session-item.active').forEach(n => n.classList.remove('active'));
  const btn = document.querySelector(`.session-item[data-id="${sessionId}"]`);
  if (btn) btn.classList.add('active');
}

function renderMessages(messages) {
  const chatContainer = document.getElementById('chatContainer');
  if (!chatContainer) return;
  chatContainer.innerHTML = '';
  messages.forEach(msg => {
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble ' + (msg.sender === 'user' ? 'user' : 'ai');
    if (msg.sender === 'user') {
      bubble.textContent = msg.content;
    } else {
      // Render markdown/HTML for AI messages
      if (typeof marked !== 'undefined') {
        bubble.innerHTML = marked.parse(msg.content);
      } else {
        bubble.textContent = msg.content;
      }
      // highlight code blocks if highlight.js is present
      bubble.querySelectorAll && bubble.querySelectorAll('pre code').forEach(block => {
        if (typeof hljs !== 'undefined') hljs.highlightElement(block);
      });
    }
    chatContainer.appendChild(bubble);
  });
  // scroll to bottom
  if (chatContainer.lastElementChild) chatContainer.lastElementChild.scrollIntoView({ behavior: 'smooth' });
}

function updateSessionTitle(sessionId, newTitle) {
  const btn = document.querySelector(`.session-item[data-id=\"${sessionId}\"]`);
  if (!btn) return;
  btn.dataset.title = newTitle;
  // If structured title element exists, update it; otherwise replace contents
  const titleSpan = btn.querySelector('.title');
  if (titleSpan) {
    titleSpan.textContent = newTitle;
  } else {
    btn.childNodes.forEach(n => n.remove());
    const textNode = document.createTextNode(newTitle);
    btn.appendChild(textNode);
    const small = document.createElement('div');
    small.className = 'small text-muted';
    btn.appendChild(small);
  }
}

/* ----------------------------------------------------------
   Text-to-Speech (TTS) and Speech-to-Text (STT)
   ---------------------------------------------------------- */
window.ttsEnabled = false;

function speakText(text) {
  if (!('speechSynthesis' in window)) return;
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'en-US';
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

// Voice input using Web Speech API
let recognition = null;
let recognizing = false;
function initVoice() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SR();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => { recognizing = true; document.getElementById('voiceBtn').classList.add('active'); };
  recognition.onend = () => { recognizing = false; document.getElementById('voiceBtn').classList.remove('active'); };
  recognition.onerror = (e) => { console.warn('Speech error', e); recognizing = false; };
  recognition.onresult = (evt) => {
    const text = evt.results[0][0].transcript;
    const input = document.querySelector('#chatForm input[name="message"]');
    if (input) { input.value = text; input.focus(); }
  };
}

// Bind voice and TTS UI
function bindVoiceControls() {
  const voiceBtn = document.getElementById('voiceBtn');
  const ttsBtn = document.getElementById('ttsToggle');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      if (!recognition) initVoice();
      if (!recognition) { alert('Voice input not supported in this browser.'); return; }
      if (recognizing) { recognition.stop(); return; }
      recognition.start();
    });
  }
  if (ttsBtn) {
    ttsBtn.addEventListener('click', () => {
      window.ttsEnabled = !window.ttsEnabled;
      ttsBtn.classList.toggle('active', window.ttsEnabled);
    });
  }
}

// Initialize voice controls after DOM ready
document.addEventListener('DOMContentLoaded', () => {
  bindVoiceControls();
  bindDeleteButtons();
});

// File upload handling: send files to server for analysis
document.addEventListener('DOMContentLoaded', () => {
  const fileInput = document.getElementById('fileUpload');
  if (fileInput) {
    fileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      const form = new FormData();
      files.forEach(f => form.append('files', f));
      if (window.activeSessionId) form.append('session_id', window.activeSessionId);
      try {
        const resp = await fetch('/api/message/upload/', { method: 'POST', headers: { 'X-CSRFToken': getCookie('csrftoken') }, body: form });
        const data = await resp.json();
        if (data.success) {
          // show analysis as bot message
          const aiBubble = document.createElement('div');
          aiBubble.className = 'chat-bubble ai';
          if (typeof marked !== 'undefined') aiBubble.innerHTML = marked.parse(data.analysis);
          else aiBubble.textContent = data.analysis;
          const chatContainer = document.getElementById('chatContainer');
          if (chatContainer) chatContainer.appendChild(aiBubble);
          // if new session created, ensure it's tracked
          if (!window.activeSessionId && data.session_id) {
            window.activeSessionId = data.session_id;
            addSessionItem(data.session_id, 'New Chat');
          }
          if (window.ttsEnabled) speakText(data.analysis);
        } else {
          alert('Upload failed: ' + (data.error || 'unknown'));
        }
      } catch (err) {
        console.error(err);
        alert('Upload failed: ' + err.message);
      }
      // reset the input so same files can be reselected later
      e.target.value = '';
    });
  }
});
