import { drawPlayer } from './entities.js';
import { StarfighterGame } from './game.js';
import { telegram } from './telegram.js';
import { sound } from './audio.js';
import { SHIPS, UPGRADES, store } from './store.js';
import { leaderboard } from './leaderboard.js';

const els = {
  canvas: document.getElementById('gameCanvas'),
  hud: document.getElementById('hud'),
  scoreValue: document.getElementById('scoreValue'),
  hudGems: document.getElementById('hudGems'),
  comboBadge: document.getElementById('comboBadge'),
  comboText: document.getElementById('comboText'),
  comboFill: document.getElementById('comboFill'),
  waveBadge: document.getElementById('waveBadge'),
  livesRow: document.getElementById('livesRow'),
  buffRow: document.getElementById('buffRow'),
  bossBar: document.getElementById('bossBar'),
  bossName: document.getElementById('bossName'),
  bossHpText: document.getElementById('bossHpText'),
  bossHpFill: document.getElementById('bossHpFill'),
  banner: document.getElementById('banner'),
  bannerSub: document.getElementById('bannerSub'),
  bannerTitle: document.getElementById('bannerTitle'),
  empWrap: document.getElementById('empWrap'),
  empBtn: document.getElementById('empBtn'),
  empRingProgress: document.getElementById('empRingProgress'),
  empLabel: document.getElementById('empLabel'),

  startScreen: document.getElementById('startScreen'),
  hangarScreen: document.getElementById('hangarScreen'),
  leaderboardScreen: document.getElementById('leaderboardScreen'),
  missionsScreen: document.getElementById('missionsScreen'),
  pauseScreen: document.getElementById('pauseScreen'),
  gameOverScreen: document.getElementById('gameOverScreen'),

  pilotGreeting: document.getElementById('pilotGreeting'),
  walletCrystals: document.getElementById('walletCrystals'),
  hangarCrystals: document.getElementById('hangarCrystals'),
  missionsCrystals: document.getElementById('missionsCrystals'),
  startBestScore: document.getElementById('startBestScore'),
  startShipName: document.getElementById('startShipName'),
  missionsDot: document.getElementById('missionsDot'),

  startBtn: document.getElementById('startBtn'),
  openHangarBtn: document.getElementById('openHangarBtn'),
  openLeaderboardBtn: document.getElementById('openLeaderboardBtn'),
  openMissionsBtn: document.getElementById('openMissionsBtn'),
  closeHangarBtn: document.getElementById('closeHangarBtn'),
  closeLeaderboardBtn: document.getElementById('closeLeaderboardBtn'),
  closeMissionsBtn: document.getElementById('closeMissionsBtn'),
  refreshLbBtn: document.getElementById('refreshLbBtn'),

  tabShips: document.getElementById('tabShips'),
  tabUpgrades: document.getElementById('tabUpgrades'),
  hangarList: document.getElementById('hangarList'),

  tabGlobalLb: document.getElementById('tabGlobalLb'),
  tabMyRuns: document.getElementById('tabMyRuns'),
  leaderboardList: document.getElementById('leaderboardList'),
  leaderboardModeLabel: document.getElementById('leaderboardModeLabel'),
  leaderboardHint: document.getElementById('leaderboardHint'),

  missionsList: document.getElementById('missionsList'),

  soundToggleStart: document.getElementById('soundToggleStart'),
  hapticToggleStart: document.getElementById('hapticToggleStart'),
  soundToggleHud: document.getElementById('soundToggleHud'),
  pauseBtn: document.getElementById('pauseBtn'),
  resumeBtn: document.getElementById('resumeBtn'),
  restartFromPauseBtn: document.getElementById('restartFromPauseBtn'),
  homeFromPauseBtn: document.getElementById('homeFromPauseBtn'),

  newRecordBadge: document.getElementById('newRecordBadge'),
  finalScore: document.getElementById('finalScore'),
  finalWave: document.getElementById('finalWave'),
  finalKills: document.getElementById('finalKills'),
  finalMaxCombo: document.getElementById('finalMaxCombo'),
  missionCompletedAlert: document.getElementById('missionCompletedAlert'),
  retryBtn: document.getElementById('retryBtn'),
  overLeaderboardBtn: document.getElementById('overLeaderboardBtn'),
  shareBtn: document.getElementById('shareBtn'),
  homeFromOverBtn: document.getElementById('homeFromOverBtn'),
  toast: document.getElementById('toast'),
};

let lastResult = { score: 0, wave: 1 };
const soundKey = 'neon_sound';
const hapticKey = 'neon_haptic';
let soundEnabled = localStorage.getItem(soundKey) !== 'off';
let hapticEnabled = localStorage.getItem(hapticKey) !== 'off';
sound.setEnabled(soundEnabled);
telegram.setHapticEnabled(hapticEnabled);
let hangarTab = 'ships';
let leaderboardTab = 'global';
let bannerTimer = null;
let toastTimer = null;

const EMP_CIRCUMFERENCE = 2 * Math.PI * 28;

telegram.init();
const pilotName = telegram.getPilotName();
els.pilotGreeting.textContent = pilotName
  ? `Пилот ${pilotName}`
  : 'Пилот готов к вылету';

function showToast(text) {
  els.toast.textContent = text;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2400);
}

function updateToggleUI() {
  els.soundToggleStart.textContent = soundEnabled ? '🔊 Звук: Вкл' : '🔇 Звук: Выкл';
  els.soundToggleHud.textContent = soundEnabled ? '🔊' : '🔇';
  els.hapticToggleStart.textContent = hapticEnabled ? '📳 Вибро: Вкл' : '📴 Вибро: Выкл';
}

function syncProfileUI() {
  const { bestScore, crystals } = store.data;
  const ship = store.getShip();
  const ctx = document.getElementById('shipPreview').getContext('2d');
  ctx.clearRect(0, 0, 360, 360);
  ctx.save();
  ctx.scale(5, 5);
  drawPlayer(ctx, { x: 36, y: 33, vx: 0, shipId: ship.id, shipColor: ship.color, shipAccent: ship.accent }, 0);
  ctx.restore();
  els.startBestScore.textContent = bestScore.toLocaleString('ru-RU');
  els.startShipName.textContent = ship.name;
  els.walletCrystals.textContent = crystals.toLocaleString('ru-RU');
  els.hangarCrystals.textContent = crystals.toLocaleString('ru-RU');
  els.missionsCrystals.textContent = crystals.toLocaleString('ru-RU');
  els.missionsDot.classList.toggle('hidden', !store.hasClaimableMission());
}

function showBanner(sub, title, isBoss) {
  els.bannerSub.textContent = sub;
  els.bannerTitle.textContent = title;
  els.banner.classList.toggle('boss-alert', isBoss);
  els.banner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => els.banner.classList.add('hidden'), isBoss ? 2200 : 1500);
}

function renderLives(lives, shield) {
  els.livesRow.innerHTML = '';
  for (let i = 0; i < lives; i++) {
    const pip = document.createElement('span');
    pip.className = shield ? 'life-pip shielded' : 'life-pip';
    els.livesRow.appendChild(pip);
  }
}

function renderBuffs(data) {
  const pills = [];
  if (data.weaponLevel > 1) pills.push(`<span class="buff-pill">🔫 Лазер Ур.${data.weaponLevel}</span>`);
  if (data.overdrive > 0.1) pills.push(`<span class="buff-pill overdrive">⚡ Овердрайв ${Math.ceil(data.overdrive)}с</span>`);
  if (data.dronesTimer > 0.1) pills.push(`<span class="buff-pill drones">🛸 Дроны ${Math.ceil(data.dronesTimer)}с</span>`);
  if (data.cryoTimer > 0.1) pills.push(`<span class="buff-pill cryo">❄️ Крио ${Math.ceil(data.cryoTimer)}с</span>`);
  if (data.shield) pills.push(`<span class="buff-pill shield">🛡️ Щит</span>`);
  els.buffRow.innerHTML = pills.join('');
}

function renderHangar() {
  syncProfileUI();
  els.tabShips.classList.toggle('active', hangarTab === 'ships');
  els.tabUpgrades.classList.toggle('active', hangarTab === 'upgrades');

  if (hangarTab === 'ships') {
    els.hangarList.innerHTML = SHIPS.map((ship) => {
      const unlocked = store.data.unlockedShips.includes(ship.id);
      const selected = store.data.selectedShip === ship.id;
      const canBuy = store.data.crystals >= ship.cost;
      const btnText = selected
        ? 'ВЫБРАН'
        : unlocked
          ? 'ВЫБРАТЬ'
          : `КУПИТЬ • ${ship.cost} 💎`;
      const btnClass = selected
        ? 'small-action-btn muted'
        : unlocked || canBuy
          ? 'small-action-btn'
          : 'small-action-btn muted';

      return `
        <div class="item-card ${selected ? 'selected' : ''}">
          <div class="item-top">
            <span class="item-title">
              <span class="color-swatch" style="background:${ship.color};box-shadow:0 0 8px ${ship.color}"></span>
              ${ship.name}
            </span>
            <span class="item-badge">${ship.role}</span>
          </div>
          <p class="item-desc">${ship.perk}</p>
          <div class="item-foot">
            <span class="item-desc">❤️ ${ship.baseLives} • 🎯 Крит ${Math.round(ship.critChance * 100)}%</span>
            <button class="${btnClass}" data-ship="${ship.id}" type="button">${btnText}</button>
          </div>
        </div>
      `;
    }).join('');
  } else {
    els.hangarList.innerHTML = UPGRADES.map((up) => {
      const lvl = store.data.upgrades[up.id] || 0;
      const cost = store.getUpgradeCost(up.id);
      const maxed = cost === null;
      const canBuy = !maxed && store.data.crystals >= cost;
      const pips = Array.from({ length: up.maxLevel }, (_, idx) =>
        `<span class="level-pip ${idx < lvl ? 'filled' : ''}"></span>`
      ).join('');

      return `
        <div class="item-card">
          <div class="item-top">
            <span class="item-title">${up.icon} ${up.name}</span>
            <span class="item-badge">Ур. ${lvl}/${up.maxLevel}</span>
          </div>
          <p class="item-desc">${up.desc}</p>
          <div class="item-foot">
            <div class="level-pips">${pips}</div>
            <button
              class="small-action-btn ${maxed || !canBuy ? 'muted' : ''}"
              data-upgrade="${up.id}"
              type="button"
            >
              ${maxed ? 'МАКС.' : `${cost} 💎`}
            </button>
          </div>
        </div>
      `;
    }).join('');
  }
}

function renderMissions() {
  syncProfileUI();
  const missions = store.getActiveMissions();
  els.missionsList.innerHTML = missions.map((m) => {
    const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
    return `
      <div class="item-card ${m.done ? 'selected' : ''}">
        <div class="item-top">
          <span class="item-title">${m.title}</span>
          <span class="item-badge">+${m.reward} 💎</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="item-foot">
          <span class="item-desc">${m.progress.toLocaleString('ru-RU')} / ${m.target.toLocaleString('ru-RU')}</span>
          <button
            class="small-action-btn ${m.done ? 'claim' : 'muted'}"
            data-claim="${m.id}"
            type="button"
          >
            ${m.done ? 'ЗАБРАТЬ' : `${pct}%`}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

let leaderboardRequest = 0;
async function renderLeaderboard() {
  const request = ++leaderboardRequest;
  els.tabGlobalLb.classList.toggle('active', leaderboardTab === 'global');
  els.tabMyRuns.classList.toggle('active', leaderboardTab === 'mine');

  if (leaderboardTab === 'mine') {
    els.leaderboardModeLabel.textContent = 'Твои лучшие 10 вылетов';
    els.leaderboardHint.textContent = 'История сохраняется в Telegram CloudStorage и на этом устройстве.';
    const runs = store.data.runs || [];
    if (runs.length === 0) {
      els.leaderboardList.innerHTML = `<div class="item-card"><p class="item-desc">Сыграй первый вылет, чтобы записать свой рекорд!</p></div>`;
      return;
    }
    els.leaderboardList.innerHTML = runs.map((run, idx) => {
      const ship = store.getShip(run.ship);
      const rankClass = idx === 0 ? 'top1' : idx === 1 ? 'top2' : idx === 2 ? 'top3' : '';
      return `
        <div class="lb-row me">
          <div class="lb-rank ${rankClass}">#${idx + 1}</div>
          <div>
            <div class="lb-name">${ship.name} • Волна ${run.wave}</div>
            <div class="lb-meta">Сбито: ${run.kills} • ${run.date || ''}</div>
          </div>
          <div class="lb-score">${run.score.toLocaleString('ru-RU')}</div>
        </div>
      `;
    }).join('');
    return;
  }

  els.leaderboardList.innerHTML = `<div class="item-card"><p class="item-desc">Загрузка рейтинга...</p></div>`;
  const bestWave = Math.max(1, ...(store.data.runs.map((r) => r.wave || 1)));
  const { mode, entries } = await leaderboard.fetchGlobal({
    bestScore: store.data.bestScore,
    bestWave,
    selectedShip: store.data.selectedShip,
  });

  if (request !== leaderboardRequest) return;
  if (mode === 'online') {
    els.leaderboardModeLabel.textContent = '🌍 Глобальный онлайн-рейтинг';
    els.leaderboardHint.textContent = 'Общая таблица игроков в реальном времени.';
  } else {
    els.leaderboardModeLabel.textContent = '🌌 Галактическая лига';
    els.leaderboardHint.textContent = 'Офлайн-режим. Сравни свой рекорд с результатами виртуальных пилотов.';
  }

  if (entries.length === 0) {
    els.leaderboardList.innerHTML = `<div class="item-card"><p class="item-desc">Онлайн-таблица пока пуста — сыграй первый вылет и займи 1-е место!</p></div>`;
    return;
  }

  els.leaderboardList.innerHTML = entries.map((item) => {
    const ship = store.getShip(item.ship);
    const rankClass = item.rank === 1 ? 'top1' : item.rank === 2 ? 'top2' : item.rank === 3 ? 'top3' : '';
    const medal = item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : `#${item.rank}`;
    return `
      <div class="lb-row ${item.isMe ? 'me' : ''}">
        <div class="lb-rank ${rankClass}">${medal}</div>
        <div>
          <div class="lb-name"><span class="pilot-name"></span>${item.isMe ? ' (ты)' : ''}</div>
          <div class="lb-meta">${ship.name} • Волна ${Number(item.wave) || 1}</div>
        </div>
        <div class="lb-score">${Number(item.score || 0).toLocaleString('ru-RU')}</div>
      </div>
    `;
  }).join('');
  els.leaderboardList.querySelectorAll('.pilot-name').forEach((el, i) => {
    el.textContent = entries[i].name;
  });
}

function hideAllScreens() {
  els.startScreen.classList.add('hidden');
  els.hangarScreen.classList.add('hidden');
  els.leaderboardScreen.classList.add('hidden');
  els.missionsScreen.classList.add('hidden');
  els.pauseScreen.classList.add('hidden');
  els.gameOverScreen.classList.add('hidden');
}

function openSubScreen(screenEl, renderFn) {
  hideAllScreens();
  screenEl.classList.remove('hidden');
  renderFn();
  telegram.setBackButton(true, goHome);
}

const game = new StarfighterGame(els.canvas, {
  onHudUpdate(data) {
    els.scoreValue.textContent = data.score.toLocaleString('ru-RU');
    els.hudGems.textContent = `💎 ${data.gemsCollected}`;
    els.waveBadge.textContent = game.practice ? `БОСС ${data.wave / 3}` : `ВОЛНА ${data.wave}`;

    if (data.combo > 1) {
      els.comboBadge.classList.remove('hidden');
      els.comboText.textContent = `x${data.combo}`;
      els.comboFill.style.transform = `scaleX(${data.comboPct})`;
    } else {
      els.comboBadge.classList.add('hidden');
    }

    renderLives(data.lives, data.shield);
    renderBuffs(data);

    const ready = data.empCharge >= 100;
    els.empBtn.disabled = !ready;
    els.empBtn.classList.toggle('ready', ready);
    els.empLabel.textContent = ready ? 'EMP' : `${data.empCharge}%`;
    const offset = EMP_CIRCUMFERENCE * (1 - data.empCharge / 100);
    els.empRingProgress.style.strokeDashoffset = String(offset);
  },

  onBossUpdate(boss) {
    if (!boss) {
      els.bossBar.classList.add('hidden');
      return;
    }
    els.bossBar.classList.remove('hidden');
    els.bossName.textContent = boss.name;
    const pct = Math.max(0, Math.min(100, Math.round((boss.hp / boss.maxHp) * 100)));
    els.bossHpText.textContent = `${pct}%`;
    els.bossHpFill.style.width = `${pct}%`;
  },

  onBanner: showBanner,

  onPause() {
    els.pauseScreen.classList.remove('hidden');
    telegram.setBackButton(true, () => game.resume());
  },

  onResume() {
    els.pauseScreen.classList.add('hidden');
    telegram.setBackButton(true, () => game.pause());
  },

  onGameOver(result) {
    lastResult = result;
    const summary = game.practice
      ? { earnedCrystals: 0, newlyCompleted: [], isNewRecord: false }
      : store.recordRun(result);
    els.gameOverScreen.querySelector('.modal-title').textContent =
      game.practice ? 'ТРЕНИРОВКА ЗАВЕРШЕНА' : 'МИССИЯ ЗАВЕРШЕНА';
    els.gameOverScreen.querySelector('.best-line').textContent = game.practice
      ? `Побеждено боссов: ${result.bossesKilled} · Без наград и рейтинга`
      : `Рекорд: ${store.data.bestScore.toLocaleString('ru-RU')} · Награда: +${summary.earnedCrystals} 💎`;
    els.shareBtn.parentElement.classList.toggle('hidden', game.practice);
    syncProfileUI();

    if (!game.practice) leaderboard.submitScore({
      score: result.score,
      wave: result.wave,
      ship: store.data.selectedShip,
    });

    els.hud.classList.add('hidden');
    els.empWrap.classList.add('hidden');
    els.newRecordBadge.classList.toggle('hidden', !summary.isNewRecord);
    els.finalScore.textContent = result.score.toLocaleString('ru-RU');
    els.finalWave.previousElementSibling.textContent = game.practice ? 'БОСС' : 'ВОЛНА';
    els.finalWave.textContent = String(game.practice ? result.wave / 3 : result.wave);
    els.finalKills.textContent = String(result.kills);
    els.finalMaxCombo.textContent = `x${result.maxCombo}`;

    if (summary.newlyCompleted.length > 0) {
      els.missionCompletedAlert.textContent = `🎯 Выполнена миссия: «${summary.newlyCompleted[0].title}» — забери награду!`;
      els.missionCompletedAlert.classList.remove('hidden');
    } else {
      els.missionCompletedAlert.classList.add('hidden');
    }

    els.gameOverScreen.classList.remove('hidden');
    telegram.setBackButton(true, goHome);
  },
});

function startNewRun(practice = game.practice) {
  hideAllScreens();
  els.hud.classList.remove('hidden');
  els.empWrap.classList.remove('hidden');
  telegram.setBackButton(true, () => game.pause());
  game.start({
    practice,
    ship: store.getShip(),
    upgrades: store.data.upgrades,
  });
}

function goHome() {
  game.toMenu();
  els.banner.classList.add('hidden');
  els.hud.classList.add('hidden');
  els.empWrap.classList.add('hidden');
  hideAllScreens();
  syncProfileUI();
  els.startScreen.classList.remove('hidden');
  telegram.setBackButton(false);
}

// Навигация
els.startBtn.addEventListener('click', () => startNewRun(false));
document.getElementById('practiceBtn').addEventListener('click', () => startNewRun(true));
els.retryBtn.addEventListener('click', () => startNewRun());
els.restartFromPauseBtn.addEventListener('click', () => startNewRun());
els.resumeBtn.addEventListener('click', () => game.resume());
els.pauseBtn.addEventListener('click', () => game.pause());
els.homeFromPauseBtn.addEventListener('click', goHome);
els.homeFromOverBtn.addEventListener('click', goHome);
els.empBtn.addEventListener('click', () => game.triggerEmp());

els.openHangarBtn.addEventListener('click', () => openSubScreen(els.hangarScreen, renderHangar));
els.closeHangarBtn.addEventListener('click', goHome);

els.openLeaderboardBtn.addEventListener('click', () => {
  leaderboardTab = 'global';
  openSubScreen(els.leaderboardScreen, renderLeaderboard);
});
els.overLeaderboardBtn.addEventListener('click', () => {
  leaderboardTab = 'global';
  openSubScreen(els.leaderboardScreen, renderLeaderboard);
});
els.closeLeaderboardBtn.addEventListener('click', goHome);
els.refreshLbBtn.addEventListener('click', () => renderLeaderboard());

els.openMissionsBtn.addEventListener('click', () => openSubScreen(els.missionsScreen, renderMissions));
els.closeMissionsBtn.addEventListener('click', goHome);

// Вкладки
els.tabShips.addEventListener('click', () => {
  hangarTab = 'ships';
  renderHangar();
});
els.tabUpgrades.addEventListener('click', () => {
  hangarTab = 'upgrades';
  renderHangar();
});
els.tabGlobalLb.addEventListener('click', () => {
  leaderboardTab = 'global';
  renderLeaderboard();
});
els.tabMyRuns.addEventListener('click', () => {
  leaderboardTab = 'mine';
  renderLeaderboard();
});

// Покупки в ангаре
els.hangarList.addEventListener('click', (e) => {
  const shipBtn = e.target.closest('[data-ship]');
  if (shipBtn) {
    sound.unlock();
    const res = store.selectOrBuyShip(shipBtn.dataset.ship);
    if (res.ok) {
      sound.playBuy();
      telegram.notify('success');
      showToast(res.action === 'bought' ? `Корабль ${res.ship.name} открыт!` : `Выбран корабль ${res.ship.name}`);
      renderHangar();
    } else if (res.reason === 'crystals') {
      telegram.notify('warning');
      showToast('Не хватает кристаллов 💎 — играй и выполняй миссии!');
    }
    return;
  }

  const upBtn = e.target.closest('[data-upgrade]');
  if (upBtn) {
    sound.unlock();
    if (store.buyUpgrade(upBtn.dataset.upgrade)) {
      sound.playBuy();
      telegram.notify('success');
      showToast('Модуль улучшен!');
      renderHangar();
    } else {
      telegram.notify('warning');
      showToast('Не хватает кристаллов 💎');
    }
  }
});

// Награды миссий
els.missionsList.addEventListener('click', (e) => {
  const claimBtn = e.target.closest('[data-claim]');
  if (!claimBtn) return;
  sound.unlock();
  const reward = store.claimMission(claimBtn.dataset.claim);
  if (reward > 0) {
    sound.playBuy();
    telegram.notify('success');
    showToast(`Получено +${reward} 💎!`);
    renderMissions();
  }
});

// Настройки звука и вибро
const toggleSound = () => {
  soundEnabled = !soundEnabled;
  localStorage.setItem(soundKey, soundEnabled ? 'on' : 'off');
  sound.setEnabled(soundEnabled);
  if (soundEnabled) sound.unlock();
  updateToggleUI();
};
els.soundToggleStart.addEventListener('click', toggleSound);
els.soundToggleHud.addEventListener('click', toggleSound);

els.hapticToggleStart.addEventListener('click', () => {
  hapticEnabled = !hapticEnabled;
  localStorage.setItem(hapticKey, hapticEnabled ? 'on' : 'off');
  telegram.setHapticEnabled(hapticEnabled);
  if (hapticEnabled) telegram.impact('light');
  updateToggleUI();
});

els.shareBtn.addEventListener('click', async () => {
  const mode = await telegram.shareScore(lastResult.score, lastResult.wave);
  if (mode === 'copied') {
    showToast('Результат скопирован — отправь друзьям в Telegram!');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') {
    game.pause();
  }
});

updateToggleUI();
store.load().then(syncProfileUI);
