// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
	site: 'https://kanazawa-js.github.io',
	trailingSlash: 'ignore',
	redirects: {
		// 旧サイト（Gatsby）のタグ一覧。記事にタグを付けていなかったため記事一覧へ送る
		'/tags': '/blog/',
	},
});
