import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	daysUntil,
	eventFee,
	eventLimit,
	feeFromDescription,
	formatEventSchedule,
	formatListDate,
	formatPostDate,
	limitFromDescription,
	mergeEvents,
	splitEvents,
} from '../src/lib/events.mjs';

const event = (/** @type {Record<string, any>} */ overrides) => ({
	id: 1,
	title: 'Kanazawa.js #39',
	url: 'https://kanazawajs.connpass.com/event/1/',
	started_at: '2027-01-23T11:00:00+09:00',
	ended_at: '2027-01-23T13:30:00+09:00',
	...overrides,
});

test('開催日までの日数は、UTCで動くCIでも日本時間の暦日で数える', () => {
	// UTC 1/22 15:30 = 日本時間 1/23 0:30 なので当日
	assert.equal(daysUntil('2027-01-23T11:00:00+09:00', new Date('2027-01-22T15:30:00Z')), 0);
	// UTC 1/22 14:00 = 日本時間 1/22 23:00 なので前日
	assert.equal(daysUntil('2027-01-23T11:00:00+09:00', new Date('2027-01-22T14:00:00Z')), 1);
	assert.equal(daysUntil('2027-01-23T11:00:00+09:00', new Date('2027-01-02T00:00:00Z')), 21);
});

test('イベントの日時を日本時間で表示する', () => {
	assert.equal(formatEventSchedule(event({})), '2027年1月23日(土) 11:00〜13:30');
});

test('記事の日付はfrontmatterの日付を表示する（#128）', () => {
	assert.equal(formatPostDate(new Date('2020-08-29')), '2020.08.29');
});

test('イベント一覧の日付は曜日つきで、日本時間の暦日で表示する', () => {
	assert.equal(formatListDate('2024-08-31T23:30:00+09:00'), '2024.08.31（土）');
});

test('開催予定と過去に分け、中止になったイベントは出さない', () => {
	const now = new Date('2027-01-01T00:00:00Z');
	const { upcoming, past } = splitEvents(
		[
			event({ id: 1, started_at: '2027-02-20T11:00:00+09:00', ended_at: '2027-02-20T13:00:00+09:00' }),
			event({ id: 2 }),
			event({ id: 3, open_status: 'cancelled' }),
			event({ id: 4, started_at: '2024-08-31T14:00:00+09:00', ended_at: '2024-08-31T17:00:00+09:00' }),
		],
		now,
	);
	assert.deepEqual(upcoming.map((e) => e.id), [2, 1]);
	assert.deepEqual(past.map((e) => e.id), [4]);
});

test('参加費など API にない項目は、取得し直しても手で書いた値を残す', () => {
	const merged = mergeEvents([event({ id: 1, fee: '無料', title: '古いタイトル' })], [event({ id: 1, title: '新しいタイトル' })]);
	assert.equal(merged[0].fee, '無料');
	assert.equal(merged[0].title, '新しいタイトル');
});

test('APIの取得結果で上書きし、参加者数など日々変わる値は保存しない', () => {
	const merged = mergeEvents(
		[event({ id: 1, title: '古いタイトル', started_at: '2024-08-31T14:00:00+09:00' })],
		[
			{ ...event({ id: 1, title: '新しいタイトル', started_at: '2024-08-31T14:00:00+09:00' }), accepted: 10, description: '<p>長文</p>' },
			{ ...event({ id: 2 }), accepted: 3, catch: '' },
		],
	);
	assert.deepEqual(merged.map((e) => e.id), [2, 1]);
	assert.equal(merged[1].title, '新しいタイトル');
	assert.equal('accepted' in merged[0], false);
	assert.equal('description' in merged[1], false);
	assert.equal('catch' in merged[0], false);
});

test('参加費は connpass の説明文から読み取り、手で書いた値を優先する', () => {
	assert.equal(feeFromDescription('<ul><li>日時：1月23日</li><li>参加費：無料</li></ul>'), '無料');
	assert.equal(feeFromDescription('<p>定員 15人<br>参加費: 1,000円（懇親会代）</p>'), '1,000円（懇親会代）');
	assert.equal(feeFromDescription('<p>参加費についてはお問い合わせください</p>'), undefined);
	assert.equal(feeFromDescription(undefined), undefined);

	const [fromConnpass] = mergeEvents([], [event({ description: '<li>参加費：無料</li>' })]);
	assert.equal(eventFee(fromConnpass), '無料');
	const [manual] = mergeEvents([event({ fee: '500円' })], [event({ description: '<li>参加費：無料</li>' })]);
	assert.equal(eventFee(manual), '500円');
});

test('定員は API の limit が null のとき説明文から補い、API の値や手書きの値を優先する', () => {
	const meetup39Html =
		'<ul><li>日時：2027/01/23（土）11:00〜13:30（受付開始 10:40）</li>' +
		'<li>定員：15人（LT枠5人・一般枠10人／オフライン開催のみ、配信なし）</li>' +
		'<li>参加費：無料</li></ul>';

	assert.equal(limitFromDescription(meetup39Html), 15);
	assert.equal(limitFromDescription('<p>定員: 15名</p>'), 15);
	assert.equal(limitFromDescription('<p><strong>定員</strong>：２０人</p>'), 20);
	assert.equal(limitFromDescription('<p>定員：0人</p>'), undefined);
	assert.equal(limitFromDescription('<p>定員：LT枠5人・一般枠10人</p>'), undefined);
	assert.equal(limitFromDescription('<p>定員についてはお問い合わせください</p>'), undefined);
	assert.equal(limitFromDescription(undefined), undefined);

	const [fromDescription] = mergeEvents([], [event({ id: 416660, limit: null, description: meetup39Html })]);
	assert.equal('limit' in fromDescription, false);
	assert.equal(fromDescription.connpass_limit, 15);
	assert.equal(eventLimit(fromDescription), 15);

	const [apiWins] = mergeEvents([], [event({ id: 416660, limit: 20, description: meetup39Html })]);
	assert.equal(eventLimit(apiWins), 20);

	const [manualWins] = mergeEvents(
		[event({ id: 416660, limit: 25 })],
		[event({ id: 416660, limit: null, description: meetup39Html })],
	);
	assert.equal(eventLimit(manualWins), 25);
});
