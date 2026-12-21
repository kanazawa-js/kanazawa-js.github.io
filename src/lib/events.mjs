// サイト表示と GitHub Actions のスクリプトで共通に使うイベント処理。
// CI は UTC で動くため、日付の計算と表示はすべて日本時間で行う。

const TIME_ZONE = 'Asia/Tokyo';
const DAY_MS = 86_400_000;

/**
 * @typedef {object} KzjsEvent
 * @property {number} id connpass のイベントID
 * @property {string} title
 * @property {string} [catch]
 * @property {string} url
 * @property {string} started_at ISO-8601（+09:00）
 * @property {string} [ended_at]
 * @property {string} [place]
 * @property {string} [address]
 * @property {number} [limit] connpass API の定員、または手で書く場合の値。connpass_limit より優先する
 * @property {number} [connpass_limit] connpass の説明文の「定員：〜人」の行から読み取った定員
 * @property {string} [open_status] preopen / open / close / cancelled
 * @property {string} [published_at]
 * @property {string} [hash_tag]
 * @property {string} [fee] 参加費を手で書く場合の値（例：無料、1,000円）。connpass_fee より優先する
 * @property {string} [connpass_fee] connpass の説明文の「参加費：〜」の行から読み取った参加費
 */

// data/events.json に保存する項目。参加者数など毎日変わる値は保存しない（不要なコミットを防ぐため）。
const STORED_KEYS = [
	'id',
	'title',
	'catch',
	'url',
	'started_at',
	'ended_at',
	'place',
	'address',
	'limit',
	'open_status',
	'published_at',
	'hash_tag',
];

/**
 * connpass API v2 のイベントを、保存用の形にそろえる。
 * @param {Record<string, any>} event
 * @returns {KzjsEvent}
 */
export function normalizeEvent(event) {
	/** @type {Record<string, unknown>} */
	const result = {};
	for (const key of STORED_KEYS) {
		const value = event[key];
		if (value !== undefined && value !== null && value !== '') result[key] = value;
	}
	const connpassFee = feeFromDescription(event.description);
	if (connpassFee) result.connpass_fee = connpassFee;
	const connpassLimit = limitFromDescription(event.description);
	if (connpassLimit) result.connpass_limit = connpassLimit;
	return /** @type {KzjsEvent} */ (result);
}

/**
 * connpass の説明文（HTML）を、行ごとのプレーンテキストに変える。
 * @param {string} html
 */
function descriptionToText(html) {
	return html
		.replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div)\b[^>]*>/giu, '\n')
		.replace(/<[^>]+>/gu, '')
		.replace(/&nbsp;/gu, ' ')
		.replace(/&amp;/gu, '&');
}

/**
 * connpass の説明文（HTML）から「参加費：無料」のような行を探し、値を返す。
 * 参加費は connpass API の項目にないため、説明文に書いた値を使う。
 * @param {unknown} html
 * @returns {string | undefined}
 */
export function feeFromDescription(html) {
	if (typeof html !== 'string') return undefined;
	const text = descriptionToText(html);
	const match = /参加費\s*[:：]\s*([^\n]+)/u.exec(text);
	const value = match?.[1].trim();
	return value && value.length <= 40 ? value : undefined;
}

/**
 * 表示する参加費。手で書いた値を優先し、なければ connpass の説明文から読み取った値を使う。
 * @param {KzjsEvent} event
 */
export function eventFee(event) {
	return event.fee ?? event.connpass_fee;
}

/**
 * connpass の説明文（HTML）から「定員：15人」のような行を探し、人数（正の整数）を返す。
 * 上限なしの参加枠があると connpass API の limit が null になるため、説明文の値で補う。
 * @param {unknown} html
 * @returns {number | undefined}
 */
export function limitFromDescription(html) {
	if (typeof html !== 'string') return undefined;
	const text = descriptionToText(html).replace(/[０-９]/gu, (c) =>
		String.fromCharCode(c.charCodeAt(0) - 0xfee0),
	);
	const match = /定員\s*[:：]\s*([1-9]\d{0,4})\s*(?:人|名)/u.exec(text);
	return match ? Number(match[1]) : undefined;
}

/**
 * 表示する定員。connpass API の値（または手で書いた値）を優先し、なければ説明文から読み取った値を使う。
 * @param {KzjsEvent} event
 */
export function eventLimit(event) {
	return event.limit ?? event.connpass_limit;
}

/**
 * 既存のイベント一覧に API の取得結果を重ねる。同じIDは API の値で上書きし、開催日の新しい順に並べる。
 * 参加費など API にない項目は、手で書いた値を残す。
 * @param {KzjsEvent[]} existing
 * @param {Record<string, any>[]} fetched
 */
export function mergeEvents(existing, fetched) {
	const byId = new Map(existing.map((event) => [event.id, event]));
	for (const event of fetched) {
		byId.set(event.id, { ...byId.get(event.id), ...normalizeEvent(event) });
	}
	return [...byId.values()].sort(
		(a, b) => Date.parse(b.started_at) - Date.parse(a.started_at) || b.id - a.id,
	);
}

/**
 * 日本時間の暦日を YYYY-MM-DD で返す。
 * @param {string | number | Date} date
 */
export function jstDateKey(date) {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: TIME_ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(new Date(date));
}

/**
 * 日本時間の暦日で、now から開催日まで何日あるか（当日は0、前日は1）。
 * @param {string} startedAt
 * @param {Date} [now]
 */
export function daysUntil(startedAt, now = new Date()) {
	/** @param {string} key */
	const toUtcMidnight = (key) => Date.parse(`${key}T00:00:00Z`);
	return Math.round(
		(toUtcMidnight(jstDateKey(startedAt)) - toUtcMidnight(jstDateKey(now))) / DAY_MS,
	);
}

/**
 * 日本時間の日付を「2027年1月23日(土)」の形で返す。withYear が false なら年を省く。
 * @param {string | number | Date} date
 * @param {{ withYear?: boolean }} [options]
 */
export function formatJstDate(date, { withYear = true } = {}) {
	/** @type {Record<string, string>} */
	const parts = {};
	for (const part of new Intl.DateTimeFormat('ja-JP', {
		timeZone: TIME_ZONE,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		weekday: 'short',
	}).formatToParts(new Date(date))) {
		parts[part.type] = part.value;
	}
	const year = withYear ? `${parts.year}年` : '';
	return `${year}${parts.month}月${parts.day}日(${parts.weekday})`;
}

/**
 * 開催日から n 日前の日付を「1月2日(土)」の形で返す。
 * @param {string} startedAt
 * @param {number} daysBefore
 */
export function formatDueDate(startedAt, daysBefore) {
	return formatJstDate(Date.parse(startedAt) - daysBefore * DAY_MS, { withYear: false });
}

/**
 * 日本時間の時刻を「11:00」の形で返す。
 * @param {string} iso
 */
export function formatJstTime(iso) {
	return new Intl.DateTimeFormat('ja-JP', {
		timeZone: TIME_ZONE,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	}).format(new Date(iso));
}

/**
 * 「2027年1月23日(土) 11:00〜13:30」の形で返す。
 * @param {Pick<KzjsEvent, 'started_at' | 'ended_at'>} event
 */
export function formatEventSchedule(event) {
	const end = event.ended_at ? `〜${formatJstTime(event.ended_at)}` : '';
	return `${formatJstDate(event.started_at)} ${formatJstTime(event.started_at)}${end}`;
}

/**
 * 一覧で使う日付を「2020.08.29」の形で返す。
 * @param {string | number | Date} date
 */
export function formatPostDate(date) {
	return jstDateKey(date).replaceAll('-', '.');
}

/**
 * 日本時間の曜日を「土」の形で返す。
 * @param {string | number | Date} date
 */
export function jstWeekday(date) {
	return new Intl.DateTimeFormat('ja-JP', { timeZone: TIME_ZONE, weekday: 'short' }).format(new Date(date));
}

/**
 * イベント一覧で使う日付を「2024.08.31（土）」の形で返す。
 * @param {string | number | Date} date
 */
export function formatListDate(date) {
	return `${formatPostDate(date)}（${jstWeekday(date)}）`;
}

/**
 * 中止・終了しておらず、まだ終わっていないイベントか。
 * @param {KzjsEvent} event
 * @param {Date} [now]
 */
export function isUpcoming(event, now = new Date()) {
	if (event.open_status === 'cancelled' || event.open_status === 'close') return false;
	return Date.parse(event.ended_at ?? event.started_at) > now.getTime();
}

/**
 * 開催予定（開催日の近い順）と過去（新しい順）に分ける。中止になったイベントはどちらにも入れない。
 * @param {KzjsEvent[]} events
 * @param {Date} [now]
 */
export function splitEvents(events, now = new Date()) {
	const upcoming = events
		.filter((event) => isUpcoming(event, now))
		.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
	const past = events
		.filter((event) => event.open_status !== 'cancelled' && !isUpcoming(event, now))
		.sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
	return { upcoming, past };
}
