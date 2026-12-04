# Toa Archive

BIONICLE's old Flash web games, running in the browser through the Ruffle emulator. Nothing to install, and it works on phones.

Play: https://nickk02.github.io/toa-archive/

![The Toa Archive landing page](docs/screenshots/landing.webp)

![Mata Nui Online Game running in a browser](docs/screenshots/mata-nui.webp)

## Games

- Mata Nui Online Game
- Mata Nui Online Game: Re-Release
- Mata Nui Online Game II: The Final Chronicle
- Voya Nui Online Game
- Toa Hordika and The Mask Of Light
- Wall of History: The Saga
- Animations: Mata Nui, Bohrok, Vahki and Voya Nui

The game files are Project Brick's restored builds. This repository started as a fork of their Mata Nui Online Game repository. The hub build in `hub/` now fetches their other game repositories at pinned commits (see `hub/games.json`) and publishes them together on one site.

## What this adds

- All the games share one Ruffle copy and one index page.
- Each game is scaled to fit the screen, in portrait or landscape.
- A toolbar in each game (move the mouse or tap to show it) with a link back to the index, fullscreen, and saves.
- Five save slots per game, plus export and import of a save file.
- Optional sign-in with GitHub to sync a game's saves between devices. The server is `worker/sync.js`, a Cloudflare Worker that stores saves in KV. To run your own, create a GitHub OAuth app with the callback `<worker url>/auth/callback`, bind a KV namespace as `SAVES`, set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `SESSION_SECRET`, then change `API` in `hub/site/assets/enhance.js` and `SITE` in the worker. Settings are in `worker/wrangler.jsonc`; deploy with `npx wrangler deploy` from `worker/`.
- Saving needed a fix. Ruffle reports saves through a different hook than Flash Player did, and `hub/site/assets/bridge.js` connects the two.

On a phone in landscape:

![Mata Nui Online Game on a phone in landscape](docs/screenshots/mata-nui-mobile.webp)

Toa Hordika and The Mask Of Light:

![Toa Hordika and The Mask Of Light](docs/screenshots/toa-hordika.webp)

## Host your own copy on GitHub Pages

1. Fork this repository.
2. In your fork, open Settings, then Pages, and set Source to GitHub Actions.
3. Open the Actions tab and enable workflows if GitHub asks.
4. Run the `pages` workflow, or push any commit to `main`.

When it finishes, the site is at `https://<your-username>.github.io/<repository-name>/`. The first build takes a few minutes because it builds ten games.

## Build locally

Requires the Node version in `.nvmrc` and git.

```sh
npm ci
node hub/build.mjs
```

The site is written to `build/site`. Serve that folder with any static file server. To build one game only, run `node hub/build.mjs --only=mata-nui`. Add `--skip-games` to rebuild only the picker and shared files from games already built.

To move the pinned games to their latest commits, run `node hub/update.mjs` to see what changed, then add `--write` to apply it. Check each game after a rebuild.

To build just this repository's game on its own, run `node make.mjs build:pages`. The output is in `build/pages`.

## Notes

BIONICLE and the games are copyright The LEGO Group and the original developers. This is an unofficial fan project and is not sold. The code in this repository is under the license in `LICENSE.txt`.
