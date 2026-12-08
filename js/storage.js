const STORAGE_KEY = 'uz_racer_games_state_v1';

export const AGE_LABELS = {
  '3-5': '3–5 yosh',
  '6-9': '6–9 yosh',
  '10-15': '10–15 yosh',
  '16-20': '16–20 yosh',
};

export const ACHIEVEMENTS_CATALOG = [
  {
    id: 'first_race',
    title: 'Ilk start',
    desc: 'Birinchi poygani muvaffaqiyatli yakunlang',
    reward: 50,
  },
  {
    id: 'winner_podium',
    title: 'Chempion shohsupasi',
    desc: 'Poygada 1-o‘rinni qo‘lga kiriting',
    reward: 100,
  },
  {
    id: 'coin_collector',
    title: 'Oltin xazina',
    desc: 'Jami 500 ta virtual tanga to‘plang',
    reward: 75,
  },
  {
    id: 'drift_master',
    title: 'Drift ustasi',
    desc: 'Bir poygada 1000 dan ortiq ball to‘plang',
    reward: 90,
  },
  {
    id: 'garage_tuner',
    title: 'Garaj dizayneri',
    desc: 'Virtual garajda yangi qism xarid qiling',
    reward: 60,
  },
  {
    id: 'multi_racer',
    title: 'Tajribali poygachi',
    desc: 'Kamida 5 ta turli o‘yinni sinab ko‘ring',
    reward: 120,
  },
];

export const GARAGE_CATALOG = {
  colors: [
    { id: 'blue', label: 'Moviy chaqmoq', hex: '#2563eb', price: 0 },
    { id: 'red', label: 'Olovli qizil', hex: '#ef4444', price: 0 },
    { id: 'cyan', label: 'Neon moviy', hex: '#06b6d4', price: 80 },
    { id: 'violet', label: 'Binafsha nur', hex: '#7c3aed', price: 100 },
    { id: 'emerald', label: 'Zumrad yashil', hex: '#10b981', price: 120 },
    { id: 'gold', label: 'Oltin metallik', hex: '#f59e0b', price: 180 },
    { id: 'obsidian', label: 'Qora karbon', hex: '#1e293b', price: 220 },
    { id: 'pearl', label: 'Oq marvarid', hex: '#f1f5f9', price: 150 },
  ],
  wheels: [
    { id: 'classic', label: 'Klassik disk', price: 0 },
    { id: 'sport', label: 'Sport qotishma', price: 90 },
    { id: 'gold', label: 'Oltin halqa', price: 160 },
    { id: 'neon', label: 'Neon g‘ildirak', price: 220 },
  ],
  spoilers: [
    { id: 'none', label: 'Standart', price: 0 },
    { id: 'street', label: 'Sport qanot', price: 70 },
    { id: 'gt', label: 'GT Karbon', price: 150 },
    { id: 'hyper', label: 'Hiper spoyler', price: 240 },
  ],
  nitro: [
    { id: 'blue', label: 'Ko‘k alanga', hex: '#38bdf8', price: 0 },
    { id: 'violet', label: 'Plazma binafsha', hex: '#a855f7', price: 100 },
    { id: 'gold', label: 'Oltin uchqun', hex: '#fbbf24', price: 140 },
    { id: 'emerald', label: 'Yashil impuls', hex: '#34d399', price: 160 },
  ],
  skins: [
    { id: 'solid', label: 'Tekis bo‘yoq', price: 0 },
    { id: 'stripe', label: 'Poyga chizig‘i', price: 80 },
    { id: 'dual', label: 'Ikki polosali', price: 130 },
    { id: 'cyber', label: 'Kiber qoplama', price: 200 },
  ],
};

function createDefaultState() {
  return {
    registered: false,
    name: '',
    ageGroup: '10-15',
    coins: 250,
    playedGameIds: [],
    completedRaces: 0,
    bestScores: {},
    favorites: [],
    achievements: [],
    garage: {
      color: 'blue',
      wheels: 'classic',
      spoiler: 'street',
      nitro: 'blue',
      skin: 'stripe',
      owned: {
        colors: ['blue', 'red'],
        wheels: ['classic'],
        spoilers: ['none', 'street'],
        nitro: ['blue'],
        skins: ['solid', 'stripe'],
      },
    },
    settings: {
      soundEnabled: true,
      forceTouch: false,
    },
  };
}

let state = loadState();

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    return {
      ...def,
      ...parsed,
      garage: {
        ...def.garage,
        ...(parsed.garage || {}),
        owned: {
          ...def.garage.owned,
          ...((parsed.garage && parsed.garage.owned) || {}),
        },
      },
      settings: {
        ...def.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getState() {
  return state;
}

export function registerUser(name, ageGroup) {
  state.registered = true;
  state.name = name.trim();
  state.ageGroup = ageGroup;
  saveState();
  return state;
}

export function updateProfile(name, ageGroup) {
  state.name = name.trim();
  state.ageGroup = ageGroup;
  saveState();
  return state;
}

export function toggleFavorite(gameId) {
  const idx = state.favorites.indexOf(gameId);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
  } else {
    state.favorites.push(gameId);
  }
  saveState();
  return idx < 0;
}

export function isFavorite(gameId) {
  return state.favorites.includes(gameId);
}

export function recordGameStarted(gameId) {
  if (!state.playedGameIds.includes(gameId)) {
    state.playedGameIds.push(gameId);
  }
  const newlyUnlocked = checkAndUnlockAchievements();
  saveState();
  return newlyUnlocked;
}

export function recordRaceResult({ gameId, rank, score, coinsEarned }) {
  state.completedRaces += 1;
  state.coins += coinsEarned;

  const prevBest = state.bestScores[gameId] || 0;
  const isNewRecord = score > prevBest;
  if (isNewRecord) {
    state.bestScores[gameId] = score;
  }

  const newlyUnlocked = checkAndUnlockAchievements({ rank, score });
  saveState();
  return {
    isNewRecord,
    newlyUnlocked,
  };
}

export function unlockAchievement(id) {
  if (state.achievements.includes(id)) return null;
  const ach = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
  if (!ach) return null;
  state.achievements.push(id);
  state.coins += ach.reward;
  saveState();
  return ach;
}

function checkAndUnlockAchievements(context = {}) {
  const unlocked = [];
  const tryUnlock = (id, cond) => {
    if (cond && !state.achievements.includes(id)) {
      const a = unlockAchievement(id);
      if (a) unlocked.push(a);
    }
  };

  tryUnlock('first_race', state.completedRaces >= 1);
  tryUnlock('winner_podium', context.rank === 1);
  tryUnlock('coin_collector', state.coins >= 500);
  tryUnlock('drift_master', (context.score || 0) >= 1000);
  tryUnlock('multi_racer', state.playedGameIds.length >= 5);

  return unlocked;
}

export function equipOrBuyGarageItem(category, itemId) {
  const listKeyMap = {
    color: 'colors',
    wheels: 'wheels',
    spoiler: 'spoilers',
    nitro: 'nitro',
    skin: 'skins',
  };
  const listKey = listKeyMap[category];
  if (!listKey) return { ok: false, reason: 'Noto‘g‘ri bo‘lim' };

  const item = GARAGE_CATALOG[listKey].find((i) => i.id === itemId);
  if (!item) return { ok: false, reason: 'Topilmadi' };

  const ownedList = state.garage.owned[listKey];
  if (ownedList.includes(itemId)) {
    state.garage[category] = itemId;
    saveState();
    return { ok: true, purchased: false };
  }

  if (state.coins < item.price) {
    return { ok: false, reason: 'Tangalar yetarli emas!' };
  }

  state.coins -= item.price;
  ownedList.push(itemId);
  state.garage[category] = itemId;
  unlockAchievement('garage_tuner');
  saveState();
  return { ok: true, purchased: true };
}

export function setSoundEnabled(enabled) {
  state.settings.soundEnabled = Boolean(enabled);
  saveState();
}

export function setForceTouch(enabled) {
  state.settings.forceTouch = Boolean(enabled);
  saveState();
}

export function resetAllData() {
  state = createDefaultState();
  saveState();
  return state;
}

export function getBestScoreTotal() {
  const vals = Object.values(state.bestScores);
  return vals.length ? Math.max(...vals) : 0;
}
