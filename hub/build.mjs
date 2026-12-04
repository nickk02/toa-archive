// Builds the whole site into build/site:
//   /                  game picker
//   /<slug>/           one folder per game
//   /ruffle/, /hub/    shared Ruffle build and shared page code
//
// Usage: node hub/build.mjs [--only slug,slug] [--skip-games]
import {exec, execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cp, mkdir, readFile, readdir, rm, writeFile, stat} from 'node:fs/promises';
import {promisify} from 'node:util';

const run = promisify(execFile);
const runShell = promisify(exec);

const out = 'build/site';
const cache = '.cache/hub';
const args = process.argv.slice(2);
const only = (args.find(a => a.startsWith('--only=')) || '')
	.replace('--only=', '').split(',').filter(Boolean);
const skipGames = args.includes('--skip-games');

const baseUrl = (
	process.env.HUB_BASE_URL ||
	(process.env.GITHUB_REPOSITORY ?
		`https://${process.env.GITHUB_REPOSITORY_OWNER}.github.io/` +
			process.env.GITHUB_REPOSITORY.split('/')[1] :
		'https://nickk02.github.io/toa-archive')
).replace(/\/+$/, '');

const games = JSON.parse(await readFile('hub/games.json', 'utf8'));

const exists = async p => !!(await stat(p).catch(() => null));
const esc = s => s.replace(/[&<>"]/g, c => (
	{'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]
));

async function sh(cmd, argv, cwd, env = {}) {
	if (cmd === 'npm') {
		// Shell needed for npm.cmd on Windows.
		return runShell(`npm ${argv.join(' ')}`, {
			cwd,
			env: {...process.env, ...env},
			maxBuffer: 1 << 28
		});
	}
	return run(cmd, argv, {
		cwd,
		env: {...process.env, ...env},
		maxBuffer: 1 << 28
	});
}

async function fetchSource(game) {
	const dir = `${cache}/${game.slug}`;
	if (await exists(`${dir}/.git`)) {
		const {stdout} = await sh('git', ['rev-parse', 'HEAD'], dir);
		if (stdout.trim() === game.sha) {
			return dir;
		}
	}
	await rm(dir, {force: true, recursive: true});
	await mkdir(dir, {recursive: true});
	await sh('git', ['init', '-q'], dir);
	await sh('git', [
		'fetch', '-q', '--depth', '1',
		`https://github.com/${game.repo}.git`, game.sha
	], dir);
	await sh('git', ['checkout', '-q', 'FETCH_HEAD'], dir);
	return dir;
}

async function buildGame(game) {
	let dir = '.';
	if (!game.local) {
		dir = await fetchSource(game);
		await sh('npm', ['ci', '--no-audit', '--no-fund'], dir);
	}
	await sh('node', ['make.mjs', 'build:pages'], dir);
	const to = `${out}/${game.slug}`;
	await rm(to, {force: true, recursive: true});
	await cp(`${dir}/build/pages`, to, {recursive: true});
	// The local game bundles its own Ruffle, the hub shares one.
	await rm(`${to}/ruffle`, {force: true, recursive: true});
	await rm(`${to}/bridge.js`, {force: true});
}

function dimensions(html) {
	const m = /<(?:object|embed)[^>]*?\bwidth="(\d+)"[^>]*?\bheight="(\d+)"/
		.exec(html.replace(/\s+/g, ' '));
	if (!m) {
		throw new Error('No game dimensions found');
	}
	return [+m[1], +m[2]];
}

// The game's own app icon, inlined so every page can use it.
const favicon = 'data:image/png;base64,' +
	(await readFile('res/app-icon-windows/32x32.png')).toString('base64');

async function processGame(game) {
	const file = `${out}/${game.slug}/index.html`;
	let html = await readFile(file, 'utf8');
	const [w, h] = dimensions(html);
	game.width = w;
	game.height = h;
	if (html.includes('../hub/enhance.css')) {
		return;
	}

	html = html.replace(
		/\s*<script src="ruffle\/ruffle\.js"><\/script>/g,
		''
	);
	html = html.replace(
		/\s*<script src="bridge\.js"><\/script>/g,
		''
	);
	html = html.replace(/\s*<meta name="viewport"[^>]*>/g, '');

	const head = [
		'<meta name="viewport" content="width=device-width, initial-scale=1, ' +
			'viewport-fit=cover">',
		'<meta name="theme-color" content="#000000">',
		`<meta name="description" content="${esc(game.blurb)}">`,
		`<link rel="icon" href="${favicon}">`,
		`<style>:root{--gw:${w};--gh:${h};--accent:${game.accent}}</style>`,
		'<script>window.RufflePlayer=window.RufflePlayer||{};' +
			'window.RufflePlayer.config={letterbox:"on",splashScreen:false,' +
			'contextMenu:"rightClickOnly",logLevel:"error"};</script>',
		'<script src="../ruffle/ruffle.js"></script>',
		'<script src="../hub/bridge.js"></script>',
		'<link rel="stylesheet" href="../hub/enhance.css">'
	].join('\n\t\t');
	html = html.replace('</head>', `\t${head}\n\t</head>`);

	const enhance = `<script src="../hub/enhance.js" ` +
		`data-slug="${game.slug}" data-title="${esc(game.title)}"` +
		(game.help ? ` data-help="${esc(JSON.stringify(game.help))}"` : '') +
		'></script>';
	html = /<script src="main\.js"><\/script>/.test(html) ?
		html.replace(/<script src="main\.js"><\/script>/, m => `${enhance}\n\t\t${m}`) :
		html.replace('</body>', `\t${enhance}\n\t</body>`);

	await writeFile(file, html);
}

function card(g) {
	return `
			<li data-save-key="${g.saveKey || ''}" style="--accent:${g.accent}">
				<a class="shot" href="${g.slug}/" tabindex="-1" aria-hidden="true"><img src="hub/shots/${g.slug}.webp" width="640" height="400" alt="" loading="lazy"><span class="saved" hidden>Saved progress</span></a>
				<a class="title" href="${g.slug}/">${esc(g.title)}</a>
				${g.kind === 'game' ? `<p>${esc(g.blurb)}</p>` : ''}
				<span class="meta">${esc(g.year || '')}<a href="${g.slug}/README.html">Release notes</a></span>
			</li>`;
}

async function landing() {
	const tpl = await readFile('hub/site/index.html', 'utf8');
	const list = k => games
		.filter(g => g.kind === k)
		.map(g => card(g))
		.join('\n');
	const html = tpl
		.replaceAll('${BASE_URL}', baseUrl)
		.replaceAll('${FAVICON}', favicon)
		.replace('<!--GAMES-->', list('game'))
		.replace('<!--EXTRAS-->', list('extra'));
	await writeFile(`${out}/index.html`, html);
	await writeFile(`${out}/404.html`, (await readFile('hub/site/404.html', 'utf8'))
		.replaceAll('${FAVICON}', favicon).replaceAll('${BASE_URL}', baseUrl));
	await writeFile(`${out}/robots.txt`,
		`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
	const urls = ['', ...games.map(g => `${g.slug}/`)];
	await writeFile(`${out}/sitemap.xml`,
		'<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
		urls.map(u => `\t<url><loc>${baseUrl}/${u}</loc></url>`).join('\n') +
		'\n</urlset>\n');
	await writeFile(`${out}/.nojekyll`, '');
	await cp('hub/site/manifest.webmanifest', `${out}/manifest.webmanifest`);
	// Cached game files stay valid until a pinned commit or Ruffle changes.
	const version = createHash('sha256')
		.update(await readFile('hub/games.json'))
		.update(await readFile('node_modules/@ruffle-rs/ruffle/package.json'))
		.digest('hex').slice(0, 12);
	await writeFile(`${out}/sw.js`, (await readFile('hub/site/sw.js', 'utf8'))
		.replace('__VERSION__', version));
}

async function shared() {
	await cp('hub/site/assets', `${out}/hub`, {recursive: true});
	const ruffle = 'node_modules/@ruffle-rs/ruffle';
	await mkdir(`${out}/ruffle`, {recursive: true});
	for (const f of await readdir(ruffle)) {
		if (/^(ruffle\.js|.+\.wasm|LICENSE_.+)$/.test(f)) {
			await cp(`${ruffle}/${f}`, `${out}/ruffle/${f}`);
		}
	}
}

if (!skipGames && !only.length) {
	await rm(out, {force: true, recursive: true});
}
await mkdir(out, {recursive: true});

const selected = games.filter(g => !only.length || only.includes(g.slug));
if (!skipGames) {
	for (const game of selected) {
		console.error(`build ${game.slug}`);
		await buildGame(game);
	}
}
for (const game of games) {
	if (await exists(`${out}/${game.slug}/index.html`)) {
		await processGame(game);
	}
}
await shared();
await landing();
if (!only.length) {
	for (const game of games) {
		if (!(await exists(`${out}/${game.slug}/index.html`))) {
			throw new Error(`Missing build output: ${game.slug}`);
		}
	}
}
console.error(`done: ${out}`);
