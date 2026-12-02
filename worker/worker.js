// Cloudflare Worker that serves the GitHub Pages build of the game.
// Deployed as the "mata-nui-online" Worker. No build step or Wrangler needed.
const ORIGIN = 'https://nickk02.github.io/mata-nui-online-game';

export default {
	async fetch(request) {
		if (request.method !== 'GET' && request.method !== 'HEAD') {
			return new Response('Method not allowed', {status: 405});
		}
		const url = new URL(request.url);
		const res = await fetch(`${ORIGIN}${url.pathname}${url.search}`, {
			method: request.method,
			cf: {cacheEverything: true, cacheTtl: 3600}
		});
		const out = new Response(res.body, res);
		out.headers.set('X-Content-Type-Options', 'nosniff');
		return out;
	}
};
