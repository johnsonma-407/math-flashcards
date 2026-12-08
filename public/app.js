const loginView = document.querySelector('#login-view');
const appView = document.querySelector('#app-view');
const loginForm = document.querySelector('#login-form');
const loginMessage = document.querySelector('#login-message');
const logoutButton = document.querySelector('#logout-button');
const cardsGrid = document.querySelector('#cards-grid');
const emptyState = document.querySelector('#empty-state');
const cardCount = document.querySelector('#card-count');
const uploadDialog = document.querySelector('#upload-dialog');
const cardDialog = document.querySelector('#card-dialog');
const uploadForm = document.querySelector('#upload-form');
const uploadMessage = document.querySelector('#upload-message');
const cardFrame = document.querySelector('#card-frame');
let toastTimer;

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function showApp(authenticated) {
  loginView.classList.toggle('hidden', authenticated);
  appView.classList.toggle('hidden', !authenticated);
  logoutButton.classList.toggle('hidden', !authenticated);
  if (authenticated) loadCards();
}

function safeText(value) {
  return String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

async function loadCards() {
  cardsGrid.innerHTML = '<p class="form-message">Loading the collection…</p>';
  try {
    const cards = await api('/api/cards');
    cardCount.textContent = String(cards.length);
    cardsGrid.replaceChildren();
    emptyState.classList.toggle('hidden', cards.length > 0);
    cards.forEach((card, index) => {
      const article = document.createElement('article');
      article.className = 'flash-card';
      article.innerHTML = `<span class="card-color" aria-hidden="true"></span><span class="card-symbol" aria-hidden="true">${['+', 'π', '÷', '∑', '×', '√'][index % 6]}</span><h3>${safeText(card.title)}</h3><p>${safeText(card.description || 'A little math adventure, made by your community.')}</p><div class="card-footer"><span class="card-date">${safeText(formatDate(card.createdAt))}</span><button class="open-card" type="button" data-card-id="${safeText(card.id)}">Open card <span aria-hidden="true">↗</span></button></div>`;
      cardsGrid.append(article);
    });
  } catch (error) {
    if (error.message.includes('password')) return showApp(false);
    cardsGrid.innerHTML = `<p class="form-message">${safeText(error.message)}</p>`;
  }
}

async function openCard(id) {
  try {
    const card = await api(`/api/cards/${encodeURIComponent(id)}`);
    document.querySelector('#opened-card-title').textContent = card.title;
    document.querySelector('#opened-card-description').textContent = card.description;
    // The card sandbox allows scripts for games, but deliberately omits allow-same-origin,
    // forms, popups, downloads and top-level navigation. Its content is never inserted in the app DOM.
    const sandboxPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline' data:; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">`;
    cardFrame.srcdoc = `${sandboxPolicy}${card.html}`;
    cardDialog.showModal();
  } catch (error) { showToast(error.message); }
}

document.addEventListener('click', (event) => {
  const openButton = event.target.closest('[data-card-id]');
  if (openButton) openCard(openButton.dataset.cardId);
  if (event.target.closest('[data-open-upload]') || event.target.closest('#show-upload')) {
    uploadMessage.textContent = '';
    uploadDialog.showModal();
  }
  if (event.target.closest('[data-close-dialog]')) uploadDialog.close();
  if (event.target.closest('[data-close-card]')) cardDialog.close();
});

cardDialog.addEventListener('close', () => { cardFrame.srcdoc = ''; });
uploadDialog.addEventListener('click', (event) => { if (event.target === uploadDialog) uploadDialog.close(); });
cardDialog.addEventListener('click', (event) => { if (event.target === cardDialog) cardDialog.close(); });

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginMessage.textContent = '';
  const button = loginForm.querySelector('button');
  button.disabled = true;
  try {
    await api('/api/login', { method: 'POST', body: JSON.stringify({ password: new FormData(loginForm).get('password') }) });
    loginForm.reset();
    showApp(true);
  } catch (error) { loginMessage.textContent = error.message; }
  finally { button.disabled = false; }
});

logoutButton.addEventListener('click', async () => {
  try { await api('/api/logout', { method: 'POST' }); showApp(false); }
  catch (error) { showToast(error.message); }
});

uploadForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  uploadMessage.textContent = '';
  const form = new FormData(uploadForm);
  const file = form.get('file');
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.html')) {
    uploadMessage.textContent = 'Choose a single .html file.';
    return;
  }
  if (file.size > 1024 * 1024) {
    uploadMessage.textContent = 'HTML files must be 1 MB or smaller.';
    return;
  }
  const button = uploadForm.querySelector('[type="submit"]');
  button.disabled = true;
  button.textContent = 'Adding…';
  try {
    const html = await file.text();
    await api('/api/cards', { method: 'POST', body: JSON.stringify({ title: form.get('title'), description: form.get('description'), html }) });
    uploadForm.reset();
    uploadDialog.close();
    showToast('Your flashcard is in the collection!');
    await loadCards();
  } catch (error) { uploadMessage.textContent = error.message; }
  finally { button.disabled = false; button.innerHTML = 'Add to the collection <span aria-hidden="true">↗</span>'; }
});

api('/api/session').then(({ authenticated }) => showApp(authenticated)).catch(() => showApp(false));
