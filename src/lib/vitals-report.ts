/**
 * Server-side vitals report for mjanglin.com.
 *
 * - Field data: Chrome UX Report p75 over the last 28 days, via the PageSpeed
 *   Insights API (needs PAGESPEED_API_KEY; Google gives keyless callers no quota).
 * - Lab data: the Lighthouse performance score from the same PSI run.
 * - Pulse: a live probe timing how long the homepage takes to start responding.
 *
 * PSI runs take 10-30 s, so its response is cached in the Next data cache.
 */

import {
	type Rating,
	rate,
	rateScore,
	SITE_URL,
	VITAL_KEYS,
	type VitalKey,
	worst,
} from "@/lib/vitals";

export { SITE_URL };

const PSI_ENDPOINT =
	"https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
/** How long a PSI result is reused before it's fetched again */
export const PSI_REVALIDATE_S = 6 * 60 * 60;

export type Reading = { value: number; rating: Rating };

export type VitalsReport = {
	site: string;
	generatedAt: string;
	/** Live probe of the homepage */
	pulse: {
		up: boolean;
		status: number | null;
		/** null when the probe was refused or never got an answer */
		responseMs: number | null;
		rating: Rating | null;
	};
	/** Real-user p75 over 28 days (mobile). null when unavailable. */
	field: {
		source: "crux";
		formFactor: "mobile";
		/** Core Web Vitals assessment: passes when LCP, INP and CLS are all good */
		assessment: "passed" | "failed" | null;
		metrics: Partial<Record<VitalKey, Reading>>;
	} | null;
	/** Lighthouse lab run (mobile). null when unavailable. */
	lab: {
		source: "lighthouse";
		score: number | null;
		scoreRating: Rating | null;
		fetchedAt: string | null;
		metrics: Partial<Record<VitalKey, Reading>>;
	} | null;
	/** Why field/lab are missing, if they are */
	notice: string | null;
};

// ---------- PageSpeed Insights ----------

type PsiMetric = { percentile?: number; category?: string };
type PsiResponse = {
	originLoadingExperience?: { metrics?: Record<string, PsiMetric> };
	lighthouseResult?: {
		fetchTime?: string;
		categories?: { performance?: { score?: number | null } };
		audits?: Record<string, { numericValue?: number }>;
	};
	error?: { message?: string; details?: { reason?: string }[] };
};

const CRUX_KEYS: Record<string, VitalKey> = {
	LARGEST_CONTENTFUL_PAINT_MS: "lcp",
	INTERACTION_TO_NEXT_PAINT: "inp",
	CUMULATIVE_LAYOUT_SHIFT_SCORE: "cls",
	FIRST_CONTENTFUL_PAINT_MS: "fcp",
	EXPERIMENTAL_TIME_TO_FIRST_BYTE: "ttfb",
};

const LAB_AUDITS: Partial<Record<VitalKey, string>> = {
	lcp: "largest-contentful-paint",
	cls: "cumulative-layout-shift",
	fcp: "first-contentful-paint",
	ttfb: "server-response-time",
};

const reading = (key: VitalKey, value: number): Reading => ({
	value,
	rating: rate(key, value),
});

/**
 * The PSI response, or null when there isn't one. The cause is only logged, never
 * shown to visitors. Don't log the URL: it carries the API key.
 */
async function fetchPsi(): Promise<PsiResponse | null> {
	const key = process.env.PAGESPEED_API_KEY;
	if (!key) {
		console.error("PageSpeed Insights: PAGESPEED_API_KEY is not set");
		return null;
	}

	const url = new URL(PSI_ENDPOINT);
	url.searchParams.set("url", SITE_URL);
	url.searchParams.set("strategy", "mobile");
	url.searchParams.set("category", "performance");
	url.searchParams.set("key", key);

	try {
		const res = await fetch(url, {
			next: { revalidate: PSI_REVALIDATE_S, tags: ["vitals"] },
			signal: AbortSignal.timeout(60_000),
		});
		const data = (await res.json()) as PsiResponse;
		if (!res.ok || data.error) {
			console.error("PageSpeed Insights request failed", {
				status: res.status,
				reason: data.error?.details?.find((d) => d.reason)?.reason ?? null,
				message: data.error?.message ?? res.statusText,
			});
			return null;
		}
		return data;
	} catch (err) {
		console.error("PageSpeed Insights unreachable", (err as Error).name);
		return null;
	}
}

function parseField(data: PsiResponse): VitalsReport["field"] {
	const raw = data.originLoadingExperience?.metrics;
	if (!raw) return null;

	const metrics: Partial<Record<VitalKey, Reading>> = {};
	for (const [cruxKey, key] of Object.entries(CRUX_KEYS)) {
		const p75 = raw[cruxKey]?.percentile;
		if (typeof p75 !== "number") continue;
		// CrUX reports CLS multiplied by 100
		metrics[key] = reading(key, key === "cls" ? p75 / 100 : p75);
	}
	if (Object.keys(metrics).length === 0) return null;

	const core = (["lcp", "inp", "cls"] as const).map((k) => metrics[k]);
	const assessment = core.every(Boolean)
		? worst(core.map((m) => (m as Reading).rating)) === "good"
			? "passed"
			: "failed"
		: null;

	return { source: "crux", formFactor: "mobile", assessment, metrics };
}

function parseLab(data: PsiResponse): VitalsReport["lab"] {
	const lr = data.lighthouseResult;
	if (!lr) return null;

	const rawScore = lr.categories?.performance?.score;
	const score =
		typeof rawScore === "number" ? Math.round(rawScore * 100) : null;

	const metrics: Partial<Record<VitalKey, Reading>> = {};
	for (const key of VITAL_KEYS) {
		const audit = LAB_AUDITS[key];
		const value = audit ? lr.audits?.[audit]?.numericValue : undefined;
		if (typeof value === "number") metrics[key] = reading(key, value);
	}

	return {
		source: "lighthouse",
		score,
		scoreRating: score === null ? null : rateScore(score),
		fetchedAt: lr.fetchTime ?? null,
		metrics,
	};
}

// ---------- Pulse ----------

/** Statuses that mean a firewall turned the probe away, not that the site is down */
const REFUSED = new Set([403, 429]);

/** Time to response headers for the homepage, straight from the server. */
async function probe(): Promise<VitalsReport["pulse"]> {
	const start = performance.now();
	try {
		const res = await fetch(SITE_URL, {
			cache: "no-store",
			headers: { "user-agent": "mjanglin-vitals-probe" },
			signal: AbortSignal.timeout(10_000),
		});
		const responseMs = Math.round(performance.now() - start);
		await res.body?.cancel();

		if (REFUSED.has(res.status)) {
			console.warn("Vitals probe refused", {
				status: res.status,
				server: res.headers.get("server"),
				cfMitigated: res.headers.get("cf-mitigated"),
				vercelMitigated: res.headers.get("x-vercel-mitigated"),
			});
			// The timing would measure the refusal, not the site
			return { up: true, status: res.status, responseMs: null, rating: null };
		}

		return {
			up: res.ok,
			status: res.status,
			responseMs,
			rating: rate("ttfb", responseMs),
		};
	} catch {
		return { up: false, status: null, responseMs: null, rating: null };
	}
}

// ---------- Report ----------

export async function getVitalsReport(): Promise<VitalsReport> {
	const [pulse, psi] = await Promise.all([probe(), fetchPsi()]);

	const field = psi && parseField(psi);
	const lab = psi && parseLab(psi);
	let notice: string | null = null;
	if (!psi) {
		notice = "Field data is temporarily unavailable.";
	} else if (!field) {
		notice = "Not enough Chrome traffic yet for real-user field data.";
	}

	return {
		site: SITE_URL,
		generatedAt: new Date().toISOString(),
		pulse,
		field,
		lab,
		notice,
	};
}
