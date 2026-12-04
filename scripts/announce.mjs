// 開催予定のイベントのうち未告知のものについて、Discord の #お知らせ に告知し、準備Issueを作る。
import { readFile } from 'node:fs/promises';
import { isUpcoming } from '../src/lib/events.mjs';
import { postToDiscord } from './lib/discord.mjs';
import { createGitHubClient } from './lib/github.mjs';
import { buildPrepIssue, eventMarker, PREP_LABEL, renderTemplate } from './lib/messages.mjs';
import { getMode, readEvents, readState, sampleEvent, STATE_FILE, writeJson } from './lib/state.mjs';

const mode = getMode();
const now = new Date();
const announceTemplate = await readFile(new URL('../.github/discord/announce.md', import.meta.url), 'utf8');
const issueTemplate = await readFile(new URL('../.github/ISSUE_TEMPLATE/meetup-prep.md', import.meta.url), 'utf8');

const webhook = mode === 'test' ? process.env.DISCORD_WEBHOOK_TEST : process.env.DISCORD_WEBHOOK_ANNOUNCE;
const github =
	mode === 'normal' && process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY
		? createGitHubClient({ token: process.env.GITHUB_TOKEN, repository: process.env.GITHUB_REPOSITORY })
		: null;

const state = await readState();
const upcoming = (await readEvents())
	.filter((event) => isUpcoming(event, now))
	.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
// テストでは告知済みかどうかに関係なく、直近のイベント1件（なければ見本のイベント）で試す
const targets = mode === 'test' ? [upcoming[0] ?? sampleEvent(now)] : upcoming;

if (targets.length === 0) console.log('開催予定のイベントはありません。');

/** @type {any[] | null} */
let prepIssues = null;

for (const event of targets) {
	const eventState = (state.events[event.id] ??= {});
	const announced = mode !== 'test' && eventState.announced_at;

	if (!announced) {
		const message = renderTemplate(announceTemplate, event);
		if (mode === 'dry-run' || !webhook) {
			console.log(`[告知${webhook ? '（dry-run）' : '：Webhook未設定のため投稿しません'}] ${event.title}\n${message}\n`);
		} else {
			await postToDiscord(webhook, message);
			console.log(`Discord に告知しました: ${event.title}`);
			if (mode === 'normal') {
				eventState.announced_at = now.toISOString();
				// 後続の処理が失敗しても二重に告知しないよう、その都度保存する
				await writeJson(STATE_FILE, state);
			}
		}
	}

	if (!eventState.issue_number) {
		const issue = buildPrepIssue(issueTemplate, event);
		if (!github) {
			console.log(`[準備Issue：${mode}のため作成しません] ${issue.title}\n${issue.body}\n`);
			continue;
		}
		await github.ensureLabel(PREP_LABEL, '6B46C1', 'イベントごとの準備タスク');
		prepIssues ??= await github.listIssuesByLabel(PREP_LABEL);
		const existing = prepIssues.find((candidate) => candidate.body?.includes(eventMarker(event.id)));
		const created = existing ?? (await github.createIssue(issue));
		eventState.issue_number = created.number;
		await writeJson(STATE_FILE, state);
		console.log(`${existing ? '既存の' : ''}準備Issue #${created.number}: ${created.html_url}`);
	}
}
