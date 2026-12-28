import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ConnpassApiError, fetchGroupEvents } from '../scripts/lib/connpass.mjs';
import {
	buildPrepIssue,
	buildReminder,
	buildReport,
	dueReminder,
	eventMarker,
	renderTemplate,
	uncheckedTasks,
} from '../scripts/lib/messages.mjs';
import { normalizeEvent } from '../src/lib/events.mjs';

const event = {
	id: 327999,
	title: 'Kanazawa.js #39 ~ 2027 新年LT会 ~',
	url: 'https://kanazawajs.connpass.com/event/327999/',
	started_at: '2027-01-23T11:00:00+09:00',
	ended_at: '2027-01-23T13:30:00+09:00',
	place: 'DMM 金沢事業所',
	limit: 20,
};

test('値が空の項目を含む行は削除し、期限の日付を埋める', () => {
	const text = renderTemplate('{{title}}\n{{catch}}\n定員 {{limit}}\n期限 {{due:21}}', event);
	assert.equal(text, 'Kanazawa.js #39 ~ 2027 新年LT会 ~\n定員 20人\n期限 1月2日(土)');
});

test('参加費は手で書いたときだけ載せる', () => {
	const template = '定員 {{limit}}\n参加費 {{fee}}';
	assert.equal(renderTemplate(template, event), '定員 20人');
	assert.equal(renderTemplate(template, { ...event, fee: '無料' }), '定員 20人\n参加費 無料');
});

test('テンプレートの未知の項目はエラーにする', () => {
	assert.throws(() => renderTemplate('{{unknown}}', event), /unknown/u);
});

test('準備IssueはIssueテンプレートから作り、二重作成防止の目印を入れる', async () => {
	const template = await readFile(new URL('../.github/ISSUE_TEMPLATE/meetup-prep.md', import.meta.url), 'utf8');
	const issue = buildPrepIssue(template, event);
	assert.equal(issue.title, 'Kanazawa.js #39 ~ 2027 新年LT会 ~ 準備');
	assert.ok(issue.body.startsWith(eventMarker(event.id)));
	assert.ok(issue.body.includes('3週間前（1月2日(土)まで）'));
	assert.equal(issue.body.includes('{{'), false);
});

test('未完了のチェック項目だけを見出しつきで取り出す', () => {
	const tasks = uncheckedTasks('## 3週間前\n- [x] 済み\n- [ ] 告知する\n  - 補足\n## 当日\n- [ ] 受付');
	assert.deepEqual(tasks, [
		{ section: '3週間前', text: '告知する' },
		{ section: '当日', text: '受付' },
	]);
});

test('リマインドは決まった日に一度だけ出す', () => {
	const twoDaysBefore = new Date('2027-01-21T00:00:00Z');
	assert.equal(dueReminder(event, [], twoDaysBefore), 2);
	assert.equal(dueReminder(event, [2], twoDaysBefore), null);
	assert.equal(dueReminder(event, [], new Date('2027-01-20T00:00:00Z')), null);
});

test('2日前のリマインドには天候の確認を入れ、未完了の項目を並べる', () => {
	const body = Array.from({ length: 12 }, (_, i) => `- [ ] 作業${i + 1}`).join('\n');
	const message = buildReminder({
		event,
		days: 2,
		issue: { html_url: 'https://github.com/kanazawa-js/kanazawa-js.github.io/issues/140', body },
		accepted: 12,
	});
	assert.match(message, /あと2日/u);
	assert.match(message, /申込 12／定員20人/u);
	assert.match(message, /天候/u);
	assert.match(message, /未完了 12件/u);
	assert.match(message, /ほか2件/u);
});

test('API の limit が null でも説明文の定員を告知・準備Issue・リマインドに載せ、API 値があれば優先する', async () => {
	const announceTemplate = await readFile(new URL('../.github/discord/announce.md', import.meta.url), 'utf8');
	const issueTemplate = await readFile(new URL('../.github/ISSUE_TEMPLATE/meetup-prep.md', import.meta.url), 'utf8');
	const meetup39 = normalizeEvent({
		id: 416660,
		title: 'Kanazawa.js #39 ~ 2027 新年LT会 ~',
		catch: '久しぶりのオフライン開催！ LT とランチ懇親会で新年を始めよう',
		url: 'https://kanazawajs.connpass.com/event/416660/',
		started_at: '2027-01-23T11:00:00+09:00',
		ended_at: '2027-01-23T13:30:00+09:00',
		place: 'DMM 金沢事業所',
		address: '〒921-8044 石川県金沢市米泉町10丁目1-152',
		limit: null,
		description:
			'<ul><li>定員：15人（LT枠5人・一般枠10人／オフライン開催のみ、配信なし）</li><li>参加費：無料</li></ul>',
	});

	const announce = renderTemplate(announceTemplate, meetup39);
	assert.match(announce, /^👥 定員 15人$/mu);
	assert.match(announce, /^💴 参加費 無料$/mu);

	const issue = buildPrepIssue(issueTemplate, meetup39);
	assert.match(issue.body, /^- 定員: 15人$/mu);

	assert.match(buildReminder({ event: meetup39, days: 7, accepted: 8 }), /👥 申込 8／定員15人/u);
	assert.match(buildReminder({ event: { ...meetup39, limit: 20 }, days: 7, accepted: 8 }), /👥 申込 8／定員20人/u);
	assert.match(
		buildReminder({ event: { ...meetup39, connpass_limit: undefined }, days: 7, accepted: 8 }),
		/^👥 申込 8人$/mu,
	);
});

test('connpassの取得は件数が尽きるまでページを進め、間隔を空ける', async () => {
	/** @type {string[]} */
	const requested = [];
	let waits = 0;
	const pages = [
		{ results_returned: 100, results_available: 150, events: Array(100).fill({ id: 1 }) },
		{ results_returned: 50, results_available: 150, events: Array(50).fill({ id: 2 }) },
	];
	const events = await fetchGroupEvents({
		apiKey: 'test',
		subdomain: 'kanazawajs',
		fetchImpl: /** @type {any} */ (
			async (/** @type {URL} */ url, /** @type {any} */ init) => {
				requested.push(url.searchParams.get('start') ?? '');
				assert.equal(init.headers['X-API-Key'], 'test');
				return { ok: true, json: async () => pages.shift() };
			}
		),
		wait: async () => {
			waits++;
		},
	});
	assert.equal(events.length, 150);
	assert.deepEqual(requested, ['1', '101']);
	assert.equal(waits, 1);
});

test('connpassのエラーは再試行せず、キーの失効と回数超過を見分けて知らせる', async () => {
	for (const [status, pattern] of [
		[401, /CONNPASS_API_KEY を更新/u],
		[429, /再試行はせず/u],
	]) {
		let calls = 0;
		await assert.rejects(
			fetchGroupEvents({
				apiKey: 'test',
				subdomain: 'kanazawajs',
				fetchImpl: /** @type {any} */ (
					async () => {
						calls++;
						return { ok: false, status, text: async () => '' };
					}
				),
				wait: async () => {},
			}),
			(/** @type {any} */ error) => error instanceof ConnpassApiError && error.status === status && pattern.test(error.message),
		);
		assert.equal(calls, 1);
	}
});

test('申込状況は開催前のイベントを開催日の近い順に並べ、前日比と受付開始前の表示を付ける', () => {
	const now = new Date('2026-12-29T00:00:00Z'); // 9:00 JST
	const open = { ...event, open_status: 'open', accepted: 12, waiting: 1, limit: 30 };
	const later = { ...event, id: 2, title: '次回', url: 'https://kanazawajs.connpass.com/event/2/', started_at: '2027-02-20T11:00:00+09:00', ended_at: undefined, open_status: 'preopen', accepted: 0, waiting: 0, limit: null };
	const closed = { ...event, id: 3, open_status: 'close', accepted: 5, waiting: 0 };
	const text = buildReport({ events: [later, closed, open], previous: { [event.id]: { accepted: 9, waiting: 1 } }, now });
	assert.equal(
		text,
		[
			'📊 connpass 申込状況（12月29日(火) 09:00 時点）',
			'',
			'**Kanazawa.js #39 ~ 2027 新年LT会 ~**（1月23日(土)・あと25日）',
			'👥 参加 12／定員30人（前日比 +3）　補欠 1人（前日比 ±0）',
			'<https://kanazawajs.connpass.com/event/327999/>',
			'',
			'**次回**（2月20日(土)・あと53日・受付開始前）',
			'👥 参加 0人　補欠 0人',
			'<https://kanazawajs.connpass.com/event/2/>',
		].join('\n'),
	);
});

test('開催前のイベントがなければ申込状況は投稿しない', () => {
	const now = new Date('2026-12-29T00:00:00Z');
	assert.equal(buildReport({ events: [{ ...event, open_status: 'close' }], previous: null, now }), null);
	assert.equal(buildReport({ events: [{ ...event, open_status: 'open', started_at: '2026-12-01T11:00:00+09:00', ended_at: '2026-12-01T13:30:00+09:00' }], previous: null, now }), null);
});

test('申込状況に準備Issueの未完了の項目を添え、多いときは5件までにする', () => {
	const now = new Date('2026-12-29T00:00:00Z');
	const open = { ...event, open_status: 'open', accepted: 1, waiting: 0 };
	const body = ['## 会場', '- [x] 会場を予約', '- [ ] 机の配置を決める', '## 告知', ...Array.from({ length: 6 }, (_, i) => `- [ ] 告知${i + 1}`)].join('\n');
	const url = 'https://github.com/kanazawa-js/kanazawa-js.github.io/issues/138';
	const lines = (issue) => buildReport({ events: [open], issues: { [event.id]: issue }, now }).split('\n').slice(5);
	assert.deepEqual(lines({ html_url: url, body, state: 'open' }), [
		`📝 準備Issue：未完了 7件 <${url}>`,
		'・机の配置を決める（会場）',
		'・告知1（告知）',
		'・告知2（告知）',
		'・告知3（告知）',
		'・告知4（告知）',
		'・ほか2件',
	]);
	assert.deepEqual(lines({ html_url: url, body: '- [x] 済み', state: 'open' }), [`📝 準備Issue：未完了の項目はありません 🎉 <${url}>`]);
	assert.deepEqual(lines({ html_url: url, body, state: 'closed' }), [`📝 準備Issue：クローズ済み <${url}>`]);
});
