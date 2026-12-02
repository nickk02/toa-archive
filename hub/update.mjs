// Moves each pinned game in hub/games.json to the latest commit of its repo.
// Usage: node hub/update.mjs [--write]
// Without --write it only prints what would change.
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';

const write = process.argv.includes('--write');
const file = 'hub/games.json';
const games = JSON.parse(await readFile(file, 'utf8'));

let changed = 0;
for (const game of games) {
	if (!game.repo) {
		continue;
	}
	const latest = execFileSync(
		'git', ['ls-remote', `https://github.com/${game.repo}.git`, 'HEAD'],
		{encoding: 'utf8'}
	).split('\t')[0];
	if (latest === game.sha) {
		console.log(`${game.slug}: up to date`);
		continue;
	}
	console.log(`${game.slug}: ${game.sha.slice(0, 7)} -> ${latest.slice(0, 7)}`);
	game.sha = latest;
	changed++;
}

if (write && changed) {
	await writeFile(file, JSON.stringify(games, null, '\t') + '\n');
	console.log('Updated hub/games.json. Run the build and check each game.');
}
else if (changed) {
	console.log('Run again with --write to apply.');
}
