// Фабрики сущностей и векторная неоновая отрисовка на Canvas

export const POWERUP_TYPES = {
  WEAPON: { id: 'weapon', label: 'W', color: '#38f2ff', name: 'ОРУЖИЕ +' },
  SHIELD: { id: 'shield', label: 'S', color: '#34d399', name: 'ЩИТ' },
  OVERDRIVE: { id: 'overdrive', label: '⚡', color: '#fbbf24', name: 'ОВЕРДРАЙВ' },
  DRONES: { id: 'drones', label: '🛸', color: '#a78bfa', name: 'ДРОНЫ' },
  CRYO: { id: 'cryo', label: '❄️', color: '#60a5fa', name: 'КРИО-ПОЛЕ' },
  REPAIR: { id: 'repair', label: '+', color: '#ff5d8f', name: 'РЕМОНТ' },
};

export function createStars(width, height) {
  const stars = [];
  const count = 92;
  for (let i = 0; i < count; i++) {
    const layer = i % 3;
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: layer === 0 ? 0.9 : layer === 1 ? 1.5 : 2.2,
      speed: layer === 0 ? 28 : layer === 1 ? 65 : 130,
      alpha: layer === 0 ? 0.35 : layer === 1 ? 0.6 : 0.9,
      tint: Math.random() > 0.78 ? '#7dd3fc' : '#ffffff',
    });
  }
  return stars;
}

export function drawPlayer(ctx, player, time) {
  if (player.invuln > 0 && Math.floor(time * 20) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  const shipId = player.shipId || 'viper';
  const primary = player.overdrive > 0 ? '#fbbf24' : player.shipColor || '#38f2ff';
  const accent = player.shipAccent || '#a78bfa';

  ctx.save();
  ctx.translate(player.x, player.y);

  const tilt = Math.max(-0.22, Math.min(0.22, player.vx * 0.00055));
  ctx.rotate(tilt);

  // Пламя двигателей
  const flameH = 14 + Math.sin(time * 42) * 4 + (player.overdrive > 0 ? 8 : 0);
  const gradFlame = ctx.createLinearGradient(0, 12, 0, 12 + flameH);
  gradFlame.addColorStop(0, primary);
  gradFlame.addColorStop(1, 'rgba(56, 242, 255, 0)');
  ctx.fillStyle = gradFlame;

  if (shipId === 'titan') {
    // Два мощных сопла
    [-10, 10].forEach((ox) => {
      ctx.beginPath();
      ctx.moveTo(ox - 5, 14);
      ctx.lineTo(ox, 16 + flameH);
      ctx.lineTo(ox + 5, 14);
      ctx.closePath();
      ctx.fill();
    });
  } else {
    ctx.beginPath();
    ctx.moveTo(-8, 13);
    ctx.lineTo(0, 14 + flameH);
    ctx.lineTo(8, 13);
    ctx.closePath();
    ctx.fill();
  }

  ctx.shadowColor = primary;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2;

  if (shipId === 'phantom') {
    // Стремительный узкий разведчик с обратной стреловидностью
    ctx.fillStyle = '#1e103d';
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.lineTo(10, -4);
    ctx.lineTo(24, 6);
    ctx.lineTo(14, 17);
    ctx.lineTo(6, 9);
    ctx.lineTo(0, 15);
    ctx.lineTo(-6, 9);
    ctx.lineTo(-14, 17);
    ctx.lineTo(-24, 6);
    ctx.lineTo(-10, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(4.5, 2);
    ctx.lineTo(0, 6);
    ctx.lineTo(-4.5, 2);
    ctx.closePath();
    ctx.fill();
  } else if (shipId === 'titan') {
    // Массивный тяжёлый штурмовик
    ctx.fillStyle = '#330c22';
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(14, -12);
    ctx.lineTo(26, 2);
    ctx.lineTo(22, 16);
    ctx.lineTo(10, 15);
    ctx.lineTo(6, 11);
    ctx.lineTo(-6, 11);
    ctx.lineTo(-10, 15);
    ctx.lineTo(-22, 16);
    ctx.lineTo(-26, 2);
    ctx.lineTo(-14, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe4ef';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(8, 2);
    ctx.lineTo(0, 7);
    ctx.lineTo(-8, 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // Стриж (классический неоновый перехватчик)
    ctx.fillStyle = '#0e254d';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(22, 12);
    ctx.lineTo(12, 16);
    ctx.lineTo(6, 10);
    ctx.lineTo(-6, 10);
    ctx.lineTo(-12, 16);
    ctx.lineTo(-22, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0faff';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(6, 4);
    ctx.lineTo(0, 8);
    ctx.lineTo(-6, 4);
    ctx.closePath();
    ctx.fill();
  }

  // Боковые турели при прокачке оружия
  if (player.weaponLevel >= 2) {
    ctx.fillStyle = accent;
    ctx.fillRect(-16, 1, 3, 9);
    ctx.fillRect(13, 1, 3, 9);
  }

  ctx.restore();
  ctx.globalAlpha = 1;

  // Орбитальные боевые дроны-спутники
  if (player.dronesTimer > 0) {
    for (let i = 0; i < 2; i++) {
      const angle = time * 3.8 + i * Math.PI;
      const dx = player.x + Math.cos(angle) * 44;
      const dy = player.y + Math.sin(angle) * 28;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.shadowColor = '#a78bfa';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 3);
      ctx.lineTo(0, 6);
      ctx.lineTo(-7, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Энергощит
  if (player.shield) {
    ctx.save();
    ctx.translate(player.x, player.y);
    const pulse = 1 + Math.sin(time * 7) * 0.04;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(52, 211, 153, 0.09)';
    ctx.fill();
    ctx.restore();
  }
}

export function drawEnemy(ctx, enemy, time) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);

  const flash = enemy.hitFlash > 0;
  const stroke = flash ? '#ffffff' : enemy.color;

  ctx.shadowColor = stroke;
  ctx.shadowBlur = enemy.isBoss ? 22 : 12;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = enemy.isBoss ? 2.8 : 2;

  if (enemy.type === 'scout') {
    ctx.fillStyle = flash ? '#ffffff' : '#2c0b2e';
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(15, -10);
    ctx.lineTo(0, -4);
    ctx.lineTo(-15, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (enemy.type === 'striker') {
    ctx.fillStyle = flash ? '#ffffff' : '#2a1238';
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.lineTo(18, 0);
    ctx.lineTo(12, -16);
    ctx.lineTo(-12, -16);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff9ec9';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.type === 'tank') {
    ctx.fillStyle = flash ? '#ffffff' : '#291a0d';
    ctx.beginPath();
    ctx.moveTo(-22, -16);
    ctx.lineTo(22, -16);
    ctx.lineTo(26, 6);
    ctx.lineTo(12, 20);
    ctx.lineTo(-12, 20);
    ctx.lineTo(-26, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-10, -4, 20, 8);
  } else if (enemy.type === 'dasher') {
    if (enemy.state === 'aim') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 77, 109, 0.45)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, 480);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = flash ? '#ffffff' : '#3a0a18';
    ctx.beginPath();
    ctx.moveTo(0, 20);
    ctx.lineTo(13, -14);
    ctx.lineTo(0, -8);
    ctx.lineTo(-13, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (enemy.type === 'sniper') {
    // Лазерный луч наведения к цели
    if (enemy.aiming && enemy.aimAngle !== undefined) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 242, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(enemy.aimAngle) * 560, Math.sin(enemy.aimAngle) * 560);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = flash ? '#ffffff' : '#0b2538';
    ctx.beginPath();
    ctx.moveTo(0, 21);
    ctx.lineTo(12, 4);
    ctx.lineTo(18, -14);
    ctx.lineTo(0, -8);
    ctx.lineTo(-18, -14);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38f2ff';
    ctx.beginPath();
    ctx.arc(0, 2, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.isBoss) {
    const pulse = Math.sin(time * 6) * 2.5;
    ctx.fillStyle = flash ? '#ffffff' : '#220926';
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.lineTo(36, 28);
    ctx.lineTo(64, 4);
    ctx.lineTo(54, -30);
    ctx.lineTo(24, -38);
    ctx.lineTo(-24, -38);
    ctx.lineTo(-54, -30);
    ctx.lineTo(-64, 4);
    ctx.lineTo(-36, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : '#ff3b9a';
    ctx.beginPath();
    ctx.arc(0, 2, 13 + pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-46, 8, 8, 16);
    ctx.fillRect(38, 8, 8, 16);
  }

  if (!enemy.isBoss && enemy.hp < enemy.maxHp) {
    const bw = enemy.radius * 1.9;
    const pct = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(-bw / 2, -enemy.radius - 10, bw, 4);
    ctx.fillStyle = enemy.color;
    ctx.fillRect(-bw / 2, -enemy.radius - 10, bw * pct, 4);
  }

  ctx.restore();
}

export function drawPowerup(ctx, item, time) {
  ctx.save();
  ctx.translate(item.x, item.y);
  const pulse = 1 + Math.sin(time * 9 + item.seed) * 0.09;
  ctx.scale(pulse, pulse);

  ctx.shadowColor = item.color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(8, 13, 30, 0.9)';
  ctx.strokeStyle = item.color;
  ctx.lineWidth = 2.2;

  ctx.beginPath();
  ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = item.color;
  ctx.font = '800 13px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.label, 0, 1);
  ctx.restore();
}
