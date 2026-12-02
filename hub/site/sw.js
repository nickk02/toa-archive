// Caches what you play so repeat visits are fast and played games work
// offline. Game files (swf, wasm, zip, bin) are cached first and only
// refreshed when VERSION changes. Pages and scripts try the network first.
const VERSION = '__VERSION__';
const FILES = `toa-files-${VERSION}`;
const PAGES = `toa-pages-${VERSION}`;
const HEAVY = /\.(swf|wasm|zip|bin)$/i;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
	event.waitUntil((async () => {
		for (const key of await caches.keys()) {
			if (key !== FILES && key !== PAGES) {
				await caches.delete(key);
			}
		}
		await self.clients.claim();
	})());
});

self.addEventListener('fetch', event => {
	const req = event.request;
	const url = new URL(req.url);
	if (
		req.method !== 'GET' || url.origin !== location.origin ||
		req.headers.has('range')
	) {
		return;
	}
	event.respondWith(HEAVY.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
	const cache = await caches.open(FILES);
	const hit = await cache.match(req);
	if (hit) {
		return hit;
	}
	const res = await fetch(req);
	if (res.status === 200) {
		cache.put(req, res.clone()).catch(() => {});
	}
	return res;
}

async function networkFirst(req) {
	const cache = await caches.open(PAGES);
	try {
		const res = await fetch(req);
		if (res.status === 200) {
			cache.put(req, res.clone()).catch(() => {});
		}
		return res;
	}
	catch (err) {
		const hit = await cache.match(req, {ignoreSearch: true});
		if (hit) {
			return hit;
		}
		throw err;
	}
}
