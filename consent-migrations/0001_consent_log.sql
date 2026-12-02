-- Referenz: Die Tabelle wird beim ersten Aufruf von /api/consent automatisch angelegt.
CREATE TABLE IF NOT EXISTS consent_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	consent_id TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	event TEXT NOT NULL,          -- first | change
	accept_type TEXT NOT NULL,    -- all | necessary | custom
	accepted TEXT NOT NULL,       -- JSON-Liste der akzeptierten Kategorien
	rejected TEXT NOT NULL,       -- JSON-Liste der abgelehnten Kategorien
	revision INTEGER,             -- Banner-Version
	path TEXT,                    -- Seite, auf der zugestimmt wurde
	country TEXT,                 -- Land laut Cloudflare (keine IP)
	site TEXT,                    -- Projekt-Kennung (wrangler.jsonc: vars.CONSENT_SITE)
	host TEXT                     -- Domain, auf der zugestimmt wurde
);
CREATE INDEX IF NOT EXISTS idx_consent_log_site ON consent_log (site, created_at);
CREATE INDEX IF NOT EXISTS idx_consent_log_consent_id ON consent_log (consent_id);
