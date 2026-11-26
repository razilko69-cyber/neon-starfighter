/**
 * Готовый Cloudflare Worker для глобальной онлайн-таблицы лидеров NEON STARFIGHTER.
 *
 * Что нужно в Cloudflare:
 * 1. Создайте KV Namespace и привяжите его под именем LEADERBOARD_KV.
 * 2. (Опционально, рекомендуется) Добавьте секрет TELEGRAM_BOT_TOKEN для криптографической проверки initData.
 * 3. Задеплойте Worker и вставьте его URL в src/leaderboard.js -> LEADERBOARD_API_URL.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const TOP_KEY = 'global_top_v1';

async function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const enc = new TextEncoder();
  const secretKey = await crypto.subtle.importKey(
    'raw',
    enc.encode('WebAppData'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const secret = await crypto.subtle.sign('HMAC', secretKey, enc.encode(botToken));
  const checkKey = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', checkKey, enc.encode(dataCheckString));
  const hex = [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');

  if (hex !== hash) return null;
  try {
    return JSON.parse(params.get('user') || 'null');
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/leaderboard') {
      const raw = await env.LEADERBOARD_KV.get(TOP_KEY);
      const entries = raw ? JSON.parse(raw) : [];
      return new Response(JSON.stringify({ entries }), {
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      });
    }

    if (request.method === 'POST' && url.pathname === '/score') {
      const body = await request.json().catch(() => ({}));
      const score = Math.max(0, Math.min(5_000_000, Math.floor(Number(body.score || 0))));
      const wave = Math.max(1, Math.min(999, Math.floor(Number(body.wave || 1))));
      const ship = ['viper', 'phantom', 'titan'].includes(body.ship) ? body.ship : 'viper';

      let userId = String(body.userId || '').slice(0, 32);
      let name = String(body.name || 'Пилот').slice(0, 24);

      if (env.TELEGRAM_BOT_TOKEN) {
        const verifiedUser = await verifyTelegramInitData(body.initData, env.TELEGRAM_BOT_TOKEN);
        if (!verifiedUser) {
          return new Response(JSON.stringify({ error: 'Invalid Telegram initData' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
          });
        }
        userId = String(verifiedUser.id);
        name = String(verifiedUser.first_name || 'Пилот').slice(0, 24);
      }

      if (!userId || score <= 0) {
        return new Response(JSON.stringify({ ok: false }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
        });
      }

      const raw = await env.LEADERBOARD_KV.get(TOP_KEY);
      const entries = raw ? JSON.parse(raw) : [];
      const existing = entries.find((e) => String(e.id) === userId);

      if (existing) {
        if (score > existing.score) {
          existing.score = score;
          existing.wave = wave;
          existing.ship = ship;
          existing.name = name;
        }
      } else {
        entries.push({ id: userId, name, score, wave, ship });
      }

      entries.sort((a, b) => b.score - a.score);
      const trimmed = entries.slice(0, 50);
      await env.LEADERBOARD_KV.put(TOP_KEY, JSON.stringify(trimmed));

      const rank = trimmed.findIndex((e) => String(e.id) === userId) + 1;
      return new Response(JSON.stringify({ ok: true, rank }), {
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      });
    }

    return new Response('Not Found', { status: 404, headers: CORS_HEADERS });
  },
};
