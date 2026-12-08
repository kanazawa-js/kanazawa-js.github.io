// events.yml のどこかの手順が失敗したとき、Discord の #通知 に知らせる。
// connpass の API キーの失効や API の変更で取得が止まっても、告知が出ないまま気づかないことを防ぐ。
import { postToDiscord } from './lib/discord.mjs';

const webhook = process.env.DISCORD_WEBHOOK_NOTIFY;
const runUrl = process.env.RUN_URL ?? '';
const message = [
	'⚠️ イベントの自動処理（connpass の取得・告知・リマインド）が失敗しました。',
	'今日の告知やリマインドが出ていない可能性があります。ログを確認してください。',
	runUrl,
]
	.filter(Boolean)
	.join('\n');

if (!webhook) {
	console.log(`[失敗の通知：Webhook未設定のため投稿しません]\n${message}`);
} else {
	await postToDiscord(webhook, message);
}
