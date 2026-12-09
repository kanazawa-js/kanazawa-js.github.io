// @ts-check
import { defineConfig, devices } from '@playwright/test';
import { BASE_PORT, SITE_PORT } from './tests/support/site.mjs';

// E2E（tests/e2e）と、見た目の比較（tests/vrt）の設定。
// - SITE_DIST：確かめるビルド（既定は dist）
// - VRT_BASE_DIST：見た目を比べる基準のビルド（未指定なら見た目の比較は省略する）
const siteDist = process.env.SITE_DIST || 'dist';
const baseDist = process.env.VRT_BASE_DIST;

// トップの「あと○日」が実行のたびに変わらないよう、ページの時計を実行開始の時刻で止める。
// 各ワーカーに同じ時刻を渡すため、環境変数に入れておく
process.env.SITE_TEST_NOW ||= new Date().toISOString();

export default defineConfig({
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: [
		['list'],
		['html', { open: 'never', outputFolder: 'playwright-report' }],
		['json', { outputFile: 'test-results/report.json' }],
	],
	use: {
		baseURL: `http://127.0.0.1:${SITE_PORT}`,
		locale: 'ja-JP',
		timezoneId: 'Asia/Tokyo',
		trace: 'retain-on-failure',
	},
	projects: [
		{
			name: 'e2e',
			testDir: 'tests/e2e',
			use: { ...devices['Desktop Chrome'] },
		},
		{
			name: 'vrt',
			testDir: 'tests/vrt',
			use: { ...devices['Desktop Chrome'] },
		},
	],
	webServer: [
		{
			command: `node tests/support/serve.mjs ${JSON.stringify(siteDist)} ${SITE_PORT}`,
			url: `http://127.0.0.1:${SITE_PORT}/`,
			reuseExistingServer: !process.env.CI,
		},
		...(baseDist
			? [
					{
						command: `node tests/support/serve.mjs ${JSON.stringify(baseDist)} ${BASE_PORT}`,
						url: `http://127.0.0.1:${BASE_PORT}/`,
						reuseExistingServer: !process.env.CI,
					},
				]
			: []),
	],
});
