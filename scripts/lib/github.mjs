const API = 'https://api.github.com';

/**
 * GitHub REST API の最小限のクライアント。
 * @param {{ token: string, repository: string, fetchImpl?: typeof fetch }} options
 */
export function createGitHubClient({ token, repository, fetchImpl = fetch }) {
	/**
	 * @param {string} method
	 * @param {string} path
	 * @param {unknown} [body]
	 */
	async function request(method, path, body) {
		const response = await fetchImpl(`${API}/repos/${repository}${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: 'application/vnd.github+json',
				'X-GitHub-Api-Version': '2022-11-28',
				...(body ? { 'Content-Type': 'application/json' } : {}),
			},
			body: body ? JSON.stringify(body) : undefined,
		});
		if (!response.ok) {
			const error = new Error(`GitHub API ${method} ${path}: ${response.status} ${await response.text()}`);
			/** @type {any} */ (error).status = response.status;
			throw error;
		}
		return response.status === 204 ? null : response.json();
	}

	return {
		/** ラベルがなければ作る。 */
		async ensureLabel(/** @type {string} */ name, /** @type {string} */ color, /** @type {string} */ description) {
			try {
				await request('POST', '/labels', { name, color, description });
			} catch (error) {
				if (/** @type {any} */ (error).status !== 422) throw error;
			}
		},
		/** 指定ラベルの Issue を、クローズ済みも含めて全件返す。 */
		async listIssuesByLabel(/** @type {string} */ label) {
			/** @type {any[]} */
			const issues = [];
			for (let page = 1; ; page++) {
				const batch = await request(
					'GET',
					`/issues?labels=${encodeURIComponent(label)}&state=all&per_page=100&page=${page}`,
				);
				issues.push(...batch.filter((/** @type {any} */ issue) => !issue.pull_request));
				if (batch.length < 100) return issues;
			}
		},
		async getIssue(/** @type {number} */ number) {
			return request('GET', `/issues/${number}`);
		},
		async createIssue(/** @type {{ title: string, body: string, labels: string[] }} */ issue) {
			return request('POST', '/issues', issue);
		},
	};
}
