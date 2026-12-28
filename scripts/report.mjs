// 参加募集中のイベントの申込状況（参加者数・補欠数と前日比）と準備Issueの未完了の項目を、Discord の #通知 に毎朝投稿する。
// connpass API は呼ばず、同じ実行で fetch-events.mjs が取得した結果（CONNPASS_LIVE_FILE）を使う。
// 前日の値は REPORT_STATE_FILE に読み書きし、ワークフロー側で Actions のキャッシュに残す（data/ にはコミットしない）。
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { postToDiscord } from './lib/discord.mjs';
import { createGitHubClient } from './lib/github.mjs';
import { buildReport, reportSnapshot } from './lib/messages.mjs';
import { getMode, readState, sampleEvent } from './lib/state.mjs';

const mode = getMode();
const now = new Date();
const webhook = mode === 'test' ? process.env.DISCORD_WEBHOOK_TEST : process.env.DISCORD_WEBHOOK_NOTIFY;
const stateFile = process.env.REPORT_STATE_FILE;
const github =
	process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY
		? createGitHubClient({ token: process.env.GITHUB_TOKEN, repository: process.env.GITHUB_REPOSITORY })
		: null;

/** @param {string | undefined} file */
async function readJsonIfExists(file) {
	if (!file) return null;
	try {
		return JSON.parse(await readFile(file, 'utf8'));
	} catch {
		return null;
	}
}

const live = await readJsonIfExists(process.env.CONNPASS_LIVE_FILE);
if (!Array.isArray(live)) {
	console.log('connpass から取得していないため、申込状況は投稿しません。');
	process.exit(0);
}

const previous = (await readJsonIfExists(stateFile))?.events ?? null;

// 各イベントの準備Issueを読み、未完了の項目を添える。読めなくても申込状況は投稿する
/** @type {Record<string, any>} */
const issues = {};
const automation = await readState();
for (const event of live) {
	const number = automation.events[event.id]?.issue_number;
	if (!number || !github) continue;
	issues[event.id] = await github.getIssue(number).catch((error) => {
		console.warn(`準備Issue #${number} を取得できませんでした: ${error.message}`);
		return null;
	});
}

let message = buildReport({ events: live, previous, issues, now });
// テストで募集中のイベントがないときは、見本のイベントで試す
if (!message && mode === 'test') {
	message = buildReport({ events: [{ ...sampleEvent(now), open_status: 'open', accepted: 0, waiting: 0 }], previous: null, now });
}

if (!message) {
	console.log('参加募集中のイベントはありません。');
} else if (mode === 'dry-run' || !webhook) {
	console.log(`[申込状況${webhook ? '（dry-run）' : '：Webhook未設定のため投稿しません'}]\n${message}\n`);
} else {
	await postToDiscord(webhook, message);
	console.log('申込状況を投稿しました。');
}

if (mode === 'normal' && stateFile) {
	await writeFile(stateFile, JSON.stringify({ checked_at: now.toISOString(), events: reportSnapshot(live) }));
	if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'saved=true\n');
}
