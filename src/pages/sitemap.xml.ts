import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';
import { withBase } from '../lib/paths';

// 旧サイトと同じ /sitemap.xml に出力する（検索エンジンに登録済みのURLを変えないため）
export async function GET(context: APIContext) {
	const posts = await getCollection('posts');
	const pages = await getCollection('pages');
	const paths = ['/', '/blog/', ...pages.map((p) => `/${p.id}/`), ...posts.map((p) => `/${p.id}/`)];
	const urls = paths
		.map((path) => `  <url><loc>${new URL(withBase(path), context.site)}</loc></url>`)
		.join('\n');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
		{ headers: { 'Content-Type': 'application/xml' } },
	);
}
