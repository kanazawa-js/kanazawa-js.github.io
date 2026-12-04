// 旧サイト（Gatsby + gatsby-plugin-offline）が登録した Service Worker を解除する。
// 以前に訪問したブラウザは /sw.js の更新を確認するので、このファイルに置き換わった時点で
// キャッシュを消して登録を外し、開いているページを再読み込みする。
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const keys = await caches.keys();
			await Promise.all(keys.map((key) => caches.delete(key)));
			await self.registration.unregister();
			const clients = await self.clients.matchAll({ type: 'window' });
			for (const client of clients) client.navigate(client.url);
		})(),
	);
});
