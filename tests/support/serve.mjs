// dist/ を GitHub Pages と同じ規則で配信する、テスト用の静的サーバー。
// /about は /about/ へ転送し、/about/ は about/index.html を返し、見つからないパスは 404.html を 404 で返す。
// 使い方：node tests/support/serve.mjs <配信するディレクトリ> <ポート>
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

const [dir = 'dist', port = '4321'] = process.argv.slice(2);
const root = path.resolve(dir);

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.xml': 'application/xml; charset=utf-8',
	'.txt': 'text/plain; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.avif': 'image/avif',
	'.ico': 'image/x-icon',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
};

async function fileAt(target) {
	try {
		const info = await stat(target);
		return info.isFile() ? 'file' : info.isDirectory() ? 'dir' : undefined;
	} catch {
		return undefined;
	}
}

function send(res, status, file) {
	res.writeHead(status, {
		'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
		'Cache-Control': 'no-store',
	});
	createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
	const url = new URL(req.url ?? '/', 'http://localhost');
	let pathname;
	try {
		pathname = decodeURIComponent(url.pathname);
	} catch {
		res.writeHead(400).end();
		return;
	}
	// 配信するディレクトリの外は読ませない
	const target = path.join(root, path.normalize(pathname));
	if (target !== root && !target.startsWith(root + path.sep)) {
		res.writeHead(403).end();
		return;
	}

	const kind = await fileAt(target);
	if (kind === 'file') return send(res, 200, target);
	if (kind === 'dir') {
		if (!url.pathname.endsWith('/')) {
			res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
			return;
		}
		const index = path.join(target, 'index.html');
		if ((await fileAt(index)) === 'file') return send(res, 200, index);
	}
	const notFound = path.join(root, '404.html');
	if ((await fileAt(notFound)) === 'file') return send(res, 404, notFound);
	res.writeHead(404).end();
});

server.listen(Number(port), '127.0.0.1', () => {
	console.log(`${root} を http://127.0.0.1:${port}/ で配信しています`);
});
