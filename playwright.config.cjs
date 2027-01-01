const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:8124',
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  },
  webServer: {
    command: 'python3 -m http.server 8124 --bind 127.0.0.1',
    url: 'http://127.0.0.1:8124',
  },
});
