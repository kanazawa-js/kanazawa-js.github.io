// 入力画面の動き。回答はどこにも送らず、書きかけは端末の localStorage にだけ置く。
import { EVENT, FIELDS } from './fields.js';
import { loadImage, renderCard } from './render.js';

const ICON_SIZE = 360;
const FILE_NAME = 'kanazawa-js-profcho.png';

const form = document.querySelector('#profcho-form');
const result = document.querySelector('#profcho-result');
const preview = result.querySelector('img');
const status = document.querySelector('#profcho-status');
const iconInput = document.querySelector('#icon');
const iconPreview = document.querySelector('#icon-preview');
const iconRemove = document.querySelector('#icon-remove');
const shareButton = document.querySelector('#share');
const download = document.querySelector('#download');
const make = document.querySelector('#make');

let iconData = '';
let file = null;

const todayButtons = [...form.querySelectorAll('[data-today]')];
const selectedToday = () => todayButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.today ?? '';

function setToday(value) {
	for (const button of todayButtons) {
		button.setAttribute('aria-pressed', String(button.dataset.today === value));
	}
	// LTする人にだけテーマを聞く
	form.querySelector('#theme-row').hidden = value !== FIELDS.today.options[0];
}

function values() {
	const result = {};
	for (const id of Object.keys(FIELDS)) {
		result[id] = id === 'today' ? selectedToday() : (form.elements.namedItem(id)?.value ?? '');
	}
	if (result.today !== FIELDS.today.options[0]) result.theme = '';
	return result;
}

function updateCounts() {
	for (const counter of form.querySelectorAll('[data-count]')) {
		const input = form.elements.namedItem(counter.dataset.count);
		counter.textContent = `${input.value.length}/${input.maxLength}`;
	}
}

function setIcon(data) {
	iconData = data;
	iconPreview.src = data;
	iconPreview.hidden = !data;
	iconRemove.hidden = !data;
}

function save() {
	const draft = {};
	for (const id of Object.keys(FIELDS)) {
		draft[id] = id === 'today' ? selectedToday() : form.elements.namedItem(id).value;
	}
	try {
		localStorage.setItem(EVENT.storageKey, JSON.stringify({ ...draft, icon: iconData }));
	} catch {
		// 保存できないブラウザでは、書きかけを残さずに動かす
	}
}

function restore() {
	let draft = null;
	try {
		draft = JSON.parse(localStorage.getItem(EVENT.storageKey));
	} catch {
		// 壊れた内容や保存できないブラウザは、空の状態で始める
	}
	if (!draft) return;
	for (const id of Object.keys(FIELDS)) {
		if (id === 'today') setToday(draft.today ?? '');
		else form.elements.namedItem(id).value = draft[id] ?? '';
	}
	setIcon(draft.icon ?? '');
}

/** 中央を正方形に切り抜いて縮小する */
async function cropIcon(source) {
	const url = URL.createObjectURL(source);
	try {
		const image = await loadImage(url);
		const side = Math.min(image.naturalWidth, image.naturalHeight);
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = ICON_SIZE;
		const ctx = canvas.getContext('2d');
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, ICON_SIZE, ICON_SIZE);
		ctx.drawImage(
			image,
			(image.naturalWidth - side) / 2,
			(image.naturalHeight - side) / 2,
			side,
			side,
			0,
			0,
			ICON_SIZE,
			ICON_SIZE,
		);
		return canvas.toDataURL('image/jpeg', 0.9);
	} finally {
		URL.revokeObjectURL(url);
	}
}

async function createImage() {
	const canvas = document.createElement('canvas');
	const icon = iconData ? await loadImage(iconData) : null;
	await renderCard(canvas, values(), icon);
	const blob = await new Promise((resolve, reject) => {
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png');
	});
	if (preview.src) URL.revokeObjectURL(preview.src);
	preview.src = URL.createObjectURL(blob);
	download.href = preview.src;
	download.download = FILE_NAME;
	file = new File([blob], FILE_NAME, { type: 'image/png' });
	shareButton.hidden = !navigator.canShare?.({ files: [file] });
}

function show(view) {
	document.querySelector('header').hidden = view !== 'form';
	form.hidden = view !== 'form';
	result.hidden = view !== 'result';
	window.scrollTo(0, 0);
}

form.addEventListener('input', (event) => {
	if (event.target === iconInput) return;
	updateCounts();
	save();
});

for (const button of todayButtons) {
	button.addEventListener('click', () => {
		// もう一度押すと選択を外す
		setToday(selectedToday() === button.dataset.today ? '' : button.dataset.today);
		save();
	});
}

iconInput.addEventListener('change', async () => {
	const [source] = iconInput.files;
	iconInput.value = '';
	if (!source) return;
	status.textContent = '';
	try {
		setIcon(await cropIcon(source));
		save();
	} catch {
		status.textContent = 'この画像は読み込めませんでした。別の画像を選んでください。';
	}
});

iconRemove.addEventListener('click', () => {
	setIcon('');
	save();
});

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	make.disabled = true;
	status.textContent = '画像を作っています…';
	try {
		await createImage();
		status.textContent = '';
		history.pushState({ view: 'result' }, '');
		show('result');
		result.querySelector('h2').focus();
	} catch {
		status.textContent = '画像を作れませんでした。もう一度お試しください。';
	} finally {
		make.disabled = false;
	}
});

document.querySelector('#back').addEventListener('click', () => history.back());
window.addEventListener('popstate', () => show('form'));

document.querySelector('#clear').addEventListener('click', () => {
	if (!window.confirm('書いた内容をすべて消しますか？')) return;
	form.reset();
	setToday('');
	setIcon('');
	updateCounts();
	try {
		localStorage.removeItem(EVENT.storageKey);
	} catch {
		// 保存していないので、消すものはない
	}
});

shareButton.addEventListener('click', async () => {
	try {
		await navigator.share({ files: [file], text: `${EVENT.name} ${EVENT.hashtag}` });
	} catch (error) {
		// 共有をやめたときは何もしない
		if (error.name !== 'AbortError') status.textContent = '共有できませんでした。画像を保存してから投稿してください。';
	}
});

restore();
updateCounts();
// スクリプトが動くまでは、送信で内容が URL に載らないようにボタンを止めておく
make.disabled = false;
