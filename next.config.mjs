import createMDX from "@next/mdx";

/** @type {import('next').NextConfig} */

const nextConfig = {
	experimental: {
		inlineCss: true,
	},
	images: {
		remotePatterns: [
			{
				protocol: "https",
				hostname: "github.com",
			},
			{
				protocol: "https",
				hostname: "hbd.clxrity.xyz",
			},
			{
				protocol: "https",
				hostname: "flagsapi.com",
			},
			{
				protocol: "https",
				hostname: "*.r2.cloudflarestorage.com",
			},
		],
	},
	pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
	// Keep <meta> in <head> for dynamic routes (e.g. /weather) so SEO audits see it
	htmlLimitedBots: /.*/,
	async headers() {
		return [
			{
				source: "/(.*)",
				headers: [
					{ key: "Cross-Origin-Opener-Policy", value: "unsafe-none" },
					{
						key: "Strict-Transport-Security",
						value: "max-age=63072000;", // includeSubDomains; preload
					},
				],
			},
		];
	},
	async redirects() {
		return [
			{
				source: "/spotify",
				destination: "https://open.spotify.com/artist/0HaFO6TLXEZ2De3d67dThV",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/discord",
				destination: "https://discord.gg/RnwJEdsmy2",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/github",
				destination: "https://github.com/clxrityy",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/soundcloud",
				destination: "https://soundcloud.com/clxrityy",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/youtube",
				destination: "https://www.youtube.com/@clxrity_",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/instagram",
				destination: "https://www.instagram.com/mjxnglin/",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/linkedin",
				destination: "https://www.linkedin.com/in/mjanglin1/",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/apple-music",
				destination: "https://music.apple.com/us/artist/clxrity/1702200875",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/shop",
				destination: "https://ko-fi.com/clxrity/shop",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/donate",
				destination: "https://ko-fi.com/clxrity",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/tip",
				destination: "https://ko-fi.com/clxrity",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/paypal",
				destination: "https://paypal.me/mjanglin",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/mail",
				destination: "mailto:contact@mjanglin.com",
				permanent: true,
				statusCode: 302,
			},
			{
				source: "/email",
				destination: "mailto:contact@mjanglin.com",
				permanent: true,
				statusCode: 302,
			},
		];
	},
};

/**
 * Plugins are referenced by name (with JSON-serializable options) so they work under Turbopack.
 * @see https://nextjs.org/docs/app/guides/mdx#using-plugins-with-turbopack
 */
const withMDX = createMDX({
	options: {
		remarkPlugins: ["remark-gfm"],
		rehypePlugins: [
			"rehype-slug",
			[
				"rehype-autolink-headings",
				{
					behavior: "wrap",
					properties: { className: ["heading-anchor"] },
				},
			],
			[
				"rehype-pretty-code",
				{
					theme: "github-dark-dimmed",
					keepBackground: false,
					defaultLang: { block: "plaintext" },
				},
			],
		],
	},
});

export default withMDX(nextConfig);
