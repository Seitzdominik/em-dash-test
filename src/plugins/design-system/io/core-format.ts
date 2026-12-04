/**
 * CoreFramework-Presets (.core) lesen und schreiben.
 *
 * Dateiformat (CF, functions/sanitizePreset.ts + PresetManager):
 *   LZString.compressToUTF16(JSON.stringify(preset))
 *
 * Abgebildet werden COLOR_SYSTEM, die erste Gruppe von FLUID_TYPOGRAPHY und
 * FLUID_SPACING, variablePrefix und – nur als Hinweis – FONTS. Alles andere
 * (styleSheetData, COMPONENTS, STYLESHEETS, Breakpoints, weitere Gruppen …)
 * landet im Bericht „nicht übernommen“.
 */
import { colord, extend } from "colord";
import hwbPlugin from "colord/plugins/hwb";
import labPlugin from "colord/plugins/lab";
import lchPlugin from "colord/plugins/lch";
import namesPlugin from "colord/plugins/names";
import LZString from "lz-string";
import { resolveColor, resolveDark } from "../engine/colors";
import { stepNames } from "../engine/scales";
import {
	CORE_ROLES,
	isReservedSlug,
	SLUG_RE,
	validateConfig,
	type CoreRole,
	type DesignSystemConfig,
	type FluidScale,
	type PaletteColor,
	type ValidationIssue,
} from "../engine/schema";
import type { CatalogFont } from "../fonts/catalog-data";
import {
	CF_APP_VERSION,
	CF_DEFAULT_SPACING_GROUP,
	CF_DEFAULT_TYPOGRAPHY_GROUP,
	corePresetSchema,
	type CoreColorItem,
	type CoreFluidGroup,
	type CorePreset,
} from "../vendor/core-framework/presetSchema";

extend([namesPlugin, lchPlugin, labPlugin, hwbPlugin]);

export type CoreImportResult =
	| { ok: true; config: DesignSystemConfig; report: CoreReport }
	| { ok: false; error: string; issues?: ValidationIssue[] };

export interface CoreReport {
	/** übernommen */
	applied: string[];
	/** Hinweise (z. B. Schrift im Katalog verfügbar) */
	notes: string[];
	/** nicht abbildbar */
	skipped: string[];
}

// ---------------------------------------------------------------------------
// Datei <-> Objekt
// ---------------------------------------------------------------------------

export function decodeCoreFile(text: string): unknown {
	const trimmed = text.trim();
	if (trimmed.startsWith("{")) {
		try {
			return JSON.parse(trimmed);
		} catch {
			return null;
		}
	}
	const json = LZString.decompressFromUTF16(text);
	if (!json) return null;
	try {
		return JSON.parse(json);
	} catch {
		return null;
	}
}

export function encodeCoreFile(preset: CorePreset): string {
	return LZString.compressToUTF16(JSON.stringify(preset));
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** ULID-ähnliche ID wie in CF-Presets (Zeit + Zufall). */
function ulid(): string {
	let time = Date.now();
	let out = "";
	for (let i = 0; i < 10; i++) {
		out = CROCKFORD[time % 32] + out;
		time = Math.floor(time / 32);
	}
	const rnd = crypto.getRandomValues(new Uint8Array(16));
	for (let i = 0; i < 16; i++) out += CROCKFORD[rnd[i] % 32];
	return out;
}

const GROUP_NAMES: Record<PaletteColor["group"], string> = {
	brand: "Brand",
	neutral: "Neutral",
	status: "Status",
	custom: "Custom",
};

function toCoreColor(color: PaletteColor, prefixId: (id: string) => string): CoreColorItem {
	const r = resolveColor(color);
	const dark = resolveDark(color);
	const named = (suffix: string, list: Array<{ light: string; dark: string }>, mode: "light" | "dark") =>
		list.map((v, i) => ({ name: `${color.slug}-${suffix}-${i + 1}`, value: v[mode] }));
	return {
		id: prefixId(color.id),
		name: color.slug,
		value: color.light,
		format: "hex",
		isDarkMode: dark !== color.light,
		darkValue: dark,
		transparent: color.transparencies,
		transparentVariables: color.transparencies ? r.transparencies.map((t) => t.variant) : [],
		isShades: color.shades > 0,
		shadesNumber: color.shades,
		shades: named("d", r.shades, "light"),
		darkShades: named("d", r.shades, "dark"),
		isTints: color.tints > 0,
		tintsNumber: color.tints,
		tints: named("l", r.tints, "light"),
		darkTints: named("l", r.tints, "dark"),
		gen: ["text", "bg", "border"],
	};
}

function toCoreGroup(scale: FluidScale, base: typeof CF_DEFAULT_TYPOGRAPHY_GROUP | typeof CF_DEFAULT_SPACING_GROUP, key: "fontSize" | "size") {
	return {
		id: base.id,
		name: base.name,
		min: { [key]: scale.minBase, scaleRatio: scale.minRatio, screenWidth: scale.minViewport },
		max: { [key]: scale.maxBase, scaleRatio: scale.maxRatio, screenWidth: scale.maxViewport },
		steps: stepNames(scale.stepsBelow, scale.stepsAbove).join(","),
		namingConvention: base.namingConvention,
		baseScaleIndex: scale.stepsBelow,
		mode: "fluid" as const,
	};
}

/**
 * Vollständiges CF-Preset. root_font_size ist 16 (EmDash-Vorlage), nicht CFs 10 –
 * CF rechnet damit dieselben rem-Werte wie diese Website.
 */
export function exportCorePreset(config: DesignSystemConfig, name = "EmDash Design-System"): { preset: CorePreset; report: string[] } {
	const ids = new Set<string>();
	const prefixId = (id: string) => {
		let out = /^[0-9A-Z]{26}$/.test(id) ? id : ulid();
		while (ids.has(out)) out = ulid();
		ids.add(out);
		return out;
	};
	const groups = (Object.keys(GROUP_NAMES) as PaletteColor["group"][])
		.map((g) => ({
			id: ulid(),
			name: GROUP_NAMES[g],
			colors: config.colors.filter((c) => c.group === g).map((c) => toCoreColor(c, prefixId)),
		}))
		.filter((g) => g.colors.length > 0);

	const preset: CorePreset = {
		id: ulid(),
		name,
		description: "Exportiert aus dem EmDash Design-System",
		date: new Date().toISOString(),
		app_version: CF_APP_VERSION,
		variablePrefix: config.variablePrefix,
		preferences: {
			root_font_size: 16,
			min_screen_width: config.typography.scale.minViewport,
			max_screen_width: config.typography.scale.maxViewport,
			is_rem: true,
		},
		breakpoints: [
			[0, 1400],
			[0, 992],
			[0, 768],
			[0, 480],
		],
		styleSheetData: {
			colorStyles: [],
			typographyStyles: [],
			spacingStyles: [],
			layoutsStyles: [],
			designStyles: [],
			componentsStyles: [],
			otherStyles: [],
		},
		modulesData: {
			COLOR_SYSTEM: { groups },
			FLUID_TYPOGRAPHY: { groups: [toCoreGroup(config.typography.scale, CF_DEFAULT_TYPOGRAPHY_GROUP, "fontSize")] },
			FLUID_SPACING: { groups: [toCoreGroup(config.spacing.scale, CF_DEFAULT_SPACING_GROUP, "size")] },
			COMPONENTS: { components: [] },
			FONTS: { fonts: [] },
		},
	};
	const report = [
		"Exportiert: Farben (mit Hell-/Dunkelwerten, Shades, Tints, Transparenzen), Schriftgrößen-Skala, Abstands-Skala, Variablen-Präfix.",
		"Nur im JSON-Preset enthalten: Rollen, Schriften, Abstands-Paare, Überschriften-Zuordnung, Buttons, Links, Rundungen.",
	];
	if (config.typography.scale.minViewport !== config.spacing.scale.minViewport || config.typography.scale.maxViewport !== config.spacing.scale.maxViewport) {
		report.push("Hinweis: Schrift- und Abstands-Skala nutzen unterschiedliche Viewports; CF kennt nur einen globalen Bereich (es gilt der der Schrift-Skala, pro Gruppe sind die Werte zusätzlich hinterlegt).");
	}
	return { preset, report };
}

export function exportCoreFile(config: DesignSystemConfig, name?: string): { file: string; report: string[] } {
	const { preset, report } = exportCorePreset(config, name);
	return { file: encodeCoreFile(preset), report };
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

function toHex(value: string | undefined): string | null {
	if (!value || /var\(/.test(value)) return null;
	const c = colord(value.trim());
	return c.isValid() ? c.toHex() : null;
}

export function toSlug(name: string): string {
	let s = name
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/ß/g, "ss")
		.replace(/[^a-z0-9-]+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
	if (!/^[a-z]/.test(s)) s = `c-${s}`;
	return s.slice(0, 40).replace(/-$/, "") || "farbe";
}

function groupFromName(name: string): PaletteColor["group"] {
	if (/brand|marke/i.test(name)) return "brand";
	if (/status|feedback|state/i.test(name)) return "status";
	if (/neutral|base|background|text|grau|gray|grey/i.test(name)) return "neutral";
	return "custom";
}

const ROLE_CANDIDATES: Record<CoreRole, string[]> = {
	brand: ["primary", "brand", "action", "accent"],
	text: ["text", "text-body", "body-text", "text-dark", "foreground", "text-primary"],
	textSecondary: ["text-secondary", "text-light", "text-subtle", "secondary-text", "text-muted"],
	muted: ["muted", "text-muted", "text-meta"],
	background: ["background", "bg-body", "bg", "body", "bg-base"],
	surface: ["surface", "bg-surface", "card", "bg-card", "bg-light"],
	border: ["border", "border-color", "line", "divider", "border-light"],
};

const ROLE_LABELS: Record<CoreRole, string> = {
	brand: "Primär/Marke",
	text: "Text",
	textSecondary: "Text sekundär",
	muted: "Text gedämpft",
	background: "Hintergrund",
	surface: "Fläche",
	border: "Rahmen",
};

function lockedList(list: Array<{ value: string }> | undefined, count: number): string[] | undefined {
	if (!list || list.length !== count || count === 0) return undefined;
	const hexes = list.map((v) => toHex(v.value));
	return hexes.every((h): h is string => h !== null) ? hexes : undefined;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const numberOf = (v: unknown, fallback: number) => {
	const n = typeof v === "string" ? Number.parseFloat(v) : typeof v === "number" ? v : Number.NaN;
	return Number.isFinite(n) ? n : fallback;
};

function scaleFromGroup(
	group: CoreFluidGroup,
	key: "fontSize" | "size",
	current: FluidScale,
	prefs: { min?: number; max?: number },
	label: string,
	report: CoreReport,
): FluidScale {
	const steps = group.steps.split(",").map((s) => s.trim()).filter(Boolean);
	const base = clamp(Math.round(group.baseScaleIndex), 0, Math.max(0, steps.length - 1));
	const stepsBelow = clamp(base, 0, 6);
	const stepsAbove = clamp(steps.length - 1 - base, 0, 8);
	if (stepsBelow !== base || stepsAbove !== steps.length - 1 - base) {
		report.skipped.push(`${label}: mehr Stufen als unterstützt (max. 6 kleiner, 8 größer) – gekürzt.`);
	}
	const ours = stepNames(stepsBelow, stepsAbove);
	if (ours.join(",") !== steps.slice(base - stepsBelow, base + stepsAbove + 1).join(",")) {
		report.notes.push(`${label}: Stufen heißen hier ${ours.join(", ")} (in der .core-Datei: ${steps.join(", ")}).`);
	}
	if (group.mode === "fluid_manual") report.skipped.push(`${label}: manuelle Größen (fluid_manual) – es wird die berechnete Skala verwendet.`);
	const scale: FluidScale = {
		minViewport: clamp(Math.round(numberOf(group.min.screenWidth, prefs.min ?? current.minViewport)), 240, 1200),
		maxViewport: clamp(Math.round(numberOf(group.max.screenWidth, prefs.max ?? current.maxViewport)), 600, 2560),
		minBase: clamp(numberOf(group.min[key], current.minBase), 4, 64),
		maxBase: clamp(numberOf(group.max[key], current.maxBase), 4, 96),
		minRatio: clamp(numberOf(group.min.scaleRatio, current.minRatio), 1, 2),
		maxRatio: clamp(numberOf(group.max.scaleRatio, current.maxRatio), 1, 2),
		stepsBelow,
		stepsAbove,
		fixSmallSteps: current.fixSmallSteps,
	};
	if (scale.maxViewport <= scale.minViewport) scale.maxViewport = Math.max(600, scale.minViewport + 100);
	report.applied.push(
		`${label}: ${scale.minBase}→${scale.maxBase} px, Verhältnis ${scale.minRatio}→${scale.maxRatio}, ${scale.minViewport}–${scale.maxViewport} px, ${ours.length} Stufen.`,
	);
	return scale;
}

function firstGroup(module: unknown): { group: CoreFluidGroup | null; extra: number } {
	if (!module || typeof module !== "object") return { group: null, extra: 0 };
	const m = module as { groups?: CoreFluidGroup[]; isDisabled?: boolean } & CoreFluidGroup;
	if (Array.isArray(m.groups)) {
		if (m.isDisabled) return { group: null, extra: 0 };
		const active = m.groups.filter((g) => !g.isDisabled);
		return { group: active[0] ?? null, extra: Math.max(0, active.length - 1) };
	}
	return typeof m.steps === "string" ? { group: m, extra: 0 } : { group: null, extra: 0 };
}

/**
 * .core → Konfiguration. Ausgangspunkt ist die aktuelle Konfiguration: Was die
 * .core-Datei nicht enthält (Schriften, Buttons, Links …), bleibt erhalten.
 */
export function importCoreFile(text: string, current: DesignSystemConfig, catalog: CatalogFont[] = []): CoreImportResult {
	const raw = decodeCoreFile(text);
	if (!raw) return { ok: false, error: "Die Datei konnte nicht gelesen werden (keine gültige .core-Datei)." };
	const parsed = corePresetSchema.safeParse(raw);
	if (!parsed.success) return { ok: false, error: "Die .core-Datei hat ein unbekanntes Format." };
	const preset = parsed.data;
	const report: CoreReport = { applied: [], notes: [], skipped: [] };
	const config: DesignSystemConfig = structuredClone(current);
	const modules = preset.modulesData ?? {};

	// --- Farben ---------------------------------------------------------------
	const cs = modules.COLOR_SYSTEM;
	if (cs && !cs.isDisabled && cs.groups.length) {
		const colors: PaletteColor[] = [];
		const slugs = new Set<string>();
		const ids = new Set<string>();
		let skippedColors = 0;
		for (const group of cs.groups) {
			if (group.isDisabled) {
				report.skipped.push(`Farbgruppe „${group.name}“ ist in CF deaktiviert – nicht übernommen.`);
				continue;
			}
			for (const item of group.colors) {
				const light = toHex(item.value);
				if (!light) {
					report.skipped.push(`Farbe „${item.name}“: Wert „${item.value.slice(0, 40)}“ ist keine feste Farbe (z. B. var()) – nicht übernommen.`);
					continue;
				}
				if (colors.length >= 60) {
					skippedColors++;
					continue;
				}
				const darkHex = item.isDarkMode ? toHex(item.darkValue) : null;
				let slug = toSlug(item.name);
				if (isReservedSlug(slug)) slug = `c-${slug.slice(0, 34)}-x`;
				for (let n = 2; slugs.has(slug) || !SLUG_RE.test(slug); n++) slug = `${toSlug(item.name).slice(0, 34)}-v${n}`;
				slugs.add(slug);
				let id = /^[a-zA-Z0-9_-]{1,64}$/.test(item.id) ? item.id : `c${colors.length}`;
				while (ids.has(id)) id = `${id}-x`;
				ids.add(id);
				const shades = item.isShades ? clamp(item.shadesNumber ?? item.shades?.length ?? 0, 0, 10) : 0;
				const tints = item.isTints ? clamp(item.tintsNumber ?? item.tints?.length ?? 0, 0, 10) : 0;
				const locked = {
					lightShades: lockedList(item.shades, shades),
					lightTints: lockedList(item.tints, tints),
					darkShades: darkHex ? lockedList(item.darkShades, shades) : undefined,
					darkTints: darkHex ? lockedList(item.darkTints, tints) : undefined,
				};
				const hasLocked = Object.values(locked).some(Boolean);
				colors.push({
					id,
					label: item.name.slice(0, 60) || slug,
					slug,
					group: groupFromName(group.name),
					light,
					dark: darkHex ?? light,
					shades,
					tints,
					transparencies: Boolean(item.transparent),
					...(hasLocked ? { locked: JSON.parse(JSON.stringify(locked)) } : {}),
				});
			}
		}
		if (skippedColors) report.skipped.push(`${skippedColors} weitere Farben übersprungen (maximal 60).`);
		if (colors.length) {
			const noDark = colors.filter((c) => c.dark === c.light).length;
			report.applied.push(`${colors.length} Farben übernommen (Shades/Tints exakt wie in CF berechnet).`);
			if (noDark) report.notes.push(`${noDark} Farben ohne Dunkelwert in der .core-Datei: gleicher Wert in beiden Modi (unter „Farben“ auf „automatisch“ umstellbar).`);

			// Rollen zuordnen
			const bySlug = new Map(colors.map((c) => [c.slug, c]));
			const previous = config.colors;
			for (const role of CORE_ROLES) {
				const hit = ROLE_CANDIDATES[role].map((s) => bySlug.get(s)).find(Boolean);
				if (hit) {
					config.roles[role] = hit.id;
					report.applied.push(`Rolle ${ROLE_LABELS[role]} → „${hit.label}“.`);
					continue;
				}
				const target = config.roles[role];
				if (target === null) continue; // optionale Rolle bleibt Vorlage
				const keep = previous.find((c) => c.id === target);
				if (!keep) continue;
				if (colors.some((c) => c.id === keep.id)) continue;
				let slug = keep.slug;
				for (let n = 1; colors.some((c) => c.slug === slug); n++) slug = `${keep.slug.slice(0, 30)}-vorlage${n > 1 ? n : ""}`;
				colors.push({ ...keep, slug });
				report.notes.push(`Rolle ${ROLE_LABELS[role]}: keine passende Farbe in der .core-Datei – bisherige Farbe „${keep.label}“ behalten.`);
			}
			config.colors = colors.slice(0, 60);
			const ok = new Set(config.colors.map((c) => c.id));
			for (const key of ["color", "hoverColor"] as const) {
				if (!ok.has(config.links[key])) config.links[key] = config.roles.text;
			}
		}
	} else {
		report.notes.push("Keine Farben in der .core-Datei – Farben unverändert.");
	}

	// --- Skalen ---------------------------------------------------------------
	const prefs = { min: preset.preferences?.min_screen_width, max: preset.preferences?.max_screen_width };
	const typo = firstGroup(modules.FLUID_TYPOGRAPHY);
	if (typo.group) {
		config.typography.scale = scaleFromGroup(typo.group, "fontSize", config.typography.scale, prefs, "Schriftgrößen", report);
		const names = new Set(stepNames(config.typography.scale.stepsBelow, config.typography.scale.stepsAbove));
		const fallback = [...names];
		for (const h of ["h1", "h2", "h3", "h4", "h5", "h6"] as const) {
			if (!names.has(config.typography.headingMap[h])) {
				const idx = Math.max(0, fallback.length - 1 - (Number(h[1]) - 1));
				config.typography.headingMap[h] = fallback[idx];
			}
		}
	}
	if (typo.extra) report.skipped.push(`${typo.extra} weitere Schriftgrößen-Gruppe(n) – nur die erste wird übernommen.`);
	const space = firstGroup(modules.FLUID_SPACING);
	if (space.group) {
		config.spacing.scale = scaleFromGroup(space.group, "size", config.spacing.scale, prefs, "Abstände", report);
		const names = new Set(stepNames(config.spacing.scale.stepsBelow, config.spacing.scale.stepsAbove));
		config.spacing.pairs = config.spacing.pairs.filter(([a, b]) => names.has(a) && names.has(b));
		if (!names.has(config.spacing.pagePadding)) config.spacing.pagePadding = "m";
		const [a, b] = config.spacing.sectionSpace.split("-");
		if (!names.has(a) || (b && !names.has(b))) config.spacing.sectionSpace = names.has("xl") ? "xl" : "m";
	}
	if (space.extra) report.skipped.push(`${space.extra} weitere Abstands-Gruppe(n) – nur die erste wird übernommen.`);

	// --- Präfix ---------------------------------------------------------------
	if (typeof preset.variablePrefix === "string" && preset.variablePrefix) {
		const p = preset.variablePrefix.toLowerCase().replace(/^-+/, "");
		const normalized = p.endsWith("-") ? p : `${p}-`;
		if (/^[a-z][a-z0-9]{0,9}-$/.test(normalized)) {
			config.variablePrefix = normalized;
			report.applied.push(`Variablen-Präfix „${normalized}“.`);
		} else report.skipped.push(`Variablen-Präfix „${preset.variablePrefix}“ ist hier nicht erlaubt – ohne Präfix übernommen.`);
	}
	const rootSize = preset.preferences?.root_font_size;
	if (rootSize && rootSize !== 16) {
		report.notes.push(`CF rechnete mit root_font_size ${rootSize}; hier gilt 16 px – die px-Größen bleiben gleich, die rem-Werte werden neu berechnet.`);
	}

	// --- Schriften (nur Hinweise) ----------------------------------------------
	const fonts = modules.FONTS?.fonts ?? [];
	for (const font of fonts) {
		if (font.enable === false) continue;
		const fam = font.family.replace(/["']/g, "").trim();
		const match = catalog.find((c) => [c.label, c.family, c.family.replace(/ Variable$/, "")].some((n) => n.toLowerCase() === fam.toLowerCase()));
		if (match) report.notes.push(`Schrift „${fam}“ ist im Katalog verfügbar – unter „Schriften“ auswählen.`);
		else report.skipped.push(`Schrift „${fam}“ ist nicht im Katalog – bitte als WOFF2 unter „Schriften“ hochladen.`);
	}

	// --- Nicht abbildbar ------------------------------------------------------
	const sheet = preset.styleSheetData ?? {};
	const sheetGroups = Object.values(sheet).reduce<number>((n, v) => n + (Array.isArray(v) ? v.length : 0), 0);
	if (sheetGroups) report.skipped.push(`${sheetGroups} Stylesheet-Gruppen (styleSheetData: Utilities, Layouts, Headings …) – freies CSS wird aus Sicherheitsgründen nicht übernommen.`);
	const comps = (modules.COMPONENTS as { components?: unknown[] } | undefined)?.components;
	if (Array.isArray(comps) && comps.length) report.skipped.push(`${comps.length} Komponenten (COMPONENTS) – Buttons/Links bitte in den Tabs einstellen.`);
	if (modules.STYLESHEETS) report.skipped.push("Eigene Stylesheets (STYLESHEETS) – nicht übernommen.");
	if (preset.breakpoints?.length) report.skipped.push("Breakpoints – die Vorlage hat eigene Breakpoints.");
	if (preset.classPrefix) report.skipped.push(`Klassen-Präfix „${preset.classPrefix}“ – Utility-Klassen haben hier kein Präfix.`);

	const result = validateConfig(config);
	if (!result.ok) return { ok: false, error: "Nach dem Import ist die Konfiguration ungültig.", issues: result.issues };
	return { ok: true, config: result.config, report };
}
