import { expect, test } from '@playwright/test';

test.describe('プロフ帳', () => {
	test('入力すると 1080×1350 の画像ができ、回答はサーバーに送らない', async ({ page }) => {
		const errors = [];
		const sent = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('request', (request) => sent.push(`${request.method()} ${request.url()} ${request.postData() ?? ''}`));

		await page.goto('/profcho/');
		await page.getByLabel('名前（ニックネームでOK）').fill('himitsu');
		await page.getByRole('button', { name: 'LTする' }).click();
		await page.getByLabel('LTのテーマ').fill('型パズル入門');
		await page.getByLabel('フリースペース').fill('よろしくお願いします');
		await page.getByRole('button', { name: '画像にする' }).click();

		const image = page.getByAltText('できあがったプロフ帳の画像');
		await expect(image).toBeVisible();
		await expect.poll(() => image.evaluate((img) => [img.naturalWidth, img.naturalHeight])).toEqual([1080, 1350]);

		expect(errors).toEqual([]);
		expect(sent.filter((line) => line.includes('himitsu') || line.startsWith('POST'))).toEqual([]);
		expect(page.url()).not.toContain('himitsu');
	});

	test('書きかけは再読み込みしても残り、消すこともできる', async ({ page }) => {
		await page.goto('/profcho/');
		await page.getByLabel('名前（ニックネームでOK）').fill('もこ');
		await page.reload();
		await expect(page.getByLabel('名前（ニックネームでOK）')).toHaveValue('もこ');

		page.on('dialog', (dialog) => dialog.accept());
		await page.getByRole('button', { name: '書いた内容を消す' }).click();
		await page.reload();
		await expect(page.getByLabel('名前（ニックネームでOK）')).toHaveValue('');
	});
});
