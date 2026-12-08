const API_URL = 'https://connpass.com/api/v2/events/';
// フリープランの制限（12秒に1リクエスト、1日100リクエスト）を守る
const REQUEST_INTERVAL_MS = 12_500;
const PAGE_SIZE = 100;

/**
 * connpass API のエラー。status で原因を見分けられる。
 * connpass の案内に従い、エラーになっても再試行はしない（拒否されたリクエストも1日の回数に数えられるため）。
 */
export class ConnpassApiError extends Error {
	/** @param {number} status @param {string} detail */
	constructor(status, detail) {
		const hint =
			status === 401
				? 'API キーが無効です。connpass でキーの状態を確かめ、再発行したら Secret の CONNPASS_API_KEY を更新してください。'
				: status === 429
					? 'connpass API の利用回数の上限に達しました（12秒に1回、1日100回）。再試行はせず、次の実行で取得します。'
					: 'connpass API がエラーを返しました。';
		super(`${hint}（HTTP ${status}）${detail ? ` ${detail}` : ''}`);
		this.name = 'ConnpassApiError';
		this.status = status;
	}
}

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
			throw new ConnpassApiError(response.status, (await response.text()).slice(0, 200));
		}
		const body = await response.json();
		events.push(...body.events);
		start += body.results_returned;
		if (body.results_returned === 0 || start > body.results_available) return events;
		await wait(REQUEST_INTERVAL_MS);
	}
}
