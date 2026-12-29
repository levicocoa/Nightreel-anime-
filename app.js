const videoBase = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/';

const catalog = [
  {
    id: 'neon-ronin',
    title: 'Neon Ronin',
    year: 2026,
    rating: '16+',
    episodes: 12,
    score: 9.1,
    genres: ['Action', 'Sci-Fi'],
    description: 'A wandering swordsman protects a neon city from synthetic ghosts in this fast-paced cyberpunk saga.',
    colors: ['#ff7a1a', '#7c2d12'],
    video: `${videoBase}ForBiggerBlaze.mp4`
  },
  {
    id: 'skyfall-protocol',
    title: 'Skyfall Protocol',
    year: 2026,
    rating: '13+',
    episodes: 10,
    score: 8.8,
    genres: ['Action', 'Thriller'],
    description: 'An elite pilot races against time to stop a rogue airship fleet before it reaches the capital.',
    colors: ['#38bdf8', '#0c4a6e'],
    video: `${videoBase}ForBiggerEscapes.mp4`
  },
  {
    id: 'midnight-circuit',
    title: 'Midnight Circuit',
    year: 2025,
    rating: '16+',
    episodes: 8,
    score: 8.6,
    genres: ['Racing', 'Drama'],
    description: 'Underground racers chase illegal upgrades and dangerous rivals through the city after dark.',
    colors: ['#a78bfa', '#4c1d95'],
    video: `${videoBase}ForBiggerFun.mp4`
  },
  {
    id: 'paper-tigers',
    title: 'Paper Tigers',
    year: 2025,
    rating: '13+',
    episodes: 14,
    score: 8.4,
    genres: ['Fantasy', 'Adventure'],
    description: 'A young mapmaker discovers that folded worlds are real and someone is erasing them.',
    colors: ['#f87171', '#7f1d1d'],
    video: `${videoBase}ForBiggerJoyrides.mp4`
  },
  {
    id: 'solar-drift',
    title: 'Solar Drift',
    year: 2026,
    rating: '7+',
    episodes: 6,
    score: 8.9,
    genres: ['Sci-Fi', 'Adventure'],
    description: 'A repair crew crosses a dying star system to deliver the last working navigation core.',
    colors: ['#facc15', '#854d0e'],
    video: `${videoBase}ForBiggerMeltdowns.mp4`
  },
  {
    id: 'ghost-frequency',
    title: 'Ghost Frequency',
    year: 2024,
    rating: '16+',
    episodes: 9,
    score: 8.2,
    genres: ['Mystery', 'Supernatural'],
    description: 'A late-night radio host receives calls from listeners who vanished decades ago.',
    colors: ['#34d399', '#064e3b'],
    video: `${videoBase}BigBuckBunny.mp4`
  },
  {
    id: 'iron-sakura',
    title: 'Iron Sakura',
    year: 2025,
    rating: '16+',
    episodes: 12,
    score: 9.0,
    genres: ['Action', 'Fantasy'],
    description: 'A disgraced warrior reforges her armor while hunting the clan that betrayed her.',
    colors: ['#fb7185', '#881337'],
    video: `${videoBase}ElephantsDream.mp4`
  },
  {
    id: 'last-train',
    title: 'Last Train',
    year: 2024,
    rating: '13+',
    episodes: 7,
    score: 8.7,
    genres: ['Drama', 'Mystery'],
    description: 'Strangers on the final train share a journey that none of them can remember boarding.',
    colors: ['#94a3b8', '#1e293b'],
    video: `${videoBase}Sintel.mp4`
  },
  {
    id: 'crimson-vector',
    title: 'Crimson Vector',
    year: 2026,
    rating: '18+',
    episodes: 10,
    score: 8.5,
    genres: ['Action', 'Sci-Fi'],
    description: 'A defecting soldier carries a weapon that can rewrite reality across parallel worlds.',
    colors: ['#ef4444', '#450a0a'],
    video: `${videoBase}Subaru.outback.on.street.and.dirt.mp4`
  },
  {
    id: 'violet-static',
    title: 'Violet Static',
    year: 2025,
    rating: '13+',
    episodes: 8,
    score: 8.3,
    genres: ['Fantasy', 'Romance'],
    description: 'Two rival signal operators fall in love while broadcasting to a world that no longer exists.',
    colors: ['#c084fc', '#3b0764'],
    video: `${videoBase}TearsOfSteel.mp4`
  }
];

const playIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7z" /></svg>';

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function getItem(id) {
  return catalog.find((item) => item.id === id);
}

function validIds(ids) {
  return ids.filter((id) => Boolean(getItem(id)));
}

const storedList = validIds(readStorage('nightreel-list', []));
const storedContinue = validIds(readStorage('nightreel-continue', []));

const state = {
  view: 'home',
  query: '',
  genre: 'All',
  list: new Set(storedList),
  continue: storedContinue
};

const elements = {
  sidebar: document.getElementById('sidebar'),
  menuButton: document.getElementById('menu-button'),
  searchInput: document.getElementById('search-input'),
  listButton: document.getElementById('list-button'),
  listCount: document.getElementById('list-count'),
  hero: document.getElementById('hero'),
  heroMark: document.getElementById('hero-mark'),
  heroTitle: document.getElementById('hero-title'),
  heroDescription: document.getElementById('hero-description'),
  heroMeta: document.getElementById('hero-meta'),
  heroWatch: document.getElementById('hero-watch'),
  heroInfo: document.getElementById('hero-info'),
  homeRows: document.getElementById('home-rows'),
  genreFilters: document.getElementById('genre-filters'),
  browseGrid: document.getElementById('browse-grid'),
  listGrid: document.getElementById('list-grid'),
  listEmpty: document.getElementById('list-empty'),
  continueGrid: document.getElementById('continue-grid'),
  continueEmpty: document.getElementById('continue-empty'),
  searchHeading: document.getElementById('search-heading'),
  searchGrid: document.getElementById('search-grid'),
  searchEmpty: document.getElementById('search-empty'),
  playerModal: document.getElementById('player-modal'),
  playerTitle: document.getElementById('player-title'),
  playerDescription: document.getElementById('player-description'),
  playerMeta: document.getElementById('player-meta'),
  playerList: document.getElementById('player-list'),
  closePlayer: document.getElementById('close-player'),
  video: document.getElementById('video-player'),
  toast: document.getElementById('toast')
};

let currentItem = null;
let toastTimer = null;

function cardMarkup(item) {
  return `
    <button class="card" data-id="${item.id}" aria-label="Open ${item.title}">
      <span class="poster" style="background: linear-gradient(135deg, ${item.colors[0]}, ${item.colors[1]})">
        <span class="poster-mark">${item.year} · ${item.rating}</span>
        <span class="poster-title">${item.title}</span>
        <span class="card-play">${playIcon}</span>
      </span>
      <span class="card-info">
        <span class="card-title">${item.title}</span>
        <span class="card-meta">${item.year} · ${item.genres.join(' · ')}</span>
      </span>
    </button>
  `;
}

function rowMarkup(row) {
  return `
    <section class="home-row">
      <div class="row-heading">
        <h2>${row.title}</h2>
        <button class="text-button" data-view="${row.view}">View all</button>
      </div>
      <div class="card-row">${row.items.map(cardMarkup).join('')}</div>
    </section>
  `;
}

function renderHero() {
  const item = catalog[0];
  elements.heroMark.textContent = item.title.charAt(0);
  elements.heroTitle.textContent = item.title;
  elements.heroDescription.textContent = item.description;
  elements.heroMeta.textContent = `${item.year} · ${item.rating} · ${item.episodes} episodes · ★ ${item.score}`;
  elements.hero.style.background = `radial-gradient(circle at 85% 20%, ${item.colors[0]}55, transparent 35%), linear-gradient(135deg, ${item.colors[1]}, #09090b 70%)`;
}

function renderHome() {
  const continueItems = state.continue.map(getItem).filter(Boolean);
  const rows = [];

  if (continueItems.length > 0) {
    rows.push({ title: 'Continue watching', items: continueItems, view: 'continue' });
  }

  rows.push(
    { title: 'Trending now', items: catalog.slice(0, 6), view: 'browse' },
    { title: 'New releases', items: catalog.slice(6), view: 'browse' },
    { title: 'Top rated', items: [...catalog].sort((a, b) => b.score - a.score).slice(0, 6), view: 'browse' }
  );

  elements.homeRows.innerHTML = rows.map(rowMarkup).join('');
}

function renderGenreFilters() {
  const genres = ['All', ...new Set(catalog.flatMap((item) => item.genres))];
  elements.genreFilters.innerHTML = genres
    .map((genre) => `<button class="chip ${state.genre === genre ? 'active' : ''}" data-genre="${genre}">${genre}</button>`)
    .join('');
}

function renderBrowse() {
  const items = state.genre === 'All' ? catalog : catalog.filter((item) => item.genres.includes(state.genre));
  elements.browseGrid.innerHTML = items.map(cardMarkup).join('');
}

function updateListCount() {
  elements.listCount.textContent = String(state.list.size);
  elements.listCount.classList.toggle('hidden', state.list.size === 0);
}

function renderList() {
  const items = [...state.list].map(getItem).filter(Boolean);
  elements.listGrid.innerHTML = items.map(cardMarkup).join('');
  elements.listGrid.classList.toggle('hidden', items.length === 0);
  elements.listEmpty.classList.toggle('hidden', items.length > 0);
  updateListCount();
}

function renderContinue() {
  const items = state.continue.map(getItem).filter(Boolean);
  elements.continueGrid.innerHTML = items.map(cardMarkup).join('');
  elements.continueGrid.classList.toggle('hidden', items.length === 0);
  elements.continueEmpty.classList.toggle('hidden', items.length > 0);
}

function renderSearch() {
  const query = state.query.toLowerCase();
  const items = catalog.filter((item) =>
    `${item.title} ${item.genres.join(' ')} ${item.description}`.toLowerCase().includes(query)
  );

  elements.searchHeading.textContent = `Results for “${state.query}”`;
  elements.searchGrid.innerHTML = items.map(cardMarkup).join('');
  elements.searchGrid.classList.toggle('hidden', items.length === 0);
  elements.searchEmpty.classList.toggle('hidden', items.length > 0);
}

function showView(view) {
  document.querySelectorAll('.view').forEach((section) => section.classList.add('hidden'));
  document.getElementById(`${view}-view`).classList.remove('hidden');
}

function updateNav(view) {
  document.querySelectorAll('.nav-item').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
}

function setView(view) {
  state.view = view;
  state.query = '';
  state.genre = 'All';
  elements.searchInput.value = '';
  renderGenreFilters();
  showView(view);
  updateNav(view);

  if (view === 'home') renderHome();
  if (view === 'browse') renderBrowse();
  if (view === 'list') renderList();
  if (view === 'continue') renderContinue();

  elements.sidebar.classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateContinue(id) {
  state.continue = [id, ...state.continue.filter((itemId) => itemId !== id)].slice(0, 12);
  writeStorage('nightreel-continue', state.continue);
  renderContinue();
  renderHome();
}

function updatePlayerListButton() {
  if (!currentItem) return;
  elements.playerList.textContent = state.list.has(currentItem.id) ? '✓ In My List' : '+ My List';
}

function openPlayer(id, autoplay = true) {
  const item = getItem(id);
  if (!item) return;

  currentItem = item;
  elements.playerTitle.textContent = item.title;
  elements.playerDescription.textContent = item.description;
  elements.playerMeta.textContent = `${item.year} · ${item.rating} · ${item.episodes} episodes · ${item.genres.join(' · ')} · ★ ${item.score}`;
  elements.video.src = item.video;
  elements.video.load();
  updatePlayerListButton();
  updateContinue(item.id);
  elements.playerModal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  if (autoplay) {
    const playPromise = elements.video.play();
    if (playPromise) playPromise.catch(() => {});
  }
}

function closePlayer() {
  if (elements.playerModal.classList.contains('hidden')) return;

  elements.video.pause();
  elements.video.removeAttribute('src');
  elements.video.load();
  elements.playerModal.classList.add('hidden');
  document.body.style.overflow = '';
  currentItem = null;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.add('hidden'), 2200);
}

function toggleList() {
  if (!currentItem) return;

  const id = currentItem.id;
  if (state.list.has(id)) {
    state.list.delete(id);
    showToast(`Removed ${currentItem.title} from My List`);
  } else {
    state.list.add(id);
    showToast(`Added ${currentItem.title} to My List`);
  }

  writeStorage('nightreel-list', [...state.list]);
  renderList();
  updatePlayerListButton();
}

document.addEventListener('click', (event) => {
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) {
    event.preventDefault();
    setView(viewButton.dataset.view);
    return;
  }

  const genreButton = event.target.closest('[data-genre]');
  if (genreButton) {
    state.genre = genreButton.dataset.genre;
    renderGenreFilters();
    renderBrowse();
    return;
  }

  const card = event.target.closest('.card');
  if (card) openPlayer(card.dataset.id);
});

elements.menuButton.addEventListener('click', () => elements.sidebar.classList.toggle('open'));
elements.listButton.addEventListener('click', () => setView('list'));
elements.heroWatch.addEventListener('click', () => openPlayer(catalog[0].id, true));
elements.heroInfo.addEventListener('click', () => openPlayer(catalog[0].id, false));
elements.closePlayer.addEventListener('click', closePlayer);
document.querySelector('[data-close-player]').addEventListener('click', closePlayer);
elements.playerList.addEventListener('click', toggleList);

elements.searchInput.addEventListener('input', () => {
  state.query = elements.searchInput.value.trim();

  if (state.query) {
    showView('search');
    updateNav('');
    renderSearch();
  } else {
    showView(state.view);
    updateNav(state.view);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closePlayer();
    elements.sidebar.classList.remove('open');
  }

  if (event.key === '/' && document.activeElement !== elements.searchInput) {
    event.preventDefault();
    elements.searchInput.focus();
  }
});

renderHero();
renderGenreFilters();
setView('home');
updateListCount();
