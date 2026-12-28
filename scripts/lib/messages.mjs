import {
	daysUntil,
	eventFee,
	eventLimit,
	formatDueDate,
	formatEventSchedule,
	formatJstDate,
	formatJstTime,
	isUpcoming,
} from '../../src/lib/events.mjs';

export const PREP_LABEL = 'meetup-prep';
// 開催日の何日前にリマインドするか（2日前は天候による延期判断のため）
export const REMINDER_DAYS = [21, 14, 7, 2, 1, 0];
const MAX_LISTED_TASKS = 10;
// 毎朝の申込状況では短く保つため、未完了の項目は少なめに載せる
const MAX_REPORT_TASKS = 5;

/** @typedef {import('../../src/lib/events.mjs').KzjsEvent} KzjsEvent */

/**
 * 「{{name}}」「{{due:21}}」を埋める。値が空の項目を含む行は、行ごと削除する。
 * @param {string} template
 * @param {KzjsEvent} event
 */
export function renderTemplate(template, event) {
	const limit = eventLimit(event);
	/** @type {Record<string, string>} */
	const values = {
		id: String(event.id),
		title: event.title,
		catch: event.catch ?? '',
		url: event.url,
		schedule: formatEventSchedule(event),
		place: [event.place, event.address && event.address !== event.place ? `（${event.address}）` : '']
			.filter(Boolean)
			.join(''),
		limit: limit ? `${limit}人` : '',
		fee: eventFee(event) ?? '',
		hash_tag: event.hash_tag ? `#${event.hash_tag}` : '',
	};
	return template
		.split('\n')
		.map((line) => {
			let empty = false;
			const rendered = line.replace(/\{\{\s*([\w:]+)\s*\}\}/gu, (_, key) => {
				const due = /^due:(\d+)$/u.exec(key);
				const value = due ? formatDueDate(event.started_at, Number(due[1])) : values[key];
				if (value === undefined) throw new Error(`テンプレートに未知の項目があります: {{${key}}}`);
				if (value === '') empty = true;
				return value;
			});
			return empty ? null : rendered;
		})
		.filter((line) => line !== null)
		.join('\n');
}

/**
 * Issue テンプレート（先頭の YAML 部分つき）から、タイトルと本文を作る。
 * @param {string} template
 * @param {KzjsEvent} event
 */
export function buildPrepIssue(template, event) {
	const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/u.exec(template);
	if (!match) throw new Error('Issue テンプレートの先頭に YAML 部分がありません');
	const title = /^title:\s*['"]?(.*?)['"]?\s*$/mu.exec(match[1])?.[1] ?? '{{title}} 準備';
	return {
		title: renderTemplate(title, event),
		body: renderTemplate(match[2].trimStart(), event),
		labels: [PREP_LABEL],
	};
}

/**
 * 準備Issueの本文に埋め込む目印。同じイベントの Issue を二重に作らないために使う。
 * @param {number} eventId
 */
export function eventMarker(eventId) {
	return `<!-- connpass-event-id: ${eventId} -->`;
}

/**
 * 準備Issueの本文から、未完了のチェック項目を見出しつきで取り出す。
 * @param {string} body
 */
export function uncheckedTasks(body) {
	/** @type {{ section: string, text: string }[]} */
	const tasks = [];
	let section = '';
	for (const line of body.split(/\r?\n/u)) {
		const heading = /^#{2,4}\s+(.+)$/u.exec(line);
		if (heading) section = heading[1].trim();
		const task = /^[-*]\s+\[ \]\s+(.+)$/u.exec(line);
		if (task) tasks.push({ section, text: task[1].trim() });
	}
	return tasks;
}

/**
 * 今日がリマインドする日なら「何日前か」を返す。投稿済みなら null。
 * @param {KzjsEvent} event
 * @param {number[]} reminded
 * @param {Date} now
 */
export function dueReminder(event, reminded, now) {
	const days = daysUntil(event.started_at, now);
	return REMINDER_DAYS.includes(days) && !reminded.includes(days) ? days : null;
}

/**
 * #通知 に投稿するリマインドの本文を作る。
 * @param {{ event: KzjsEvent, days: number, issue?: { html_url: string, body: string } | null, accepted?: number | null }} params
 */
export function buildReminder({ event, days, issue, accepted }) {
	const heading = days === 0 ? `📣 本日開催：${event.title}` : `⏰ ${event.title} まであと${days}日`;
	const lines = [heading, `📅 ${formatEventSchedule(event)}`, event.url];
	const limit = eventLimit(event);
	if (typeof accepted === 'number') {
		lines.push(`👥 申込 ${accepted}${limit ? `／定員${limit}` : ''}人`);
	}
	if (days === 2) {
		lines.push('❄️ 天候（大雪など）による延期の要否を確認してください。');
	}
	if (issue) {
		const tasks = uncheckedTasks(issue.body ?? '');
		lines.push('', `📝 準備Issue: ${issue.html_url}`);
		if (tasks.length === 0) {
			lines.push('未完了の項目はありません 🎉');
		} else {
			lines.push(`未完了 ${tasks.length}件:`);
			for (const task of tasks.slice(0, MAX_LISTED_TASKS)) {
				lines.push(`・${task.text}${task.section ? `（${task.section}）` : ''}`);
			}
			if (tasks.length > MAX_LISTED_TASKS) lines.push(`・ほか${tasks.length - MAX_LISTED_TASKS}件`);
		}
	}
	return lines.join('\n');
}

/**
 * 前日比の表記。前日の値がなければ空文字。
 * @param {number} value
 * @param {number | undefined} previous
 */
function dayOverDay(value, previous) {
	if (typeof previous !== 'number') return '';
	const diff = value - previous;
	return `（前日比 ${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)}）`;
}

/**
 * 準備Issueの残りの項目を、申込状況に添える行にする。
 * @param {{ html_url: string, body?: string | null, state?: string } | null | undefined} issue
 */
function reportIssueLines(issue) {
	if (!issue) return [];
	if (issue.state === 'closed') return [`📝 準備Issue：クローズ済み ${issue.html_url}`];
	const tasks = uncheckedTasks(issue.body ?? '');
	if (tasks.length === 0) return [`📝 準備Issue：未完了の項目はありません 🎉 ${issue.html_url}`];
	const lines = [`📝 準備Issue：未完了 ${tasks.length}件 ${issue.html_url}`];
	for (const task of tasks.slice(0, MAX_REPORT_TASKS)) {
		lines.push(`・${task.text}${task.section ? `（${task.section}）` : ''}`);
	}
	if (tasks.length > MAX_REPORT_TASKS) lines.push(`・ほか${tasks.length - MAX_REPORT_TASKS}件`);
	return lines;
}

/**
 * 開催前のイベント（受付開始前を含む。中止・終了は除く）について、#通知 に投稿する申込状況の本文を作る。対象がなければ null。
 * connpass API で取れるのはイベント全体の参加者数と補欠数だけで、参加枠ごとの内訳や参加者の名前は載せられない。
 * 準備Issueがあれば、未完了の項目も添えて対処もれに気づけるようにする。
 * @param {{ events: Record<string, any>[], previous?: Record<string, { accepted: number, waiting: number }> | null, issues?: Record<string, { html_url: string, body?: string | null, state?: string } | null>, now: Date }} params
 */
export function buildReport({ events, previous, issues = {}, now }) {
	const open = events
		.filter((event) => isUpcoming(event, now))
		.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
	if (open.length === 0) return null;

	const lines = [`📊 connpass 申込状況（${formatJstDate(now, { withYear: false })} ${formatJstTime(now.toISOString())} 時点）`];
	for (const event of open) {
		const days = daysUntil(event.started_at, now);
		const before = previous?.[event.id];
		const limit = eventLimit(event);
		const accepted = event.accepted ?? 0;
		const waiting = event.waiting ?? 0;
		lines.push(
			'',
			`**${event.title}**（${formatJstDate(event.started_at, { withYear: false })}・${days === 0 ? '本日開催' : `あと${days}日`}${event.open_status === 'preopen' ? '・受付開始前' : ''}）`,
			`👥 参加 ${accepted}${limit ? `／定員${limit}` : ''}人${dayOverDay(accepted, before?.accepted)}　補欠 ${waiting}人${dayOverDay(waiting, before?.waiting)}`,
			// Discord でリンクのプレビューを出さないよう <> で囲む
			`<${event.url}>`,
			...reportIssueLines(issues[event.id]).map((line) => line.replace(/(https:\/\/\S+)$/u, '<$1>')),
		);
	}
	return lines.join('\n');
}

/**
 * 翌日の前日比のために残す値。
 * @param {Record<string, any>[]} events
 */
export function reportSnapshot(events) {
	return Object.fromEntries(events.map((event) => [event.id, { accepted: event.accepted ?? 0, waiting: event.waiting ?? 0 }]));
}
