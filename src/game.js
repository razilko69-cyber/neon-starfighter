import { createStars, drawEnemy, drawPlayer, drawPowerup, POWERUP_TYPES } from './entities.js';
import { sound } from './audio.js';
import { telegram } from './telegram.js';

const BOSS_NAMES = [
  'ДРЕДНОУТ ОМЕГА',
  'КРАКЕН ПУСТОТЫ',
  'ТИТАН ГИПЕРИОН',
  'АРХОНТ ЗАТМЕНИЯ',
];

export class StarfighterGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.width = 400;
    this.height = 700;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.state = 'menu'; // menu | playing | paused | gameover
    this.time = 0;
    this.lastFrame = 0;
    this.rafId = null;

    this.stars = [];
    this.player = null;
    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.powerups = [];
    this.gems = [];

    this.score = 0;
    this.kills = 0;
    this.bossesKilled = 0;
    this.gemsCollected = 0;
    this.empUsed = 0;
    this.wave = 1;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.empCharge = 0;
    this.cryoTimer = 0;
    this.shake = 0;

    this.waveRemaining = 0;
    this.spawnTimer = 0;
    this.waveCooldown = 0;
    this.bossActive = false;

    this.loadout = {
      ship: {
        id: 'viper',
        color: '#38f2ff',
        accent: '#a78bfa',
        baseLives: 3,
        fireRateMul: 1,
        damageMul: 1,
        critChance: 0.08,
        startShield: false,
      },
      upgrades: { damage: 0, magnet: 0, emp: 0, armor: 0 },
    };

    this.keys = new Set();
    this.pointer = {
      active: false,
      id: null,
      lastX: 0,
      lastY: 0,
    };

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
    this.bindInputs();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(480, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.stars.length === 0) {
      this.stars = createStars(this.width, this.height);
    }
    if (this.player) {
      this.player.x = Math.max(26, Math.min(this.width - 26, this.player.x));
      this.player.y = Math.max(60, Math.min(this.height - 46, this.player.y));
    }
  }

  bindInputs() {
    window.addEventListener('resize', () => this.resize());

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      sound.unlock();
      this.canvas.setPointerCapture?.(e.pointerId);
      this.pointer.active = true;
      this.pointer.id = e.pointerId;
      this.pointer.lastX = e.clientX;
      this.pointer.lastY = e.clientY;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pointer.active || e.pointerId !== this.pointer.id || this.state !== 'playing') return;
      const dx = e.clientX - this.pointer.lastX;
      const dy = e.clientY - this.pointer.lastY;
      this.pointer.lastX = e.clientX;
      this.pointer.lastY = e.clientY;

      const nextX = this.player.x + dx * 1.18;
      const nextY = this.player.y + dy * 1.18;
      this.player.vx = dx * 32;
      this.player.x = Math.max(24, Math.min(this.width - 24, nextX));
      this.player.y = Math.max(76, Math.min(this.height - 42, nextY));
    });

    const releasePointer = (e) => {
      if (e.pointerId === this.pointer.id) {
        this.pointer.active = false;
        this.pointer.id = null;
      }
    };
    this.canvas.addEventListener('pointerup', releasePointer);
    this.canvas.addEventListener('pointercancel', releasePointer);

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.state === 'playing') this.keys.add(code);
      if (this.state === 'playing') {
        if (code === 'Space') {
          e.preventDefault();
          this.triggerEmp();
        } else if (code === 'Escape' || code === 'KeyP') {
          this.pause();
        }
      } else if (this.state === 'paused' && (code === 'Escape' || code === 'KeyP')) {
        this.resume();
      }
    });

    window.addEventListener('blur', () => this.pause());
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  start(loadout) {
    sound.unlock();
    if (loadout) {
      this.loadout = loadout;
    }

    const ship = this.loadout.ship;
    const up = this.loadout.upgrades || {};

    this.state = 'playing';
    this.score = 0;
    this.kills = 0;
    this.bossesKilled = 0;
    this.gemsCollected = 0;
    this.empUsed = 0;
    this.wave = 1;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.empCharge = 35;
    this.cryoTimer = 0;
    this.shake = 0;

    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.powerups = [];
    this.gems = [];

    this.player = {
      x: this.width / 2,
      y: this.height * 0.78,
      vx: 0,
      radius: 15,
      shipId: ship.id,
      shipColor: ship.color,
      shipAccent: ship.accent,
      lives: ship.baseLives,
      maxLives: Math.max(4, ship.baseLives + 1),
      weaponLevel: 1,
      shield: Boolean(ship.startShield || (up.armor || 0) >= 3),
      overdrive: 0,
      dronesTimer: 0,
      droneFireTimer: 0,
      invuln: 1.4,
      fireTimer: 0,
      damageMul: ship.damageMul * (1 + (up.damage || 0) * 0.15),
      fireRateMul: ship.fireRateMul,
      critChance: ship.critChance,
      magnetRadius: 150 + (up.magnet || 0) * 45,
      empGainMul: 1 + (up.emp || 0) * 0.2,
      armorLevel: up.armor || 0,
    };

    this.practice = Boolean(this.loadout.practice);
    this.keys.clear();
    this.callbacks.onBossUpdate?.(null);
    this.startWave(this.practice ? 3 : 1);
    this.emitHud();
    telegram.impact('medium');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.keys.clear();
    this.pointer.active = false;
    this.callbacks.onPause?.();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastFrame = performance.now();
    this.callbacks.onResume?.();
  }

  toMenu() {
    this.state = 'menu';
    this.pointer.active = false;
    this.enemies = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.powerups = [];
    this.gems = [];
    this.cryoTimer = 0;
    this.callbacks.onBossUpdate?.(null);
  }

  startWave(waveNum) {
    this.wave = waveNum;
    const isBossWave = waveNum % 3 === 0;
    this.bossActive = isBossWave;
    this.pendingBoss = null;
    this.waveCooldown = 1.4;

    // Бонус брони: шанс получить щит на старте новой волны
    if (waveNum > 1 && this.player && !this.player.shield && this.player.armorLevel > 0) {
      if (Math.random() < this.player.armorLevel * 0.15) {
        this.player.shield = true;
        this.addFloatingText(this.player.x, this.player.y - 34, 'БРОНЯ: ЩИТ!', '#34d399');
      }
    }

    if (isBossWave) {
      this.waveRemaining = 0;
      const bossName = BOSS_NAMES[((waveNum / 3 - 1) | 0) % BOSS_NAMES.length];
      const warning = this.practice ? `ТРЕНИРОВКА • БОСС ${waveNum / 3}` : `ВНИМАНИЕ • ВОЛНА ${waveNum}`;
      this.callbacks.onBanner?.(warning, bossName, true);
      sound.playBossWarning();
      telegram.notify('warning');
      this.pendingBoss = { name: bossName, delay: 1.1 };
    } else {
      this.waveRemaining = 9 + waveNum * 3;
      this.spawnTimer = 0.7;
      this.callbacks.onBanner?.(`СЕКТОР ${Math.ceil(waveNum / 3)}`, `ВОЛНА ${waveNum}`, false);
      this.callbacks.onBossUpdate?.(null);
    }
    this.emitHud();
  }

  spawnBoss(waveNum, name) {
    const tier = Math.floor(waveNum / 3);
    const maxHp = 68 + tier * 58;
    const boss = {
      type: 'boss',
      isBoss: true,
      name,
      x: this.width / 2,
      y: -70,
      targetY: 194,
      entering: true,
      vx: 72 + tier * 14,
      radius: 46,
      hp: maxHp,
      maxHp,
      color: '#ff3b9a',
      scoreValue: 1300 * tier,
      hitFlash: 0,
      fireTimer: 1.1,
      patternStep: 0,
      minionTimer: 5.5,
      age: 0,
    };
    this.enemies.push(boss);
    this.callbacks.onBossUpdate?.({ name, hp: boss.hp, maxHp: boss.maxHp });
  }

  spawnWaveEnemy() {
    const w = this.wave;
    const roll = Math.random();
    let type = 'scout';
    if (w >= 4 && roll > 0.85) type = 'sniper';
    else if (w >= 2 && roll > 0.58 && roll <= 0.77) type = 'striker';
    else if (w >= 3 && roll > 0.77 && roll <= 0.85) type = 'dasher';
    else if (w >= 2 && roll > 0.45 && roll <= 0.58) type = 'tank';

    const margin = 34;
    const x = margin + Math.random() * (this.width - margin * 2);
    const hpScale = 1 + (w - 1) * 0.16;

    if (type === 'scout') {
      this.enemies.push({
        type,
        x,
        baseX: x,
        y: -26,
        vy: 115 + Math.random() * 45 + w * 6,
        amp: 34 + Math.random() * 34,
        freq: 2.2 + Math.random() * 1.4,
        radius: 15,
        hp: Math.round(2 * hpScale),
        maxHp: Math.round(2 * hpScale),
        color: '#c084fc',
        scoreValue: 80,
        hitFlash: 0,
        age: Math.random() * 4,
      });
    } else if (type === 'striker') {
      this.enemies.push({
        type,
        x,
        y: -30,
        targetY: 90 + Math.random() * 130,
        vx: (Math.random() > 0.5 ? 1 : -1) * (58 + w * 4),
        vy: 130,
        radius: 17,
        hp: Math.round(4 * hpScale),
        maxHp: Math.round(4 * hpScale),
        color: '#ff5d8f',
        scoreValue: 150,
        hitFlash: 0,
        fireTimer: 0.9 + Math.random() * 0.8,
        age: 0,
      });
    } else if (type === 'tank') {
      this.enemies.push({
        type,
        x,
        y: -36,
        vy: 56 + w * 3,
        radius: 23,
        hp: Math.round(9 * hpScale),
        maxHp: Math.round(9 * hpScale),
        color: '#fbbf24',
        scoreValue: 260,
        hitFlash: 0,
        fireTimer: 1.4,
        age: 0,
      });
    } else if (type === 'dasher') {
      this.enemies.push({
        type,
        x,
        y: -28,
        targetY: 115 + Math.random() * 55,
        vy: 140,
        state: 'enter',
        aimTimer: 0.95,
        radius: 15,
        hp: Math.round(3 * hpScale),
        maxHp: Math.round(3 * hpScale),
        color: '#ff4d6d',
        scoreValue: 180,
        hitFlash: 0,
        age: 0,
      });
    } else if (type === 'sniper') {
      this.enemies.push({
        type,
        x,
        y: -30,
        targetY: 88 + Math.random() * 75,
        vy: 135,
        radius: 17,
        hp: Math.round(5 * hpScale),
        maxHp: Math.round(5 * hpScale),
        color: '#38bdf8',
        scoreValue: 240,
        hitFlash: 0,
        aiming: false,
        aimAngle: Math.PI / 2,
        fireTimer: 1.1,
        burstLeft: 0,
        burstDelay: 0,
        age: 0,
      });
    }
  }

  triggerEmp() {
    if (this.state !== 'playing' || this.empCharge < 100) return;
    this.empCharge = 0;
    this.empUsed += 1;
    sound.playEmp();
    telegram.impact('heavy');
    this.shake = 16;

    this.shockwaves.push({
      x: this.player.x,
      y: this.player.y,
      r: 18,
      maxR: Math.max(this.width, this.height) * 0.92,
      color: '#38f2ff',
      alpha: 1,
      lineWidth: 6,
    });

    for (const b of this.enemyBullets) {
      this.spawnParticles(b.x, b.y, '#38f2ff', 4, 90);
    }
    this.enemyBullets = [];

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.damageEnemy(e, e.isBoss ? 25 * this.player.damageMul : 999, i, false);
    }

    this.addFloatingText(this.player.x, this.player.y - 40, 'EMP ИМПУЛЬС!', '#38f2ff');
    this.emitHud();
  }

  firePlayerWeapons() {
    const p = this.player;
    const speed = -650;
    const isCrit = Math.random() < p.critChance;
    const color = isCrit ? '#fbbf24' : p.overdrive > 0 ? '#fde047' : p.shipColor;
    const baseDmg = p.damageMul * (p.overdrive > 0 ? 1.3 : 1) * (isCrit ? 2 : 1);

    const pushBullet = (x, y, vx, vy, mul = 1, col = color, r = 4) => {
      this.bullets.push({
        x,
        y,
        vx,
        vy,
        dmg: baseDmg * mul,
        crit: isCrit,
        color: col,
        r: isCrit ? r + 0.9 : r,
      });
    };

    if (p.weaponLevel === 1) {
      pushBullet(p.x, p.y - 24, 0, speed, 1, color, 4);
    } else if (p.weaponLevel === 2) {
      pushBullet(p.x - 10, p.y - 18, 0, speed, 1, color, 4);
      pushBullet(p.x + 10, p.y - 18, 0, speed, 1, color, 4);
    } else if (p.weaponLevel === 3) {
      pushBullet(p.x, p.y - 24, 0, speed, 1.1, color, 4.5);
      pushBullet(p.x - 14, p.y - 12, -62, speed * 0.96, 0.95, color, 3.8);
      pushBullet(p.x + 14, p.y - 12, 62, speed * 0.96, 0.95, color, 3.8);
    } else {
      pushBullet(p.x - 7, p.y - 22, 0, speed, 1.15, color, 4.4);
      pushBullet(p.x + 7, p.y - 22, 0, speed, 1.15, color, 4.4);
      pushBullet(p.x - 16, p.y - 10, -95, speed * 0.94, 0.95, '#ff3b9a', 3.8);
      pushBullet(p.x + 16, p.y - 10, 95, speed * 0.94, 0.95, '#ff3b9a', 3.8);
    }

    sound.playShot(p.weaponLevel);
  }

  fireDroneShots() {
    if (this.enemies.length === 0) return;
    const p = this.player;

    // Ищем ближайшего врага
    let target = this.enemies[0];
    let bestDist = Infinity;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        target = e;
      }
    }

    for (let i = 0; i < 2; i++) {
      const orbit = this.time * 3.8 + i * Math.PI;
      const dx = p.x + Math.cos(orbit) * 44;
      const dy = p.y + Math.sin(orbit) * 28;
      const angle = Math.atan2(target.y - dy, target.x - dx);
      this.bullets.push({
        x: dx,
        y: dy,
        vx: Math.cos(angle) * 560,
        vy: Math.sin(angle) * 560,
        dmg: 0.9 * p.damageMul,
        crit: false,
        color: '#c4b5fd',
        r: 3.4,
      });
    }
  }

  damageEnemy(enemy, amount, index, isCrit = false) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.08;

    if (isCrit && enemy.hp > 0) {
      this.addFloatingText(enemy.x + (Math.random() - 0.5) * 16, enemy.y - 12, 'CRIT!', '#fbbf24');
    }

    if (enemy.isBoss) {
      this.callbacks.onBossUpdate?.({
        name: enemy.name,
        hp: Math.max(0, enemy.hp),
        maxHp: enemy.maxHp,
      });
    }

    if (enemy.hp <= 0) {
      this.enemies.splice(index, 1);
      this.onEnemyDestroyed(enemy);
      return true;
    }
    sound.playHit();
    return false;
  }

  onEnemyDestroyed(enemy) {
    this.kills += 1;
    if (enemy.isBoss) this.bossesKilled += 1;

    this.comboTimer = 3.2;
    this.combo = Math.min(8, this.combo + (enemy.isBoss ? 2 : 1));
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    const points = Math.round(enemy.scoreValue * this.combo);
    this.score += points;
    const baseEmp = enemy.isBoss ? 45 : enemy.type === 'tank' ? 14 : 6.5;
    this.empCharge = Math.min(100, this.empCharge + baseEmp * this.player.empGainMul);

    sound.playExplosion(enemy.isBoss || enemy.type === 'tank');
    this.shake = Math.max(this.shake, enemy.isBoss ? 18 : enemy.type === 'tank' ? 8 : 3.5);
    telegram.impact(enemy.isBoss ? 'heavy' : enemy.type === 'tank' ? 'medium' : 'light');

    this.spawnParticles(enemy.x, enemy.y, enemy.color, enemy.isBoss ? 52 : 16, enemy.isBoss ? 270 : 150);
    this.shockwaves.push({
      x: enemy.x,
      y: enemy.y,
      r: 8,
      maxR: enemy.isBoss ? 150 : enemy.radius * 2.4,
      color: enemy.color,
      alpha: 0.85,
      lineWidth: enemy.isBoss ? 5 : 2.5,
    });

    this.addFloatingText(enemy.x, enemy.y, `+${points}`, enemy.isBoss ? '#fbbf24' : '#ffffff');

    const gemCount = enemy.isBoss ? 14 : enemy.type === 'tank' || enemy.type === 'sniper' ? 4 : 1;
    for (let i = 0; i < gemCount; i++) {
      this.gems.push({
        x: enemy.x + (Math.random() - 0.5) * 26,
        y: enemy.y + (Math.random() - 0.5) * 26,
        vx: (Math.random() - 0.5) * 110,
        vy: -45 + Math.random() * 65,
        value: 25,
      });
    }

    const dropChance = enemy.isBoss ? 1 : enemy.type === 'tank' || enemy.type === 'sniper' ? 0.5 : 0.14;
    if (Math.random() < dropChance) {
      this.spawnPowerup(enemy.x, enemy.y);
      if (enemy.isBoss) {
        this.spawnPowerup(enemy.x - 32, enemy.y + 10);
      }
    }

    if (enemy.isBoss) {
      this.bossActive = false;
      this.callbacks.onBossUpdate?.(null);
      this.waveCooldown = 1.9;
    }

    this.emitHud();
  }

  spawnPowerup(x, y) {
    const pool = [
      POWERUP_TYPES.WEAPON,
      POWERUP_TYPES.WEAPON,
      POWERUP_TYPES.OVERDRIVE,
      POWERUP_TYPES.SHIELD,
      POWERUP_TYPES.DRONES,
      POWERUP_TYPES.CRYO,
    ];
    if (this.player && this.player.lives < this.player.maxLives) {
      pool.push(POWERUP_TYPES.REPAIR);
    }
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    this.powerups.push({
      ...tpl,
      x: Math.max(26, Math.min(this.width - 26, x)),
      y,
      vy: 96,
      radius: 14,
      seed: Math.random() * 10,
    });
  }

  collectPowerup(item) {
    const p = this.player;
    telegram.notify('success');

    if (item.id === 'cryo') {
      sound.playCryo();
      this.cryoTimer = 5.5;
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        r: 14,
        maxR: Math.max(this.width, this.height) * 0.7,
        color: '#60a5fa',
        alpha: 0.75,
        lineWidth: 4,
      });
      this.addFloatingText(p.x, p.y - 30, 'КРИО-ЗАМЕДЛЕНИЕ!', item.color);
    } else {
      sound.playPowerup();
      if (item.id === 'weapon') {
        if (p.weaponLevel < 4) {
          p.weaponLevel += 1;
          this.addFloatingText(p.x, p.y - 30, `ОРУЖИЕ УР. ${p.weaponLevel}`, item.color);
        } else {
          this.score += 350;
          this.addFloatingText(p.x, p.y - 30, 'МАКС. ОРУЖИЕ +350', item.color);
        }
      } else if (item.id === 'shield') {
        if (!p.shield) {
          p.shield = true;
          this.addFloatingText(p.x, p.y - 30, 'ЩИТ АКТИВЕН', item.color);
        } else {
          this.score += 300;
          this.addFloatingText(p.x, p.y - 30, 'ЩИТ +300', item.color);
        }
      } else if (item.id === 'overdrive') {
        p.overdrive = 8.0;
        this.addFloatingText(p.x, p.y - 30, 'ОВЕРДРАЙВ!', item.color);
      } else if (item.id === 'drones') {
        p.dronesTimer = 12.0;
        this.addFloatingText(p.x, p.y - 30, 'ДРОНЫ АКТИВИРОВАНЫ!', item.color);
      } else if (item.id === 'repair') {
        if (p.lives < p.maxLives) {
          p.lives += 1;
          this.addFloatingText(p.x, p.y - 30, '+1 ЖИЗНЬ', item.color);
        } else {
          this.score += 400;
          this.addFloatingText(p.x, p.y - 30, 'РЕМОНТ +400', item.color);
        }
      }
    }

    this.spawnParticles(p.x, p.y, item.color, 14, 130);
    this.emitHud();
  }

  damagePlayer() {
    const p = this.player;
    if (p.invuln > 0) return;

    if (p.shield) {
      p.shield = false;
      p.invuln = 1.2;
      sound.playExplosion(false);
      telegram.impact('medium');
      this.shake = 10;
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        r: 18,
        maxR: 96,
        color: '#34d399',
        alpha: 0.95,
        lineWidth: 4,
      });
      this.addFloatingText(p.x, p.y - 28, 'ЩИТ СПАС!', '#34d399');
      this.emitHud();
      return;
    }

    p.lives -= 1;
    p.invuln = 1.8;
    p.weaponLevel = Math.max(1, p.weaponLevel - 1);
    this.combo = 1;
    this.comboTimer = 0;
    this.shake = 14;
    sound.playDamage();
    telegram.notify('error');
    this.spawnParticles(p.x, p.y, '#ff4d6d', 24, 190);
    this.emitHud();

    if (p.lives <= 0) {
      this.state = 'gameover';
      this.pointer.active = false;
      sound.playExplosion(true);
      this.callbacks.onBossUpdate?.(null);
      this.callbacks.onGameOver?.({
        score: this.score,
        wave: this.wave,
        kills: this.kills,
        maxCombo: this.maxCombo,
        bossesKilled: this.bossesKilled,
        gemsCollected: this.gemsCollected,
        empUsed: this.empUsed,
      });
    }
  }

  spawnParticles(x, y, color, count, maxSpeed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 30 + Math.random() * maxSpeed;
      const life = 0.25 + Math.random() * 0.4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 1.8 + Math.random() * 3.2,
        color,
      });
    }
  }

  addFloatingText(x, y, text, color) {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  emitHud() {
    if (!this.player) return;
    this.callbacks.onHudUpdate?.({
      score: this.score,
      wave: this.wave,
      lives: this.player.lives,
      shield: this.player.shield,
      weaponLevel: this.player.weaponLevel,
      overdrive: this.player.overdrive,
      dronesTimer: this.player.dronesTimer,
      cryoTimer: this.cryoTimer,
      gemsCollected: this.gemsCollected,
      combo: this.combo,
      comboPct: Math.max(0, Math.min(1, this.comboTimer / 3.2)),
      empCharge: Math.floor(this.empCharge),
    });
  }

  update(dt) {
    this.time += dt;
    const enemyDt = this.cryoTimer > 0 ? dt * 0.46 : dt;

    for (const s of this.stars) {
      const starMul = this.state === 'playing' ? (this.cryoTimer > 0 ? 0.5 : 1.25) : 0.6;
      s.y += s.speed * dt * starMul;
      if (s.y > this.height + 4) {
        s.y = -4;
        s.x = Math.random() * this.width;
      }
    }

    if (this.state !== 'playing') return;

    const p = this.player;
    p.vx *= 0.82;

    if (this.cryoTimer > 0) this.cryoTimer = Math.max(0, this.cryoTimer - dt);

    const moveSpeed = 355;
    let kx = 0;
    let ky = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      p.x = Math.max(24, Math.min(this.width - 24, p.x + (kx / len) * moveSpeed * dt));
      p.y = Math.max(76, Math.min(this.height - 42, p.y + (ky / len) * moveSpeed * dt));
      p.vx = (kx / len) * 260;
    }

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.overdrive > 0) p.overdrive = Math.max(0, p.overdrive - dt);

    // Дроны-спутники
    if (p.dronesTimer > 0) {
      p.dronesTimer = Math.max(0, p.dronesTimer - dt);
      p.droneFireTimer -= dt;
      if (p.droneFireTimer <= 0) {
        p.droneFireTimer = 0.34;
        this.fireDroneShots();
      }
    }

    // Автострельба
    p.fireTimer -= dt;
    const baseInterval = p.overdrive > 0 ? 0.085 : Math.max(0.115, 0.175 - p.weaponLevel * 0.014);
    const fireInterval = baseInterval / p.fireRateMul;
    if (p.fireTimer <= 0) {
      p.fireTimer = fireInterval;
      this.firePlayerWeapons();
    }

    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Спавн волн
    // Отсчёт идёт только в игровом времени, включая повторные старты.
    if (this.pendingBoss) {
      this.pendingBoss.delay -= dt;
      if (this.pendingBoss.delay <= 0) {
        this.spawnBoss(this.wave, this.pendingBoss.name);
        this.pendingBoss = null;
      }
    }
    if (!this.bossActive) {
      if (this.waveRemaining > 0) {
        this.spawnTimer -= enemyDt;
        if (this.spawnTimer <= 0) {
          this.spawnWaveEnemy();
          this.waveRemaining -= 1;
          this.spawnTimer = Math.max(0.32, 1.02 - this.wave * 0.055) + Math.random() * 0.25;
        }
      } else if (this.enemies.length === 0) {
        this.waveCooldown -= dt;
        if (this.waveCooldown <= 0) {
          this.startWave(this.wave + (this.practice ? 3 : 1));
        }
      }
    }

    // Пули игрока
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.y > this.height + 20 || b.x < -20 || b.x > this.width + 20) {
        this.bullets.splice(i, 1);
      }
    }

    // Враги
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += enemyDt;
      if (e.hitFlash > 0) e.hitFlash -= dt;

      if (e.type === 'scout') {
        e.y += e.vy * enemyDt;
        e.x = e.baseX + Math.sin(e.age * e.freq) * e.amp;
        e.x = Math.max(20, Math.min(this.width - 20, e.x));
      } else if (e.type === 'striker') {
        if (e.y < e.targetY) {
          e.y += e.vy * enemyDt;
        } else {
          e.x += e.vx * enemyDt;
          if (e.x < 26 || e.x > this.width - 26) e.vx *= -1;
          e.y += 16 * enemyDt;
        }
        e.fireTimer -= enemyDt;
        if (e.fireTimer <= 0 && e.y > 40) {
          e.fireTimer = Math.max(1.05, 1.85 - this.wave * 0.06);
          const angle = Math.atan2(p.y - e.y, p.x - e.x);
          const spd = 240 + this.wave * 10;
          this.enemyBullets.push({
            x: e.x,
            y: e.y + 14,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            r: 5,
            color: '#ff5d8f',
          });
        }
      } else if (e.type === 'tank') {
        e.y += e.vy * enemyDt;
        e.fireTimer -= enemyDt;
        if (e.fireTimer <= 0 && e.y > 30) {
          e.fireTimer = 1.9;
          [-0.28, 0, 0.28].forEach((offset) => {
            const spd = 210 + this.wave * 8;
            this.enemyBullets.push({
              x: e.x,
              y: e.y + 18,
              vx: Math.sin(offset) * spd,
              vy: Math.cos(offset) * spd,
              r: 5.5,
              color: '#fbbf24',
            });
          });
        }
      } else if (e.type === 'dasher') {
        if (e.state === 'enter') {
          e.y += e.vy * enemyDt;
          if (e.y >= e.targetY) e.state = 'aim';
        } else if (e.state === 'aim') {
          e.x += (p.x - e.x) * Math.min(1, enemyDt * 4.5);
          e.aimTimer -= enemyDt;
          if (e.aimTimer <= 0) {
            e.state = 'dash';
            e.vy = 520 + this.wave * 15;
          }
        } else {
          e.y += e.vy * enemyDt;
        }
      } else if (e.type === 'sniper') {
        if (e.y < e.targetY) {
          e.y += e.vy * enemyDt;
        } else {
          e.y += 8 * enemyDt;
          e.fireTimer -= enemyDt;
          if (e.burstLeft > 0) {
            e.burstDelay -= enemyDt;
            if (e.burstDelay <= 0) {
              e.burstDelay = 0.13;
              e.burstLeft -= 1;
              const spd = 340 + this.wave * 10;
              this.enemyBullets.push({
                x: e.x,
                y: e.y + 12,
                vx: Math.cos(e.aimAngle) * spd,
                vy: Math.sin(e.aimAngle) * spd,
                r: 4.5,
                color: '#38bdf8',
              });
              if (e.burstLeft === 0) e.aiming = false;
            }
          } else if (e.fireTimer <= 0.75 && !e.aiming) {
            e.aiming = true;
            e.aimAngle = Math.atan2(p.y - e.y, p.x - e.x);
          }
          if (e.fireTimer <= 0) {
            e.fireTimer = 2.4;
            e.burstLeft = 3;
            e.burstDelay = 0;
          }
        }
      } else if (e.isBoss) {
        if (e.entering) {
          e.y = Math.min(e.targetY, e.y + 128 * enemyDt);
          e.entering = e.y < e.targetY;
        } else {
          e.x += e.vx * enemyDt;
          if (e.x < 72 || e.x > this.width - 72) e.vx *= -1;
          e.y = e.targetY + Math.sin(e.age * 2) * 10;

          e.fireTimer -= enemyDt;
          if (e.fireTimer <= 0) {
            e.patternStep = (e.patternStep + 1) % 3;
            const enraged = e.hp < e.maxHp * 0.45;
            e.fireTimer = enraged ? 0.85 : 1.15;

            if (e.patternStep === 0) {
              const count = enraged ? 7 : 5;
              for (let k = 0; k < count; k++) {
                const spread = (k / (count - 1) - 0.5) * 1.15;
                this.enemyBullets.push({
                  x: e.x,
                  y: e.y + 34,
                  vx: Math.sin(spread) * 240,
                  vy: Math.cos(spread) * 240,
                  r: 6,
                  color: '#ff3b9a',
                });
              }
            } else if (e.patternStep === 1) {
              [-42, 42].forEach((ox) => {
                const angle = Math.atan2(p.y - (e.y + 20), p.x - (e.x + ox));
                this.enemyBullets.push({
                  x: e.x + ox,
                  y: e.y + 20,
                  vx: Math.cos(angle) * 280,
                  vy: Math.sin(angle) * 280,
                  r: 5.5,
                  color: '#fbbf24',
                });
              });
            } else {
              const petals = enraged ? 12 : 8;
              const baseAngle = e.age * 1.4;
              for (let k = 0; k < petals; k++) {
                const a = baseAngle + (k / petals) * Math.PI * 2;
                this.enemyBullets.push({
                  x: e.x,
                  y: e.y + 8,
                  vx: Math.cos(a) * 190,
                  vy: Math.sin(a) * 190,
                  r: 5,
                  color: '#c084fc',
                });
              }
            }
          }

          e.minionTimer -= enemyDt;
          if (e.minionTimer <= 0 && this.enemies.length < 4) {
            e.minionTimer = 6.2;
            this.enemies.push({
              type: 'scout',
              x: Math.max(30, Math.min(this.width - 30, e.x + (Math.random() > 0.5 ? 55 : -55))),
              baseX: e.x,
              y: e.y + 30,
              vy: 140,
              amp: 36,
              freq: 3,
              radius: 14,
              hp: 2,
              maxHp: 2,
              color: '#c084fc',
              scoreValue: 60,
              hitFlash: 0,
              age: 0,
            });
          }
        }
      }

      if (!e.isBoss && e.y > this.height + 50) {
        this.enemies.splice(i, 1);
        continue;
      }

      let destroyed = false;
      for (let j = this.bullets.length - 1; j >= 0; j--) {
        const b = this.bullets[j];
        const dist = Math.hypot(b.x - e.x, b.y - e.y);
        if (dist < e.radius + b.r + 2) {
          this.bullets.splice(j, 1);
          this.spawnParticles(b.x, b.y, b.color, b.crit ? 8 : 4, b.crit ? 120 : 80);
          if (this.damageEnemy(e, b.dmg, i, b.crit)) {
            destroyed = true;
            break;
          }
        }
      }
      if (destroyed) continue;

      if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 2) {
        this.damagePlayer();
        if (!e.isBoss) {
          this.damageEnemy(e, 999, i, false);
        }
      }
    }

    // Пули врагов
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * enemyDt;
      b.y += b.vy * enemyDt;
      if (b.y > this.height + 24 || b.y < -24 || b.x < -24 || b.x > this.width + 24) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.radius - 3) {
        this.enemyBullets.splice(i, 1);
        this.damagePlayer();
      }
    }

    // Бонусы
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const item = this.powerups[i];
      const dist = Math.hypot(p.x - item.x, p.y - item.y);
      if (dist < p.magnetRadius * 0.78) {
        item.x += ((p.x - item.x) / Math.max(1, dist)) * 250 * dt;
        item.y += ((p.y - item.y) / Math.max(1, dist)) * 250 * dt;
      } else {
        item.y += item.vy * dt;
      }

      if (dist < item.radius + p.radius + 6) {
        this.powerups.splice(i, 1);
        this.collectPowerup(item);
      } else if (item.y > this.height + 30) {
        this.powerups.splice(i, 1);
      }
    }

    // Кристаллы
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      const dist = Math.hypot(p.x - g.x, p.y - g.y);
      if (dist < p.magnetRadius) {
        g.vx += ((p.x - g.x) / Math.max(1, dist)) * 1350 * dt;
        g.vy += ((p.y - g.y) / Math.max(1, dist)) * 1350 * dt;
      } else {
        g.vy += 170 * dt;
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= 0.96;

      if (dist < p.radius + 14) {
        this.gems.splice(i, 1);
        this.gemsCollected += 1;
        this.score += g.value * this.combo;
        this.empCharge = Math.min(100, this.empCharge + 1.3 * p.empGainMul);
      } else if (g.y > this.height + 24) {
        this.gems.splice(i, 1);
      }
    }

    // Частицы
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Ударные кольца
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 8.5) + 120 * dt;
      sw.alpha -= dt * 2.1;
      if (sw.alpha <= 0 || sw.r >= sw.maxR) {
        this.shockwaves.splice(i, 1);
      }
    }

    // Всплывающие тексты
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 36);
    }

    this.emitHud();
  }

  render() {
    const ctx = this.ctx;
    ctx.save();

    if (this.shake > 0.2 && !this.reducedMotion) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
    }

    const bg = ctx.createLinearGradient(0, 0, 0, this.height);
    bg.addColorStop(0, '#050816');
    bg.addColorStop(0.55, '#09102a');
    bg.addColorStop(1, '#070917');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, this.width + 40, this.height + 40);

    const neb1 = ctx.createRadialGradient(
      this.width * 0.2,
      this.height * 0.28,
      10,
      this.width * 0.2,
      this.height * 0.28,
      210
    );
    neb1.addColorStop(0, 'rgba(56, 242, 255, 0.08)');
    neb1.addColorStop(1, 'rgba(56, 242, 255, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, this.width, this.height);

    const neb2 = ctx.createRadialGradient(
      this.width * 0.82,
      this.height * 0.65,
      10,
      this.width * 0.82,
      this.height * 0.65,
      220
    );
    neb2.addColorStop(0, 'rgba(255, 59, 154, 0.08)');
    neb2.addColorStop(1, 'rgba(255, 59, 154, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, this.width, this.height);

    for (const s of this.stars) {
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ледяная аура при Крио-замедлении
    if (this.cryoTimer > 0) {
      const cryoGrad = ctx.createRadialGradient(
        this.width / 2,
        this.height / 2,
        this.width * 0.28,
        this.width / 2,
        this.height / 2,
        this.height * 0.68
      );
      cryoGrad.addColorStop(0, 'rgba(96, 165, 250, 0)');
      cryoGrad.addColorStop(1, 'rgba(96, 165, 250, 0.22)');
      ctx.fillStyle = cryoGrad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const g of this.gems) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(this.time * 4);
      ctx.fillStyle = '#67e8f9';
      ctx.shadowColor = '#38f2ff';
      ctx.shadowBlur = 8;
      ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
      ctx.restore();
    }

    for (const item of this.powerups) {
      drawPowerup(ctx, item, this.time);
    }

    for (const b of this.bullets) {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = b.crit ? 14 : 10;
      ctx.beginPath();
      ctx.roundRect(b.x - 2.3, b.y - 9, 4.6, 16, 3);
      ctx.fill();
      ctx.restore();
    }

    for (const b of this.enemyBullets) {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const e of this.enemies) {
      drawEnemy(ctx, e, this.time);
    }

    if (this.player && this.state !== 'menu' && this.state !== 'gameover') {
      drawPlayer(ctx, this.player, this.time);
    }

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 14px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  loop(now) {
    if (!this.lastFrame) this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  }
}
