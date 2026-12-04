const API_URL = 'https://connpass.com/api/v2/events/';
// フリープランの制限（12秒に1リクエスト）を守る
const REQUEST_INTERVAL_MS = 12_500;
const PAGE_SIZE = 100;

/**
 * connpass API v2 から、指定グループのイベントを全件取得する。
 * @param {{ apiKey: string, subdomain: string, fetchImpl?: typeof fetch, wait?: (ms: number) => Promise<void> }} options
 * @returns {Promise<Record<string, any>[]>}
 */
export async function fetchGroupEvents({
	apiKey,
	subdomain,
	fetchImpl = fetch,
	wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
	/** @type {Record<string, any>[]} */
	const events = [];
	let start = 1;
	for (;;) {
		const url = new URL(API_URL);
		url.searchParams.set('subdomain', subdomain);
		url.searchParams.set('order', '3');
		url.searchParams.set('count', String(PAGE_SIZE));
		url.searchParams.set('start', String(start));
		const response = await fetchImpl(url, {
			headers: { 'X-API-Key': apiKey, 'User-Agent': 'kanazawa-js.github.io' },
		});
		if (!response.ok) {
			throw new Error(`connpass API がエラーを返しました: ${response.status} ${await response.text()}`);
		}
		const body = await response.json();
		events.push(...body.events);
		start += body.results_returned;
		if (body.results_returned === 0 || start > body.results_available) return events;
		await wait(REQUEST_INTERVAL_MS);
	}
}
