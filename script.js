import {
  AGE_LABELS,
  ACHIEVEMENTS_CATALOG,
  GARAGE_CATALOG,
  getState,
  registerUser,
  updateProfile,
  toggleFavorite,
  isFavorite,
  recordGameStarted,
  recordRaceResult,
  equipOrBuyGarageItem,
  setSoundEnabled,
  setForceTouch,
  resetAllData,
  getBestScoreTotal,
} from './js/storage.js';
import { GAMES } from './js/games-data.js';
import { getGameThumbnail } from './js/thumbnails.js';
import { soundEngine } from './js/audio.js';
import { CarShowcase3D } from './js/three-hero.js';
import { RaceEngine3D } from './js/three-race-engine.js';

// UI State
let activeNav = 'home';
let activeSection = 'age'; // 'age' | 'new' | 'popular' | 'favorites' | 'all'
let activeCategory = 'all';
let searchQuery = '';
let selectedOnboardingAge = '10-15';

let heroShowcase = null;
let garageShowcase = null;
let activeRaceEngine = null;
let currentGame = null;
let bannerTimer = null;

// DOM References
const el = {
  loader: document.getElementById('app-loader'),
  onboarding: document.getElementById('onboarding-screen'),
  stepAge: document.getElementById('onboarding-step-age'),
  stepName: document.getElementById('onboarding-step-name'),
  stepWelcome: document.getElementById('onboarding-step-welcome'),
  ageSummary: document.getElementById('selected-age-summary'),
  nameForm: document.getElementById('onboarding-name-form'),
  nameInput: document.getElementById('player-name-input'),
  nameError: document.getElementById('name-error-msg'),
  backToAgeBtn: document.getElementById('back-to-age-btn'),
  welcomeTitle: document.getElementById('welcome-user-title'),
  welcomeSub: document.getElementById('welcome-user-subtitle'),
  enterPlatformBtn: document.getElementById('enter-platform-btn'),

  mainApp: document.getElementById('main-app'),
  headerUserName: document.getElementById('header-user-name'),
  mobileMenuToggle: document.getElementById('mobile-menu-toggle'),
  mobileDrawer: document.getElementById('mobile-nav-drawer'),

  views: {
    home: document.getElementById('view-home'),
    garage: document.getElementById('view-garage'),
    profile: document.getElementById('view-profile'),
    settings: document.getElementById('view-settings'),
  },

  heroGreeting: document.getElementById('hero-user-greeting'),
  heroQuickPlayBtn: document.getElementById('hero-quick-play-btn'),
  statCoinsHero: document.getElementById('stat-coins-hero'),
  statRacesHero: document.getElementById('stat-races-hero'),
  statAgeGamesCount: document.getElementById('stat-age-games-count'),
  hero3dMount: document.getElementById('hero-3d-mount'),
  heroCarLabel: document.getElementById('hero-car-label'),

  searchInput: document.getElementById('game-search-input'),
  sectionTitle: document.getElementById('catalog-section-title'),
  sectionSubtitle: document.getElementById('catalog-section-subtitle'),
  resultCount: document.getElementById('catalog-result-count'),
  gamesGrid: document.getElementById('games-grid'),
  emptyState: document.getElementById('games-empty-state'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),

  garageCoins: document.getElementById('garage-coins-display'),
  garage3dMount: document.getElementById('garage-3d-mount'),
  garageOptions: document.getElementById('garage-options-container'),

  profileDisplayName: document.getElementById('profile-display-name'),
  profileDisplayAge: document.getElementById('profile-display-age'),
  profileStatCoins: document.getElementById('profile-stat-coins'),
  profileStatPlayed: document.getElementById('profile-stat-played'),
  profileStatCompleted: document.getElementById('profile-stat-completed'),
  profileStatBest: document.getElementById('profile-stat-best'),
  achievementsList: document.getElementById('achievements-list'),
  profileFavoritesList: document.getElementById('profile-favorites-list'),

  settingsForm: document.getElementById('settings-profile-form'),
  settingsNameInput: document.getElementById('settings-name-input'),
  settingsAgeSelector: document.getElementById('settings-age-selector'),
  settingsSaveFeedback: document.getElementById('settings-save-feedback'),
  settingsSoundToggle: document.getElementById('settings-sound-toggle'),
  settingsTouchToggle: document.getElementById('settings-touch-toggle'),
  settingsResetBtn: document.getElementById('settings-reset-data-btn'),

  // Game Overlay Elements
  gameOverlay: document.getElementById('game-overlay'),
  game3dMount: document.getElementById('game-3d-mount'),
  gameLoading: document.getElementById('game-loading-screen'),
  gameLoadingTitle: document.getElementById('game-loading-title'),
  gameStartScreen: document.getElementById('game-start-screen'),
  gameBriefMeta: document.getElementById('game-brief-meta'),
  gameBriefTitle: document.getElementById('game-brief-title'),
  gameBriefObjective: document.getElementById('game-brief-objective'),
  gameStartBtn: document.getElementById('game-start-btn'),
  gameExitEarlyBtn: document.getElementById('game-exit-early-btn'),

  gameHud: document.getElementById('game-hud'),
  hudGameTitle: document.getElementById('hud-game-title'),
  hudGameSub: document.getElementById('hud-game-sub'),
  hudTimer: document.getElementById('hud-timer'),
  hudProgressLabel: document.getElementById('hud-progress-label'),
  hudProgressVal: document.getElementById('hud-progress-val'),
  hudPosition: document.getElementById('hud-position'),
  hudCoins: document.getElementById('hud-coins'),
  hudScore: document.getElementById('hud-score'),
  hudSpeed: document.getElementById('hud-speed'),
  hudRpmFill: document.getElementById('hud-rpm-fill'),
  hudNitroFill: document.getElementById('hud-nitro-fill'),
  hudEventBanner: document.getElementById('hud-event-banner'),

  hudCameraBtn: document.getElementById('hud-camera-btn'),
  hudSoundBtn: document.getElementById('hud-sound-btn'),
  hudFullscreenBtn: document.getElementById('hud-fullscreen-btn'),
  hudPauseBtn: document.getElementById('hud-pause-btn'),
  hudRestartBtn: document.getElementById('hud-restart-btn'),
  hudExitBtn: document.getElementById('hud-exit-btn'),

  touchControls: document.getElementById('touch-controls'),
  gamePauseScreen: document.getElementById('game-pause-screen'),
  pauseResumeBtn: document.getElementById('pause-resume-btn'),
  pauseRestartBtn: document.getElementById('pause-restart-btn'),
  pauseExitBtn: document.getElementById('pause-exit-btn'),

  gameFinishScreen: document.getElementById('game-finish-screen'),
  finishTrophy: document.getElementById('finish-trophy'),
  finishTitle: document.getElementById('finish-title'),
  finishSubtitle: document.getElementById('finish-subtitle'),
  finishRank: document.getElementById('finish-rank'),
  finishTime: document.getElementById('finish-time'),
  finishScore: document.getElementById('finish-score'),
  finishCoins: document.getElementById('finish-coins'),
  finishAchBox: document.getElementById('finish-achievement-box'),
  finishExitBtn: document.getElementById('finish-exit-btn'),
  finishGarageBtn: document.getElementById('finish-garage-btn'),
  finishReplayBtn: document.getElementById('finish-replay-btn'),
};

// =========================================================
// INITIALIZATION
// =========================================================
function init() {
  const st = getState();
  soundEngine.setEnabled(st.settings.soundEnabled);

  bindOnboardingEvents();
  bindNavigationEvents();
  bindCatalogEvents();
  bindSettingsEvents();
  bindGameOverlayEvents();

  if (st.registered && st.name) {
    showMainPlatform();
  } else {
    showOnboarding();
  }

  window.setTimeout(() => {
    el.loader.classList.add('fade-out');
  }, 350);
}

// =========================================================
// ONBOARDING FLOW
// =========================================================
function showOnboarding() {
  el.mainApp.classList.add('hidden');
  el.onboarding.classList.remove('hidden');
  el.stepAge.classList.remove('hidden');
  el.stepName.classList.add('hidden');
  el.stepWelcome.classList.add('hidden');
}

function bindOnboardingEvents() {
  document.querySelectorAll('#age-cards-grid .age-card').forEach((card) => {
    card.addEventListener('click', () => {
      soundEngine.playClick();
      selectedOnboardingAge = card.dataset.age || '10-15';
      el.ageSummary.textContent = `Tanlangan yosh toifasi: ${AGE_LABELS[selectedOnboardingAge]}`;
      el.stepAge.classList.add('hidden');
      el.stepName.classList.remove('hidden');
      el.nameError.classList.add('hidden');
      el.nameInput.focus();
    });
  });

  el.backToAgeBtn.addEventListener('click', () => {
    soundEngine.playClick();
    el.stepName.classList.add('hidden');
    el.stepAge.classList.remove('hidden');
  });

  el.nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = el.nameInput.value.trim();
    if (raw.length < 2) {
      el.nameError.textContent = 'Iltimos, kamida 2 ta harfdan iborat ism kiriting.';
      el.nameError.classList.remove('hidden');
      return;
    }
    el.nameError.classList.add('hidden');
    soundEngine.playClick();
    registerUser(raw, selectedOnboardingAge);

    el.welcomeTitle.textContent = `Xush kelibsiz, ${raw}!`;
    el.welcomeSub.textContent = `${AGE_LABELS[selectedOnboardingAge]} toifasi uchun 10 ta maxsus 3D poyga o‘yini va 250 ta boshlang‘ich tanga sizni kutmoqda.`;

    el.stepName.classList.add('hidden');
    el.stepWelcome.classList.remove('hidden');
  });

  el.enterPlatformBtn.addEventListener('click', () => {
    soundEngine.playClick();
    showMainPlatform();
  });
}

// =========================================================
// MAIN PLATFORM & NAVIGATION
// =========================================================
function showMainPlatform() {
  el.onboarding.classList.add('hidden');
  el.mainApp.classList.remove('hidden');
  syncUserHeaderAndHero();
  switchNav('home');

  if (!heroShowcase) {
    heroShowcase = new CarShowcase3D(el.hero3dMount, { interactiveDrag: false });
  } else {
    heroShowcase.rebuildCar();
  }
}

function syncUserHeaderAndHero() {
  const st = getState();
  const ageLabel = AGE_LABELS[st.ageGroup] || '10–15 yosh';
  const ageGames = GAMES.filter((g) => g.ageGroup === st.ageGroup);

  el.headerUserName.textContent = `${st.name} · ${ageLabel}`;
  el.heroGreeting.textContent = `Salom, ${st.name} · ${ageLabel} toifasi`;
  el.statCoinsHero.textContent = String(st.coins);
  el.statRacesHero.textContent = String(st.completedRaces);
  el.statAgeGamesCount.textContent = String(ageGames.length);

  const colorObj = GARAGE_CATALOG.colors.find((c) => c.id === st.garage.color);
  el.heroCarLabel.textContent = colorObj ? colorObj.label : 'Shaxsiy poyga mashinasi';
}

function bindNavigationEvents() {
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      soundEngine.playClick();
      const target = btn.dataset.nav;
      el.mobileDrawer.classList.add('hidden');
      el.mobileMenuToggle.setAttribute('aria-expanded', 'false');

      if (target === 'all' || target === 'new' || target === 'popular' || target === 'favorites') {
        activeSection = target;
        syncSectionTabs();
        switchNav('home');
        renderCatalog();
        el.gamesGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        switchNav(target);
      }
    });
  });

  el.mobileMenuToggle.addEventListener('click', () => {
    const isHidden = el.mobileDrawer.classList.toggle('hidden');
    el.mobileMenuToggle.setAttribute('aria-expanded', String(!isHidden));
  });

  el.heroQuickPlayBtn.addEventListener('click', () => {
    soundEngine.playClick();
    const st = getState();
    const ageGames = GAMES.filter((g) => g.ageGroup === st.ageGroup);
    const chosen = ageGames[0] || GAMES[0];
    launchGame(chosen);
  });
}

function switchNav(navId) {
  activeNav = navId;

  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.nav === navId);
  });
  document.querySelectorAll('.mobile-nav-item').forEach((link) => {
    link.classList.toggle('active', link.dataset.nav === navId);
  });

  Object.entries(el.views).forEach(([key, viewEl]) => {
    viewEl.classList.toggle('hidden', key !== navId);
  });

  if (navId === 'home') {
    if (activeSection !== 'age' && activeNav === 'home') {
      // Keep user's selected section
    }
    renderCatalog();
    if (heroShowcase) heroShowcase.resize();
  } else if (navId === 'garage') {
    renderGarage();
  } else if (navId === 'profile') {
    renderProfile();
  } else if (navId === 'settings') {
    renderSettings();
  }
}

// =========================================================
// GAME CATALOG & FILTERING
// =========================================================
function bindCatalogEvents() {
  document.querySelectorAll('.section-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      soundEngine.playClick();
      activeSection = tab.dataset.section || 'age';
      syncSectionTabs();
      renderCatalog();
    });
  });

  document.querySelectorAll('#category-filter-bar .filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      activeCategory = btn.dataset.category || 'all';
      document.querySelectorAll('#category-filter-bar .filter-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderCatalog();
    });
  });

  el.searchInput.addEventListener('input', () => {
    searchQuery = el.searchInput.value.trim().toLowerCase();
    renderCatalog();
  });

  el.resetFiltersBtn.addEventListener('click', () => {
    soundEngine.playClick();
    activeSection = 'age';
    activeCategory = 'all';
    searchQuery = '';
    el.searchInput.value = '';
    syncSectionTabs();
    document.querySelectorAll('#category-filter-bar .filter-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.category === 'all');
    });
    renderCatalog();
  });
}

function syncSectionTabs() {
  document.querySelectorAll('.section-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.section === activeSection);
  });
}

function renderCatalog() {
  const st = getState();
  const ageLabel = AGE_LABELS[st.ageGroup];

  let list = GAMES;

  if (activeSection === 'age') {
    list = GAMES.filter((g) => g.ageGroup === st.ageGroup);
    el.sectionTitle.textContent = `Sizning yoshingiz uchun o‘yinlar (${ageLabel})`;
    el.sectionSubtitle.textContent = `${ageLabel} toifasi uchun maxsus tayyorlangan 10 ta 3D avtomobil o‘yini`;
  } else if (activeSection === 'new') {
    list = GAMES.filter((g) => g.ageGroup === st.ageGroup && g.isNew);
    if (list.length < 4) list = GAMES.filter((g) => g.isNew);
    el.sectionTitle.textContent = 'Yangi o‘yinlar';
    el.sectionSubtitle.textContent = 'Eng so‘nggi qo‘shilgan 3D poyga trassalari va rejimlar';
  } else if (activeSection === 'popular') {
    list = GAMES.filter((g) => g.isPopular);
    el.sectionTitle.textContent = 'Mashhur o‘yinlar';
    el.sectionSubtitle.textContent = 'Poygachilar orasida eng ko‘p o‘ynaladigan sara o‘yinlar';
  } else if (activeSection === 'favorites') {
    list = GAMES.filter((g) => isFavorite(g.id));
    el.sectionTitle.textContent = 'Sevimli o‘yinlar';
    el.sectionSubtitle.textContent = 'Siz yurakcha bilan belgilagan shaxsiy to‘plamingiz';
  } else {
    el.sectionTitle.textContent = 'Barcha o‘yinlar (40 ta 3D poyga)';
    el.sectionSubtitle.textContent = 'Barcha 4 yosh toifasidagi to‘liq poyga o‘yinlari katalogi';
  }

  if (activeCategory !== 'all') {
    list = list.filter((g) => g.category === activeCategory);
  }

  if (searchQuery) {
    list = list.filter(
      (g) =>
        g.title.toLowerCase().includes(searchQuery) ||
        g.description.toLowerCase().includes(searchQuery) ||
        g.category.toLowerCase().includes(searchQuery)
    );
  }

  el.resultCount.textContent = `${list.length} ta o‘yin`;

  if (list.length === 0) {
    el.gamesGrid.innerHTML = '';
    el.emptyState.classList.remove('hidden');
    return;
  }

  el.emptyState.classList.add('hidden');
  el.gamesGrid.innerHTML = '';

  const frag = document.createDocumentFragment();
  list.forEach((game) => {
    const card = createGameCard(game);
    frag.appendChild(card);
  });
  el.gamesGrid.appendChild(frag);
}

function createGameCard(game) {
  const card = document.createElement('article');
  card.className = 'game-card';

  const thumbUrl = getGameThumbnail(game);
  const fav = isFavorite(game.id);
  const ageText = AGE_LABELS[game.ageGroup];

  card.innerHTML = `
    <div class="game-card-thumb">
      <img src="${thumbUrl}" alt="${game.title}" loading="lazy" referrerpolicy="no-referrer" />
      <button type="button" class="favorite-toggle-btn ${fav ? 'active' : ''}" aria-label="Sevimlilarga qo‘shish" title="Sevimli">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="${fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
        </svg>
      </button>
    </div>
    <div class="game-card-body">
      <div class="game-card-meta">${ageText} · ${game.category}</div>
      <h3 class="game-card-title">${game.title}</h3>
      <p class="game-card-desc">${game.description}</p>
      <div class="game-card-footer">
        <span class="game-difficulty">Qiyinchilik: ${game.difficulty}</span>
        <button type="button" class="play-card-btn">O‘ynash</button>
      </div>
    </div>
  `;

  const favBtn = card.querySelector('.favorite-toggle-btn');
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    soundEngine.playClick();
    const nowFav = toggleFavorite(game.id);
    favBtn.classList.toggle('active', nowFav);
    const svg = favBtn.querySelector('svg');
    if (svg) svg.setAttribute('fill', nowFav ? 'currentColor' : 'none');
    if (activeSection === 'favorites') renderCatalog();
  });

  const playBtn = card.querySelector('.play-card-btn');
  playBtn.addEventListener('click', () => {
    soundEngine.playClick();
    launchGame(game);
  });

  return card;
}

// =========================================================
// VIRTUAL GARAGE
// =========================================================
function renderGarage() {
  const st = getState();
  el.garageCoins.textContent = String(st.coins);

  if (!garageShowcase) {
    garageShowcase = new CarShowcase3D(el.garage3dMount, { interactiveDrag: true });
  } else {
    garageShowcase.resize();
    garageShowcase.rebuildCar();
  }

  const sections = [
    { key: 'color', listKey: 'colors', title: 'Kuzov rangi', hasSwatch: true },
    { key: 'wheels', listKey: 'wheels', title: 'G‘ildiraklar', hasSwatch: false },
    { key: 'spoiler', listKey: 'spoilers', title: 'Spoyler', hasSwatch: false },
    { key: 'nitro', listKey: 'nitro', title: 'Nitro effekti', hasSwatch: true },
    { key: 'skin', listKey: 'skins', title: 'Bezak (Skin)', hasSwatch: false },
  ];

  el.garageOptions.innerHTML = '';
  sections.forEach((sec) => {
    const wrap = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'garage-group-title';
    title.textContent = sec.title;
    wrap.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'garage-options-grid';

    GARAGE_CATALOG[sec.listKey].forEach((item) => {
      const owned = st.garage.owned[sec.listKey].includes(item.id);
      const selected = st.garage[sec.key] === item.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `garage-option-btn ${selected ? 'selected' : ''}`;

      const swatchHtml = sec.hasSwatch
        ? `<span class="swatch-dot" style="background:${item.hex}"></span>`
        : '';
      const priceHtml = selected
        ? '<span class="option-price owned">Tanlangan</span>'
        : owned
        ? '<span class="option-price owned">Bor</span>'
        : `<span class="option-price">${item.price} tanga</span>`;

      btn.innerHTML = `
        <span class="option-label-wrap">${swatchHtml}<span>${item.label}</span></span>
        ${priceHtml}
      `;

      btn.addEventListener('click', () => {
        const res = equipOrBuyGarageItem(sec.key, item.id);
        if (!res.ok) {
          soundEngine.playCollision();
          btn.style.borderColor = '#ef4444';
          window.setTimeout(() => (btn.style.borderColor = ''), 500);
          return;
        }
        if (res.purchased) soundEngine.playCoin();
        else soundEngine.playClick();

        syncUserHeaderAndHero();
        if (heroShowcase) heroShowcase.rebuildCar();
        renderGarage();
      });

      grid.appendChild(btn);
    });

    wrap.appendChild(grid);
    el.garageOptions.appendChild(wrap);
  });
}

// =========================================================
// PROFILE
// =========================================================
function renderProfile() {
  const st = getState();
  el.profileDisplayName.textContent = st.name;
  el.profileDisplayAge.textContent = `Yosh toifasi: ${AGE_LABELS[st.ageGroup]}`;
  el.profileStatCoins.textContent = String(st.coins);
  el.profileStatPlayed.textContent = String(st.playedGameIds.length);
  el.profileStatCompleted.textContent = String(st.completedRaces);
  el.profileStatBest.textContent = String(getBestScoreTotal());

  // Achievements
  el.achievementsList.innerHTML = '';
  ACHIEVEMENTS_CATALOG.forEach((ach) => {
    const unlocked = st.achievements.includes(ach.id);
    const row = document.createElement('div');
    row.className = `achievement-item ${unlocked ? 'unlocked' : ''}`;
    row.innerHTML = `
      <div>
        <strong>${ach.title}</strong>
        <span>${ach.desc} (+${ach.reward} tanga)</span>
      </div>
      <div class="achievement-status">${unlocked ? 'Ochilgan' : 'Yopiq'}</div>
    `;
    el.achievementsList.appendChild(row);
  });

  // Favorites
  el.profileFavoritesList.innerHTML = '';
  const favGames = GAMES.filter((g) => isFavorite(g.id));
  if (favGames.length === 0) {
    el.profileFavoritesList.innerHTML = '<p class="muted-text">Hozircha sevimli o‘yinlar belgilanmagan.</p>';
  } else {
    favGames.forEach((game) => {
      const row = document.createElement('div');
      row.className = 'mini-fav-row';
      row.innerHTML = `
        <div>
          <strong>${game.title}</strong>
          <div class="muted-text">${AGE_LABELS[game.ageGroup]} · ${game.category}</div>
        </div>
        <button type="button" class="btn-secondary">O‘ynash</button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        soundEngine.playClick();
        launchGame(game);
      });
      el.profileFavoritesList.appendChild(row);
    });
  }
}

// =========================================================
// SETTINGS
// =========================================================
function renderSettings() {
  const st = getState();
  el.settingsNameInput.value = st.name;
  el.settingsSaveFeedback.classList.add('hidden');

  el.settingsAgeSelector.querySelectorAll('.age-pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.age === st.ageGroup);
  });

  syncSettingsToggles();
}

function syncSettingsToggles() {
  const st = getState();
  el.settingsSoundToggle.classList.toggle('active', st.settings.soundEnabled);
  el.settingsSoundToggle.setAttribute('aria-pressed', String(st.settings.soundEnabled));
  el.settingsSoundToggle.textContent = st.settings.soundEnabled ? 'Yoqilgan' : 'O‘chirilgan';

  el.settingsTouchToggle.classList.toggle('active', st.settings.forceTouch);
  el.settingsTouchToggle.setAttribute('aria-pressed', String(st.settings.forceTouch));
  el.settingsTouchToggle.textContent = st.settings.forceTouch ? 'Doim yoqilgan' : 'Avtomatik';
}

function bindSettingsEvents() {
  let pendingAge = getState().ageGroup;

  el.settingsAgeSelector.querySelectorAll('.age-pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      pendingAge = btn.dataset.age || '10-15';
      el.settingsAgeSelector.querySelectorAll('.age-pill-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });

  el.settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newName = el.settingsNameInput.value.trim();
    if (newName.length < 2) return;
    const activeBtn = el.settingsAgeSelector.querySelector('.age-pill-btn.active');
    const chosenAge = activeBtn ? activeBtn.dataset.age : pendingAge;
    updateProfile(newName, chosenAge);
    soundEngine.playClick();
    syncUserHeaderAndHero();
    el.settingsSaveFeedback.classList.remove('hidden');
  });

  el.settingsSoundToggle.addEventListener('click', () => {
    const st = getState();
    const next = !st.settings.soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
    if (next) soundEngine.playClick();
    syncSettingsToggles();
  });

  el.settingsTouchToggle.addEventListener('click', () => {
    const st = getState();
    setForceTouch(!st.settings.forceTouch);
    soundEngine.playClick();
    syncSettingsToggles();
  });

  let confirmReset = false;
  el.settingsResetBtn.addEventListener('click', () => {
    if (!confirmReset) {
      confirmReset = true;
      el.settingsResetBtn.textContent = 'Tasdiqlash (bosing)';
      window.setTimeout(() => {
        confirmReset = false;
        el.settingsResetBtn.textContent = 'Tozalash';
      }, 3500);
      return;
    }
    resetAllData();
    confirmReset = false;
    el.settingsResetBtn.textContent = 'Tozalash';
    showOnboarding();
  });
}

// =========================================================
// FULL-SCREEN 3D GAME INTERFACE
// =========================================================
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function showEventBanner(msg) {
  if (!el.hudEventBanner) return;
  el.hudEventBanner.textContent = msg;
  el.hudEventBanner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    el.hudEventBanner.classList.add('hidden');
  }, 1800);
}

function shouldShowTouchControls() {
  const st = getState();
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
  return st.settings.forceTouch || hasTouch;
}

function launchGame(game) {
  currentGame = game;
  recordGameStarted(game.id);
  syncUserHeaderAndHero();

  el.gameOverlay.classList.remove('hidden');
  el.gameLoading.classList.remove('hidden');
  el.gameStartScreen.classList.add('hidden');
  el.gamePauseScreen.classList.add('hidden');
  el.gameFinishScreen.classList.add('hidden');
  el.gameHud.classList.add('hidden');

  el.gameLoadingTitle.textContent = `${game.title} yuklanmoqda...`;
  el.hudGameTitle.textContent = game.title;
  el.hudGameSub.textContent = `${AGE_LABELS[game.ageGroup]} · ${game.category}`;

  el.gameBriefMeta.textContent = `${AGE_LABELS[game.ageGroup]} · ${game.category} · ${game.difficulty}`;
  el.gameBriefTitle.textContent = game.title;
  el.gameBriefObjective.textContent = game.objective;

  el.touchControls.classList.toggle('hidden', !shouldShowTouchControls());
  syncHudSoundLabel();

  if (activeRaceEngine) {
    activeRaceEngine.dispose();
    activeRaceEngine = null;
  }

  window.setTimeout(() => {
    activeRaceEngine = new RaceEngine3D(el.game3dMount, game, {
      onReady: () => {
        window.setTimeout(() => {
          el.gameLoading.classList.add('hidden');
          el.gameStartScreen.classList.remove('hidden');
        }, 250);
      },
      onHudUpdate: (data) => {
        el.hudTimer.textContent = formatTime(data.elapsed);
        el.hudSpeed.textContent = String(data.speedKmh);
        el.hudRpmFill.style.width = `${Math.round(data.rpmRatio * 100)}%`;
        el.hudNitroFill.style.width = `${Math.round(data.nitro)}%`;
        el.hudCoins.textContent = `+${data.coins}`;
        el.hudScore.textContent = String(data.score);
        el.hudPosition.textContent = `${data.rank} / ${data.totalRacers}`;

        if (data.targetDistance > 0) {
          el.hudProgressLabel.textContent = 'Masofa';
          el.hudProgressVal.textContent = `${data.distance} / ${data.targetDistance} m`;
        } else if (data.targetCount > 0) {
          el.hudProgressLabel.textContent = 'Maqsad';
          el.hudProgressVal.textContent = `${data.collectedCount} / ${data.targetCount}`;
        } else {
          el.hudProgressLabel.textContent = 'Aylana';
          el.hudProgressVal.textContent = `${data.lap} / ${data.totalLaps}`;
        }
      },
      onEventBanner: (text) => showEventBanner(text),
      onEscape: () => pauseGame(),
      onFinish: (result) => handleGameFinish(result),
    });
  }, 60);
}

function startActiveRace() {
  if (!activeRaceEngine) return;
  soundEngine.playClick();
  el.gameStartScreen.classList.add('hidden');
  el.gameHud.classList.remove('hidden');
  activeRaceEngine.start();
  showEventBanner('Start! Olg‘a!');
}

function pauseGame() {
  if (!activeRaceEngine || activeRaceEngine.finished) return;
  soundEngine.playClick();
  activeRaceEngine.setPaused(true);
  el.gamePauseScreen.classList.remove('hidden');
}

function resumeGame() {
  if (!activeRaceEngine) return;
  soundEngine.playClick();
  el.gamePauseScreen.classList.add('hidden');
  activeRaceEngine.setPaused(false);
}

function restartGame() {
  if (!currentGame) return;
  soundEngine.playClick();
  launchGame(currentGame);
}

function exitGameOverlay(targetNav = null) {
  soundEngine.playClick();
  if (activeRaceEngine) {
    activeRaceEngine.dispose();
    activeRaceEngine = null;
  }
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  el.gameOverlay.classList.add('hidden');
  syncUserHeaderAndHero();
  if (targetNav) {
    switchNav(targetNav);
  }
}

function handleGameFinish({ rank, elapsed, score, coinsEarned }) {
  const res = recordRaceResult({
    gameId: currentGame.id,
    rank,
    score,
    coinsEarned,
  });

  syncUserHeaderAndHero();
  el.gameHud.classList.add('hidden');
  el.gameFinishScreen.classList.remove('hidden');

  el.finishTrophy.textContent = rank === 1 ? '🏆' : '🏁';
  el.finishTitle.textContent = rank === 1 ? 'G‘alaba! 1-o‘rin!' : 'Marra bosib o‘tildi!';
  el.finishSubtitle.textContent = res.isNewRecord
    ? 'Yangi shaxsiy rekord o‘rnatildi!'
    : 'Ajoyib poyga! Tangalaringiz hisobingizga qo‘shildi.';

  el.finishRank.textContent = `${rank}-o‘rin`;
  el.finishTime.textContent = formatTime(elapsed);
  el.finishScore.textContent = String(score);
  el.finishCoins.textContent = `+${coinsEarned}`;

  if (res.newlyUnlocked.length > 0) {
    const names = res.newlyUnlocked.map((a) => `${a.title} (+${a.reward} tanga)`).join(' · ');
    el.finishAchBox.textContent = `Yangi yutuq ochildi: ${names}`;
    el.finishAchBox.classList.remove('hidden');
  } else {
    el.finishAchBox.classList.add('hidden');
  }
}

function syncHudSoundLabel() {
  const enabled = getState().settings.soundEnabled;
  el.hudSoundBtn.textContent = enabled ? 'Ovoz: Yoq' : 'Ovoz: O‘ch';
}

function bindGameOverlayEvents() {
  el.gameStartBtn.addEventListener('click', startActiveRace);
  el.gameExitEarlyBtn.addEventListener('click', () => exitGameOverlay());
  el.hudPauseBtn.addEventListener('click', pauseGame);
  el.hudRestartBtn.addEventListener('click', restartGame);
  el.hudExitBtn.addEventListener('click', () => exitGameOverlay());
  el.hudCameraBtn.addEventListener('click', () => {
    soundEngine.playClick();
    if (activeRaceEngine) activeRaceEngine.cycleCamera();
  });

  el.hudSoundBtn.addEventListener('click', () => {
    const next = !getState().settings.soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
    if (next && activeRaceEngine && activeRaceEngine.started && !activeRaceEngine.paused) {
      soundEngine.startRaceAudio(currentGame?.ageGroup === '3-5');
    }
    syncHudSoundLabel();
    syncSettingsToggles();
  });

  el.hudFullscreenBtn.addEventListener('click', () => {
    soundEngine.playClick();
    if (!document.fullscreenElement) {
      el.gameOverlay.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  el.pauseResumeBtn.addEventListener('click', resumeGame);
  el.pauseRestartBtn.addEventListener('click', restartGame);
  el.pauseExitBtn.addEventListener('click', () => exitGameOverlay());

  el.finishReplayBtn.addEventListener('click', restartGame);
  el.finishExitBtn.addEventListener('click', () => exitGameOverlay('home'));
  el.finishGarageBtn.addEventListener('click', () => exitGameOverlay('garage'));

  // Multi-touch Mobile Controls
  const bindTouchKey = (btnId, inputKey) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const press = (e) => {
      e.preventDefault();
      btn.classList.add('pressed');
      if (activeRaceEngine) activeRaceEngine.setInput(inputKey, true);
    };
    const release = (e) => {
      e.preventDefault();
      btn.classList.remove('pressed');
      if (activeRaceEngine) activeRaceEngine.setInput(inputKey, false);
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  };

  bindTouchKey('touch-left', 'left');
  bindTouchKey('touch-right', 'right');
  bindTouchKey('touch-gas', 'up');
  bindTouchKey('touch-brake', 'down');
  bindTouchKey('touch-handbrake', 'handbrake');
  bindTouchKey('touch-nitro', 'nitro');
}

// Start app
init();
