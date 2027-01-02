// プロフ帳の質問。イベントを変えるときは、ここを書き換える。
// 画像の配置（render.js）は id で参照しているので、質問を足し引きするときは配置も直す。

export const EVENT = {
	name: 'Kanazawa.js #39',
	date: '2027.1.23',
	hashtag: '#kzjs',
	// 書きかけを端末に保存するときの名前。イベントごとに変える
	draftName: 'kzjs-profcho-39',
};

/** max は入力できる文字数。共有画像に収まる長さにしている */
export const FIELDS = {
	name: { label: '名前（ニックネームでOK）', short: '名前', max: 12, example: 'もこ' },
	sns: { label: 'SNS（任意）', short: 'SNS', max: 20, example: '@moko' },
	today: { label: '今日は？', short: '今日は？', options: ['LTする', '聞く専'] },
	theme: { label: 'LTのテーマ', short: 'LTのテーマ', max: 14, example: '型パズル入門' },
	oshi: { label: 'いまの推し技術', short: 'いまの推し技術', max: 16, example: 'TypeScript' },
	agent: { label: '相棒のAIエージェント', short: '相棒のAIエージェント', max: 16, example: 'Claude Code' },
	task: { label: '相棒に任せてること', short: '相棒に任せてること', max: 20, example: 'テストとリファクタ', multiline: true },
	dream: { label: '今年やってみたいこと', short: '今年やってみたいこと', max: 20, example: '個人開発を公開する', multiline: true },
	talk: { label: '懇親会で話したいネタ', short: '懇親会で話したいネタ', max: 20, example: '困ってることも歓迎', multiline: true },
	free: { label: 'フリースペース', short: '', max: 40, example: '金沢のおすすめランチは…', multiline: true },
};
