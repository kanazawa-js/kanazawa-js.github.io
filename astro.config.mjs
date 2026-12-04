// @ts-check
import { defineConfig } from 'astro/config';

// PR のプレビューでは pr-preview.yml が /pr-preview/pr-番号/ を渡す。本番は /
const base = process.env.SITE_BASE || '/';
const basePrefix = base.replace(/\/$/, '');

export default defineConfig({
	site: 'https://kanazawa-js.github.io',
	base,
	trailingSlash: 'ignore',
	redirects: {
		// 旧サイト（Gatsby）のタグ一覧。記事にタグを付けていなかったため記事一覧へ送る
		'/tags': `${basePrefix}/blog/`,
	},
});
