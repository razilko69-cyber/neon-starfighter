import { telegram } from './telegram.js';

const PROFILE_KEY = 'neon_starfighter_profile_v2';

export const SHIPS = [
  {
    id: 'viper',
    name: 'СТРИЖ',
    role: 'Сбалансированный',
    cost: 0,
    color: '#38f2ff',
    accent: '#a78bfa',
    baseLives: 3,
    fireRateMul: 1,
    damageMul: 1,
    critChance: 0.08,
    startShield: false,
    perk: 'Универсальный неоновый перехватчик',
  },
  {
    id: 'phantom',
    name: 'ФАНТОМ',
    role: 'Скорость и криты',
    cost: 220,
    color: '#c084fc',
    accent: '#fbbf24',
    baseLives: 3,
    fireRateMul: 1.22,
    damageMul: 0.95,
    critChance: 0.25,
    startShield: false,
    perk: '+22% скорострельности и 25% шанс крита x2',
  },
  {
    id: 'titan',
    name: 'ТИТАН',
    role: 'Тяжёлый штурмовик',
    cost: 480,
    color: '#ff5d8f',
    accent: '#fbbf24',
    baseLives: 4,
    fireRateMul: 0.92,
    damageMul: 1.35,
    critChance: 0.12,
    startShield: true,
    perk: '4 жизни, стартовый щит и +35% к урону',
  },
];

export const UPGRADES = [
  {
    id: 'damage',
    name: 'Урон плазмы',
    icon: '🔫',
    desc: '+15% к урону за уровень',
    maxLevel: 5,
    baseCost: 60,
    stepCost: 55,
  },
  {
    id: 'magnet',
    name: 'Магнит кристаллов',
    icon: '🧲',
    desc: '+45px к радиусу притяжения',
    maxLevel: 5,
    baseCost: 50,
    stepCost: 45,
  },
  {
    id: 'emp',
    name: 'Генератор EMP',
    icon: '⚡',
    desc: '+20% к скорости заряда EMP',
    maxLevel: 5,
    baseCost: 70,
    stepCost: 60,
  },
  {
    id: 'armor',
    name: 'Броня корпуса',
    icon: '🛡️',
    desc: '+15% шанс щита на новой волне',
    maxLevel: 4,
    baseCost: 90,
    stepCost: 85,
  },
];

export const MISSION_POOL = [
  { id: 'kills_25', title: 'Сбей 25 врагов', metric: 'kills', target: 25, reward: 65 },
  { id: 'kills_75', title: 'Сбей 75 врагов', metric: 'kills', target: 75, reward: 140 },
  { id: 'boss_1', title: 'Уничтожь босса', metric: 'bosses', target: 1, reward: 120 },
  { id: 'wave_4', title: 'Дойди до 4-й волны', metric: 'maxWave', target: 4, reward: 95 },
  { id: 'combo_5', title: 'Набери комбо x5', metric: 'maxCombo', target: 5, reward: 80 },
  { id: 'emp_2', title: 'Активируй EMP 2 раза', metric: 'emps', target: 2, reward: 75 },
  { id: 'gems_40', title: 'Собери 40 кристаллов', metric: 'gems', target: 40, reward: 90 },
  { id: 'score_8000', title: 'Набери 8 000 очков за вылет', metric: 'bestRunScore', target: 8000, reward: 160 },
];

function createDefaultProfile() {
  return {
    bestScore: 0,
    crystals: 40,
    selectedShip: 'viper',
    unlockedShips: ['viper'],
    upgrades: {
      damage: 0,
      magnet: 0,
      emp: 0,
      armor: 0,
    },
    missions: MISSION_POOL.slice(0, 3).map((m) => ({
      id: m.id,
      progress: 0,
      claimed: false,
    })),
    completedMissionIds: [],
    runs: [],
  };
}

class ProfileStore {
  constructor() {
    this.data = createDefaultProfile();
  }

  async load() {
    const localRaw = localStorage.getItem(PROFILE_KEY);
    let parsed = null;
    if (localRaw) {
      try {
        parsed = JSON.parse(localRaw);
      } catch {
        parsed = null;
      }
    }

    const cloudRaw = await telegram.loadKey(PROFILE_KEY);
    let cloudParsed = null;
    if (cloudRaw) {
      try {
        cloudParsed = JSON.parse(cloudRaw);
      } catch {
        cloudParsed = null;
      }
    }

    // Берём более свежий или с большим прогрессом профиль
    const bestLegacy = await telegram.loadBestScore();
    const chosen = this.pickBetterProfile(parsed, cloudParsed);
    this.data = this.mergeDefaults(chosen);
    if (bestLegacy > this.data.bestScore) {
      this.data.bestScore = bestLegacy;
    }
    this.refillMissions();
    this.save();
    return this.data;
  }

  pickBetterProfile(a, b) {
    if (!a) return b;
    if (!b) return a;
    const scoreA = (a.bestScore || 0) + (a.crystals || 0) * 10 + (a.runs?.length || 0) * 50;
    const scoreB = (b.bestScore || 0) + (b.crystals || 0) * 10 + (b.runs?.length || 0) * 50;
    return scoreB > scoreA ? b : a;
  }

  mergeDefaults(raw) {
    const def = createDefaultProfile();
    if (!raw || typeof raw !== 'object') return def;
    return {
      ...def,
      ...raw,
      upgrades: { ...def.upgrades, ...(raw.upgrades || {}) },
      unlockedShips: Array.isArray(raw.unlockedShips) && raw.unlockedShips.length
        ? Array.from(new Set(['viper', ...raw.unlockedShips]))
        : ['viper'],
      missions: Array.isArray(raw.missions) && raw.missions.length ? raw.missions : def.missions,
      completedMissionIds: Array.isArray(raw.completedMissionIds) ? raw.completedMissionIds : [],
      runs: Array.isArray(raw.runs) ? raw.runs.slice(0, 12) : [],
    };
  }

  save() {
    const serialized = JSON.stringify(this.data);
    localStorage.setItem(PROFILE_KEY, serialized);
    telegram.saveBestScore(this.data.bestScore);
    telegram.saveKey(PROFILE_KEY, serialized);
  }

  getShip(shipId = this.data.selectedShip) {
    return SHIPS.find((s) => s.id === shipId) || SHIPS[0];
  }

  getUpgradeCost(upgradeId) {
    const cfg = UPGRADES.find((u) => u.id === upgradeId);
    if (!cfg) return Infinity;
    const lvl = this.data.upgrades[upgradeId] || 0;
    if (lvl >= cfg.maxLevel) return null;
    return cfg.baseCost + lvl * cfg.stepCost;
  }

  buyUpgrade(upgradeId) {
    const cost = this.getUpgradeCost(upgradeId);
    if (cost === null || this.data.crystals < cost) return false;
    this.data.crystals -= cost;
    this.data.upgrades[upgradeId] = (this.data.upgrades[upgradeId] || 0) + 1;
    this.save();
    return true;
  }

  selectOrBuyShip(shipId) {
    const ship = SHIPS.find((s) => s.id === shipId);
    if (!ship) return { ok: false };
    if (this.data.unlockedShips.includes(shipId)) {
      this.data.selectedShip = shipId;
      this.save();
      return { ok: true, action: 'selected', ship };
    }
    if (this.data.crystals < ship.cost) {
      return { ok: false, reason: 'crystals' };
    }
    this.data.crystals -= ship.cost;
    this.data.unlockedShips.push(shipId);
    this.data.selectedShip = shipId;
    this.save();
    return { ok: true, action: 'bought', ship };
  }

  getActiveMissions() {
    return this.data.missions
      .map((entry) => {
        const def = MISSION_POOL.find((m) => m.id === entry.id);
        if (!def) return null;
        return {
          ...def,
          progress: Math.min(def.target, entry.progress || 0),
          done: (entry.progress || 0) >= def.target,
          claimed: Boolean(entry.claimed),
        };
      })
      .filter(Boolean);
  }

  refillMissions() {
    const active = this.data.missions.filter((m) => !m.claimed);
    const activeIds = new Set(active.map((m) => m.id));
    const available = MISSION_POOL.filter(
      (m) => !activeIds.has(m.id) && !this.data.completedMissionIds.includes(m.id)
    );
    const fallback = MISSION_POOL.filter((m) => !activeIds.has(m.id));
    const source = available.length >= 3 - active.length ? available : fallback;

    while (active.length < 3 && source.length > 0) {
      const next = source.shift();
      active.push({ id: next.id, progress: 0, claimed: false });
      activeIds.add(next.id);
    }
    this.data.missions = active;
  }

  recordRun(result) {
    const isNewRecord = result.score > this.data.bestScore && result.score > 0;
    if (isNewRecord) {
      this.data.bestScore = result.score;
    }

    const earnedCrystals = Math.max(5, Math.floor(result.gemsCollected + result.wave * 4 + result.bossesKilled * 25));
    this.data.crystals += earnedCrystals;

    // Обновляем миссии
    const newlyCompleted = [];
    for (const entry of this.data.missions) {
      const def = MISSION_POOL.find((m) => m.id === entry.id);
      if (!def || entry.claimed) continue;
      const wasDone = (entry.progress || 0) >= def.target;

      if (def.metric === 'kills') entry.progress += result.kills;
      else if (def.metric === 'bosses') entry.progress += result.bossesKilled;
      else if (def.metric === 'emps') entry.progress += result.empUsed;
      else if (def.metric === 'gems') entry.progress += result.gemsCollected;
      else if (def.metric === 'maxWave') entry.progress = Math.max(entry.progress, result.wave);
      else if (def.metric === 'maxCombo') entry.progress = Math.max(entry.progress, result.maxCombo);
      else if (def.metric === 'bestRunScore') entry.progress = Math.max(entry.progress, result.score);

      if (!wasDone && entry.progress >= def.target) {
        newlyCompleted.push(def);
      }
    }

    // Сохраняем в историю лучших забегов
    this.data.runs.push({
      score: result.score,
      wave: result.wave,
      kills: result.kills,
      ship: this.data.selectedShip,
      date: new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }),
    });
    this.data.runs.sort((a, b) => b.score - a.score);
    this.data.runs = this.data.runs.slice(0, 10);

    this.save();
    return { isNewRecord, earnedCrystals, newlyCompleted };
  }

  claimMission(missionId) {
    const entry = this.data.missions.find((m) => m.id === missionId);
    const def = MISSION_POOL.find((m) => m.id === missionId);
    if (!entry || !def || entry.claimed || (entry.progress || 0) < def.target) {
      return 0;
    }
    entry.claimed = true;
    this.data.crystals += def.reward;
    if (!this.data.completedMissionIds.includes(missionId)) {
      this.data.completedMissionIds.push(missionId);
    }
    this.refillMissions();
    this.save();
    return def.reward;
  }

  hasClaimableMission() {
    return this.getActiveMissions().some((m) => m.done && !m.claimed);
  }
}

export const store = new ProfileStore();
