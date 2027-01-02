// 共有画像（1080×1350）を canvas に描く。座標は 540×675 で考え、2倍で出力する。
import { EVENT, FIELDS } from './fields.js';
import { YUKITSURIN_SVG } from './mascot.js';
import { fitText } from './text.js';

const WIDTH = 540;
const HEIGHT = 675;
const SCALE = 2;

const INK = '#23262b';
const GOLD_TEXT = '#6b5810';
const ROPE = '#b89e3a';
const CARD = '#fffdf8';
const YELLOW = '#ffe952';

const TITLE_FONT = "'Mochiy Pop One'";
const HAND_FONT = "'Yusei Magic'";
const BODY_FONT = "'Zen Maru Gothic'";

/** 描く前にフォントを読み込む。日本語フォントは、使う文字の分だけ取得される */
export async function loadFonts(values) {
	const fixed = Object.values(FIELDS)
		.flatMap((f) => [f.short, ...(f.options ?? [])])
		.join('');
	const text = `${fixed}${Object.values(values).join('')}${EVENT.name}${EVENT.date}${EVENT.hashtag}プロフィール帳きほん技術のコト年のゆめこれ話しかけてフリースペースよろしくね♡♪☆✿✦My Profile Kanazawa.js`;
	await Promise.all(
		[`400 20px ${TITLE_FONT}`, `400 20px ${HAND_FONT}`, `700 12px ${BODY_FONT}`].map((font) =>
			// 読み込めないときは、端末のフォントで描く
			document.fonts.load(font, text).catch(() => []),
		),
	);
}

export function loadImage(src) {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error('画像を読み込めませんでした'));
		image.src = src;
	});
}

let mascot;
function loadMascot() {
	mascot ??= loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(YUKITSURIN_SVG)}`);
	return mascot;
}

function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

function box(ctx, x, y, w, h, r, fill, stroke, lineWidth = 2) {
	roundRect(ctx, x, y, w, h, r);
	ctx.fillStyle = fill;
	ctx.fill();
	if (stroke) {
		ctx.strokeStyle = stroke;
		ctx.lineWidth = lineWidth;
		ctx.stroke();
	}
}

function text(ctx, value, x, y, { font, color, align = 'left' }) {
	ctx.font = font;
	ctx.fillStyle = color;
	ctx.textAlign = align;
	ctx.textBaseline = 'middle';
	ctx.fillText(value, x, y);
}

function background(ctx) {
	ctx.fillStyle = '#fffaea';
	ctx.fillRect(0, 0, WIDTH, HEIGHT);
	ctx.fillStyle = 'rgba(232, 190, 48, 0.22)';
	for (let y = 0; y < HEIGHT; y += 24) ctx.fillRect(0, y, WIDTH, 12);
	for (let x = 0; x < WIDTH; x += 24) ctx.fillRect(x, 0, 12, HEIGHT);

	// 金箔。毎回同じ位置になるよう、固定の種から作る
	let seed = 39;
	const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
	ctx.fillStyle = '#d4af37';
	for (let i = 0; i < 60; i++) {
		const x = random() * WIDTH;
		const y = random() * HEIGHT;
		const s = 2 + random() * 4.5;
		ctx.globalAlpha = 0.45 + random() * 0.4;
		ctx.beginPath();
		for (let p = 0; p < 5; p++) ctx.lineTo(x + (random() * 2 - 1) * s, y + (random() * 2 - 1) * s);
		ctx.fill();
	}
	ctx.globalAlpha = 1;

	// 上下のレース
	ctx.fillStyle = '#e8c85a';
	for (const y of [-0.5, HEIGHT + 0.5]) {
		for (let x = 3.5; x < WIDTH + 9; x += 17) {
			ctx.beginPath();
			ctx.arc(x, y, 8.5, 0, Math.PI * 2);
			ctx.fill();
		}
	}
}

function star(ctx, x, y, size, color) {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(size / 100, size / 100);
	const path = new Path2D('M50 8l12 26 29 4-21 20 5 30-25-14-25 14 5-30L9 38l29-4z');
	ctx.lineJoin = 'round';
	ctx.lineWidth = 8;
	ctx.strokeStyle = '#ffffff';
	ctx.fillStyle = color;
	ctx.fill(path);
	ctx.stroke(path);
	ctx.restore();
}

async function header(ctx) {
	star(ctx, 86, 26, 30, '#e8c85a');
	star(ctx, 54, 54, 18, '#f2a7b8');
	star(ctx, 75, 14, 13, ROPE);
	ctx.drawImage(await loadMascot(), 404, 8, 94, 94);

	// ゆきつりんの吹き出し
	ctx.beginPath();
	ctx.moveTo(426, 18);
	ctx.lineTo(434, 23);
	ctx.lineTo(426, 28);
	ctx.strokeStyle = ROPE;
	ctx.lineWidth = 2;
	ctx.stroke();
	box(ctx, 351, 12, 77, 22, 11, '#ffffff', ROPE);
	text(ctx, 'よろしくね♪', 389.5, 23.5, { font: `700 11px ${BODY_FONT}`, color: INK, align: 'center' });

	text(ctx, '♡ My Profile ♡', 270, 24, { font: `11px ${TITLE_FONT}`, color: '#a3324a', align: 'center' });

	// タイトルは黄色の影と白いふちを付ける
	ctx.font = `28px ${TITLE_FONT}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.lineJoin = 'round';
	ctx.lineWidth = 7;
	ctx.strokeStyle = '#f0cf6a';
	ctx.strokeText('プロフィール帳', 270, 55);
	ctx.strokeStyle = '#ffffff';
	ctx.strokeText('プロフィール帳', 270, 51);
	ctx.fillStyle = INK;
	ctx.fillText('プロフィール帳', 270, 51);

	const badge = `${EVENT.name}　${EVENT.date}`;
	ctx.font = `700 11px ${BODY_FONT}`;
	const width = ctx.measureText(badge).width + 24;
	box(ctx, 270 - width / 2, 73, width, 17, 8.5, YELLOW);
	text(ctx, badge, 270, 82, { font: `700 11px ${BODY_FONT}`, color: INK, align: 'center' });
}

function card(ctx, x, y, w, h, title, pillColor) {
	box(ctx, x, y, w, h, 20, CARD, ROPE);
	ctx.font = `12px ${TITLE_FONT}`;
	const width = ctx.measureText(title).width + 26;
	box(ctx, x + 14, y - 9, width, 19, 9.5, pillColor, '#fffaea');
	text(ctx, title, x + 14 + width / 2, y + 1, { font: `12px ${TITLE_FONT}`, color: INK, align: 'center' });
}

/**
 * 質問と回答と点線。y は点線の位置で、回答は下から積む（未入力でも配置は変わらない）。
 */
function answer(ctx, label, value, x, y, width, maxLines = 1) {
	const measure = (str, size) => {
		ctx.font = `${size}px ${HAND_FONT}`;
		return ctx.measureText(str).width;
	};
	const { size, lines } = fitText(value, { maxWidth: width, maxLines, size: 17, minSize: 11 }, measure);
	const lineHeight = 22;
	lines.forEach((line, i) => {
		text(ctx, line, x, y - 13 - (lines.length - 1 - i) * lineHeight, {
			font: `${size}px ${HAND_FONT}`,
			color: INK,
		});
	});
	const rows = Math.max(lines.length, 1);
	text(ctx, label, x, y - 13 - (rows - 1) * lineHeight - 20, { font: `700 11px ${BODY_FONT}`, color: GOLD_TEXT });

	ctx.save();
	ctx.strokeStyle = ROPE;
	ctx.lineWidth = 2.5;
	ctx.lineCap = 'round';
	ctx.setLineDash([0, 5]);
	ctx.beginPath();
	ctx.moveTo(x + 1, y);
	ctx.lineTo(x + width, y);
	ctx.stroke();
	ctx.restore();
}

/** アイコン。未設定なら、グレーの人物を描く */
function avatar(ctx, image, x, y, r) {
	ctx.save();
	ctx.beginPath();
	ctx.arc(x, y, r, 0, Math.PI * 2);
	ctx.clip();
	if (image) {
		ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
	} else {
		ctx.fillStyle = '#d9d9d9';
		ctx.fillRect(x - r, y - r, r * 2, r * 2);
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(x, y - r * 0.23, r * 0.38, 0, Math.PI * 2);
		ctx.fill();
		ctx.beginPath();
		ctx.ellipse(x, y + r, r * 0.76, r * 0.78, 0, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
	ctx.beginPath();
	ctx.arc(x, y, r, 0, Math.PI * 2);
	ctx.strokeStyle = ROPE;
	ctx.lineWidth = 3;
	ctx.stroke();
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {Record<string, string>} values 質問の id ごとの回答
 * @param {HTMLImageElement | null} icon 正方形に切り抜いたアイコン
 */
export async function renderCard(canvas, values, icon) {
	await loadFonts(values);
	canvas.width = WIDTH * SCALE;
	canvas.height = HEIGHT * SCALE;
	const ctx = canvas.getContext('2d');
	ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
	const value = (id) => (values[id] ?? '').trim();
	const put = (id, x, y, width, maxLines) => answer(ctx, FIELDS[id].short, value(id), x, y, width, maxLines);

	background(ctx);
	await header(ctx);

	card(ctx, 20, 109, 500, 137, '☆ きほん ☆', '#ffcbd9');
	avatar(ctx, icon, 90, 181, 53);
	put('name', 158, 178, 169);
	put('sns', 337, 178, 169);
	put('today', 158, 228, 169);
	put('theme', 337, 228, 169);

	card(ctx, 20, 265, 242, 230, '♪ 技術のコト ♪', YELLOW);
	put('oshi', 34, 330, 214);
	put('agent', 34, 391, 214);
	put('task', 34, 478, 214, 2);

	card(ctx, 279, 265, 241, 106, '✿ 2027年のゆめ ✿', '#ffd5a8');
	put('dream', 293, 357, 213, 2);

	card(ctx, 279, 389, 241, 106, '✦ これ話しかけて！ ✦', '#cdeeb4');
	put('talk', 293, 481, 213, 2);

	card(ctx, 20, 514, 500, 117, '♡ フリースペース ♡', '#ffcbd9');
	const measure = (str, size) => {
		ctx.font = `${size}px ${HAND_FONT}`;
		return ctx.measureText(str).width;
	};
	const free = fitText(value('free'), { maxWidth: 468, maxLines: 2, size: 19, minSize: 13 }, measure);
	free.lines.forEach((line, i) => {
		text(ctx, line, 34, 562 + i * 29, { font: `${free.size}px ${HAND_FONT}`, color: INK });
	});

	text(ctx, `Kanazawa.js　${EVENT.hashtag}`, 520, 650, {
		font: `700 11px ${BODY_FONT}`,
		color: GOLD_TEXT,
		align: 'right',
	});
}
