// Save sync for Toa Archive. Signs in with GitHub, then stores one save
// blob per user and game in KV.
//
// Bindings: SAVES (KV), GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET.
// Routes:
//   GET  /auth/login?return=<url>   start GitHub sign-in
//   GET  /auth/callback             GitHub returns here, then we redirect
//                                   to the site with #token=...
//   GET  /me                        who am I
//   GET  /saves/:slug               read a save
//   PUT  /saves/:slug               write a save
//   DELETE /saves                   delete everything stored for me

const SITE = 'https://nickk02.github.io';
const SITE_PATH = '/toa-archive/';
const TOKEN_DAYS = 30;
const MAX_BYTES = 2000000;
const SLUG = /^[a-z0-9-]{1,40}$/;

const enc = new TextEncoder();

function b64url(bytes) {
	let s = '';
	for (const b of new Uint8Array(bytes)) {
		s += String.fromCharCode(b);
	}
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s) {
	s = s.replace(/-/g, '+').replace(/_/g, '/');
	while (s.length % 4) {
		s += '=';
	}
	const raw = atob(s);
	const out = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i++) {
		out[i] = raw.charCodeAt(i);
	}
	return out;
}

async function hmacKey(secret) {
	return crypto.subtle.importKey(
		'raw', enc.encode(secret), {name: 'HMAC', hash: 'SHA-256'},
		false, ['sign', 'verify']
	);
}

async function sign(env, payload) {
	const body = b64url(enc.encode(JSON.stringify(payload)));
	const sig = await crypto.subtle.sign(
		'HMAC', await hmacKey(env.SESSION_SECRET), enc.encode(body)
	);
	return `${body}.${b64url(sig)}`;
}

async function verify(env, token) {
	const [body, sig] = String(token || '').split('.');
	if (!body || !sig) {
		return null;
	}
	let ok = false;
	try {
		ok = await crypto.subtle.verify(
			'HMAC', await hmacKey(env.SESSION_SECRET),
			unb64url(sig), enc.encode(body)
		);
	}
	catch (err) {
		return null;
	}
	if (!ok) {
		return null;
	}
	const payload = JSON.parse(new TextDecoder().decode(unb64url(body)));
	return payload.exp > Date.now() ? payload : null;
}

function cors(request) {
	const origin = request.headers.get('Origin');
	return origin === SITE ? {
		'Access-Control-Allow-Origin': SITE,
		'Access-Control-Allow-Headers': 'Authorization, Content-Type',
		'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
		'Access-Control-Max-Age': '86400',
		'Vary': 'Origin'
	} : {'Vary': 'Origin'};
}

function json(request, data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'no-store',
			...cors(request)
		}
	});
}

async function authed(request, env) {
	const h = request.headers.get('Authorization') || '';
	return h.startsWith('Bearer ') ? verify(env, h.slice(7)) : null;
}

// Only send people back to this site's own pages.
function safeReturn(value) {
	try {
		const u = new URL(value);
		if (u.origin === SITE && u.pathname.startsWith(SITE_PATH)) {
			return u.origin + u.pathname + u.search;
		}
	}
	catch (err) {}
	return SITE + SITE_PATH;
}

async function login(request, env, url) {
	const state = await sign(env, {
		r: safeReturn(url.searchParams.get('return')),
		n: b64url(crypto.getRandomValues(new Uint8Array(12))),
		exp: Date.now() + 10 * 60 * 1000
	});
	const gh = new URL('https://github.com/login/oauth/authorize');
	gh.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
	gh.searchParams.set('redirect_uri', `${url.origin}/auth/callback`);
	gh.searchParams.set('state', state);
	// No scopes: this only reads the public profile.
	return Response.redirect(gh.toString(), 302);
}

async function callback(request, env, url) {
	const state = await verify(env, url.searchParams.get('state'));
	const code = url.searchParams.get('code');
	if (!state || !code) {
		return new Response('Sign-in failed. Go back and try again.', {status: 400});
	}
	const tok = await (await fetch('https://github.com/login/oauth/access_token', {
		method: 'POST',
		headers: {'Accept': 'application/json', 'Content-Type': 'application/json'},
		body: JSON.stringify({
			client_id: env.GITHUB_CLIENT_ID,
			client_secret: env.GITHUB_CLIENT_SECRET,
			code,
			redirect_uri: `${url.origin}/auth/callback`
		})
	})).json();
	if (!tok.access_token) {
		return new Response('Sign-in failed. Go back and try again.', {status: 400});
	}
	const user = await (await fetch('https://api.github.com/user', {
		headers: {
			'Authorization': `Bearer ${tok.access_token}`,
			'User-Agent': 'toa-archive-sync',
			'Accept': 'application/vnd.github+json'
		}
	})).json();
	if (!user.id) {
		return new Response('Sign-in failed. Go back and try again.', {status: 400});
	}
	const token = await sign(env, {
		id: user.id,
		login: user.login,
		exp: Date.now() + TOKEN_DAYS * 24 * 3600 * 1000
	});
	return Response.redirect(`${state.r}#token=${token}`, 302);
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		if (request.method === 'OPTIONS') {
			return new Response(null, {status: 204, headers: cors(request)});
		}
		if (url.pathname === '/auth/login') {
			return login(request, env, url);
		}
		if (url.pathname === '/auth/callback') {
			return callback(request, env, url);
		}

		const user = await authed(request, env);
		if (!user) {
			return json(request, {error: 'signed-out'}, 401);
		}
		if (url.pathname === '/me') {
			return json(request, {login: user.login});
		}
		if (url.pathname === '/saves' && request.method === 'DELETE') {
			let cursor;
			let removed = 0;
			do {
				const page = await env.SAVES.list({prefix: `u${user.id}:`, cursor});
				for (const k of page.keys) {
					await env.SAVES.delete(k.name);
					removed++;
				}
				cursor = page.list_complete ? undefined : page.cursor;
			} while (cursor);
			return json(request, {removed});
		}

		const m = /^\/saves\/([^/]+)$/.exec(url.pathname);
		if (!m || !SLUG.test(m[1])) {
			return json(request, {error: 'not-found'}, 404);
		}
		const key = `u${user.id}:${m[1]}`;
		if (request.method === 'GET') {
			const value = await env.SAVES.get(key);
			return value ?
				json(request, JSON.parse(value)) :
				json(request, {error: 'empty'}, 404);
		}
		if (request.method === 'PUT') {
			const text = await request.text();
			if (text.length > MAX_BYTES) {
				return json(request, {error: 'too-large'}, 413);
			}
			let data;
			try {
				data = JSON.parse(text);
			}
			catch (err) {
				return json(request, {error: 'bad-json'}, 400);
			}
			if (!data || typeof data.items !== 'object') {
				return json(request, {error: 'bad-save'}, 400);
			}
			const saved = {
				items: data.items,
				updated: Date.now()
			};
			await env.SAVES.put(key, JSON.stringify(saved));
			return json(request, {updated: saved.updated});
		}
		return json(request, {error: 'method'}, 405);
	}
};
