import { readFile, writeFile } from 'node:fs/promises';

export const EVENTS_FILE = new URL('../../data/events.json', import.meta.url);
export const STATE_FILE = new URL('../../data/automation-state.json', import.meta.url);

/**
 * @typedef {object} EventState
 * @property {string} [announced_at] Discord に告知した日時
 * @property {number} [issue_number] 準備Issueの番号
 * @property {number[]} [reminded] リマインドを投稿した「開催日の何日前」
 */

/** @param {URL} file */
async function readJson(file) {
	return JSON.parse(await readFile(file, 'utf8'));
}

/** @param {URL} file @param {unknown} data */
export async function writeJson(file, data) {
	await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
}

/** @returns {Promise<import('../../src/lib/events.mjs').KzjsEvent[]>} */
export async function readEvents() {
	return (await readJson(EVENTS_FILE)).events;
}

/** @returns {Promise<{ events: Record<string, EventState> }>} */
export async function readState() {
	try {
		return await readJson(STATE_FILE);
	} catch (error) {
		if (/** @type {any} */ (error).code === 'ENOENT') return { events: {} };
		throw error;
	}
}

/**
 * 実行モード。
 * - normal: 本番の Webhook に投稿し、Issue を作り、状態を保存する
 * - test: テスト用 Webhook に投稿する。Issue は作らず、状態も保存しない。告知済みかどうかに関係なく直近のイベントで試す
 * - dry-run: 外部には何も書き込まず、内容を表示するだけ
 * @returns {'normal' | 'test' | 'dry-run'}
 */
export function getMode() {
	const mode = process.env.AUTOMATION_MODE || 'normal';
	if (mode !== 'normal' && mode !== 'test' && mode !== 'dry-run') {
		throw new Error(`AUTOMATION_MODE が不正です: ${mode}`);
	}
	return mode;
}

/**
 * テストモードで、開催予定のイベントがないときに使う見本のイベント（3週間後の11時）。
 * @param {Date} now
 * @returns {import('../../src/lib/events.mjs').KzjsEvent}
 */
export function sampleEvent(now) {
	const day = new Date(now.getTime() + 21 * 86_400_000);
	const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(day);
	return {
		id: 0,
		title: '【テスト】Kanazawa.js 自動投稿の確認',
		catch: 'これは自動投稿のテストです。実際のイベントではありません。',
		url: 'https://kanazawajs.connpass.com/',
		started_at: `${date}T11:00:00+09:00`,
		ended_at: `${date}T13:30:00+09:00`,
		place: 'テスト会場',
		limit: 20,
	};
}
