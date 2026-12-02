# Toa Archive

The original BIONICLE web games, playable again in any modern browser. No Flash plugin and no install. Works on phones and tablets.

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

The restored builds come from [Project Brick](https://github.com/ProjectBrick). This repository started as a fork of their Mata Nui Online Game repository and now builds the whole collection. The build downloads their other repositories at fixed commits (see `hub/games.json`) and publishes them together.

## What this adds

- Flash is emulated with [Ruffle](https://ruffle.rs/), so no plugin is needed.
- Every game scales to fit the screen, in portrait and landscape.
- A game picker with a "In progress" marker on games you have started.
- Toolbar in each game (move the pointer or tap to show it): back to the picker, fullscreen, and saves.
- Five save slots for games that save progress, plus export and import of a save file.
- Progress saving works under Ruffle. Ruffle reports saves through a different hook than Flash Player did, and `hub/site/assets/bridge.js` connects it.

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

To build just this repository's game on its own, run `node make.mjs build:pages`. The output is in `build/pages`.

## Notes

BIONICLE and the games are copyright The LEGO Group and the original developers. This is an unofficial fan archive and is not sold. The code in this repository is under the license in `LICENSE.txt`.
