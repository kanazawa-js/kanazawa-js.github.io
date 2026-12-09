// 依存パッケージの更新などの前後で、見た目が変わっていないかを確かめる。
// 基準のビルド（VRT_BASE_DIST）と確かめるビルド（SITE_DIST）を同じブラウザで撮り、画素の差を比べる。
// 基準画像をリポジトリに置かないため、実行環境の違いによる誤差や、基準画像を更新する手間がない。
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { BASE_PORT, SITE_PORT, fixedNow, settle } from '../support/site.mjs';

/** 差分の画素がページ全体に占める割合が、この値以上なら失敗にする（既定 0.01%） */
const MAX_DIFF_RATIO = Number(process.env.VRT_MAX_DIFF_RATIO ?? 0.0001);
/** 1画素の色の差をどこから「違う」と数えるか（pixelmatch の threshold。0〜1、既定 0.1） */
const PIXEL_THRESHOLD = Number(process.env.VRT_PIXEL_THRESHOLD ?? 0.1);
const OUTPUT_DIR = process.env.VRT_OUTPUT || 'test-results/vrt';

const PAGES = [
	{ id: 'top', label: 'トップ', path: '/' },
	{ id: 'about', label: '概要', path: '/about/' },
	{ id: 'post', label: '記事', path: '/meetup-17/' },
	{ id: '404', label: '404', path: '/404.html' },
];

const DEVICES = [
	{ id: 'pc', label: 'PC', options: { viewport: { width: 1280, height: 800 } } },
	{
		id: 'sp',
		label: 'スマホ',
		options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
	},
];

const THEMES = [
	{ id: 'light', label: 'ライト' },
	{ id: 'dark', label: 'ダーク' },
];

/**
 * @param {import('@playwright/test').Browser} browser
 * @param {number} port
 * @param {(typeof PAGES)[number]} target
 * @param {(typeof DEVICES)[number]} device
 * @param {(typeof THEMES)[number]} theme
 */
async function capture(browser, port, target, device, theme) {
	const context = await browser.newContext({
		...device.options,
		deviceScaleFactor: 1,
		locale: 'ja-JP',
		timezoneId: 'Asia/Tokyo',
		colorScheme: theme.id,
		// 先頭へ戻るボタンの金箔や、鼓門のフェードインを止める
		reducedMotion: 'reduce',
	});
	try {
		await context.addInitScript((value) => {
			try {
				localStorage.setItem('theme', value);
			} catch {
				// 保存できなくても OS の設定（colorScheme）で同じ表示になる
			}
		}, theme.id);
		const page = await context.newPage();
		await page.clock.setFixedTime(fixedNow());
		const response = await page.goto(`http://127.0.0.1:${port}${target.path}`, { waitUntil: 'networkidle' });
		await settle(page);
		const png = await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
		return { png, status: response?.status() ?? 0 };
	} finally {
		await context.close();
	}
}

/** 大きさの違う画像は、足りない部分を目立つ色で埋めてから比べる（その部分は差分として数える） */
function pad(image, width, height) {
	if (image.width === width && image.height === height) return image;
	const padded = new PNG({ width, height });
	for (let i = 0; i < padded.data.length; i += 4) padded.data.set([255, 0, 255, 255], i);
	PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0);
	return padded;
}

for (const target of PAGES) {
	for (const device of DEVICES) {
		for (const theme of THEMES) {
			const id = `${target.id}-${device.id}-${theme.id}`;
			test(`${target.label}（${target.path}）・${device.label}・${theme.label}`, async ({ browser }, testInfo) => {
				test.skip(!process.env.VRT_BASE_DIST, 'VRT_BASE_DIST（基準のビルド）が指定されていないため省略');

				const base = await capture(browser, BASE_PORT, target, device, theme);
				const head = await capture(browser, SITE_PORT, target, device, theme);

				const before = PNG.sync.read(base.png);
				const after = PNG.sync.read(head.png);
				const width = Math.max(before.width, after.width);
				const height = Math.max(before.height, after.height);
				const diff = new PNG({ width, height });
				const diffPixels = pixelmatch(pad(before, width, height).data, pad(after, width, height).data, diff.data, width, height, {
					threshold: PIXEL_THRESHOLD,
				});
				const ratio = diffPixels / (width * height);
				const passed = ratio < MAX_DIFF_RATIO && base.status === head.status;

				const result = {
					id,
					page: target.label,
					path: target.path,
					device: device.label,
					width: device.options.viewport.width,
					theme: theme.label,
					base: { width: before.width, height: before.height, status: base.status },
					head: { width: after.width, height: after.height, status: head.status },
					diffPixels,
					ratio,
					maxDiffRatio: MAX_DIFF_RATIO,
					passed,
				};

				await mkdir(path.join(OUTPUT_DIR, 'results'), { recursive: true });
				await writeFile(path.join(OUTPUT_DIR, 'results', `${id}.json`), `${JSON.stringify(result, null, 2)}\n`);
				if (diffPixels > 0) {
					const images = { base: base.png, head: head.png, diff: PNG.sync.write(diff) };
					await mkdir(path.join(OUTPUT_DIR, 'images'), { recursive: true });
					for (const [kind, body] of Object.entries(images)) {
						await writeFile(path.join(OUTPUT_DIR, 'images', `${id}-${kind}.png`), body);
					}
					// HTML レポートで、基準・変更後・差分を並べて見られるようにする
					await testInfo.attach('screenshot-expected.png', { body: images.base, contentType: 'image/png' });
					await testInfo.attach('screenshot-actual.png', { body: images.head, contentType: 'image/png' });
					await testInfo.attach('screenshot-diff.png', { body: images.diff, contentType: 'image/png' });
				}

				expect(head.status, 'HTTP ステータスが基準と同じ').toBe(base.status);
				expect(
					ratio,
					`差分の画素 ${diffPixels} / ${width * height}（${(ratio * 100).toFixed(3)}%）がしきい値 ${MAX_DIFF_RATIO * 100}% 未満`,
				).toBeLessThan(MAX_DIFF_RATIO);
			});
		}
	}
}
