import { telegram } from './telegram.js';

export const LEADERBOARD_API_URL = 'https://neon-starfighter-leaderboard.razilko-games.workers.dev';

const CLIENT_ID_KEY = 'neon_starfighter_client_id_v1';

const FALLBACK_LEAGUE = [
  { id: 'npc_1', name: 'Алекс Нова', score: 34200, wave: 12, ship: 'titan' },
  { id: 'npc_2', name: 'Кайра Стар', score: 26850, wave: 10, ship: 'phantom' },
  { id: 'npc_3', name: 'Вектор-7', score: 19400, wave: 8, ship: 'phantom' },
  { id: 'npc_4', name: 'Мира Космос', score: 14100, wave: 6, ship: 'viper' },
  { id: 'npc_5', name: 'Орбита X', score: 9600, wave: 5, ship: 'viper' },
  { id: 'npc_6', name: 'Рейнджер', score: 5400, wave: 3, ship: 'viper' },
  { id: 'npc_7', name: 'Кадет Зеро', score: 2300, wave: 2, ship: 'viper' },
];

function getOrCreateClientId() {
  const tgId = telegram.getUserId();
  if (tgId) return `tg_${tgId}`;
  let cid = localStorage.getItem(CLIENT_ID_KEY);
  if (!cid) {
    cid = `web_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(CLIENT_ID_KEY, cid);
  }
  return cid;
}

export class LeaderboardService {
  isOnlineEnabled() {
    return Boolean(LEADERBOARD_API_URL);
  }

  async submitScore({ score, wave, ship }) {
    if (!this.isOnlineEnabled() || score <= 0) {
      return { mode: 'league' };
    }
    const userId = getOrCreateClientId();
    try {
      const resp = await fetch(`${LEADERBOARD_API_URL}/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          initData: telegram.getInitData(),
          name: telegram.getPilotName() || 'Пилот',
          userId,
          score: Math.floor(score),
          wave,
          ship,
        }),
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      return { mode: 'online', rank: data.rank };
    } catch {
      return { mode: 'league' };
    }
  }

  async fetchGlobal({ bestScore, bestWave, selectedShip }) {
    const myId = getOrCreateClientId();
    const myName = telegram.getPilotName() || 'Пилот';

    if (this.isOnlineEnabled()) {
      try {
        // Если у игрока уже есть рекорд, аккуратно синхронизируем его в общий рейтинг
        if (bestScore > 0) {
          await this.submitScore({
            score: bestScore,
            wave: bestWave || 1,
            ship: selectedShip || 'viper',
          });
        }
        const resp = await fetch(`${LEADERBOARD_API_URL}/leaderboard`);
        if (resp.ok) {
          const payload = await resp.json();
          const entries = (payload.entries || []).map((item, idx) => ({
            ...item,
            rank: idx + 1,
            isMe: String(item.id) === String(myId),
          }));
          return { mode: 'online', entries };
        }
      } catch {
        // Fallback при отсутствии сети
      }
    }

    const list = FALLBACK_LEAGUE.map((x) => ({ ...x, isMe: false }));
    list.push({
      id: myId,
      name: myName,
      score: Math.floor(bestScore || 0),
      wave: bestWave || 1,
      ship: selectedShip || 'viper',
      isMe: true,
    });
    list.sort((a, b) => b.score - a.score);
    return {
      mode: 'league',
      entries: list.map((item, idx) => ({ ...item, rank: idx + 1 })),
    };
  }
}

export const leaderboard = new LeaderboardService();
