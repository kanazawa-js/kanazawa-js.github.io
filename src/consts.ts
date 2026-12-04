export const SITE_TITLE = 'Kanazawa.js';
export const SITE_DESCRIPTION = '石川県金沢市のJavaScriptコミュニティ「Kanazawa.js」です';

// Discordの招待リンク。空のときはサイト上にDiscordへの導線を出さない。
export const DISCORD_INVITE_URL = 'https://discord.gg/u4DZGxuzcD';

export const CONNPASS_URL = 'https://kanazawajs.connpass.com/';

export const NAVIGATION = [
	{ title: 'コミュニティ概要', href: '/about/' },
	{ title: '行動規範', href: '/code-of-conduct/' },
	{ title: 'イベントレポート', href: '/blog/' },
];

export const SOCIAL_LINKS = [
	{ name: 'X', href: 'https://x.com/knzw_js' },
	{ name: 'GitHub', href: 'https://github.com/kanazawa-js' },
	{ name: 'connpass', href: CONNPASS_URL },
	...(DISCORD_INVITE_URL ? [{ name: 'Discord', href: DISCORD_INVITE_URL }] : []),
];
