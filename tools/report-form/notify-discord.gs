/**
 * 行動規範の報告フォーム（Google フォーム）に回答が届いたら、Discord の #通知 に「届いたこと」だけを知らせる。
 *
 * 報告には当事者の情報が含まれるため、内容は Discord に載せない。内容はフォームの回答画面で確認する
 * （回答画面を開けるのは、フォームの編集権限を持つ運営メンバーだけ）。
 * メールでの通知は、フォームの「回答」タブ →「新しい回答についてのメール通知を受け取る」で、運営メンバーそれぞれが設定する。
 *
 * 設定手順は README の「行動規範の報告フォーム」を参照。
 * Webhook の URL はこのファイルに書かず、スクリプト プロパティ DISCORD_WEBHOOK_URL に登録する。
 */
function onFormSubmit() {
	const webhookUrl = PropertiesService.getScriptProperties().getProperty('DISCORD_WEBHOOK_URL');
	if (!webhookUrl) throw new Error('スクリプト プロパティ DISCORD_WEBHOOK_URL が未設定です');

	const responsesUrl = FormApp.getActiveForm().getEditUrl().replace(/\/edit.*$/, '/edit#responses');
	const content = [
		'📮 行動規範の報告フォームに、新しい報告が1件届きました。',
		'内容はフォームの回答画面で確認してください（運営メンバーだけが開けます）。',
		responsesUrl,
	].join('\n');

	UrlFetchApp.fetch(webhookUrl, {
		method: 'post',
		contentType: 'application/json',
		payload: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
	});
}
