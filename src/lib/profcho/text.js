// 共有画像に文字を収めるための折り返しと縮小

/** 英単語は途中で切らず、それ以外は1文字ずつに分ける */
function tokenize(text) {
	return text.match(/[\x21-\x7e]+|\s|[^\x21-\x7e\s]/gu) ?? [];
}

/**
 * @param {string} text
 * @param {number} maxWidth
 * @param {(s: string) => number} measure
 * @returns {string[]}
 */
export function wrapText(text, maxWidth, measure) {
	const lines = [];
	for (const paragraph of text.split('\n')) {
		let line = '';
		for (const token of tokenize(paragraph)) {
			if (measure(line + token) <= maxWidth) {
				line += token;
				continue;
			}
			if (line.trim()) lines.push(line.trimEnd());
			line = '';
			if (/^\s$/.test(token)) continue;
			// 1語で幅を超えるときだけ、文字の途中で折る
			for (const char of token) {
				if (line && measure(line + char) > maxWidth) {
					lines.push(line);
					line = '';
				}
				line += char;
			}
		}
		if (line.trim()) lines.push(line.trimEnd());
	}
	return lines;
}

/**
 * maxLines に収まる大きさを、size から minSize まで順に試す。
 * 収まらなければ最小の大きさで切り詰める。
 * @param {string} text
 * @param {{ maxWidth: number, maxLines: number, size: number, minSize: number }} box
 * @param {(s: string, size: number) => number} measure
 */
export function fitText(text, { maxWidth, maxLines, size, minSize }, measure) {
	for (let s = size; s >= minSize; s -= 1) {
		const lines = wrapText(text, maxWidth, (str) => measure(str, s));
		if (lines.length <= maxLines) return { size: s, lines };
	}
	// 改行が多い場合は、改行をやめて詰める
	const flat = text.replace(/\n+/g, ' ');
	const lines = wrapText(flat, maxWidth, (str) => measure(str, minSize));
	return { size: minSize, lines: lines.slice(0, maxLines) };
}
