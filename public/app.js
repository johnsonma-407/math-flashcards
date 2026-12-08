const cardsGrid = document.querySelector('#cards-grid');
const searchInput = document.querySelector('#search');
const cardCount = document.querySelector('#card-count');
const emptyState = document.querySelector('#empty-state');
const loadMessage = document.querySelector('#load-message');
function escapeHtml(value) { return String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]); }
function safeCardPath(path) { if (typeof path !== 'string' || path.startsWith('/') || path.includes('..') || !path.startsWith('flashcards/')) return null; return path; }
function renderCards(cards) {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const filtered = cards.filter((card) => `${card.title} ${card.description}`.toLocaleLowerCase().includes(query));
  cardCount.textContent = String(filtered.length); cardsGrid.replaceChildren(); emptyState.classList.toggle('hidden', filtered.length !== 0);
  for (const [index, card] of filtered.entries()) {
    const slug = /^[a-z0-9][a-z0-9-]*$/.test(card.slug) ? card.slug : '';
    const imagePath = safeCardPath(card.image);
    const link = document.createElement('a'); link.className = 'flash-card'; link.href = `card.html?id=${encodeURIComponent(slug)}`; link.setAttribute('aria-label', `View ${card.title}`);
    const image = imagePath ? `<img class="card-cover" src="${escapeHtml(imagePath)}" alt="" loading="lazy">` : `<div class="card-cover placeholder-cover" aria-hidden="true">${['+', 'π', '÷', '∑', '×', '√'][index % 6]}</div>`;
    link.innerHTML = `${image}<div class="card-info"><span class="card-kind">MATH · MINI ADVENTURE</span><h3>${escapeHtml(card.title)}</h3><p>${escapeHtml(card.description)}</p><span class="card-open">Open card <span aria-hidden="true">↗</span></span></div>`; cardsGrid.append(link);
  }
}
fetch('flashcards/manifest.json', { cache: 'no-store' }).then((response) => { if (!response.ok) throw new Error('Could not load the flashcard collection.'); return response.json(); }).then((data) => {
  const cards = Array.isArray(data.cards) ? data.cards.filter((card) => card && /^[a-z0-9][a-z0-9-]*$/.test(card.slug) && typeof card.title === 'string' && typeof card.description === 'string') : [];
  loadMessage.classList.add('hidden'); renderCards(cards); searchInput.addEventListener('input', () => renderCards(cards));
}).catch(() => { loadMessage.textContent = 'The collection could not be loaded. Please try again later.'; emptyState.classList.add('hidden'); });
