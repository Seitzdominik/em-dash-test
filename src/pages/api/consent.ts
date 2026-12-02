import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";

export const prerender = false;

const ALLOWED_CATEGORIES = new Set(["necessary", "analytics", "marketing"]);
const ALLOWED_ACCEPT = new Set(["all", "necessary", "custom"]);
const UUID = /^[0-9a-f-]{36}$/i;

let tableReady = false;

async function ensureTable(db: D1Database) {
	if (tableReady) return;
	await db
		.prepare(
			`CREATE TABLE IF NOT EXISTS consent_log (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				consent_id TEXT NOT NULL,
				created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
				event TEXT NOT NULL,
				accept_type TEXT NOT NULL,
				accepted TEXT NOT NULL,
				rejected TEXT NOT NULL,
				revision INTEGER,
				path TEXT,
				country TEXT,
				site TEXT,
				host TEXT
			)`,
		)
		.run();
	// Ältere Tabellen ohne Projekt-Spalten nachrüsten
	for (const col of ["site", "host"]) {
		try {
			await db.prepare(`ALTER TABLE consent_log ADD COLUMN ${col} TEXT`).run();
		} catch {
			// Spalte existiert bereits
		}
	}
	await db
		.prepare("CREATE INDEX IF NOT EXISTS idx_consent_log_consent_id ON consent_log (consent_id)")
		.run();
	await db
		.prepare("CREATE INDEX IF NOT EXISTS idx_consent_log_site ON consent_log (site, created_at)")
		.run();
	tableReady = true;
}

const cleanList = (v: unknown) =>
	Array.isArray(v) ? v.filter((c) => typeof c === "string" && ALLOWED_CATEGORIES.has(c)) : [];

export const POST: APIRoute = async ({ request }) => {
	const db = (env as any).CONSENT_DB as D1Database | undefined;
	if (!db) return new Response("Consent storage not configured", { status: 500 });

	let body: any;
	try {
		const text = await request.text();
		if (text.length > 2000) return new Response("Payload too large", { status: 413 });
		body = JSON.parse(text);
	} catch {
		return new Response("Invalid JSON", { status: 400 });
	}

	const consentId = String(body?.consentId ?? "");
	const event = body?.event === "change" ? "change" : "first";
	const acceptType = String(body?.acceptType ?? "");
	if (!UUID.test(consentId) || !ALLOWED_ACCEPT.has(acceptType)) {
		return new Response("Invalid consent data", { status: 400 });
	}

	const revision = Number.isInteger(body?.revision) ? body.revision : null;
	const path = typeof body?.path === "string" ? body.path.slice(0, 200) : null;
	// Nur das Land (von Cloudflare), keine IP-Adresse
	const country = ((request as any).cf?.country as string | undefined) ?? null;
	// Projekt-Kennung kommt aus wrangler.jsonc (vars.CONSENT_SITE), nicht vom Browser
	const site = String((env as any).CONSENT_SITE ?? "unbekannt");
	const host = new URL(request.url).host;

	await ensureTable(db);
	await db
		.prepare(
			`INSERT INTO consent_log (consent_id, event, accept_type, accepted, rejected, revision, path, country, site, host)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		)
		.bind(
			consentId,
			event,
			acceptType,
			JSON.stringify(cleanList(body?.accepted)),
			JSON.stringify(cleanList(body?.rejected)),
			revision,
			path,
			country,
			site,
			host,
		)
		.run();

	return new Response(null, { status: 204 });
};
