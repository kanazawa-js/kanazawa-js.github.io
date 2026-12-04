import { getCollection } from 'astro:content';

/** イベントレポートを公開日の新しい順で返す。 */
export async function getSortedPosts() {
	const posts = await getCollection('posts');
	return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
