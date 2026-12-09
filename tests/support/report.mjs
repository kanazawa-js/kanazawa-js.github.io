// E2E と見た目の比較の結果から、PR のコメントと Actions の実行結果に載せる Markdown を作る。
// 使い方：node tests/support/report.mjs <出力する Markdown のパス>
// 環境変数：VRT_OUTPUT（見た目の比較の結果）、PLAYWRIGHT_JSON（Playwright の JSON レポート）、
//          ARTIFACT_URL（差分画像の成果物）、BASE_REF・BASE_SHA・HEAD_SHA（比べたブランチとコミット）
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MARKER = '<!-- site-check-report -->';

const [outputPath = 'test-results/site-check.md'] = process.argv.slice(2);
const vrtDir = process.env.VRT_OUTPUT || 'test-results/vrt';
const jsonReport = process.env.PLAYWRIGHT_JSON || 'test-results/report.json';
const baseRef = process.env.BASE_REF || 'master';

const percent = (ratio) => `${(ratio * 100).toFixed(3)}%`;
const count = (n) => n.toLocaleString('en-US');
const short = (sha) => (sha ? `\`${sha.slice(0, 7)}\`` : '不明');

/** Playwright の JSON レポートから、プロジェクトごとのテスト結果を集める */
async function readTests() {
	if (!existsSync(jsonReport)) return undefined;
	const report = JSON.parse(await readFile(jsonReport, 'utf8'));
	/** @type {{ project: string, title: string, status: string }[]} */
	const tests = [];
	const walk = (suite, titles) => {
		for (const spec of suite.specs ?? []) {
			for (const t of spec.tests ?? []) {
				tests.push({ project: t.projectName, title: [...titles, spec.title].join(' › '), status: t.status });
			}
		}
		for (const child of suite.suites ?? []) walk(child, child.title && !child.file ? [...titles, child.title] : titles);
	};
	for (const suite of report.suites ?? []) walk(suite, []);
	return { tests, errors: report.errors ?? [] };
}

async function readVrtResults() {
	const dir = path.join(vrtDir, 'results');
	if (!existsSync(dir)) return [];
	const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
	return Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8'))));
}

const report = await readTests();
const vrt = await readVrtResults();
const e2e = report?.tests.filter((t) => t.project === 'e2e') ?? [];
const e2eFailed = e2e.filter((t) => t.status === 'unexpected');
const vrtTests = report?.tests.filter((t) => t.project === 'vrt') ?? [];
const vrtErrored = Math.max(0, vrtTests.filter((t) => t.status === 'unexpected').length - vrt.filter((r) => !r.passed).length);
const changed = vrt.filter((r) => r.diffPixels > 0 || r.base.status !== r.head.status);
const vrtFailed = vrt.filter((r) => !r.passed);
const maxRatio = vrt[0]?.maxDiffRatio;

const lines = [MARKER, '## 見た目の比較（VRT）と E2E の結果', ''];

let e2eSummary;
if (!report) e2eSummary = '失敗：結果がありません（テストを実行できませんでした）';
else if (e2e.length === 0) e2eSummary = '実行していません';
else if (e2eFailed.length > 0) e2eSummary = `失敗：${e2e.length}件中${e2eFailed.length}件`;
else e2eSummary = `成功：${e2e.length}件`;

let vrtSummary;
if (vrt.length === 0) vrtSummary = '失敗：結果がありません（画面を撮れませんでした）';
else if (vrtFailed.length > 0 || vrtErrored > 0)
	vrtSummary = `失敗：${vrt.length}画面中${vrtFailed.length}画面で、差分がしきい値（${percent(maxRatio)}）以上`;
else if (changed.length > 0) vrtSummary = `成功：${vrt.length}画面中${changed.length}画面に、しきい値（${percent(maxRatio)}）未満の差分`;
else vrtSummary = `成功：${vrt.length}画面すべて差分なし`;
if (vrtErrored > 0) vrtSummary += `。ほかに${vrtErrored}画面は撮影中にエラー`;

lines.push('| 確認 | 結果 |', '|---|---|');
lines.push(`| E2E（用意した使い方どおりに操作できるか） | ${e2eSummary} |`);
lines.push(`| 見た目の比較（${baseRef} とこの PR の画面の差） | ${vrtSummary} |`);
lines.push('');

if (changed.length > 0) {
	lines.push('### 見た目に差分がある画面', '');
	lines.push('| ページ | 幅 | 表示 | 差分の割合（画素数） | 判定 | 備考 |', '|---|---|---|---|---|---|');
	for (const r of changed) {
		const notes = [];
		if (r.base.height !== r.head.height) notes.push(`ページの高さ ${r.base.height}px → ${r.head.height}px`);
		if (r.base.status !== r.head.status) notes.push(`HTTP ${r.base.status} → ${r.head.status}`);
		lines.push(
			`| ${r.page}（\`${r.path}\`） | ${r.device}（${r.width}px） | ${r.theme} | ${percent(r.ratio)}（${count(r.diffPixels)}） | ${r.passed ? 'しきい値未満' : '**しきい値以上**'} | ${notes.join('、')} |`,
		);
	}
	lines.push('');
}

if (e2eFailed.length > 0) {
	lines.push('### 失敗した E2E', '');
	for (const t of e2eFailed) lines.push(`- ${t.title}`);
	lines.push('');
}

const artifact = process.env.ARTIFACT_URL;
lines.push(
	artifact
		? `差分画像（${baseRef}・この PR・差分の PNG）と、テストの詳しい結果（HTML レポート）は、[実行結果の成果物](${artifact})からダウンロードできます。`
		: '差分画像とテストの詳しい結果は、Actions の実行結果の成果物からダウンロードできます。',
);
lines.push(
	'',
	`比べたもの：${baseRef}（${short(process.env.BASE_SHA)}）と、この PR（${short(process.env.HEAD_SHA)}）を ${baseRef} に取り込んだ状態。` +
		'同じ実行環境で両方をビルドして撮り、差分の画素がページ全体に占める割合で判定しています。',
);

await writeFile(outputPath, `${lines.join('\n')}\n`);

// 差分か失敗があるときだけ PR にコメントする（なくなったときは、既存のコメントを書き換える）
const needsAttention = !report || e2eFailed.length > 0 || vrt.length === 0 || vrtErrored > 0 || changed.length > 0;
if (process.env.GITHUB_OUTPUT) {
	await writeFile(process.env.GITHUB_OUTPUT, `needs-attention=${needsAttention}\n`, { flag: 'a' });
}
console.log(lines.join('\n'));
