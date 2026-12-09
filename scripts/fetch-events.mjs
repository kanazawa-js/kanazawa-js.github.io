// connpass API v2 から Kanazawa.js のイベントを取得し、data/events.json を更新する。
// CONNPASS_API_KEY が未設定なら何もしない（data/events.json を手で編集する運用のまま動く）。
import { writeFile } from 'node:fs/promises';
import { mergeEvents } from '../src/lib/events.mjs';
import { ConnpassApiError, fetchGroupEvents } from './lib/connpass.mjs';
import { EVENTS_FILE, getMode, readEvents, writeJson } from './lib/state.mjs';

const apiKey = process.env.CONNPASS_API_KEY;
if (!apiKey) {
	console.log('CONNPASS_API_KEY が未設定のため、connpass からの取得を省略します。');
	process.exit(0);
}

/** @type {Record<string, any>[]} */
let fetched;
try {
	fetched = await fetchGroupEvents({ apiKey, subdomain: 'kanazawajs' });
} catch (error) {
	// PR での確認（dry-run）が毎朝の取得と重なって回数制限に当たっても、PR は失敗にしない
	if (error instanceof ConnpassApiError && error.status === 429 && getMode() === 'dry-run') {
		console.warn(`::warning::${error.message}`);
		process.exit(0);
	}
	throw error;
}
console.log(`connpass から ${fetched.length} 件のイベントを取得しました。`);

// 参加者数など data/events.json に保存しない値を、同じ実行内のリマインドで使うために残す
if (process.env.CONNPASS_LIVE_FILE) {
	await writeFile(process.env.CONNPASS_LIVE_FILE, JSON.stringify(fetched));
}

const before = await readEvents();
const after = mergeEvents(before, fetched);
if (JSON.stringify(before) === JSON.stringify(after)) {
	console.log('data/events.json に変更はありません。');
} else {
	await writeJson(EVENTS_FILE, { events: after });
	console.log('data/events.json を更新しました。');
}
