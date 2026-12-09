// 訪問者の主な使い方に沿って、サイトを操作できることを確かめる。
// 依存パッケージを更新したときに、ページの生成・リンク・スクリプトが壊れていないかを見る。
import { expect, test } from '@playwright/test';
import data from '../../data/events.json' with { type: 'json' };
import { splitEvents } from '../../src/lib/events.mjs';
import { fixedNow } from '../support/site.mjs';

const SITE_ORIGIN = 'https://kanazawa-js.github.io';
const CONNPASS_URL = 'https://kanazawajs.connpass.com/';

const PAGES = [
	{ path: '/', heading: 'Kanazawa.js' },
	{ path: '/about/', heading: 'コミュニティ概要' },
	{ path: '/code-of-conduct/', heading: '行動規範' },
	{ path: '/blog/', heading: 'イベントレポート' },
	{ path: '/meetup-17/', heading: 'kzjs#17 みんなで「type-challenges」モブプロしました。' },
];

/** ページ内のスクリプトのエラーを集める */
function collectErrors(page) {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	return errors;
}

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(fixedNow());
});

test('主なページが表示でき、スクリプトのエラーが出ない', async ({ page }) => {
	const errors = collectErrors(page);
	for (const { path, heading } of PAGES) {
		const response = await page.goto(path);
		expect(response?.status(), path).toBe(200);
		await expect(page.getByRole('heading', { level: 1 }), path).toHaveText(heading);
		await expect(page, path).toHaveTitle(/Kanazawa\.js/);
	}
	expect(errors).toEqual([]);
});

test('ヘッダーのナビゲーションで各ページへ移動でき、現在地が示される', async ({ page }) => {
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'サイト内' });
	for (const [name, path] of [
		['コミュニティ概要', '/about/'],
		['行動規範', '/code-of-conduct/'],
		['イベントレポート', '/blog/'],
	]) {
		await nav.getByRole('link', { name }).click();
		await expect(page).toHaveURL(path);
		await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
	}
	await page.getByRole('link', { name: 'Kanazawa.js トップへ' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kanazawa.js');
});

test('ライト表示とダーク表示を切り替えられ、ページを移っても保たれる', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	const html = page.locator('html');
	await expect(html).toHaveAttribute('data-theme', 'light');

	await page.getByRole('button', { name: 'ダーク表示に切り替える' }).click();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByRole('button', { name: 'ライト表示に切り替える' })).toBeVisible();

	await page.goto('/about/');
	await expect(html).toHaveAttribute('data-theme', 'dark');

	await page.getByRole('button', { name: 'ライト表示に切り替える' }).click();
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'light');
});

test('表示を選んでいなければ、OS のダーク設定に合わせる', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('トップで次回のイベントか、準備中であることが分かり、connpass へ進める', async ({ page }) => {
	await page.goto('/');
	const [next] = splitEvents(data.events).upcoming;
	if (next) {
		await expect(page.getByRole('link', { name: next.title })).toHaveAttribute('href', next.url);
		await expect(page.getByRole('link', { name: 'connpassで参加登録する' })).toHaveAttribute('href', next.url);
	} else {
		await expect(page.getByText('次回は準備中です')).toBeVisible();
		await expect(page.getByRole('link', { name: 'connpassでグループをフォローする' })).toHaveAttribute(
			'href',
			CONNPASS_URL,
		);
	}
});

test('イベントレポートの一覧から記事を開け、記事の画像が表示される', async ({ page }) => {
	await page.goto('/blog/');
	await page.getByRole('link', { name: 'kzjs#17 みんなで「type-challenges」モブプロしました。' }).click();
	await expect(page).toHaveURL('/meetup-17/');

	const images = page.locator('main img');
	expect(await images.count()).toBeGreaterThan(0);
	for (const image of await images.all()) {
		await image.scrollIntoViewIfNeeded();
		await expect
			.poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0))
			.toBe(true);
	}
});

test('存在しないページでは 404 ページが出て、トップへ戻れる', async ({ page }) => {
	const response = await page.goto('/no-such-page/');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('ページが見つかりません');
	await page.getByRole('main').getByRole('link', { name: /^トップページ/ }).click();
	await expect(page).toHaveURL('/');
});

test('下までスクロールすると先頭へ戻るボタンが出て、押すと先頭に戻る', async ({ page }) => {
	const errors = collectErrors(page);
	await page.goto('/meetup-17/');
	const button = page.getByRole('button', { name: 'ページの先頭へ戻る' });
	await expect(button).toBeHidden();

	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	await expect(button).toBeVisible();
	await button.click();
	await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 }).toBe(0);
	await expect(button).toBeHidden();
	expect(errors).toEqual([]);
});

test('キーボードで「本文へ移動」を使える', async ({ page }) => {
	await page.goto('/about/');
	await page.keyboard.press('Tab');
	const skip = page.getByRole('link', { name: '本文へ移動' });
	await expect(skip).toBeFocused();
	await expect(skip).toBeInViewport();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/#main$/);
});

test('RSS とサイトマップが読め、載っている URL がすべて開ける', async ({ request }) => {
	for (const path of ['/rss.xml', '/sitemap.xml']) {
		const response = await request.get(path);
		expect(response.status(), path).toBe(200);
		const body = await response.text();
		const urls = [...body.matchAll(/<(?:link|loc)>([^<]+)<\/(?:link|loc)>/g)].map((m) => m[1]);
		expect(urls.length, path).toBeGreaterThan(1);
		for (const url of urls) {
			expect(url.startsWith(`${SITE_ORIGIN}/`), url).toBe(true);
			const target = await request.get(url.slice(SITE_ORIGIN.length));
			expect(target.status(), `${path} の ${url}`).toBe(200);
		}
	}
});

test('サイト内のリンク・画像・スタイルが切れていない', async ({ page, request }) => {
	test.slow();
	const pending = ['/'];
	const visited = new Set();
	const assets = new Set();
	const broken = [];

	const toLocal = (raw, from) => {
		const url = new URL(raw, new URL(from, SITE_ORIGIN));
		if (url.origin !== SITE_ORIGIN) return undefined;
		return url.pathname;
	};

	while (pending.length > 0) {
		const path = pending.shift();
		if (visited.has(path)) continue;
		visited.add(path);
		const response = await page.goto(path);
		const status = response?.status() ?? 0;
		if (status >= 400) {
			broken.push(`${path}（${status}）`);
			continue;
		}
		if (!response?.headers()['content-type']?.includes('text/html')) continue;

		const found = await page.evaluate(() => ({
			links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
			assets: [
				...[...document.querySelectorAll('img[src], script[src]')].map((el) => el.getAttribute('src')),
				...[...document.querySelectorAll('img[srcset], source[srcset]')].flatMap((el) =>
					el
						.getAttribute('srcset')
						.split(',')
						.map((entry) => entry.trim().split(/\s+/)[0]),
				),
				...[...document.querySelectorAll('link[href]')]
					.filter((el) => el.getAttribute('rel') !== 'canonical')
					.map((el) => el.getAttribute('href')),
			],
		}));
		for (const href of found.links) {
			const local = href && !href.startsWith('#') ? toLocal(href, path) : undefined;
			if (local && !visited.has(local)) pending.push(local);
		}
		for (const src of found.assets) {
			const local = src ? toLocal(src, path) : undefined;
			if (local) assets.add(local);
		}
	}

	for (const asset of assets) {
		const response = await request.get(asset);
		if (response.status() >= 400) broken.push(`${asset}（${response.status()}）`);
	}

	expect(visited.size).toBeGreaterThanOrEqual(PAGES.length);
	expect(broken).toEqual([]);
});

test('旧サイトの /tags は記事一覧へ転送される', async ({ page }) => {
	await page.goto('/tags/');
	await expect(page).toHaveURL('/blog/');
});
