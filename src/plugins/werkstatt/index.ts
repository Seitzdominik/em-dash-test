/**
 * Werkstatt – Zeiterfassung (nativer Plugin).
 *
 * Daten liegen in normalen EmDash-Sammlungen (im Admin sichtbar und korrigierbar):
 *   kunden, projekte, taetigkeiten, zeiteintraege   (Schema: seed/werkstatt.seed.json)
 *
 * Routen unter /_emdash/api/plugins/werkstatt/<route>, alle mit Anmeldung
 * (Rolle ab Subscriber = Mitarbeiter). Aufrufe aus dem Browser brauchen den
 * Header `X-EmDash-Request: 1`.
 *
 *   GET  stammdaten  Ich, Kunden, Projekte, Tätigkeiten, mein laufender Eintrag
 *   POST sync        Offline-Warteschlange abgleichen (Kunden, Projekte, Einträge)
 *   GET  eintraege   Zeiteinträge aller Mitarbeiter in einem Zeitraum
 *
 * Verweise (Projekt → Kunde, Eintrag → Kunde/Projekt) laufen über einen Schlüssel:
 * `uid` (vom Gerät erzeugt, damit offline angelegte Datensätze sofort verweisbar sind),
 * bei im Admin angelegten Datensätzen ohne uid die Eintrags-ID.
 */
import { definePlugin } from "emdash";
import type { ResolvedPlugin } from "emdash";

const ROLLE_EDITOR = 40; // ab Editor: Einträge anderer Mitarbeiter ändern
const MAX_SEITEN = 50; // Sicherheitsgrenze beim Blättern (50 × 100 Einträge)
const UID_RE = /^[A-Za-z0-9_-]{8,64}$/;

type Daten = Record<string, unknown>;
interface Item {
	id: string;
	status?: string;
	data: Daten;
}
type Ctx = Parameters<ResolvedPlugin["routes"][string]["handler"]>[0];

function schluessel(item: Item): string {
	const uid = item.data.uid;
	return typeof uid === "string" && uid ? uid : item.id;
}

function text(v: unknown, max = 500): string | null {
	if (typeof v !== "string") return null;
	const t = v.trim();
	return t ? t.slice(0, max) : null;
}

function isoZeit(v: unknown): string | null {
	if (typeof v !== "string" || !v) return null;
	const d = new Date(v);
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function zeitString(v: unknown): string | null {
	if (v instanceof Date) return v.toISOString();
	return isoZeit(v);
}

/** Alle Einträge einer Sammlung (mit Blättern). */
async function alle(
	ctx: Ctx,
	collection: string,
	options: { where?: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc"> } = {},
): Promise<Item[]> {
	const out: Item[] = [];
	let cursor: string | undefined;
	for (let i = 0; i < MAX_SEITEN; i++) {
		const res = await ctx.content!.list(collection, {
			limit: 100,
			cursor,
			where: options.where as never,
			orderBy: options.orderBy,
		});
		out.push(...(res.items as unknown as Item[]));
		if (!res.hasMore || !res.cursor) break;
		cursor = res.cursor;
	}
	return out;
}

async function findeUid(ctx: Ctx, collection: string, uid: string): Promise<Item | null> {
	const res = await ctx.content!.list(collection, {
		limit: 1,
		where: { fieldFilters: { uid } } as never,
	});
	if (res.items[0]) return res.items[0] as unknown as Item;
	// Admin-Datensätze ohne uid: Schlüssel ist die Eintrags-ID
	const direkt = await ctx.content!.get(collection, uid).catch(() => null);
	return (direkt as unknown as Item) ?? null;
}

function eintragAusgabe(item: Item) {
	const d = item.data;
	return {
		uid: schluessel(item),
		id: item.id,
		mitarbeiter_id: d.mitarbeiter_id ?? null,
		mitarbeiter_name: d.mitarbeiter_name ?? null,
		kunde: d.kunde ?? null,
		kunde_name: d.kunde_name ?? null,
		projekt: d.projekt ?? null,
		projekt_nr: d.projekt_nr ?? null,
		projekt_name: d.projekt_name ?? null,
		taetigkeit: d.taetigkeit ?? null,
		start: zeitString(d.start),
		ende: zeitString(d.ende),
		minuten: typeof d.minuten === "number" ? d.minuten : null,
		notiz: d.notiz ?? null,
		zustand: d.zustand ?? "fertig",
		abgerechnet: d.abgerechnet === true,
	};
}

function minutenZwischen(start: string, ende: string | null): number | null {
	if (!ende) return null;
	return Math.max(0, Math.round((Date.parse(ende) - Date.parse(start)) / 60000));
}

// --- Abgleich -----------------------------------------------------------------

interface Ergebnis {
	uid: string;
	ok: boolean;
	fehler?: string;
}

async function syncKunde(ctx: Ctx, k: Daten): Promise<Ergebnis> {
	const uid = text(k.uid, 64);
	if (!uid || !UID_RE.test(uid)) return { uid: String(k.uid), ok: false, fehler: "UNGUELTIGE_UID" };
	const name = text(k.name, 200);
	if (!name) return { uid, ok: false, fehler: "NAME_FEHLT" };
	const vorhanden = await findeUid(ctx, "kunden", uid);
	if (vorhanden) return { uid, ok: true }; // Anlegen ist idempotent; Ändern nur im Admin
	await ctx.content!.create!("kunden", { title: name, ort: text(k.ort, 200), aktiv: true, uid });
	return { uid, ok: true };
}

async function syncProjekt(ctx: Ctx, p: Daten): Promise<Ergebnis> {
	const uid = text(p.uid, 64);
	if (!uid || !UID_RE.test(uid)) return { uid: String(p.uid), ok: false, fehler: "UNGUELTIGE_UID" };
	const name = text(p.name, 200);
	const kunde = text(p.kunde, 64);
	if (!name || !kunde) return { uid, ok: false, fehler: "PFLICHTFELD_FEHLT" };
	const vorhanden = await findeUid(ctx, "projekte", uid);
	if (vorhanden) return { uid, ok: true };
	const kundeItem = await findeUid(ctx, "kunden", kunde);
	await ctx.content!.create!("projekte", {
		title: name,
		nummer: text(p.nummer, 20),
		kunde: kundeItem ? schluessel(kundeItem) : kunde,
		kunde_name: kundeItem ? String(kundeItem.data.title ?? "") : text(p.kunde_name, 200),
		projektstatus: "aktiv",
		uid,
	});
	return { uid, ok: true };
}

async function syncEintrag(ctx: Ctx, e: Daten): Promise<Ergebnis> {
	const user = ctx.user!;
	const uid = text(e.uid, 64);
	if (!uid || !UID_RE.test(uid)) return { uid: String(e.uid), ok: false, fehler: "UNGUELTIGE_UID" };

	const vorhanden = await findeUid(ctx, "zeiteintraege", uid);
	const besitzer = vorhanden ? String(vorhanden.data.mitarbeiter_id ?? "") : user.id;
	if (besitzer !== user.id && user.role < ROLLE_EDITOR) {
		return { uid, ok: false, fehler: "NICHT_ERLAUBT" };
	}

	if (e.geloescht === true) {
		if (vorhanden) await ctx.content!.update!("zeiteintraege", vorhanden.id, { geloescht: true });
		return { uid, ok: true };
	}

	const start = isoZeit(e.start);
	if (!start) return { uid, ok: false, fehler: "START_FEHLT" };
	const ende = isoZeit(e.ende);
	if (ende && Date.parse(ende) < Date.parse(start)) return { uid, ok: false, fehler: "ENDE_VOR_START" };
	const laeuft = !ende;

	const kunde = text(e.kunde, 64);
	const projekt = text(e.projekt, 64);
	const projektName = text(e.projekt_name, 200);
	const taetigkeit = text(e.taetigkeit, 200);
	const mitarbeiterName = vorhanden
		? String(vorhanden.data.mitarbeiter_name ?? "")
		: user.name || user.email;

	const tag = start.slice(0, 10);
	const daten: Daten = {
		title: [tag, mitarbeiterName, text(e.projekt_nr, 20) ?? projektName, taetigkeit]
			.filter(Boolean)
			.join(" · "),
		mitarbeiter_id: besitzer,
		mitarbeiter_name: mitarbeiterName,
		kunde,
		kunde_name: text(e.kunde_name, 200),
		projekt,
		projekt_nr: text(e.projekt_nr, 20),
		projekt_name: projektName,
		taetigkeit,
		start,
		ende,
		minuten: minutenZwischen(start, ende),
		notiz: text(e.notiz, 2000),
		zustand: laeuft ? "laeuft" : "fertig",
		geloescht: false,
		uid,
	};

	if (vorhanden) {
		await ctx.content!.update!("zeiteintraege", vorhanden.id, daten);
	} else {
		await ctx.content!.create!("zeiteintraege", daten);
	}
	return { uid, ok: true };
}

async function sicher(fn: () => Promise<Ergebnis>, uid: unknown, ctx: Ctx): Promise<Ergebnis> {
	try {
		return await fn();
	} catch (err) {
		ctx.log.error("Abgleich fehlgeschlagen", { uid, fehler: String(err) });
		return { uid: String(uid), ok: false, fehler: "SERVERFEHLER" };
	}
}

function liste(v: unknown): Daten[] {
	return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Daten[]).slice(0, 200) : [];
}

// --- Plugin -------------------------------------------------------------------

export function createPlugin(): ResolvedPlugin {
	return definePlugin({
		id: "werkstatt",
		version: "0.1.0",
		capabilities: ["content:read", "content:write"],
		routes: {
			stammdaten: {
				permission: "content:read",
				methods: ["GET"],
				handler: async (ctx) => {
					const user = ctx.user;
					if (!user) return { ok: false, fehler: "NICHT_ANGEMELDET" };

					const [kunden, projekte, taetigkeiten, laufend] = await Promise.all([
						alle(ctx, "kunden"),
						alle(ctx, "projekte"),
						alle(ctx, "taetigkeiten", { orderBy: { reihenfolge: "asc" } }),
						ctx.content!.list("zeiteintraege", {
							limit: 5,
							where: { fieldFilters: { mitarbeiter_id: user.id, zustand: "laeuft", geloescht: false } } as never,
						}),
					]);

					return {
						ok: true,
						ich: { id: user.id, name: user.name || user.email, email: user.email, rolle: user.role },
						kunden: kunden
							.filter((k) => k.data.aktiv !== false)
							.map((k) => ({ uid: schluessel(k), name: k.data.title ?? "", ort: k.data.ort ?? null })),
						projekte: projekte
							.filter((p) => p.data.projektstatus !== "abgeschlossen")
							.map((p) => ({
								uid: schluessel(p),
								name: p.data.title ?? "",
								nummer: p.data.nummer ?? null,
								kunde: p.data.kunde ?? null,
							})),
						taetigkeiten: taetigkeiten
							.filter((t) => t.data.aktiv !== false)
							.map((t) => String(t.data.title ?? ""))
							.filter(Boolean),
						laufend: (laufend.items as unknown as Item[]).map(eintragAusgabe),
					};
				},
			},

			sync: {
				permission: "content:read",
				methods: ["POST"],
				handler: async (ctx) => {
					if (!ctx.user) return { ok: false, fehler: "NICHT_ANGEMELDET" };
					const input = (ctx.input ?? {}) as Daten;
					const ergebnisse: Ergebnis[] = [];
					// Reihenfolge wichtig: erst Kunden, dann Projekte, dann Einträge
					for (const k of liste(input.kunden)) ergebnisse.push(await sicher(() => syncKunde(ctx, k), k.uid, ctx));
					for (const p of liste(input.projekte)) ergebnisse.push(await sicher(() => syncProjekt(ctx, p), p.uid, ctx));
					for (const e of liste(input.eintraege)) ergebnisse.push(await sicher(() => syncEintrag(ctx, e), e.uid, ctx));
					return { ok: true, ergebnisse };
				},
			},

			eintraege: {
				permission: "content:read",
				methods: ["GET"],
				handler: async (ctx) => {
					if (!ctx.user) return { ok: false, fehler: "NICHT_ANGEMELDET" };
					const q = (ctx.input ?? {}) as Record<string, unknown>;
					const von = isoZeit(q.von) ?? new Date(Date.now() - 7 * 86400000).toISOString();
					const bis = isoZeit(q.bis) ?? new Date(Date.now() + 86400000).toISOString();
					const filter: Record<string, unknown> = { start: { gte: von, lt: bis }, geloescht: false };
					const mitarbeiter = text(q.mitarbeiter, 64);
					if (mitarbeiter) filter.mitarbeiter_id = mitarbeiter;
					const projekt = text(q.projekt, 64);
					if (projekt) filter.projekt = projekt;
					const items = await alle(ctx, "zeiteintraege", {
						where: { fieldFilters: filter },
						orderBy: { start: "desc" },
					});
					return { ok: true, von, bis, eintraege: items.map(eintragAusgabe) };
				},
			},
		},
	});
}

export default createPlugin;
