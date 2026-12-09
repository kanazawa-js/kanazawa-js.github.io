// E2E と見た目の比較で共通に使う設定と手順。

export const SITE_PORT = 4401;
export const BASE_PORT = 4402;

/** ページの時計を止める時刻。playwright.config.mjs が実行開始時に決め、全ワーカーで同じ値を使う */
export function fixedNow() {
	return new Date(process.env.SITE_TEST_NOW || Date.now());
}

/**
 * 画面を撮る前に、遅延読み込みの画像とWebフォントを読み込み終える。
 * 全体のスクリーンショットはスクロールしないため、loading="lazy" の画像は読み込まれないまま写ってしまう。
 * @param {import('@playwright/test').Page} page
 */
export async function settle(page) {
	await page.evaluate(async () => {
		const images = [...document.images];
		for (const img of images) img.loading = 'eager';
		await Promise.all(
			images.map((img) =>
				img.complete
					? img.decode().catch(() => {})
					: new Promise((resolve) => {
							img.addEventListener('load', resolve, { once: true });
							img.addEventListener('error', resolve, { once: true });
						}),
			),
		);
		await document.fonts.ready;
	});
}
