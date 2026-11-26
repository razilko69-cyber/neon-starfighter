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
    this.wave = 1;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.empCharge = 0; // 0..100
    this.shake = 0;

    this.waveRemaining = 0;
    this.spawnTimer = 0;
    this.waveCooldown = 0;
    this.bossActive = false;

    this.keys = new Set();
    this.pointer = {
      active: false,
      id: null,
      lastX: 0,
      lastY: 0,
    };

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

      // Относительное управление 1.18x: палец не загораживает корабль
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
      this.keys.add(code);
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

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  start() {
    sound.unlock();
    this.state = 'playing';
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.empCharge = 35;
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
      lives: 3,
      maxLives: 4,
      weaponLevel: 1,
      shield: false,
      overdrive: 0,
      invuln: 1.4,
      fireTimer: 0,
    };

    this.startWave(1);
    this.emitHud();
    telegram.impact('medium');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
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
    this.callbacks.onBossUpdate?.(null);
  }

  startWave(waveNum) {
    this.wave = waveNum;
    const isBossWave = waveNum % 3 === 0;
    this.bossActive = isBossWave;
    this.waveCooldown = 1.4;

    if (isBossWave) {
      this.waveRemaining = 0;
      const bossName = BOSS_NAMES[((waveNum / 3 - 1) | 0) % BOSS_NAMES.length];
      this.callbacks.onBanner?.(`ВНИМАНИЕ • ВОЛНА ${waveNum}`, bossName, true);
      sound.playBossWarning();
      telegram.notify('warning');
      setTimeout(() => {
        if (this.state === 'playing' && this.wave === waveNum) {
          this.spawnBoss(waveNum, bossName);
        }
      }, 1100);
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
    const maxHp = 65 + tier * 55;
    const boss = {
      type: 'boss',
      isBoss: true,
      name,
      x: this.width / 2,
      y: -70,
      targetY: 118,
      vx: 72 + tier * 14,
      radius: 46,
      hp: maxHp,
      maxHp,
      color: '#ff3b9a',
      scoreValue: 1200 * tier,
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
    if (w >= 2 && roll > 0.62 && roll <= 0.84) type = 'striker';
    else if (w >= 3 && roll > 0.84 && roll <= 0.94) type = 'dasher';
    else if (w >= 2 && roll > 0.94) type = 'tank';
    else if (w >= 4 && roll > 0.48 && roll <= 0.62) type = 'tank';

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
        state: 'enter', // enter -> aim -> dash
        aimTimer: 0.95,
        radius: 15,
        hp: Math.round(3 * hpScale),
        maxHp: Math.round(3 * hpScale),
        color: '#ff4d6d',
        scoreValue: 180,
        hitFlash: 0,
        age: 0,
      });
    }
  }

  triggerEmp() {
    if (this.state !== 'playing' || this.empCharge < 100) return;
    this.empCharge = 0;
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

    // Сжигаем все вражеские пули и превращаем их в искры
    for (const b of this.enemyBullets) {
      this.spawnParticles(b.x, b.y, '#38f2ff', 4, 90);
    }
    this.enemyBullets = [];

    // Мощный урон всем врагам
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.damageEnemy(e, e.isBoss ? 22 : 999, i);
    }

    this.addFloatingText(this.player.x, this.player.y - 40, 'EMP ИМПУЛЬС!', '#38f2ff');
    this.emitHud();
  }

  firePlayerWeapons() {
    const p = this.player;
    const speed = -640;
    const color = p.overdrive > 0 ? '#fbbf24' : '#38f2ff';
    const dmg = p.overdrive > 0 ? 1.35 : 1;

    if (p.weaponLevel === 1) {
      this.bullets.push({ x: p.x, y: p.y - 24, vx: 0, vy: speed, dmg, color, r: 4 });
    } else if (p.weaponLevel === 2) {
      this.bullets.push({ x: p.x - 10, y: p.y - 18, vx: 0, vy: speed, dmg, color, r: 4 });
      this.bullets.push({ x: p.x + 10, y: p.y - 18, vx: 0, vy: speed, dmg, color, r: 4 });
    } else if (p.weaponLevel === 3) {
      this.bullets.push({ x: p.x, y: p.y - 24, vx: 0, vy: speed, dmg: dmg * 1.1, color, r: 4.5 });
      this.bullets.push({ x: p.x - 14, y: p.y - 12, vx: -62, vy: speed * 0.96, dmg, color, r: 3.8 });
      this.bullets.push({ x: p.x + 14, y: p.y - 12, vx: 62, vy: speed * 0.96, dmg, color, r: 3.8 });
    } else {
      this.bullets.push({ x: p.x - 7, y: p.y - 22, vx: 0, vy: speed, dmg: dmg * 1.15, color, r: 4.4 });
      this.bullets.push({ x: p.x + 7, y: p.y - 22, vx: 0, vy: speed, dmg: dmg * 1.15, color, r: 4.4 });
      this.bullets.push({ x: p.x - 16, y: p.y - 10, vx: -95, vy: speed * 0.94, dmg, color: '#ff3b9a', r: 3.8 });
      this.bullets.push({ x: p.x + 16, y: p.y - 10, vx: 95, vy: speed * 0.94, dmg, color: '#ff3b9a', r: 3.8 });
    }

    sound.playShot(p.weaponLevel);
  }

  damageEnemy(enemy, amount, index) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.08;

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
    this.comboTimer = 3.2;
    this.combo = Math.min(8, this.combo + (enemy.isBoss ? 2 : 1));
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    const points = Math.round(enemy.scoreValue * this.combo);
    this.score += points;
    this.empCharge = Math.min(100, this.empCharge + (enemy.isBoss ? 40 : enemy.type === 'tank' ? 14 : 6.5));

    sound.playExplosion(enemy.isBoss || enemy.type === 'tank');
    this.shake = Math.max(this.shake, enemy.isBoss ? 18 : enemy.type === 'tank' ? 8 : 3.5);
    telegram.impact(enemy.isBoss ? 'heavy' : enemy.type === 'tank' ? 'medium' : 'light');

    this.spawnParticles(enemy.x, enemy.y, enemy.color, enemy.isBoss ? 48 : 16, enemy.isBoss ? 260 : 150);
    this.shockwaves.push({
      x: enemy.x,
      y: enemy.y,
      r: 8,
      maxR: enemy.isBoss ? 145 : enemy.radius * 2.4,
      color: enemy.color,
      alpha: 0.85,
      lineWidth: enemy.isBoss ? 5 : 2.5,
    });

    this.addFloatingText(enemy.x, enemy.y, `+${points}`, enemy.isBoss ? '#fbbf24' : '#ffffff');

    // Кристаллы опыта/очков
    const gemCount = enemy.isBoss ? 10 : enemy.type === 'tank' ? 4 : 1;
    for (let i = 0; i < gemCount; i++) {
      this.gems.push({
        x: enemy.x + (Math.random() - 0.5) * 24,
        y: enemy.y + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 90,
        vy: -40 + Math.random() * 60,
        value: 25,
      });
    }

    // Дроп бонусов
    const dropChance = enemy.isBoss ? 1 : enemy.type === 'tank' ? 0.55 : 0.13;
    if (Math.random() < dropChance) {
      this.spawnPowerup(enemy.x, enemy.y);
      if (enemy.isBoss) {
        this.spawnPowerup(enemy.x - 28, enemy.y + 10);
      }
    }

    if (enemy.isBoss) {
      this.bossActive = false;
      this.callbacks.onBossUpdate?.(null);
      this.waveCooldown = 1.8;
    }

    this.emitHud();
  }

  spawnPowerup(x, y) {
    const pool = [
      POWERUP_TYPES.WEAPON,
      POWERUP_TYPES.WEAPON,
      POWERUP_TYPES.OVERDRIVE,
      POWERUP_TYPES.SHIELD,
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
    sound.playPowerup();
    telegram.notify('success');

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
    } else if (item.id === 'repair') {
      if (p.lives < p.maxLives) {
        p.lives += 1;
        this.addFloatingText(p.x, p.y - 30, '+1 ЖИЗНЬ', item.color);
      } else {
        this.score += 400;
        this.addFloatingText(p.x, p.y - 30, 'РЕМОНТ +400', item.color);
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
      combo: this.combo,
      comboPct: Math.max(0, Math.min(1, this.comboTimer / 3.2)),
      empCharge: Math.floor(this.empCharge),
    });
  }

  update(dt) {
    this.time += dt;

    // Звёздный фон крутится всегда (в меню тоже красиво)
    for (const s of this.stars) {
      s.y += s.speed * dt * (this.state === 'playing' ? 1.25 : 0.6);
      if (s.y > this.height + 4) {
        s.y = -4;
        s.x = Math.random() * this.width;
      }
    }

    if (this.state !== 'playing') return;

    const p = this.player;
    p.vx *= 0.82;

    // Управление с клавиатуры (для теста на ПК)
    const moveSpeed = 350;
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

    // Автострельба
    p.fireTimer -= dt;
    const fireInterval = p.overdrive > 0 ? 0.085 : Math.max(0.115, 0.175 - p.weaponLevel * 0.014);
    if (p.fireTimer <= 0) {
      p.fireTimer = fireInterval;
      this.firePlayerWeapons();
    }

    // Таймер комбо
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Спавн волн
    if (!this.bossActive) {
      if (this.waveRemaining > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnWaveEnemy();
          this.waveRemaining -= 1;
          this.spawnTimer = Math.max(0.32, 1.02 - this.wave * 0.055) + Math.random() * 0.25;
        }
      } else if (this.enemies.length === 0) {
        this.waveCooldown -= dt;
        if (this.waveCooldown <= 0) {
          this.startWave(this.wave + 1);
        }
      }
    }

    // Пули игрока
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > this.width + 20) {
        this.bullets.splice(i, 1);
      }
    }

    // Враги
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;
      if (e.hitFlash > 0) e.hitFlash -= dt;

      if (e.type === 'scout') {
        e.y += e.vy * dt;
        e.x = e.baseX + Math.sin(e.age * e.freq) * e.amp;
        e.x = Math.max(20, Math.min(this.width - 20, e.x));
      } else if (e.type === 'striker') {
        if (e.y < e.targetY) {
          e.y += e.vy * dt;
        } else {
          e.x += e.vx * dt;
          if (e.x < 26 || e.x > this.width - 26) e.vx *= -1;
          e.y += 16 * dt;
        }
        e.fireTimer -= dt;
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
        e.y += e.vy * dt;
        e.fireTimer -= dt;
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
          e.y += e.vy * dt;
          if (e.y >= e.targetY) {
            e.state = 'aim';
          }
        } else if (e.state === 'aim') {
          // Мягко наводится на X игрока
          e.x += (p.x - e.x) * Math.min(1, dt * 4.5);
          e.aimTimer -= dt;
          if (e.aimTimer <= 0) {
            e.state = 'dash';
            e.vy = 520 + this.wave * 15;
          }
        } else {
          e.y += e.vy * dt;
        }
      } else if (e.isBoss) {
        if (e.y < e.targetY) {
          e.y += 95 * dt;
        } else {
          e.x += e.vx * dt;
          if (e.x < 72 || e.x > this.width - 72) e.vx *= -1;
          e.y = e.targetY + Math.sin(e.age * 2) * 10;

          // Паттерны атак босса
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.patternStep = (e.patternStep + 1) % 3;
            const enraged = e.hp < e.maxHp * 0.45;
            e.fireTimer = enraged ? 0.85 : 1.15;

            if (e.patternStep === 0) {
              // Веерный залп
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
              // Парные прицельные залпы из боковых пушек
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
              // Круговой залп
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

          // Вызов пары миньонов
          e.minionTimer -= dt;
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

      // Удаление улетевших врагов
      if (!e.isBoss && e.y > this.height + 50) {
        this.enemies.splice(i, 1);
        continue;
      }

      // Столкновение пуль игрока с врагом
      let destroyed = false;
      for (let j = this.bullets.length - 1; j >= 0; j--) {
        const b = this.bullets[j];
        const dist = Math.hypot(b.x - e.x, b.y - e.y);
        if (dist < e.radius + b.r + 2) {
          this.bullets.splice(j, 1);
          this.spawnParticles(b.x, b.y, b.color, 4, 80);
          if (this.damageEnemy(e, b.dmg, i)) {
            destroyed = true;
            break;
          }
        }
      }
      if (destroyed) continue;

      // Столкновение врага с игроком
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 2) {
        this.damagePlayer();
        if (!e.isBoss) {
          this.damageEnemy(e, 999, i);
        }
      }
    }

    // Пули врагов
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > this.height + 24 || b.y < -24 || b.x < -24 || b.x > this.width + 24) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.radius - 3) {
        this.enemyBullets.splice(i, 1);
        this.damagePlayer();
      }
    }

    // Бонусы (с мягким магнитом)
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const item = this.powerups[i];
      const dist = Math.hypot(p.x - item.x, p.y - item.y);
      if (dist < 110) {
        item.x += ((p.x - item.x) / dist) * 240 * dt;
        item.y += ((p.y - item.y) / dist) * 240 * dt;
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

    // Кристаллы очков
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      const dist = Math.hypot(p.x - g.x, p.y - g.y);
      if (dist < 150) {
        g.vx += ((p.x - g.x) / Math.max(1, dist)) * 1200 * dt;
        g.vy += ((p.y - g.y) / Math.max(1, dist)) * 1200 * dt;
      } else {
        g.vy += 170 * dt;
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= 0.96;

      if (dist < p.radius + 12) {
        this.gems.splice(i, 1);
        this.score += g.value * this.combo;
        this.empCharge = Math.min(100, this.empCharge + 1.2);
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

    // Тряска камеры
    if (this.shake > 0.2) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
    }

    // Космический градиент
    const bg = ctx.createLinearGradient(0, 0, 0, this.height);
    bg.addColorStop(0, '#050816');
    bg.addColorStop(0.55, '#09102a');
    bg.addColorStop(1, '#070917');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, this.width + 40, this.height + 40);

    // Мягкие туманности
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

    // Звёзды
    for (const s of this.stars) {
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ударные кольца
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

    // Кристаллы
    for (const g of this.gems) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(this.time * 4);
      ctx.fillStyle = '#67e8f9';
      ctx.shadowColor = '#38f2ff';
      ctx.shadowBlur = 8;
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }

    // Бонусы
    for (const item of this.powerups) {
      drawPowerup(ctx, item, this.time);
    }

    // Пули игрока
    for (const b of this.bullets) {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(b.x - 2.3, b.y - 9, 4.6, 16, 3);
      ctx.fill();
      ctx.restore();
    }

    // Пули врагов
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

    // Враги
    for (const e of this.enemies) {
      drawEnemy(ctx, e, this.time);
    }

    // Игрок
    if (this.player && this.state !== 'menu' && this.state !== 'gameover') {
      drawPlayer(ctx, this.player, this.time);
    }

    // Частицы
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

    // Всплывающие тексты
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
