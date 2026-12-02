# Mata Nui Online Game

The original Mata Nui Online Game, with automatic progress saving.

Play it: https://nickk02.github.io/mata-nui-online-game/

The game is a Flash game. The web build runs it with [Ruffle](https://ruffle.rs/), so no plugin is needed. Progress saves to your browser's local storage.

## Host your own copy on GitHub Pages

1. Fork this repository.
2. In your fork, open Settings, then Pages, and set Source to GitHub Actions.
3. Open the Actions tab and enable workflows if GitHub asks.
4. Run the `pages` workflow, or push any commit to `main`.

When it finishes, the site is at `https://<your-username>.github.io/<repository-name>/`.

## Build locally

Requires the Node version in `.nvmrc`.

```sh
npm ci
node make.mjs build:pages
```

The site is written to `build/pages`. Serve that folder with any static file server.
