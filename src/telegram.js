const BEST_SCORE_KEY = 'neon_starfighter_best_score_v1';

class TelegramBridge {
  constructor() {
    this.tg = window.Telegram?.WebApp || null;
    this.isTelegram = Boolean(this.tg && this.tg.initData !== undefined);
    this.hapticEnabled = true;
    this._backHandler = null;
  }

  init() {
    if (!this.tg) return;
    try {
      this.tg.ready();
      this.tg.expand();
      this.tg.disableVerticalSwipes?.();
      this.tg.setHeaderColor?.('#060814');
      this.tg.setBackgroundColor?.('#060814');
    } catch {
      // Игнорируем неподдерживаемые методы старых клиентов
    }
  }

  getPilotName() {
    const user = this.tg?.initDataUnsafe?.user;
    if (user?.first_name) {
      return user.first_name;
    }
    return null;
  }

  getUserId() {
    return this.tg?.initDataUnsafe?.user?.id || null;
  }

  getInitData() {
    return this.tg?.initData || '';
  }

  hasCloudStorage() {
    return Boolean(
      this.tg?.CloudStorage &&
      this.tg?.initData &&
      this.tg?.isVersionAtLeast?.('6.9')
    );
  }

  loadKey(key) {
    return new Promise((resolve) => {
      if (!this.hasCloudStorage()) {
        resolve(null);
        return;
      }
      try {
        this.tg.CloudStorage.getItem(key, (err, value) => {
          resolve(err ? null : value || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  saveKey(key, value) {
    if (!this.hasCloudStorage()) return;
    try {
      this.tg.CloudStorage.setItem(key, String(value));
    } catch {
      // noop
    }
  }

  setHapticEnabled(enabled) {
    this.hapticEnabled = enabled;
  }

  impact(style = 'light') {
    if (!this.hapticEnabled) return;
    try {
      this.tg?.HapticFeedback?.impactOccurred?.(style);
    } catch {
      // noop
    }
  }

  notify(type = 'success') {
    if (!this.hapticEnabled) return;
    try {
      this.tg?.HapticFeedback?.notificationOccurred?.(type);
    } catch {
      // noop
    }
  }

  setBackButton(visible, onClick) {
    if (!this.tg?.BackButton) return;
    try {
      if (this._backHandler) {
        this.tg.BackButton.offClick(this._backHandler);
        this._backHandler = null;
      }
      if (visible && onClick) {
        this._backHandler = onClick;
        this.tg.BackButton.onClick(onClick);
        this.tg.BackButton.show();
      } else {
        this.tg.BackButton.hide();
      }
    } catch {
      // noop
    }
  }

  loadBestScore() {
    const localBest = Number(localStorage.getItem(BEST_SCORE_KEY) || 0) || 0;
    return new Promise((resolve) => {
      if (!this.hasCloudStorage()) {
        resolve(localBest);
        return;
      }
      const cloud = this.tg.CloudStorage;
      try {
        cloud.getItem(BEST_SCORE_KEY, (err, value) => {
          if (err) {
            resolve(localBest);
            return;
          }
          const cloudBest = Number(value || 0) || 0;
          const best = Math.max(localBest, cloudBest);
          localStorage.setItem(BEST_SCORE_KEY, String(best));
          resolve(best);
        });
      } catch {
        resolve(localBest);
      }
    });
  }

  saveBestScore(score) {
    const clean = Math.max(0, Math.floor(score));
    localStorage.setItem(BEST_SCORE_KEY, String(clean));
    if (this.hasCloudStorage()) {
      try {
        this.tg.CloudStorage.setItem(BEST_SCORE_KEY, String(clean));
      } catch {
        // noop
      }
    }
  }

  async shareScore(score, wave) {
    const text = `🚀 Я набрал ${score.toLocaleString('ru-RU')} очков и дошёл до ${wave}-й волны в NEON STARFIGHTER! Попробуешь побить мой рекорд?`;
    const shareUrl = `https://t.me/share/url?text=${encodeURIComponent(text)}`;

    if (this.tg?.openTelegramLink) {
      try {
        this.tg.openTelegramLink(shareUrl);
        return 'telegram';
      } catch {
        // fallback ниже
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({ title: 'NEON STARFIGHTER', text });
        return 'native';
      } catch {
        // пользователь отменил или ошибка
      }
    }

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return 'copied';
      } catch {
        // noop
      }
    }

    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    return 'link';
  }
}

export const telegram = new TelegramBridge();
