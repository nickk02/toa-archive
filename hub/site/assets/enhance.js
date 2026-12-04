// Shared page code for every game: toolbar, save slots, save export/import.
// Loaded before the game's own main.js so the slot is chosen before it reads
// the save prefix.
(function() {
'use strict';

var script = document.currentScript;
var slug = script.getAttribute('data-slug');
var SLOTS = 5;

var store = null;
try {
	store = window.localStorage;
	store.getItem('hub.test');
}
catch (err) {
	store = null;
}

// Remember the last game so the index can offer to continue it.
if (store) {
	try {
		store.setItem('hub.last', JSON.stringify({
			slug: slug,
			title: script.getAttribute('data-title') || slug
		}));
	}
	catch (err) {}
}
if ('serviceWorker' in navigator) {
	navigator.serviceWorker.register('../sw.js').catch(function() {});
}

// Optional account sync through a small Worker (GitHub sign-in).
var API = 'https://toa-archive-sync.calm-butterfly-4753.workers.dev';
var tokenKey = 'hub.token';
if (store && /^#token=/.test(location.hash)) {
	try {
		store.setItem(tokenKey, location.hash.slice(7));
		sessionStorage.setItem('hub.signing', '1');
	}
	catch (err) {}
	history.replaceState(null, '', location.pathname + location.search);
}
function token() {
	return store ? store.getItem(tokenKey) : null;
}
function api(method, path, body) {
	return fetch(API + path, {
		method: method,
		headers: {
			'Authorization': 'Bearer ' + token(),
			'Content-Type': 'application/json'
		},
		body: body
	}).then(function(r) {
		if (r.status === 401) {
			store.removeItem(tokenKey);
			throw new Error('signed-out');
		}
		return r.json().then(function(data) {
			return {status: r.status, data: data};
		});
	});
}

var saving = document.querySelector('[data-ls-prefix]');
var basePrefix = saving ? saving.getAttribute('data-ls-prefix') : '';
var slotKey = 'hub.slot.' + slug;

function getSlot() {
	var n = store ? parseInt(store.getItem(slotKey), 10) : 1;
	return n >= 1 && n <= SLOTS ? n : 1;
}

function slotPrefix(n) {
	return n > 1 ? basePrefix + 'slot' + n + '.' : basePrefix;
}

// Slot 1 keeps the original keys, so saves from before slots still load.
if (saving && store) {
	saving.setAttribute('data-ls-prefix', slotPrefix(getSlot()));
}

function isGameKey(key) {
	return (basePrefix && key.indexOf(basePrefix) === 0) ||
		key.indexOf('/' + slug + '/') >= 0;
}

function gameKeys() {
	var keys = [];
	if (!store) {
		return keys;
	}
	for (var i = 0; i < store.length; i++) {
		var k = store.key(i);
		if (isGameKey(k)) {
			keys.push(k);
		}
	}
	return keys;
}

function el(tag, attrs, text) {
	var e = document.createElement(tag);
	for (var k in attrs) {
		if (Object.prototype.hasOwnProperty.call(attrs, k)) {
			e.setAttribute(k, attrs[k]);
		}
	}
	if (text) {
		e.textContent = text;
	}
	return e;
}

// Toolbar, shown while the pointer or finger is moving.
var bar = el('div', {'class': 'hub-bar', role: 'toolbar'});
var home = el('a', {'class': 'hub-btn', href: '../'}, '← All games');
bar.appendChild(home);

var fs = null;
if (document.fullscreenEnabled) {
	fs = el('button', {'class': 'hub-btn', type: 'button'}, 'Fullscreen');
	fs.onclick = function() {
		if (document.fullscreenElement) {
			document.exitFullscreen();
		}
		else {
			var req = document.documentElement.requestFullscreen();
			// On phones, landscape is the only orientation that fits.
			if (req && req.then && screen.orientation && screen.orientation.lock) {
				req.then(function() {
					return screen.orientation.lock('landscape');
				}).catch(function() {});
			}
		}
	};
	document.addEventListener('fullscreenchange', function() {
		fs.textContent = document.fullscreenElement ?
			'Exit fullscreen' : 'Fullscreen';
		if (!document.fullscreenElement && screen.orientation &&
			screen.orientation.unlock) {
			screen.orientation.unlock();
		}
	});
	bar.appendChild(fs);
}

var helpData = null;
try {
	helpData = JSON.parse(script.getAttribute('data-help') || 'null');
}
catch (err) {}
var helpBtn = null;
if (helpData) {
	helpBtn = el('button', {'class': 'hub-btn', type: 'button'}, 'Debug');
	bar.appendChild(helpBtn);
}

var savesBtn = el('button', {'class': 'hub-btn', type: 'button'}, 'Saves');
bar.appendChild(savesBtn);

// A dot on Saves when there is progress that has not been backed up lately.
var backupKey = 'hub.backup.' + slug;
var WEEK = 7 * 24 * 3600 * 1000;
function backupDue() {
	if (!store || !gameKeys().length) {
		return false;
	}
	var t = parseInt(store.getItem(backupKey), 10);
	return !t || Date.now() - t > WEEK;
}
function markBackup() {
	savesBtn.className = backupDue() ? 'hub-btn hub-due' : 'hub-btn';
}

var timer = 0;
function wake() {
	bar.className = 'hub-bar show';
	clearTimeout(timer);
	timer = setTimeout(function() {
		if (!dialog.classList.contains('open') &&
			!helpDialog.classList.contains('open')) {
			bar.className = 'hub-bar';
		}
	}, 3000);
}
['pointermove', 'pointerdown', 'keydown'].forEach(function(name) {
	document.addEventListener(name, wake, {passive: true});
});

// Saves dialog.
var dialog = el('div', {'class': 'hub-dialog', role: 'dialog',
	'aria-modal': 'true', 'aria-label': 'Saves'});
var panel = el('div', {'class': 'hub-panel'});
dialog.appendChild(panel);
var msg = el('p', {'class': 'hub-msg', 'aria-live': 'polite'});

// Debug help dialog, for games that have debug keys or a console.
var helpDialog = el('div', {'class': 'hub-dialog', role: 'dialog',
	'aria-modal': 'true', 'aria-label': 'Debug'});
var helpPanel = el('div', {'class': 'hub-panel'});
helpDialog.appendChild(helpPanel);

function buildHelp() {
	helpPanel.textContent = '';
	helpPanel.appendChild(el('h2', {}, 'Debug'));
	helpPanel.appendChild(el('p', {}, helpData.intro));
	var list = el('dl', {'class': 'hub-keys'});
	helpData.items.forEach(function(item) {
		list.appendChild(el('dt', {}, item[0]));
		list.appendChild(el('dd', {}, item[1]));
	});
	helpPanel.appendChild(list);
	helpPanel.appendChild(el('p', {}, 'These can change your save. Export a ' +
		'backup first if you care about it.'));
	var close = el('button', {'class': 'hub-btn hub-close', type: 'button'}, 'Close');
	close.onclick = function() {
		helpDialog.classList.remove('open');
	};
	helpPanel.appendChild(close);
}
if (helpBtn) {
	helpBtn.onclick = function() {
		buildHelp();
		helpDialog.classList.add('open');
		wake();
	};
}
helpDialog.addEventListener('click', function(e) {
	if (e.target === helpDialog) {
		helpDialog.classList.remove('open');
	}
});

function say(text) {
	msg.textContent = text;
}

function build() {
	panel.textContent = '';
	panel.appendChild(el('h2', {}, 'Saves'));
	panel.appendChild(el('p', {}, store ?
		'Progress saves to this browser. Export a file to back it up or ' +
			'move it to another device.' :
		'This browser blocks local storage, so progress cannot be saved.'));

	if (saving && store) {
		panel.appendChild(el('h3', {}, 'Save slot'));
		var slots = el('div', {'class': 'hub-slots'});
		for (var n = 1; n <= SLOTS; n++) {
			(function(n) {
				var b = el('button', {'class': 'hub-slot', type: 'button',
					'aria-pressed': String(n === getSlot())}, String(n));
				b.onclick = function() {
					store.setItem(slotKey, String(n));
					location.reload();
				};
				slots.appendChild(b);
			})(n);
		}
		panel.appendChild(slots);
		panel.appendChild(el('p', {},
			'Switching slot reloads the game. Each slot keeps its own progress.'));
	}

	if (store) {
		panel.appendChild(el('h3', {}, 'Backup'));
		var last = parseInt(store.getItem(backupKey), 10);
		panel.appendChild(el('p', {}, last ?
			'Last backup: ' + new Date(last).toLocaleDateString() + '.' :
			'You have not exported a backup of this game yet.'));
		var actions = el('div', {'class': 'hub-actions'});
		var exp = el('button', {'class': 'hub-btn', type: 'button'}, 'Export saves');
		exp.onclick = doExport;
		var imp = el('button', {'class': 'hub-btn', type: 'button'}, 'Import saves');
		var file = el('input', {type: 'file', accept: '.json,application/json',
			hidden: ''});
		imp.onclick = function() {
			file.click();
		};
		file.onchange = function() {
			doImport(file.files[0]);
		};
		var del = el('button', {'class': 'hub-btn', type: 'button'},
			saving ? 'Delete this slot' : 'Delete saves');
		del.onclick = doDelete;
		actions.appendChild(exp);
		actions.appendChild(imp);
		actions.appendChild(del);
		actions.appendChild(file);
		panel.appendChild(actions);
	}

	if (store) {
		buildSync();
	}

	panel.appendChild(msg);
	var close = el('button', {'class': 'hub-btn hub-close', type: 'button'}, 'Close');
	close.onclick = closeDialog;
	panel.appendChild(close);
}

function buildSync() {
	panel.appendChild(el('h3', {}, 'Account sync'));
	var box = el('div', {'class': 'hub-sync'});
	panel.appendChild(box);
	if (!token()) {
		box.appendChild(el('p', {}, 'Sign in with GitHub to keep this game\'s ' +
			'saves on a server and load them on another device. It is optional. ' +
			'Only your GitHub user ID and name are read.'));
		var inBtn = el('button', {'class': 'hub-btn', type: 'button'},
			'Sign in with GitHub');
		inBtn.onclick = function() {
			location.href = API + '/auth/login?return=' +
				encodeURIComponent(location.href.split('#')[0]);
		};
		box.appendChild(inBtn);
		return;
	}
	var who = el('p', {}, 'Checking your account...');
	box.appendChild(who);
	api('GET', '/me').then(function(r) {
		who.textContent = 'Signed in as ' + r.data.login + '.';
	}).catch(function() {
		who.textContent = 'Your sign-in expired. Close this and open Saves again.';
	});
	var row = el('div', {'class': 'hub-actions'});
	var up = el('button', {'class': 'hub-btn', type: 'button'}, 'Save to account');
	up.onclick = syncUp;
	var down = el('button', {'class': 'hub-btn', type: 'button'}, 'Load from account');
	down.onclick = syncDown;
	var out = el('button', {'class': 'hub-btn', type: 'button'}, 'Sign out');
	out.onclick = function() {
		store.removeItem(tokenKey);
		build();
	};
	var wipe = el('button', {'class': 'hub-btn', type: 'button'},
		'Delete my account data');
	wipe.onclick = syncWipe;
	[up, down, out, wipe].forEach(function(b) {
		row.appendChild(b);
	});
	box.appendChild(row);
}

function syncFail(err) {
	say(err && err.message === 'signed-out' ?
		'Your sign-in expired. Sign in again.' :
		'Could not reach the sync server. Try again later.');
}

function syncUp() {
	var items = {};
	gameKeys().forEach(function(k) {
		items[k] = store.getItem(k);
	});
	if (!Object.keys(items).length) {
		say('There is no progress to save yet.');
		return;
	}
	say('Saving...');
	api('PUT', '/saves/' + slug, JSON.stringify({items: items})).then(function(r) {
		if (r.status !== 200) {
			say('The server refused the save (' + (r.data.error || r.status) + ').');
			return;
		}
		store.setItem(backupKey, String(Date.now()));
		markBackup();
		say('Saved to your account.');
	}).catch(syncFail);
}

function syncDown() {
	say('Loading...');
	api('GET', '/saves/' + slug).then(function(r) {
		if (r.status === 404) {
			say('Nothing saved to your account for this game yet.');
			return;
		}
		var count = 0;
		for (var k in r.data.items) {
			if (
				Object.prototype.hasOwnProperty.call(r.data.items, k) &&
				isGameKey(k) && typeof r.data.items[k] === 'string'
			) {
				store.setItem(k, r.data.items[k]);
				count++;
			}
		}
		if (!count) {
			say('The account save had nothing for this game.');
			return;
		}
		say('Loaded ' + count + ' saved items. Reloading.');
		setTimeout(function() {
			location.reload();
		}, 700);
	}).catch(syncFail);
}

function syncWipe() {
	if (!window.confirm('Delete everything stored for your account on the ' +
		'server, for all games? Saves in this browser are kept.')) {
		return;
	}
	api('DELETE', '/saves').then(function(r) {
		say('Deleted ' + r.data.removed + ' stored saves.');
	}).catch(syncFail);
}

function openDialog() {
	build();
	say('');
	dialog.classList.add('open');
	wake();
}

function closeDialog() {
	dialog.classList.remove('open');
}

savesBtn.onclick = openDialog;
dialog.addEventListener('click', function(e) {
	if (e.target === dialog) {
		closeDialog();
	}
});
document.addEventListener('keydown', function(e) {
	if (e.key === 'Escape') {
		closeDialog();
		helpDialog.classList.remove('open');
	}
});

function doExport() {
	var items = {};
	gameKeys().forEach(function(k) {
		items[k] = store.getItem(k);
	});
	if (!Object.keys(items).length) {
		say('There is no progress to export yet.');
		return;
	}
	var data = JSON.stringify({
		format: 'mata-nui-online-save',
		version: 1,
		game: slug,
		items: items
	});
	var a = el('a', {
		href: URL.createObjectURL(new Blob([data], {type: 'application/json'})),
		download: slug + '-saves.json'
	});
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	store.setItem(backupKey, String(Date.now()));
	markBackup();
	say('Saved a backup file.');
}

function doImport(file) {
	if (!file) {
		return;
	}
	var reader = new FileReader();
	reader.onload = function() {
		var data;
		try {
			data = JSON.parse(reader.result);
		}
		catch (err) {
			say('That file is not a valid save file.');
			return;
		}
		if (
			!data || data.format !== 'mata-nui-online-save' ||
			data.game !== slug || !data.items
		) {
			say('That file is not a save for this game.');
			return;
		}
		var count = 0;
		for (var k in data.items) {
			if (
				Object.prototype.hasOwnProperty.call(data.items, k) &&
				isGameKey(k) && typeof data.items[k] === 'string' &&
				data.items[k].length < 5000000
			) {
				store.setItem(k, data.items[k]);
				count++;
			}
		}
		if (!count) {
			say('That file has no saves for this game.');
			return;
		}
		say('Imported ' + count + ' saved items. Reloading.');
		setTimeout(function() {
			location.reload();
		}, 700);
	};
	reader.readAsText(file);
}

function doDelete() {
	var prefix = saving ? slotPrefix(getSlot()) : '';
	var keys = gameKeys().filter(function(k) {
		if (!saving) {
			return true;
		}
		// Slot 1 is the base prefix without a "slotN." part.
		return getSlot() > 1 ?
			k.indexOf(prefix) === 0 :
			!/^.*\.slot[0-9]+\./.test(k);
	});
	if (!keys.length) {
		say('Nothing to delete.');
		return;
	}
	if (!window.confirm('Delete this progress? This cannot be undone.')) {
		return;
	}
	keys.forEach(function(k) {
		store.removeItem(k);
	});
	say('Deleted. Reloading.');
	setTimeout(function() {
		location.reload();
	}, 500);
}

document.body.appendChild(bar);
document.body.appendChild(dialog);
document.body.appendChild(helpDialog);
markBackup();
wake();
try {
	if (token() && sessionStorage.getItem('hub.signing')) {
		sessionStorage.removeItem('hub.signing');
		openDialog();
	}
}
catch (err) {}
})();
