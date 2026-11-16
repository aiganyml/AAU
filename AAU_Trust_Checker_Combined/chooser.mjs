// Concept chooser: remembers which concept was opened last.
const LAST_KEY = 'aau-trust-checker:last-concept';
const storage = typeof chrome !== 'undefined' ? chrome.storage?.local : null;

storage?.get(LAST_KEY).then(data => {
  const card = document.querySelector(`.concept-card[data-concept="${data[LAST_KEY]}"]`);
  if (!card) return;
  card.classList.add('current');
  card.querySelector('.last').hidden = false;
}).catch(() => {});

for (const card of document.querySelectorAll('.concept-card')) {
  card.addEventListener('click', () => {
    storage?.set({ [LAST_KEY]: card.dataset.concept }).catch(() => {});
  });
}
