import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitText, wrapText } from '../src/lib/profcho/text.js';

// 1文字を幅10として数える
const measure = (s) => [...s].length * 10;

test('幅を超える日本語は折り返す', () => {
	assert.deepEqual(wrapText('あいうえおかきく', 50, measure), ['あいうえお', 'かきく']);
});

test('英単語は途中で切らない', () => {
	assert.deepEqual(wrapText('Claude Code', 80, measure), ['Claude', 'Code']);
});

test('1語で幅を超えるときは途中で折る', () => {
	assert.deepEqual(wrapText('abcdefgh', 50, measure), ['abcde', 'fgh']);
});

test('空の回答は行を作らない', () => {
	assert.deepEqual(wrapText('', 50, measure), []);
});

test('行数に収まるまで文字を小さくする', () => {
	const bySize = (s, size) => [...s].length * size;
	const fitted = fitText('あいうえおかきくけこ', { maxWidth: 80, maxLines: 1, size: 10, minSize: 5 }, bySize);
	assert.equal(fitted.size, 8);
	assert.equal(fitted.lines.length, 1);
});

test('改行が多くても指定の行数を超えない', () => {
	const fitted = fitText('a\nb\nc\nd', { maxWidth: 100, maxLines: 2, size: 10, minSize: 9 }, measure);
	assert.ok(fitted.lines.length <= 2);
});
