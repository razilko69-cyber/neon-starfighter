# Neon Starfighter

[Play the published build](https://razilko69-cyber.github.io/neon-starfighter/) · [По-русски](README.ru.md) · [Contributing](CONTRIBUTING.md) · [Release notes](CHANGELOG.md)

A portrait arcade shooter for browsers and Telegram Mini Apps. Fly through enemy waves, collect crystals and upgrade three ships. Every third wave brings a boss. In **Бой с боссами** you can practice those encounters back to back without changing your profile or submitting a score.

For developers building their first Mini App, this repository shows how to keep a Canvas game playable when Telegram services are unavailable. You can trace the same flight from [input and simulation](src/game.js) to [local and cloud saves](src/store.js), then run the [browser tests](tests/game.spec.cjs) without a bot or a backend.

<p align="center">
  <img src="docs/images/launch.png" width="30%" alt="Launch screen with the selected interceptor">
  <img src="docs/images/flight.png" width="30%" alt="Dodging scouts in the first wave">
  <img src="docs/images/boss.png" width="30%" alt="The first boss firing a radial volley">
</p>

## Play locally

Use Python 3 from the project root. The game runs directly from ES modules and needs no build, npm install, Telegram account or API keys.

```sh
python3 -m http.server 8123 --bind 127.0.0.1
```

Open [the game](http://127.0.0.1:8123/). The interface is in Russian. Choose **В бой** for a scored run or **Бой с боссами** for practice. **Ангар** opens the hangar, **Миссии** shows missions, and **Лидеры** shows scores.

| Action | Touch or mouse | Keyboard |
| --- | --- | --- |
| Move | Drag anywhere on the field | WASD or arrows |
| Fire | Automatic | Automatic |
| Discharge a full EMP | Tap the lightning icon | Space |
| Pause or resume | Pause icon / Продолжить | P or Esc |

For a single file you can open directly in a modern browser, run `python3 scripts/offline.py`. Open `dist/neon-starfighter.html`. This build skips the Telegram SDK and online leaderboard.

## How it works

The same game runs inside and outside Telegram. Start with [the game loop](src/game.js) for wave scheduling, collision handling and boss attacks. [Canvas drawing](src/entities.js) and [Web Audio effects](src/audio.js) are separate from the simulation. [The profile](src/store.js) tracks ship upgrades, missions and ten best runs.

[The Telegram adapter](src/telegram.js) handles cloud saves, the Back button and haptics. [The leaderboard client](src/leaderboard.js) uses a simulated league on localhost and falls back to it if loading the online table fails. Browser saves belong to the current origin. Clearing site data removes local progress.

## Hosting and privacy

**Before hosting a fork**, set `LEADERBOARD_API_URL` in [src/leaderboard.js](src/leaderboard.js) to an empty string or your own service. Otherwise hosted copies can send scores to the original endpoint. Hosted builds load the Telegram SDK. A scored run can transmit the pilot name, client or Telegram ID, Telegram launch data, score, wave and ship. The online leaderboard exposes player records publicly.

For a separate leaderboard, bind your own KV namespace as `LEADERBOARD_KV` to [the Worker](backend/leaderboard-worker.js). Replace the namespace in the example configuration. Store `TELEGRAM_BOT_TOKEN` only as a Worker secret. The sample accepts guest submissions and client-reported scores. Use it for casual play only. Never log or share Telegram launch data.

See [development and test instructions](CONTRIBUTING.md). Code and project documentation are available under the [MIT License](LICENSE). External services have their own terms.
