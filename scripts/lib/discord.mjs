/**
 * Discord の Webhook にメッセージを投稿する。メンションは無効にする。
 * @param {string} webhookUrl
 * @param {string} content
 * @param {typeof fetch} [fetchImpl]
 */
export async function postToDiscord(webhookUrl, content, fetchImpl = fetch) {
	const response = await fetchImpl(webhookUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
	});
	if (!response.ok) {
		throw new Error(`Discord への投稿に失敗しました: ${response.status} ${await response.text()}`);
	}
}
