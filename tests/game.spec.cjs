const { test, expect } = require('@playwright/test');

const profile = page => page.evaluate(() => JSON.parse(localStorage.neon_starfighter_profile_v2));

test.beforeEach(async ({ page }) => {
  // Keep the game instance accessible only inside the isolated test browser.
  await page.route('**/src/main.js', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + '\nwindow.testGame = game;' });
  });
  await page.route('https://**', route => route.abort());
  await page.goto('/');
  await page.waitForFunction(() => window.testGame && localStorage.neon_starfighter_profile_v2);
});

test('practice pauses during countdown, advances to boss two and never banks rewards', async ({page}) => {
  const before = await profile(page);
  await page.click('#practiceBtn');
  await page.keyboard.press('p');
  await expect(page.locator('#pauseScreen')).toBeVisible();
  await page.evaluate(() => window.testGame.update(2));
  await expect(page.locator('#bossBar')).toBeHidden();
  await page.click('#resumeBtn');
  await expect(page.locator('#bossBar')).toBeVisible();
  await page.evaluate(() => {
    const g = window.testGame;
    g.damageEnemy(g.enemies[0], 999, 0);
  });
  await expect(page.locator('#waveBadge')).toHaveText('БОСС 2');
  await expect(page.locator('#bossBar')).toBeVisible();
  await finish(page);
  await expect(page.locator('.best-line')).toContainText('боссов: 1');
  expect(await profile(page)).toEqual(before);
  await page.click('#retryBtn');
  await expect(page.locator('#waveBadge')).toHaveText('БОСС 1');
  await page.click('#pauseBtn');
  await page.click('#homeFromPauseBtn');
  await page.click('#startBtn');
  await expect(page.locator('#waveBadge')).toHaveText('ВОЛНА 1');
  await expect(page.locator('#bossBar')).toBeHidden();
});

async function finish(page) {
  await page.evaluate(() => {
    const g = window.testGame;
    Object.assign(g.player, { shield: false, invuln: 0, lives: 1 });
    g.damagePlayer();
  });
  await expect(page.locator('#gameOverScreen')).toBeVisible();
}

test('standard flight records progress locally and respects focus loss', async ({page}) => {
  const before = await profile(page);
  const requests = [];
  page.on('request', r => { if (r.url().startsWith('https:')) requests.push(r.url()); });
  await page.click('#startBtn');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => testGame.player.x < 185);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#pauseScreen')).toBeVisible();
  await page.click('#resumeBtn');
  await page.evaluate(() => { testGame.score = 123; });
  await finish(page);
  expect((await profile(page)).crystals).toBeGreaterThan(before.crystals);
  await page.reload();
  await expect(page.locator('#startBestScore')).toHaveText('123');
  await page.click('#openLeaderboardBtn');
  await expect(page.locator('#leaderboardHint')).toContainText('Офлайн');
  expect(requests).toEqual([]);
});

test('sound and vibration preferences survive reload on a small phone', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.tap('#soundToggleStart');
  await page.tap('#hapticToggleStart');
  await page.reload();
  for (const id of ['#soundToggleStart', '#hapticToggleStart']) {
    await expect(page.locator(id)).toContainText('Выкл');
  }
  await page.tap('#openHangarBtn');
  await page.tap('#tabUpgrades');
  await expect(page.locator('[data-upgrade]')).toHaveCount(4);
  await page.tap('#closeHangarBtn');
  await page.tap('#openMissionsBtn');
  await expect(page.locator('#missionsScreen')).toBeVisible();
});

test('delayed global results cannot overwrite personal history', async ({ page }) => {
  await page.evaluate(async () => {
    const {leaderboard} = await import('/src/leaderboard.js');
    leaderboard.fetchGlobal = () => new Promise(resolve => { window.complete = resolve; });
  });
  await page.click('#openLeaderboardBtn');
  await page.click('#tabMyRuns');
  await page.evaluate(() => window.complete({mode:'online',entries:[]}));
  await expect(page.locator('#leaderboardList')).toContainText('Сыграй первый вылет');
});

test('desktop drag, EMP and pause restart work without a stale boss', async ({page}) => {
  await page.setViewportSize({width:1280, height:800});
  await page.click('#practiceBtn');
  await expect(page.locator('#bossBar')).toBeVisible();
  await page.click('#pauseBtn');
  await page.click('#restartFromPauseBtn');
  await expect(page.locator('#bossBar')).toBeHidden();
  const x = await page.evaluate(() => testGame.player.x);
  await page.mouse.move(640, 510);
  await page.mouse.down();
  await page.mouse.move(710, 510);
  await page.mouse.up();
  expect(await page.evaluate(() => testGame.player.x)).toBeGreaterThan(x);
  await page.evaluate(() => { testGame.empCharge = 100; });
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => testGame.empUsed)).toBe(1);
  await expect(page.locator('#bossBar')).toBeVisible();
  expect(await page.evaluate(() => testGame.enemies.filter(e => e.isBoss).length)).toBe(1);
});

test('Telegram bridge supports back navigation and cloud saves with a mock SDK', async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      window.writes = [];
      window.Telegram = { WebApp: {
        initData: 'test', initDataUnsafe: { user: { first_name: 'Тест' } },
        ready() {}, expand() {}, isVersionAtLeast: () => true,
        CloudStorage: { getItem: (_, cb) => cb(null, null), setItem: k => writes.push(k) },
        BackButton: {
          show() {}, hide() {}, offClick() {}, onClick(fn) { window.tapBack = fn; }
        }
      }};
    `
  }));
  await page.goto('/?test=telegram#tgWebAppVersion=8.0');
  await expect(page.locator('#pilotGreeting')).toContainText('Тест');
  await page.click('#startBtn');
  await page.evaluate(() => window.tapBack());
  await expect(page.locator('#pauseScreen')).toBeVisible();
  expect(await page.evaluate(() => window.writes)).toContain('neon_starfighter_profile_v2');
});

test('global pilot names render as text', async ({page}) => {
  await page.evaluate(async () => {
    const {leaderboard} = await import('/src/leaderboard.js');
    leaderboard.fetchGlobal = async () => ({mode:'online', entries:[
      { rank: 1, name: '<b>Pilot</b>', wave: 1, score: 50, ship: 'viper' }
    ]});
  });
  await page.click('#openLeaderboardBtn');
  await expect(page.locator('.pilot-name')).toHaveText('<b>Pilot</b>');
});
