// 開催日の21・14・7・2・1日前と当日に、Discord の #通知 へ準備状況を投稿する。
import { readFile } from 'node:fs/promises';
import { isUpcoming } from '../src/lib/events.mjs';
import { postToDiscord } from './lib/discord.mjs';
import { createGitHubClient } from './lib/github.mjs';
import { buildReminder, dueReminder } from './lib/messages.mjs';
import { getMode, readEvents, readState, sampleEvent, STATE_FILE, writeJson } from './lib/state.mjs';

const mode = getMode();
const now = new Date();
const webhook = mode === 'test' ? process.env.DISCORD_WEBHOOK_TEST : process.env.DISCORD_WEBHOOK_NOTIFY;
const github =
	process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY
		? createGitHubClient({ token: process.env.GITHUB_TOKEN, repository: process.env.GITHUB_REPOSITORY })
		: null;

/** @type {Map<number, number>} */
const acceptedById = new Map();
if (process.env.CONNPASS_LIVE_FILE) {
	try {
		const live = JSON.parse(await readFile(process.env.CONNPASS_LIVE_FILE, 'utf8'));
		for (const event of live) acceptedById.set(event.id, event.accepted);
	} catch {
		// connpass から取得していない実行では参加者数を載せない
	}
}

const state = await readState();
const upcoming = (await readEvents())
	.filter((event) => isUpcoming(event, now))
	.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
// テストで開催予定のイベントがないときは、見本のイベントで試す
if (mode === 'test' && upcoming.length === 0) upcoming.push(sampleEvent(now));

let posted = 0;
for (const [index, event] of upcoming.entries()) {
	const eventState = (state.events[event.id] ??= {});
	const reminded = eventState.reminded ?? [];
	// テストでは日付に関係なく、直近のイベント1件で試す
	const days =
		mode === 'test'
			? index === 0
				? dueReminder(event, [], now) ?? 7
				: null
			: dueReminder(event, reminded, now);
	if (days === null) continue;

	const issue =
		eventState.issue_number && github
			? await github.getIssue(eventState.issue_number).catch((error) => {
					console.warn(`準備Issue #${eventState.issue_number} を取得できませんでした: ${error.message}`);
					return null;
				})
			: null;
	const message = buildReminder({ event, days, issue, accepted: acceptedById.get(event.id) });
	if (mode === 'dry-run' || !webhook) {
		console.log(`[リマインド${webhook ? '（dry-run）' : '：Webhook未設定のため投稿しません'}]\n${message}\n`);
		continue;
	}
	await postToDiscord(webhook, message);
	posted++;
	if (mode === 'normal') {
		eventState.reminded = [...reminded, days].sort((a, b) => b - a);
		// 後続の投稿が失敗しても二重に投稿しないよう、その都度保存する
		await writeJson(STATE_FILE, state);
	}
}

console.log(`リマインドを ${posted} 件投稿しました。`);
