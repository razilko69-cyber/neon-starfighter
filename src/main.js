import { StarfighterGame } from './game.js';
import { telegram } from './telegram.js';
import { sound } from './audio.js';

const els = {
  canvas: document.getElementById('gameCanvas'),
  hud: document.getElementById('hud'),
  scoreValue: document.getElementById('scoreValue'),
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
  pauseScreen: document.getElementById('pauseScreen'),
  gameOverScreen: document.getElementById('gameOverScreen'),

  pilotGreeting: document.getElementById('pilotGreeting'),
  startBestScore: document.getElementById('startBestScore'),
  startBtn: document.getElementById('startBtn'),
  soundToggleStart: document.getElementById('soundToggleStart'),
  hapticToggleStart: document.getElementById('hapticToggleStart'),
  soundToggleHud: document.getElementById('soundToggleHud'),
  pauseBtn: document.getElementById('pauseBtn'),
  resumeBtn: document.getElementById('resumeBtn'),
  restartFromPauseBtn: document.getElementById('restartFromPauseBtn'),
  homeFromPauseBtn: document.getElementById('homeFromPauseBtn'),

  newRecordBadge: document.getElementById('newRecordBadge'),
  finalScore: document.getElementById('finalScore'),
  finalBestScore: document.getElementById('finalBestScore'),
  finalWave: document.getElementById('finalWave'),
  finalKills: document.getElementById('finalKills'),
  finalMaxCombo: document.getElementById('finalMaxCombo'),
  retryBtn: document.getElementById('retryBtn'),
  shareBtn: document.getElementById('shareBtn'),
  homeFromOverBtn: document.getElementById('homeFromOverBtn'),
  toast: document.getElementById('toast'),
};

let bestScore = 0;
let lastResult = { score: 0, wave: 1 };
let soundEnabled = true;
let hapticEnabled = true;
let bannerTimer = null;
let toastTimer = null;

const EMP_CIRCUMFERENCE = 2 * Math.PI * 28;

telegram.init();
const pilotName = telegram.getPilotName();
els.pilotGreeting.textContent = pilotName
  ? `Пилот ${pilotName} готов к вылету`
  : 'Пилот готов к вылету';

telegram.loadBestScore().then((score) => {
  bestScore = score;
  els.startBestScore.textContent = bestScore.toLocaleString('ru-RU');
});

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

function renderBuffs(weaponLevel, overdrive, shield) {
  const pills = [];
  if (weaponLevel > 1) {
    pills.push(`<span class="buff-pill">🔫 Лазер Ур.${weaponLevel}</span>`);
  }
  if (overdrive > 0.1) {
    pills.push(`<span class="buff-pill overdrive">⚡ Овердрайв ${Math.ceil(overdrive)}с</span>`);
  }
  if (shield) {
    pills.push(`<span class="buff-pill shield">🛡️ Щит</span>`);
  }
  els.buffRow.innerHTML = pills.join('');
}

const game = new StarfighterGame(els.canvas, {
  onHudUpdate(data) {
    els.scoreValue.textContent = data.score.toLocaleString('ru-RU');
    els.waveBadge.textContent = `ВОЛНА ${data.wave}`;

    if (data.combo > 1) {
      els.comboBadge.classList.remove('hidden');
      els.comboText.textContent = `x${data.combo}`;
      els.comboFill.style.transform = `scaleX(${data.comboPct})`;
    } else {
      els.comboBadge.classList.add('hidden');
    }

    renderLives(data.lives, data.shield);
    renderBuffs(data.weaponLevel, data.overdrive, data.shield);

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
    const isNewRecord = result.score > bestScore && result.score > 0;
    if (isNewRecord) {
      bestScore = result.score;
      telegram.saveBestScore(bestScore);
    }

    els.hud.classList.add('hidden');
    els.empWrap.classList.add('hidden');
    els.newRecordBadge.classList.toggle('hidden', !isNewRecord);
    els.finalScore.textContent = result.score.toLocaleString('ru-RU');
    els.finalBestScore.textContent = bestScore.toLocaleString('ru-RU');
    els.startBestScore.textContent = bestScore.toLocaleString('ru-RU');
    els.finalWave.textContent = String(result.wave);
    els.finalKills.textContent = String(result.kills);
    els.finalMaxCombo.textContent = `x${result.maxCombo}`;
    els.gameOverScreen.classList.remove('hidden');
    telegram.setBackButton(true, goHome);
  },
});

function startNewRun() {
  els.startScreen.classList.add('hidden');
  els.pauseScreen.classList.add('hidden');
  els.gameOverScreen.classList.add('hidden');
  els.hud.classList.remove('hidden');
  els.empWrap.classList.remove('hidden');
  telegram.setBackButton(true, () => game.pause());
  game.start();
}

function goHome() {
  game.toMenu();
  els.hud.classList.add('hidden');
  els.empWrap.classList.add('hidden');
  els.pauseScreen.classList.add('hidden');
  els.gameOverScreen.classList.add('hidden');
  els.startScreen.classList.remove('hidden');
  telegram.setBackButton(false);
}

els.startBtn.addEventListener('click', startNewRun);
els.retryBtn.addEventListener('click', startNewRun);
els.restartFromPauseBtn.addEventListener('click', startNewRun);
els.resumeBtn.addEventListener('click', () => game.resume());
els.pauseBtn.addEventListener('click', () => game.pause());
els.homeFromPauseBtn.addEventListener('click', goHome);
els.homeFromOverBtn.addEventListener('click', goHome);
els.empBtn.addEventListener('click', () => game.triggerEmp());

const toggleSound = () => {
  soundEnabled = !soundEnabled;
  sound.setEnabled(soundEnabled);
  if (soundEnabled) sound.unlock();
  updateToggleUI();
};
els.soundToggleStart.addEventListener('click', toggleSound);
els.soundToggleHud.addEventListener('click', toggleSound);

els.hapticToggleStart.addEventListener('click', () => {
  hapticEnabled = !hapticEnabled;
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

// Автопауза при сворачивании вкладки / Mini App
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') {
    game.pause();
  }
});

updateToggleUI();
