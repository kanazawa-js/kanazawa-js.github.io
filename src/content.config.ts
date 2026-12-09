import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// イベントレポート。src/content/posts/<フォルダ>/index.md に置く。
// frontmatter の slug がそのまま URL（/<slug>/）になる。
const posts = defineCollection({
	loader: glob({ base: './src/content/posts', pattern: '**/index.md' }),
	schema: z.object({
		title: z.string(),
		slug: z.string(),
		date: z.coerce.date(),
		description: z.string().optional(),
	}),
});

// 固定ページ。src/content/pages/<slug>.md が /<slug>/ になる。
const pages = defineCollection({
	loader: glob({ base: './src/content/pages', pattern: '*.md' }),
	schema: z.object({
		title: z.string(),
		description: z.string().optional(),
	}),
});

export const collections = { posts, pages };
