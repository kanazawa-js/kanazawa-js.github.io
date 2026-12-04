// 本番（/）と PR のプレビュー（/pr-preview/pr-番号/）のどちらで配信しても、サイト内のリンクが同じページを指すようにする
export function withBase(path: string): string {
	return import.meta.env.BASE_URL.replace(/\/$/, '') + path;
}

export const isPreview = import.meta.env.BASE_URL.replace(/\/$/, '') !== '';
