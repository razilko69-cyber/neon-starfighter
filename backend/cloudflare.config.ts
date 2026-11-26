import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'neon-starfighter-leaderboard',
    compatibilityDate: '2026-01-01',
    entrypoint: './leaderboard-worker.js',
    workersDev: true,
    env: {
      LEADERBOARD_KV: bindings.kv({
        id: 'a4eae4fd82694827b88469caf940fac4',
      }),
    },
  },
});
