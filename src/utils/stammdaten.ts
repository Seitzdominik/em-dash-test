/**
 * Stammdaten: zentrale Unternehmensdaten (Collection "stammdaten", genau ein Eintrag).
 *
 * Platzhalter in Rechtstexten:
 *   {feld}                 → Wert aus den Stammdaten (Feld-Slug), z. B. {firma}, {email}
 *   {adresse}              → Straße, PLZ Ort (berechnet)
 *   {name}                 → Markenname, sonst Firma (berechnet)
 *
 * Bedingungen am Anfang eines Absatzes oder einer Überschrift:
 *   [wenn:feld]            → nur anzeigen, wenn das Feld befüllt ist
 *   [wenn:feld1|feld2]     → wenn mindestens eines befüllt ist
 *   [wenn:feld=Text]       → wenn der Wert mit "Text" beginnt (für Auswahlfelder)
 *
 * Absätze, deren Platzhalter alle leer sind, werden automatisch ausgeblendet.
 */
import { getEmDashCollection } from "emdash";

export type Stammdaten = Record<string, any>;

export async function getStammdaten(): Promise<Stammdaten | null> {
	try {
		const { entries } = await getEmDashCollection("stammdaten" as any, { limit: 1 } as any);
		const data = (entries?.[0] as any)?.data;
		return data ?? null;
	} catch {
		return null;
	}
}

function toText(v: unknown): string {
	if (v == null) return "";
	if (typeof v === "string") return v.trim();
	if (typeof v === "number") return String(v);
	return "";
}

/** Flache Werte-Tabelle inkl. berechneter Felder */
export function stammdatenValues(s: Stammdaten | null): Record<string, string> {
	const out: Record<string, string> = {};
	if (!s) return out;
	for (const [k, v] of Object.entries(s)) out[k] = toText(v);
	const ortZeile = [out.plz, out.ort].filter(Boolean).join(" ");
	out.adresse = [out.strasse, ortZeile].filter(Boolean).join(", ");
	out.name = out.markenname || out.firma || "";
	return out;
}

const PLACEHOLDER = /\{([a-z0-9_]+)\}/g;
const CONDITION = /^\s*\[wenn:([^\]]+)\]\s*/;

function conditionMet(expr: string, values: Record<string, string>): boolean {
	return expr.split("|").some((part) => {
		const [key, expected] = part.split("=").map((x) => x.trim());
		const value = values[key] ?? "";
		if (expected === undefined) return value !== "";
		return value.toLowerCase().startsWith(expected.toLowerCase());
	});
}

/** Ersetzt Platzhalter in Portable Text und blendet leere/bedingte Blöcke aus */
export function applyStammdaten(blocks: any[] | undefined, values: Record<string, string>): any[] {
	if (!Array.isArray(blocks)) return [];
	const result: any[] = [];

	for (const block of blocks) {
		if (block?._type !== "block" || !Array.isArray(block.children)) {
			result.push(block);
			continue;
		}

		const children = block.children.map((c: any) => ({ ...c }));

		// Bedingung am Anfang des ersten Text-Spans
		const first = children.find((c: any) => typeof c.text === "string");
		if (first) {
			const m = first.text.match(CONDITION);
			if (m) {
				if (!conditionMet(m[1], values)) continue;
				first.text = first.text.slice(m[0].length);
			}
		}

		let placeholders = 0;
		let filled = 0;
		for (const child of children) {
			if (typeof child.text !== "string") continue;
			child.text = child.text.replace(PLACEHOLDER, (_: string, key: string) => {
				placeholders++;
				const v = values[key] ?? "";
				if (v) filled++;
				return v;
			});
		}

		// Absatz nur aus leeren Platzhaltern (plus Beschriftung) → ausblenden
		if (placeholders > 0 && filled === 0) continue;

		result.push({ ...block, children });
	}

	return result;
}
