/**
 * Die Bereiche des Design-System-Admins. Jeder Bereich bekommt die Entwurfs-Konfiguration
 * und eine update-Funktion (Kopie wird übergeben und darf verändert werden).
 *
 * Leitlinie: das Wichtigste sofort sichtbar und kompakt (wie im CoreFramework),
 * Technisches und Seltenes unter „Weitere Einstellungen“.
 */
import * as React from "react";
import { resolveColor, resolveDark } from "../engine/colors";
import type { FontAssets, UploadedFont } from "../engine/fonts";
import type { GeneratedCss } from "../engine/generate-css";
import { buildScale, stepNames, type ScaleStep } from "../engine/scales";
import {
	CORE_ROLES,
	OPTIONAL_ROLES,
	rolesUsingColor,
	type ColorMode,
	type CoreRole,
	type DesignSystemConfig,
	type FluidScale,
	type FontChoice,
	type PaletteColor,
	type ValidationIssue,
} from "../engine/schema";
import { toSlug } from "../io/core-format";
import { ColorInput, ColorText, Field, More, NumberInput, Section, Segmented, Select, SwatchPicker, Toggle } from "./fields";
import { sampleStack } from "./preview";

export type Update = (fn: (draft: DesignSystemConfig) => void) => void;

export interface TabProps {
	config: DesignSystemConfig;
	update: Update;
	issues: ValidationIssue[];
	generated: GeneratedCss | null;
	fonts: FontAssets;
}

const issueAt = (issues: ValidationIssue[], path: string) => issues.find((i) => i.path === path)?.message;

const Chevron = () => (
	<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
		<path d="m6 9 6 6 6-6" />
	</svg>
);

const GROUPS: Array<{ id: PaletteColor["group"]; label: string }> = [
	{ id: "brand", label: "Markenfarben" },
	{ id: "neutral", label: "Neutrale Farben" },
	{ id: "status", label: "Statusfarben" },
	{ id: "custom", label: "Weitere Farben" },
];

export const ROLE_INFO: Record<CoreRole, { label: string; help: string }> = {
	brand: { label: "Akzent & Buttons", help: "Buttons, Fokus-Rahmen, Hervorhebungen. Die Schrift auf Buttons wird automatisch lesbar gewählt." },
	text: { label: "Text", help: "Überschriften und Fließtext" },
	textSecondary: { label: "Text, zweitrangig", help: "Einleitungen und Untertitel" },
	muted: { label: "Text, dezent", help: "Datum, Beschriftungen. Leer lassen = wie in der Vorlage." },
	background: { label: "Seitenhintergrund", help: "Hintergrund der ganzen Seite" },
	surface: { label: "Karten & Felder", help: "Karten, Eingabefelder, Menüs, Cookie-Banner" },
	border: { label: "Linien & Rahmen", help: "Trennlinien und Rahmen" },
};

const ROLE_SHORT: Record<string, string> = {
	brand: "Buttons",
	text: "Text",
	textSecondary: "Text 2",
	muted: "Dezent",
	background: "Hintergrund",
	surface: "Karten",
	border: "Linien",
	"links.color": "Links",
	"links.hoverColor": "Link-Hover",
};

const WEIGHTS = [
	{ value: 100, label: "100 · Hauchdünn" },
	{ value: 200, label: "200 · Extraleicht" },
	{ value: 300, label: "300 · Leicht" },
	{ value: 400, label: "400 · Normal" },
	{ value: 500, label: "500 · Medium" },
	{ value: 600, label: "600 · Halbfett" },
	{ value: 700, label: "700 · Fett" },
	{ value: 800, label: "800 · Extrafett" },
	{ value: 900, label: "900 · Schwarz" },
];

/** Farbwert, wie er im gewählten Farbschema auf der Website erscheint. */
const shownColor = (c: PaletteColor, cm: ColorMode) => (cm === "dark" ? resolveDark(c) : c.light);

// ===========================================================================
// Farben
// ===========================================================================

function uniqueSlug(base: string, taken: Set<string>): string {
	const letters = "abcdefghijklmnopqrstuvwxyz";
	let slug = toSlug(base);
	for (let i = 0; taken.has(slug); i++) slug = `${toSlug(base).slice(0, 36)}-${letters[i % 26]}${i >= 26 ? letters[Math.floor(i / 26) % 26] : ""}`;
	return slug;
}

function ColorModeCard({ config, update }: Pick<TabProps, "config" | "update">) {
	const find = (role: CoreRole) => config.colors.find((c) => c.id === config.roles[role]);
	const bg = find("background");
	const text = find("text");
	const pic = (m: "light" | "dark") => {
		const b = bg ? (m === "light" ? bg.light : resolveDark(bg)) : m === "light" ? "#fafafa" : "#0a0a0a";
		const t = text ? (m === "light" ? text.light : resolveDark(text)) : m === "light" ? "#171717" : "#ededed";
		return (
			<span key={m} style={{ background: b, color: t }}>
				<i />
				<i />
			</span>
		);
	};
	const modes: Array<{ value: ColorMode; title: string; text: string; pics: Array<"light" | "dark"> }> = [
		{ value: "both", title: "Hell & Dunkel", text: "Folgt der Einstellung des Geräts; Besucher können im Footer umschalten.", pics: ["light", "dark"] },
		{ value: "light", title: "Nur hell", text: "Immer hell. Der Umschalter im Footer wird ausgeblendet.", pics: ["light"] },
		{ value: "dark", title: "Nur dunkel", text: "Immer dunkel. Der Umschalter im Footer wird ausgeblendet.", pics: ["dark"] },
	];
	return (
		<Section title="Farbschema" intro="Soll die Website hell, dunkel oder beides anbieten?">
			<div className="dsa-modes" role="radiogroup" aria-label="Farbschema">
				{modes.map((m) => (
					<button key={m.value} type="button" role="radio" aria-checked={config.colorMode === m.value} className="dsa-mode" onClick={() => update((d) => (d.colorMode = m.value))}>
						<span className="dsa-mode__pic">{m.pics.map(pic)}</span>
						<strong>{m.title}</strong>
						<small>{m.text}</small>
					</button>
				))}
			</div>
		</Section>
	);
}

function ColorRow(props: {
	color: PaletteColor;
	index: number;
	prevIndex: number;
	nextIndex: number;
	config: DesignSystemConfig;
	update: Update;
	issues: ValidationIssue[];
	open: boolean;
	onToggle: () => void;
	autoSlug: boolean;
	setAutoSlug: (on: boolean) => void;
}) {
	const { color, index, config, update } = props;
	const cm = config.colorMode;
	const resolved = React.useMemo(() => resolveColor(color), [color]);
	const used = rolesUsingColor(config, color.id);
	const dark = resolveDark(color);
	const value = shownColor(color, cm);
	const set = (fn: (c: PaletteColor) => void) => update((d) => fn(d.colors[index]));
	const setValue = (hex: string) => set((c) => (cm === "dark" ? (c.dark = hex) : (c.light = hex)));
	const slugError = issueAt(props.issues, `colors.${index}.slug`);
	const valueError = issueAt(props.issues, `colors.${index}.${cm === "dark" ? "dark" : "light"}`);
	const labelError = issueAt(props.issues, `colors.${index}.label`);
	const v = `--${config.variablePrefix}${color.slug}`;
	const modes = cm === "both" ? (["light", "dark"] as const) : ([cm] as const);
	return (
		<div className={`dsa-crow${props.open ? " is-open" : ""}`}>
			<div
				className="dsa-crow__head"
				onClick={props.onToggle}
				role="button"
				aria-expanded={props.open}
				tabIndex={0}
				onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), props.onToggle())}
			>
				<span onClick={(e) => e.stopPropagation()}>
					<SwatchPicker value={value} onChange={setValue} label={color.label} />
				</span>
				<span className="dsa-crow__name">
					<span className="dsa-crow__title">
						<strong>{color.label}</strong>
						{used.map((r) => (
							<span key={r} className="dsa-chip dsa-chip--brand">
								{ROLE_SHORT[r] ?? r}
							</span>
						))}
						{slugError || valueError || labelError ? <span className="dsa-badge">!</span> : null}
					</span>
					<code>{v}</code>
				</span>
				<ColorText value={value} onChange={setValue} label={`${color.label} – Farbwert`} />
				{cm === "both" ? (
					<span className="dsa-crow__dark" title={`Dunkelwert ${dark}`}>
						<span className="dsa-dot" style={{ background: dark }} />
						{color.dark === "auto" ? "Dunkel: auto" : "Dunkel: eigen"}
					</span>
				) : (
					<span />
				)}
				<span className="dsa-chev">
					<Chevron />
				</span>
			</div>
			{props.open ? (
				<div className="dsa-crow__body">
					<div className="dsa-grid">
						<Field label="Name" error={labelError}>
							{(id) => (
								<input
									id={id}
									className="dsa-input"
									value={color.label}
									maxLength={60}
									onChange={(e) => {
										const label = e.target.value;
										set((c) => {
											c.label = label;
											if (props.autoSlug && label.trim()) {
												const taken = new Set(config.colors.filter((x) => x.id !== c.id).map((x) => x.slug));
												c.slug = uniqueSlug(label, taken);
											}
										});
									}}
								/>
							)}
						</Field>
						<Field label="Variablenname" error={slugError}>
							{(id) => (
								<input
									id={id}
									className="dsa-input dsa-mono"
									value={color.slug}
									maxLength={40}
									spellCheck={false}
									onChange={(e) => {
										props.setAutoSlug(false);
										const slug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-");
										set((c) => (c.slug = slug));
									}}
								/>
							)}
						</Field>
						<Field label="Gruppe">
							{(id) => <Select id={id} value={color.group} options={GROUPS.map((g) => ({ value: g.id, label: g.label }))} onChange={(g) => set((c) => (c.group = g))} />}
						</Field>
						{cm === "both" ? (
							<Field label="Dunkelwert" help={color.dark === "auto" ? "Wird aus dem Hellwert berechnet." : undefined}>
								{(id) => (
									<div className="dsa-stack" style={{ gap: 8 }}>
										<Segmented
											label="Dunkelwert"
											full
											value={color.dark === "auto" ? "auto" : "manual"}
											options={[
												{ value: "auto", label: "Automatisch" },
												{ value: "manual", label: "Eigener" },
											]}
											onChange={(m) => set((c) => (c.dark = m === "auto" ? "auto" : dark))}
										/>
										{color.dark !== "auto" ? <ColorInput id={id} label="Dunkelwert" value={color.dark} onChange={(hex) => set((c) => (c.dark = hex))} /> : null}
									</div>
								)}
							</Field>
						) : null}
					</div>
					<h4 style={{ margin: "20px 0 10px" }}>Abstufungen</h4>
					<div className="dsa-grid">
						<Field label="Dunklere Stufen">
							{(id) => <NumberInput id={id} value={color.shades} min={0} max={10} onChange={(n) => set((c) => ((c.shades = Math.round(n)), delete c.locked))} />}
						</Field>
						<Field label="Hellere Stufen">
							{(id) => <NumberInput id={id} value={color.tints} min={0} max={10} onChange={(n) => set((c) => ((c.tints = Math.round(n)), delete c.locked))} />}
						</Field>
						<div className="dsa-field" style={{ justifyContent: "flex-end", paddingBottom: 6 }}>
							<Toggle checked={color.transparencies} onChange={(on) => set((c) => (c.transparencies = on))} label="Transparenzen" help="5 % bis 90 % Deckkraft" />
						</div>
					</div>
					{resolved.shades.length || resolved.tints.length ? (
						<div style={{ marginTop: 10 }}>
							{modes.map((m) => (
								<div key={m} className="dsa-ramp" title={m === "light" ? "Hell" : "Dunkel"}>
									{[...resolved.shades].reverse().map((s, i) => (
										<span key={`d${i}`} style={{ background: s[m] }} title={`${v}-d-${resolved.shades.length - i}`} />
									))}
									<span style={{ background: resolved.base[m], flex: 1.6 }} title={v} />
									{resolved.tints.map((s, i) => (
										<span key={`l${i}`} style={{ background: s[m] }} title={`${v}-l-${i + 1}`} />
									))}
								</div>
							))}
						</div>
					) : null}
					{color.locked ? (
						<p className="dsa-help" style={{ marginTop: 8 }}>
							Die Abstufungen stammen exakt aus einer .core-Datei.{" "}
							<button type="button" className="dsa-btn dsa-btn--sm" onClick={() => set((c) => delete c.locked)}>
								Neu berechnen
							</button>
						</p>
					) : null}
					<More label="Beschreibung">
						<Field label="Beschreibung" wide help="Nur zur Orientierung im Admin.">
							{(id) => (
								<input
									id={id}
									className="dsa-input"
									value={color.description ?? ""}
									maxLength={200}
									placeholder="z. B. Einsatzzweck"
									onChange={(e) => set((c) => (c.description = e.target.value || undefined))}
								/>
							)}
						</Field>
					</More>
					<div className="dsa-actions" style={{ marginTop: 16 }}>
						<button type="button" className="dsa-btn dsa-btn--sm" disabled={props.prevIndex < 0} onClick={() => update((d) => d.colors.splice(props.prevIndex, 0, ...d.colors.splice(index, 1)))}>
							↑ Nach oben
						</button>
						<button type="button" className="dsa-btn dsa-btn--sm" disabled={props.nextIndex < 0} onClick={() => update((d) => d.colors.splice(props.nextIndex, 0, ...d.colors.splice(index, 1)))}>
							↓ Nach unten
						</button>
						<button
							type="button"
							className="dsa-btn dsa-btn--sm"
							disabled={config.colors.length >= 60}
							onClick={() =>
								update((d) => {
									const taken = new Set(d.colors.map((x) => x.slug));
									const copy = structuredClone(d.colors[index]);
									copy.id = `c${Date.now().toString(36)}`;
									copy.label = `${copy.label} (Kopie)`.slice(0, 60);
									copy.slug = uniqueSlug(`${copy.slug}-kopie`, taken);
									d.colors.splice(index + 1, 0, copy);
								})
							}
						>
							Duplizieren
						</button>
						<span style={{ flex: 1 }} />
						{used.length ? <span className="dsa-help">Wird verwendet – zum Löschen erst eine andere Farbe zuweisen.</span> : null}
						<button
							type="button"
							className="dsa-btn dsa-btn--sm dsa-btn--danger"
							disabled={used.length > 0 || config.colors.length <= 1}
							onClick={() => {
								if (window.confirm(`Farbe „${color.label}“ löschen? Die Variable ${v} entfällt dann auf der Website.`)) update((d) => d.colors.splice(index, 1));
							}}
						>
							Löschen
						</button>
					</div>
				</div>
			) : null}
		</div>
	);
}

function RolesCard({ config, update, issues }: TabProps) {
	const cm = config.colorMode;
	const byId = new Map(config.colors.map((c) => [c.id, c]));
	const options = config.colors.map((c) => ({ value: c.id, label: c.label }));
	return (
		<Section title="Verwendung auf der Website" intro="Welche Farbe die Vorlage wofür nutzt. Alle übrigen Farben stehen als Variablen für eigene Blöcke bereit.">
			<div className="dsa-roles">
				{CORE_ROLES.map((role) => {
					const c = config.roles[role] ? byId.get(config.roles[role]!) : undefined;
					const err = issueAt(issues, `roles.${role}`);
					return (
						<div key={role} className="dsa-role">
							<div>
								<strong>{ROLE_INFO[role].label}</strong>
								{err ? <p className="dsa-error">{err}</p> : <span className="dsa-help">{ROLE_INFO[role].help}</span>}
							</div>
							<div className="dsa-role__pick">
								<span className="dsa-dot" style={{ background: c ? shownColor(c, cm) : "transparent", border: c ? undefined : "1px dashed var(--dsa-line)" }} />
								<Select
									value={config.roles[role] ?? ""}
									options={[...(OPTIONAL_ROLES.includes(role) ? [{ value: "", label: "Wie Vorlage" }] : []), ...options]}
									onChange={(id) => update((d) => ((d.roles as Record<CoreRole, string | null>)[role] = id === "" ? null : id))}
								/>
							</div>
						</div>
					);
				})}
			</div>
		</Section>
	);
}

function ContrastCard({ config, generated }: { config: DesignSystemConfig; generated: GeneratedCss | null }) {
	if (!generated) return null;
	const both = config.colorMode === "both";
	const failing = generated.contrast.filter((c) => !c.ok);
	const passing = generated.contrast.filter((c) => c.ok);
	const row = (c: (typeof generated.contrast)[number]) => (
		<li key={`${c.label}-${c.mode}`}>
			<span className="dsa-contrast__aa" style={{ background: c.bg, color: c.fg }}>
				Aa
			</span>
			<span>
				{c.label}
				{both ? <span className="dsa-help" style={{ display: "inline" }}> · {c.mode}</span> : null}
			</span>
			<span className="dsa-contrast__ratio">{c.ratio.toFixed(2)} : 1</span>
			<span className={c.ok ? "dsa-pass" : "dsa-fail"}>{c.ok ? "OK" : `min. ${c.required}`}</span>
		</li>
	);
	return (
		<Section
			title="Lesbarkeit"
			intro={
				failing.length
					? `${failing.length} von ${generated.contrast.length} Kombinationen sind schwer lesbar (unter WCAG AA). Speichern ist trotzdem möglich.`
					: `Alle ${generated.contrast.length} Kombinationen sind gut lesbar (WCAG AA).`
			}
		>
			{failing.length ? <ul className="dsa-contrast">{failing.map(row)}</ul> : null}
			<More label={`Alle bestandenen Prüfungen (${passing.length})`}>
				<ul className="dsa-contrast">{passing.map(row)}</ul>
			</More>
		</Section>
	);
}

export function ColorsTab(props: TabProps) {
	const { config, update, issues } = props;
	const [open, setOpen] = React.useState<string | null>(null);
	const [autoSlug, setAutoSlug] = React.useState<Set<string>>(new Set());
	const add = (group: PaletteColor["group"]) => {
		const id = `c${Date.now().toString(36)}`;
		update((d) => {
			const taken = new Set(d.colors.map((x) => x.slug));
			const last = d.colors.map((c) => c.group).lastIndexOf(group);
			const color: PaletteColor = { id, label: "Neue Farbe", slug: uniqueSlug("neue-farbe", taken), group, light: "#3b82f6", dark: "auto", shades: 0, tints: 0, transparencies: false };
			if (last >= 0) d.colors.splice(last + 1, 0, color);
			else d.colors.push(color);
		});
		setAutoSlug((s) => new Set(s).add(id));
		setOpen(id);
	};
	return (
		<>
			<ColorModeCard config={config} update={update} />
			<Section
				title="Palette"
				intro="Klick auf die Farbfläche öffnet den Farbwähler. Werte als Hex (#0f766e) oder OKLCH eingeben. Zeile aufklappen für Abstufungen und mehr."
				flush
			>
				{GROUPS.map((g) => {
					const indices = config.colors.map((c, i) => (c.group === g.id ? i : -1)).filter((i) => i >= 0);
					if (!indices.length && g.id !== "custom") return null;
					return (
						<div key={g.id} className="dsa-cgroup">
							<div className="dsa-cgroup__head">
								<h4>{g.label}</h4>
								<button type="button" className="dsa-btn dsa-btn--sm dsa-btn--ghost" onClick={() => add(g.id)} disabled={config.colors.length >= 60}>
									+ Farbe
								</button>
							</div>
							{indices.length === 0 ? (
								<p className="dsa-help" style={{ padding: "0 20px 14px" }}>
									Eigene Zusatzfarben, z. B. für Hervorhebungen in einzelnen Blöcken.
								</p>
							) : null}
							{indices.map((i, k) => {
								const c = config.colors[i];
								return (
									<ColorRow
										key={c.id}
										color={c}
										index={i}
										prevIndex={k > 0 ? indices[k - 1] : -1}
										nextIndex={k < indices.length - 1 ? indices[k + 1] : -1}
										config={config}
										update={update}
										issues={issues}
										open={open === c.id}
										onToggle={() => setOpen(open === c.id ? null : c.id)}
										autoSlug={autoSlug.has(c.id)}
										setAutoSlug={(on) =>
											setAutoSlug((s) => {
												const n = new Set(s);
												if (on) n.add(c.id);
												else n.delete(c.id);
												return n;
											})
										}
									/>
								);
							})}
						</div>
					);
				})}
			</Section>
			<RolesCard {...props} />
			<ContrastCard config={config} generated={props.generated} />
		</>
	);
}

// ===========================================================================
// Schriften
// ===========================================================================

const CATEGORY = { sans: "Serifenlos", serif: "Serif", mono: "Monospace" } as const;

function FontRole(props: { role: "heading" | "body"; config: DesignSystemConfig; update: Update; fonts: FontAssets }) {
	const { role, config, update, fonts } = props;
	const t = config.typography;
	const choice = t[role];
	const set = (next: Partial<FontChoice>) => update((d) => (d.typography[role] = { ...d.typography[role], ...next }));
	const families = [...new Set(fonts.uploads.map((u) => u.family))];
	const catalogFont = choice.source === "catalog" ? fonts.catalog.find((f) => f.id === choice.family) : undefined;
	const stack = sampleStack(choice, fonts);
	const heading = role === "heading";
	return (
		<Section title={heading ? "Überschriften" : "Fließtext"} intro={heading ? "Seitentitel, Überschriften und Kartentitel" : "Texte, Menüs, Buttons und Formulare"}>
			<div className="dsa-fontsample" style={{ fontFamily: stack }}>
				{heading ? (
					<>
						<div className="dsa-fontsample__big" style={{ fontWeight: t.displayWeight, letterSpacing: `${t.letterSpacingHeading}em` }}>
							Klare Gestaltung, die wirkt
						</div>
						<div className="dsa-fontsample__text" style={{ fontWeight: t.headingWeight, fontSize: 20, color: "inherit" }}>
							Zwischenüberschrift in Stärke {t.headingWeight}
						</div>
					</>
				) : (
					<>
						<div className="dsa-fontsample__big" style={{ fontSize: 24 }}>
							Aa Bb Cc 0123456789
						</div>
						<div className="dsa-fontsample__text" style={{ lineHeight: t.lineHeightBody }}>
							Franz jagt im komplett verwahrlosten Taxi quer durch Bayern. Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich.
						</div>
					</>
				)}
			</div>
			<div className="dsa-grid dsa-grid--2">
				<Field label="Herkunft" wide>
					{() => (
						<Segmented
							label="Herkunft"
							value={choice.source}
							options={[
								{ value: "template", label: "Vorlage (Inter)" },
								{ value: "catalog", label: "Schriftkatalog" },
								{ value: "upload", label: "Eigene Schrift" },
								{ value: "system", label: "Systemschrift" },
							]}
							onChange={(source) => {
								if (source === "template") set({ source, family: "Inter", fallback: "sans" });
								else if (source === "catalog") {
									const f = fonts.catalog.find((x) => x.id === choice.family) ?? fonts.catalog[0];
									if (f) set({ source, family: f.id, fallback: f.category, italic: false });
								} else if (source === "upload") set({ source, family: families[0] ?? "Eigene Schrift", italic: false });
								else set({ source, family: "System", italic: false });
							}}
						/>
					)}
				</Field>
				{choice.source === "catalog" ? (
					<Field label="Schrift" help={catalogFont ? `${CATEGORY[catalogFont.category]} · selbst gehostet, ohne Google` : undefined}>
						{(id) => (
							<Select
								id={id}
								value={choice.family}
								options={fonts.catalog.map((f) => ({ value: f.id, label: `${f.label} · ${CATEGORY[f.category]}` }))}
								onChange={(family) => set({ family, fallback: fonts.catalog.find((f) => f.id === family)?.category ?? choice.fallback, italic: false })}
							/>
						)}
					</Field>
				) : null}
				{choice.source === "upload" ? (
					families.length ? (
						<Field label="Schrift">
							{(id) => <Select id={id} value={choice.family} options={families.map((f) => ({ value: f, label: f }))} onChange={(family) => set({ family })} />}
						</Field>
					) : (
						<p className="dsa-help dsa-field--wide">Noch keine eigene Schrift vorhanden – unten unter „Eigene Schriften“ eine WOFF2-Datei hochladen.</p>
					)
				) : null}
				{choice.source === "system" ? (
					<Field label="Art" help="Es wird keine Datei geladen.">
						{(id) => (
							<Select
								id={id}
								value={choice.fallback}
								options={(["sans", "serif", "mono"] as const).map((v) => ({ value: v, label: CATEGORY[v] }))}
								onChange={(fallback) => set({ fallback })}
							/>
						)}
					</Field>
				) : null}
				{heading ? (
					<>
						<Field label="Stärke Seitentitel (H1)">{(id) => <Select id={id} value={t.displayWeight} options={WEIGHTS} onChange={(n) => update((d) => (d.typography.displayWeight = n))} />}</Field>
						<Field label="Stärke Überschriften (H2–H6)">{(id) => <Select id={id} value={t.headingWeight} options={WEIGHTS} onChange={(n) => update((d) => (d.typography.headingWeight = n))} />}</Field>
					</>
				) : null}
			</div>
			<More>
				<div className="dsa-grid">
					{heading ? (
						<>
							<Field label="Zeilenhöhe">
								{(id) => <NumberInput id={id} value={t.lineHeightHeading} min={0.8} max={2.5} step={0.05} onChange={(n) => update((d) => (d.typography.lineHeightHeading = n))} />}
							</Field>
							<Field label="Buchstabenabstand" help="negativ = enger">
								{(id) => <NumberInput id={id} value={t.letterSpacingHeading} min={-0.1} max={0.2} step={0.005} unit="em" onChange={(n) => update((d) => (d.typography.letterSpacingHeading = n))} />}
							</Field>
						</>
					) : (
						<Field label="Zeilenhöhe">
							{(id) => <NumberInput id={id} value={t.lineHeightBody} min={1} max={2.5} step={0.05} onChange={(n) => update((d) => (d.typography.lineHeightBody = n))} />}
						</Field>
					)}
					{choice.source === "catalog" || choice.source === "upload" ? (
						<Field label="Ersatzschrift" help="Sichtbar, bis die Schrift geladen ist.">
							{(id) => (
								<Select
									id={id}
									value={choice.fallback}
									options={(["sans", "serif", "mono"] as const).map((v) => ({ value: v, label: CATEGORY[v] }))}
									onChange={(fallback) => set({ fallback })}
								/>
							)}
						</Field>
					) : null}
					{choice.source === "catalog" ? (
						<div className="dsa-field dsa-field--wide">
							<Toggle
								checked={choice.italic}
								onChange={(italic) => set({ italic })}
								label="Kursiv-Schnitt laden"
								help={catalogFont?.italic ? "Nur nötig, wenn Texte kursiv gesetzt sind." : "Für diese Schrift nicht verfügbar."}
							/>
						</div>
					) : null}
				</div>
			</More>
		</Section>
	);
}

function UploadFonts(props: { fonts: FontAssets; onUpload: (file: File, meta: { family: string; weight: string; style: string }) => Promise<string | null>; onDelete: (font: UploadedFont) => Promise<string | null> }) {
	const [file, setFile] = React.useState<File | null>(null);
	const [family, setFamily] = React.useState("");
	const [weight, setWeight] = React.useState("400");
	const [style, setStyle] = React.useState<"normal" | "italic">("normal");
	const [busy, setBusy] = React.useState(false);
	const [msg, setMsg] = React.useState<{ kind: "ok" | "error"; text: string } | null>(null);
	const inputRef = React.useRef<HTMLInputElement>(null);
	const submit = async () => {
		if (!file) return;
		setBusy(true);
		setMsg(null);
		const error = await props.onUpload(file, { family: family.trim(), weight: weight.trim(), style });
		setBusy(false);
		if (error) setMsg({ kind: "error", text: error });
		else {
			setMsg({ kind: "ok", text: `„${family}“ hochgeladen – jetzt oben unter „Eigene Schrift“ auswählen.` });
			setFile(null);
			if (inputRef.current) inputRef.current.value = "";
		}
	};
	return (
		<Section title="Eigene Schriften" intro="WOFF2-Datei hochladen (max. 2 MB). Bitte die Lizenz der Schrift beachten. Die Datei wird von der eigenen Domain ausgeliefert.">
			{msg ? (
				<div className={`dsa-msg dsa-msg--${msg.kind}`} style={{ marginBottom: 12 }}>
					{msg.text}
				</div>
			) : null}
			<div className="dsa-upload">
				<Field label="Datei (.woff2)">
					{(id) => (
						<input
							ref={inputRef}
							id={id}
							type="file"
							accept=".woff2,font/woff2"
							onChange={(e) => {
								const f = e.target.files?.[0] ?? null;
								setFile(f);
								if (f && !family) {
									const base = f.name.replace(/\.woff2$/i, "").replace(/[-_](?:regular|variable|vf|wght|latin|normal|italic|\d+)+/gi, " ");
									setFamily(base.replace(/[^A-Za-z0-9 -]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60));
								}
								if (f && /italic/i.test(f.name)) setStyle("italic");
							}}
						/>
					)}
				</Field>
				<Field label="Name der Schrift">{(id) => <input id={id} className="dsa-input" value={family} maxLength={60} onChange={(e) => setFamily(e.target.value)} />}</Field>
				<Field label="Stärke" help="z. B. 400 oder 100-900 (variabel)">
					{(id) => <input id={id} className="dsa-input dsa-mono" value={weight} onChange={(e) => setWeight(e.target.value)} />}
				</Field>
				<Field label="Stil">
					{(id) => (
						<Select
							id={id}
							value={style}
							options={[
								{ value: "normal", label: "Normal" },
								{ value: "italic", label: "Kursiv" },
							]}
							onChange={setStyle}
						/>
					)}
				</Field>
				<div>
					<button type="button" className="dsa-btn dsa-btn--primary" disabled={!file || !family.trim() || busy} onClick={submit}>
						{busy ? "Lädt hoch …" : "Hochladen"}
					</button>
				</div>
			</div>
			{props.fonts.uploads.length ? (
				<ul className="dsa-list">
					{props.fonts.uploads.map((u) => (
						<li key={u.id}>
							<span>
								<strong style={{ fontFamily: `"${u.family}"` }}>{u.family}</strong>{" "}
								<span className="dsa-help" style={{ display: "inline" }}>
									{Array.isArray(u.weight) ? u.weight.join("–") : u.weight} · {u.style === "italic" ? "kursiv" : "normal"} · {Math.round(u.size / 1024)} KB
								</span>
							</span>
							<button
								type="button"
								className="dsa-btn dsa-btn--sm dsa-btn--danger"
								onClick={async () => {
									if (!window.confirm(`Schriftdatei „${u.family}“ (${u.style}) löschen?`)) return;
									const error = await props.onDelete(u);
									setMsg(error ? { kind: "error", text: error } : { kind: "ok", text: "Schriftdatei gelöscht." });
								}}
							>
								Löschen
							</button>
						</li>
					))}
				</ul>
			) : null}
		</Section>
	);
}

export function FontsTab(props: TabProps & { onUpload: Parameters<typeof UploadFonts>[0]["onUpload"]; onDelete: Parameters<typeof UploadFonts>[0]["onDelete"] }) {
	return (
		<>
			<FontRole role="heading" config={props.config} update={props.update} fonts={props.fonts} />
			<FontRole role="body" config={props.config} update={props.update} fonts={props.fonts} />
			<UploadFonts fonts={props.fonts} onUpload={props.onUpload} onDelete={props.onDelete} />
		</>
	);
}

// ===========================================================================
// Skalen (Schriftgrößen + Abstände)
// ===========================================================================

const RATIOS = [
	{ value: 1.067, label: "1,067 · Kleine Sekunde" },
	{ value: 1.125, label: "1,125 · Große Sekunde" },
	{ value: 1.2, label: "1,2 · Kleine Terz" },
	{ value: 1.25, label: "1,25 · Große Terz" },
	{ value: 1.333, label: "1,333 · Quarte" },
	{ value: 1.414, label: "1,414 · Tritonus" },
	{ value: 1.5, label: "1,5 · Quinte" },
	{ value: 1.618, label: "1,618 · Goldener Schnitt" },
];

function RatioInput(props: { id: string; value: number; onChange: (v: number) => void }) {
	const preset = RATIOS.some((r) => r.value === props.value);
	return (
		<div className="dsa-stack" style={{ gap: 6 }}>
			<Select id={props.id} value={preset ? props.value : 0} options={[...RATIOS, { value: 0, label: "Eigener Wert …" }]} onChange={(n) => n && props.onChange(n)} />
			{!preset ? <NumberInput value={props.value} min={1} max={2} step={0.001} onChange={props.onChange} /> : null}
		</div>
	);
}

function safeScale(scale: FluidScale, kind: "text" | "space"): ScaleStep[] {
	try {
		return buildScale(scale, kind);
	} catch {
		return stepNames(scale.stepsBelow, scale.stepsAbove).map((step) => ({ step, name: `${kind}-${step}`, value: "", min: 0, max: 0 }));
	}
}

const stepLabel = (s: ScaleStep) => `${s.step} · ${s.min === s.max ? s.min : `${s.min}–${s.max}`} px`;

function ScaleEditor(props: {
	kind: "text" | "space";
	scale: FluidScale;
	onChange: (fn: (s: FluidScale) => void) => void;
	steps: ScaleStep[];
	prefix: string;
	issuesPrefix: string;
	issues: ValidationIssue[];
	sampleFont?: { heading: string; body: string; weight: number };
}) {
	const s = props.scale;
	const set = props.onChange;
	const largest = Math.max(1, ...props.steps.map((x) => Math.max(x.min, x.max)));
	const what = props.kind === "text" ? "Schriftgröße" : "Abstand";
	return (
		<div className="dsa-scale">
			<div className="dsa-scale__settings">
				<h4>Handy</h4>
				<Field label={`Grund-${what} (m)`}>{(id) => <NumberInput id={id} value={s.minBase} min={4} max={64} step={0.5} unit="px" onChange={(n) => set((x) => (x.minBase = n))} />}</Field>
				<Field label="Größensprung je Stufe">{(id) => <RatioInput id={id} value={s.minRatio} onChange={(n) => set((x) => (x.minRatio = n))} />}</Field>
				<h4>Desktop</h4>
				<Field label={`Grund-${what} (m)`}>{(id) => <NumberInput id={id} value={s.maxBase} min={4} max={96} step={0.5} unit="px" onChange={(n) => set((x) => (x.maxBase = n))} />}</Field>
				<Field label="Größensprung je Stufe">{(id) => <RatioInput id={id} value={s.maxRatio} onChange={(n) => set((x) => (x.maxRatio = n))} />}</Field>
				<More label="Erweitert">
					<div className="dsa-stack">
						<Field label="Wachsen ab Bildschirmbreite" help="Darunter gelten die Handy-Werte.">
							{(id) => <NumberInput id={id} value={s.minViewport} min={240} max={1200} step={10} unit="px" onChange={(n) => set((x) => (x.minViewport = Math.round(n)))} />}
						</Field>
						<Field label="… bis Bildschirmbreite" help="Darüber gelten die Desktop-Werte." error={issueAt(props.issues, `${props.issuesPrefix}.maxViewport`)}>
							{(id) => <NumberInput id={id} value={s.maxViewport} min={600} max={2560} step={10} unit="px" onChange={(n) => set((x) => (x.maxViewport = Math.round(n)))} />}
						</Field>
						<Toggle
							checked={s.fixSmallSteps}
							onChange={(on) => set((x) => (x.fixSmallSteps = on))}
							label="Kleine Stufen mitwachsen lassen"
							help="Verhindert, dass kleine Stufen auf dem Desktop kleiner sind als auf dem Handy."
						/>
					</div>
				</More>
			</div>
			<div className="dsa-scale__list">
				<div className="dsa-scale__add">
					<button type="button" className="dsa-btn dsa-btn--sm dsa-btn--ghost" disabled={s.stepsBelow >= 6} onClick={() => set((x) => (x.stepsBelow += 1))}>
						+ kleinere Stufe
					</button>
					<button type="button" className="dsa-btn dsa-btn--sm dsa-btn--ghost" disabled={s.stepsBelow <= 0} onClick={() => set((x) => (x.stepsBelow -= 1))} aria-label="Kleinste Stufe entfernen">
						−
					</button>
				</div>
				{props.steps.map((st) => {
					const isBase = st.step === "m";
					const small = /s$/.test(st.step) || isBase;
					return (
						<div key={st.step} className={`dsa-step${isBase ? " dsa-step--base" : ""}${st.min > st.max ? " dsa-step--warn" : ""}`}>
							<code title={st.value}>--{props.prefix + st.name}</code>
							<span className="dsa-step__px" title="Handy / Desktop">
								<span>{st.min} px</span>
								<b>{st.max} px</b>
							</span>
							{props.kind === "text" && props.sampleFont ? (
								<span
									className="dsa-sample"
									style={{ fontSize: Math.min(st.max, 96), fontFamily: small ? props.sampleFont.body : props.sampleFont.heading, fontWeight: small ? 400 : props.sampleFont.weight }}
								>
									Schriftbeispiel
								</span>
							) : (
								<span className="dsa-bars" aria-hidden>
									<span style={{ width: `${(st.min / largest) * 100}%` }} />
									<span style={{ width: `${(st.max / largest) * 100}%` }} />
								</span>
							)}
						</div>
					);
				})}
				<div className="dsa-scale__add" style={{ borderTop: "1px solid var(--dsa-line)" }}>
					<button type="button" className="dsa-btn dsa-btn--sm dsa-btn--ghost" disabled={s.stepsAbove >= 8} onClick={() => set((x) => (x.stepsAbove += 1))}>
						+ größere Stufe
					</button>
					<button type="button" className="dsa-btn dsa-btn--sm dsa-btn--ghost" disabled={s.stepsAbove <= 0} onClick={() => set((x) => (x.stepsAbove -= 1))} aria-label="Größte Stufe entfernen">
						−
					</button>
				</div>
			</div>
		</div>
	);
}

export function TypeTab({ config, update, issues, generated, fonts }: TabProps) {
	const t = config.typography;
	const steps = generated?.typeScale ?? safeScale(t.scale, "text");
	const stepOptions = steps.map((s) => ({ value: s.step, label: stepLabel(s) }));
	return (
		<>
			<Toggle
				boxed
				checked={t.applyToTemplate}
				onChange={(on) => update((d) => (d.typography.applyToTemplate = on))}
				label="Schriftgrößen auf die Website anwenden"
				help="An: Fließtext, Überschriften und Seitentitel nutzen diese Skala. Aus: Die Größen stehen nur als Variablen (--text-m …) für eigene Blöcke bereit."
			/>
			<Section title="Schriftgrößen" intro="Jede Stufe wächst fließend vom Handy- bis zum Desktop-Wert – ganz ohne Breakpoints." flush>
				<ScaleEditor
					kind="text"
					scale={t.scale}
					steps={steps}
					prefix={config.variablePrefix}
					issuesPrefix="typography.scale"
					issues={issues}
					onChange={(fn) => update((d) => fn(d.typography.scale))}
					sampleFont={{ heading: sampleStack(t.heading, fonts), body: sampleStack(t.body, fonts), weight: t.headingWeight }}
				/>
			</Section>
			<Section title="Überschriften" intro="Welche Größe bekommt welche Überschrift?">
				<div className="dsa-hmap">
					{(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((h) => {
						const err = issueAt(issues, `typography.headingMap.${h}`);
						return (
							<label key={h} className="dsa-hmap__item">
								<b>{h.toUpperCase()}</b>
								<Select
									value={t.headingMap[h]}
									options={stepOptions.some((o) => o.value === t.headingMap[h]) ? stepOptions : [{ value: t.headingMap[h], label: `${t.headingMap[h]} (fehlt)` }, ...stepOptions]}
									onChange={(v) => update((d) => (d.typography.headingMap[h] = v))}
								/>
								{err ? <span className="dsa-error">{err}</span> : null}
							</label>
						);
					})}
				</div>
			</Section>
		</>
	);
}

export function SpacingTab({ config, update, issues, generated }: TabProps) {
	const sp = config.spacing;
	const steps = generated?.spaceScale ?? safeScale(sp.scale, "space");
	const names = steps.map((s) => s.step);
	const stepOptions = steps.map((s) => ({ value: s.step, label: stepLabel(s) }));
	const shortOptions = steps.map((s) => ({ value: s.step, label: s.step }));
	const sectionOptions = [
		...sp.pairs.filter(([a, b]) => names.includes(a) && names.includes(b)).map(([a, b]) => ({ value: `${a}-${b}`, label: `Paar ${a} → ${b}` })),
		...stepOptions,
	];
	if (!sectionOptions.some((o) => o.value === sp.sectionSpace)) sectionOptions.unshift({ value: sp.sectionSpace, label: `${sp.sectionSpace} (fehlt)` });
	const p = config.variablePrefix;
	return (
		<>
			<Toggle
				boxed
				checked={sp.applyToTemplate}
				onChange={(on) => update((d) => (d.spacing.applyToTemplate = on))}
				label="Abstände auf die Website anwenden"
				help="An: Abstände der Vorlage, Sektionsabstand und Seitenrand folgen der Skala. Aus: Die Abstände stehen nur als Variablen (--space-m …) bereit."
			/>
			<Section title="Abstände" intro="Für Innen- und Außenabstände. Jede Stufe wächst fließend vom Handy- bis zum Desktop-Wert." flush>
				<ScaleEditor kind="space" scale={sp.scale} steps={steps} prefix={p} issuesPrefix="spacing.scale" issues={issues} onChange={(fn) => update((d) => fn(d.spacing.scale))} />
			</Section>
			<Section title="Seitenlayout">
				<div className="dsa-grid dsa-grid--2">
					<Field label="Abstand zwischen Sektionen" help="Oben und unten jeder Sektion" error={issueAt(issues, "spacing.sectionSpace")}>
						{(id) => <Select id={id} value={sp.sectionSpace} options={sectionOptions} onChange={(v) => update((d) => (d.spacing.sectionSpace = v))} />}
					</Field>
					<Field label="Seitenrand" help="Abstand vom Bildschirmrand zum Inhalt" error={issueAt(issues, "spacing.pagePadding")}>
						{(id) => <Select id={id} value={sp.pagePadding} options={stepOptions} onChange={(v) => update((d) => (d.spacing.pagePadding = v))} />}
					</Field>
					<Field label="Maximale Inhaltsbreite" help="Vorlage: 1200 px · gilt immer">
						{(id) => <NumberInput id={id} value={sp.containerWidth} min={640} max={2400} step={10} unit="px" onChange={(n) => update((d) => (d.spacing.containerWidth = Math.round(n)))} />}
					</Field>
				</div>
			</Section>
			<Section
				title="Abstands-Paare"
				intro="Ein Paar wächst stärker: von der ersten Stufe auf dem Handy zur zweiten auf dem Desktop."
				actions={
					<button
						type="button"
						className="dsa-btn dsa-btn--sm"
						disabled={sp.pairs.length >= 12 || names.length < 2}
						onClick={() => update((d) => d.spacing.pairs.push([names[Math.max(0, names.indexOf("m"))], names[Math.min(names.length - 1, names.indexOf("m") + 2)]]))}
					>
						+ Paar
					</button>
				}
			>
				{sp.pairs.length === 0 ? <p className="dsa-help">Noch keine Paare.</p> : null}
				<div className="dsa-pairs">
					{sp.pairs.map(([a, b], i) => (
						<div key={i} className="dsa-pair">
							<Select value={a} options={shortOptions} width={96} onChange={(v) => update((d) => (d.spacing.pairs[i][0] = v))} />
							<span aria-hidden>→</span>
							<Select value={b} options={shortOptions} width={96} onChange={(v) => update((d) => (d.spacing.pairs[i][1] = v))} />
							<code>
								--{p}space-{a}-{b}
							</code>
							<button type="button" className="dsa-btn dsa-btn--icon dsa-btn--ghost" aria-label="Paar entfernen" onClick={() => update((d) => d.spacing.pairs.splice(i, 1))}>
								×
							</button>
						</div>
					))}
				</div>
			</Section>
		</>
	);
}

// ===========================================================================
// Buttons, Links, Rundungen
// ===========================================================================

function LengthOrStep(props: { label: string; value: number | string; steps: ScaleStep[]; onChange: (v: number | string) => void; help?: string }) {
	const isStep = typeof props.value === "string";
	return (
		<Field label={props.label} help={props.help}>
			{(id) => (
				<div className="dsa-stack" style={{ gap: 6 }}>
					{isStep ? (
						<Select id={id} value={props.value as string} options={props.steps.map((s) => ({ value: s.step, label: stepLabel(s) }))} onChange={props.onChange} />
					) : (
						<NumberInput id={id} value={props.value as number} min={0} max={200} unit="px" onChange={props.onChange} />
					)}
					<Segmented
						label={props.label}
						value={isStep ? "step" : "px"}
						options={[
							{ value: "px", label: "Fester Wert" },
							{ value: "step", label: "Aus Abstands-Skala" },
						]}
						onChange={(m) => props.onChange(m === "px" ? 12 : "s")}
					/>
				</div>
			)}
		</Field>
	);
}

const BTN_RADII: Array<{ value: string; label: string; px?: number }> = [
	{ value: "0", label: "Eckig", px: 0 },
	{ value: "4", label: "Leicht", px: 4 },
	{ value: "10", label: "Rund", px: 10 },
	{ value: "pill", label: "Pille" },
	{ value: "custom", label: "Eigener" },
];

export function ButtonsTab(props: TabProps) {
	const { config, update, generated } = props;
	const b = config.buttons;
	const steps = generated?.spaceScale ?? safeScale(config.spacing.scale, "space");
	const radiusMode = b.radius === "pill" ? "pill" : BTN_RADII.some((r) => r.px === b.radius) ? String(b.radius) : "custom";
	return (
		<>
			<Section title="Buttons" intro="Gilt für alle Buttons der Website – auch im Formular und im Cookie-Banner.">
				<div className="dsa-grid dsa-grid--2">
					<Field label="Ecken" wide>
						{(id) => (
							<div className="dsa-row">
								<Segmented
									label="Ecken"
									value={radiusMode}
									options={BTN_RADII.map((r) => ({ value: r.value, label: r.label }))}
									onChange={(m) => update((d) => (d.buttons.radius = m === "pill" ? "pill" : m === "custom" ? (typeof d.buttons.radius === "number" ? d.buttons.radius : 6) : Number(m)))}
								/>
								{radiusMode === "custom" && typeof b.radius === "number" ? (
									<NumberInput id={id} value={b.radius} min={0} max={100} unit="px" width={130} onChange={(n) => update((d) => (d.buttons.radius = n))} />
								) : null}
							</div>
						)}
					</Field>
					<Field label="Haupt-Button">
						{() => (
							<Segmented
								label="Haupt-Button"
								full
								value={b.primaryStyle}
								options={[
									{ value: "filled", label: "Gefüllt" },
									{ value: "outline", label: "Nur Rahmen" },
								]}
								onChange={(v) => update((d) => (d.buttons.primaryStyle = v))}
							/>
						)}
					</Field>
					<Field label="Zweiter Button">
						{() => (
							<Segmented
								label="Zweiter Button"
								full
								value={b.secondaryStyle}
								options={[
									{ value: "filled", label: "Gefüllt" },
									{ value: "outline", label: "Nur Rahmen" },
								]}
								onChange={(v) => update((d) => (d.buttons.secondaryStyle = v))}
							/>
						)}
					</Field>
					<Field label="Beim Überfahren">
						{() => (
							<Segmented
								label="Beim Überfahren"
								full
								value={b.hover}
								options={[
									{ value: "color", label: "Farbe" },
									{ value: "lift", label: "Anheben" },
									{ value: "none", label: "Nichts" },
								]}
								onChange={(v) => update((d) => (d.buttons.hover = v))}
							/>
						)}
					</Field>
					<Field label="Schriftstärke">{(id) => <Select id={id} value={b.fontWeight} options={WEIGHTS} onChange={(n) => update((d) => (d.buttons.fontWeight = n))} />}</Field>
					<div className="dsa-field dsa-field--wide">
						<Toggle checked={b.uppercase} onChange={(on) => update((d) => (d.buttons.uppercase = on))} label="Großbuchstaben" help="Button-Texte in VERSALIEN" />
					</div>
				</div>
				<More label="Größe und Buchstabenabstand">
					<div className="dsa-grid dsa-grid--2">
						<LengthOrStep label="Innenabstand oben/unten" value={b.paddingY} steps={steps} onChange={(v) => update((d) => (d.buttons.paddingY = v))} help="Vorlage: 8 px" />
						<LengthOrStep label="Innenabstand links/rechts" value={b.paddingX} steps={steps} onChange={(v) => update((d) => (d.buttons.paddingX = v))} help="Vorlage: 20 px" />
						<Field label="Buchstabenabstand">
							{(id) => <NumberInput id={id} value={b.letterSpacing} min={-0.05} max={0.3} step={0.01} unit="em" onChange={(n) => update((d) => (d.buttons.letterSpacing = n))} />}
						</Field>
					</div>
				</More>
			</Section>
			<Section title="Formulare">
				<Toggle
					checked={config.output.formStyles}
					onChange={(on) => update((d) => (d.output.formStyles = on))}
					label="Formulare passend gestalten"
					help="Eingabefelder und Absende-Button des Kontaktformulars übernehmen Farben, Rundungen und Button-Stil von hier. Aus: Browser-Standardfelder wie in der Vorlage."
				/>
			</Section>
		</>
	);
}

function ColorPick(p: { config: DesignSystemConfig; id: string; value: string; onChange: (v: string) => void }) {
	const c = p.config.colors.find((x) => x.id === p.value);
	return (
		<div className="dsa-role__pick">
			<span className="dsa-dot" style={{ background: c ? shownColor(c, p.config.colorMode) : "transparent" }} />
			<Select id={p.id} value={p.value} options={p.config.colors.map((x) => ({ value: x.id, label: x.label }))} onChange={p.onChange} />
		</div>
	);
}

export function LinksTab({ config, update, issues }: TabProps) {
	const l = config.links;
	return (
		<Section title="Links im Text" intro="Gilt für Links in Beiträgen und Seiten. Navigation und Buttons sind nicht betroffen.">
			<div className="dsa-grid dsa-grid--2">
				<Field label="Farbe" error={issueAt(issues, "links.color")}>
					{(id) => <ColorPick config={config} id={id} value={l.color} onChange={(v) => update((d) => (d.links.color = v))} />}
				</Field>
				<Field label="Farbe beim Überfahren" error={issueAt(issues, "links.hoverColor")}>
					{(id) => <ColorPick config={config} id={id} value={l.hoverColor} onChange={(v) => update((d) => (d.links.hoverColor = v))} />}
				</Field>
				<Field label="Unterstreichung" wide>
					{() => (
						<Segmented
							label="Unterstreichung"
							value={l.underline}
							options={[
								{ value: "always", label: "Immer" },
								{ value: "hover", label: "Beim Überfahren" },
								{ value: "never", label: "Nie" },
							]}
							onChange={(v) => update((d) => (d.links.underline = v))}
						/>
					)}
				</Field>
			</div>
			{l.underline === "never" ? (
				<p className="dsa-msg dsa-msg--warn" style={{ marginTop: 14 }}>
					Ohne Unterstreichung sind Links nur an der Farbe erkennbar – achte auf deutlichen Unterschied zur Textfarbe.
				</p>
			) : null}
			<More label="Linie anpassen">
				<div className="dsa-grid">
					<Field label="Linienstärke">{(id) => <NumberInput id={id} value={l.thickness} min={0.5} max={6} step={0.5} unit="px" onChange={(n) => update((d) => (d.links.thickness = n))} />}</Field>
					<Field label="Abstand zur Schrift">{(id) => <NumberInput id={id} value={l.offset} min={0} max={0.6} step={0.05} unit="em" onChange={(n) => update((d) => (d.links.offset = n))} />}</Field>
				</div>
			</More>
		</Section>
	);
}

type Radius = "none" | "sm" | "md" | "lg" | number;

function RadiusTiles(props: { label: string; value: Radius | "concentric"; allowConcentric?: boolean; onChange: (v: Radius | "concentric") => void }) {
	const tiles: Array<{ value: string; label: string; r: number | null }> = [
		{ value: "none", label: "Eckig", r: 0 },
		{ value: "sm", label: "Klein", r: 6 },
		{ value: "md", label: "Mittel", r: 12 },
		{ value: "lg", label: "Groß", r: 18 },
		...(props.allowConcentric ? [{ value: "concentric", label: "Passend", r: null }] : []),
		{ value: "px", label: "Eigener", r: typeof props.value === "number" ? props.value : 8 },
	];
	const mode = typeof props.value === "number" ? "px" : props.value;
	return (
		<div className="dsa-row" style={{ alignItems: "flex-end" }}>
			<div className="dsa-tiles" role="radiogroup" aria-label={props.label}>
				{tiles.map((t) => (
					<button
						key={t.value}
						type="button"
						role="radio"
						aria-checked={mode === t.value}
						className="dsa-tile"
						title={t.value === "concentric" ? "Bildradius + Innenabstand der Karte – die Ecken laufen parallel" : undefined}
						onClick={() => props.onChange(t.value === "px" ? (typeof props.value === "number" ? props.value : 8) : (t.value as Radius | "concentric"))}
					>
						<i style={{ borderTopLeftRadius: t.r === null ? 20 : Math.min(t.r * 1.4, 32), borderStyle: t.r === null ? "dashed" : "solid" }} />
						{t.label}
					</button>
				))}
			</div>
			{typeof props.value === "number" ? <NumberInput value={props.value} min={0} max={200} unit="px" width={130} onChange={props.onChange} /> : null}
		</div>
	);
}

export function RadiiTab({ config, update }: TabProps) {
	return (
		<>
			<Section title="Bilder" intro="Ecken von Bildern in Karten und Beiträgen. Vorlage: Mittel (12 px).">
				<RadiusTiles label="Bilder" value={config.radii.image} onChange={(v) => update((d) => (d.radii.image = v as Radius))} />
			</Section>
			<Section title="Karten" intro="Ecken von Karten und Kästen. Vorlage: Groß (18 px). „Passend“ richtet die Karte am Bild aus, sodass die Ecken parallel laufen.">
				<RadiusTiles label="Karten" value={config.radii.card} allowConcentric onChange={(v) => update((d) => (d.radii.card = v))} />
			</Section>
		</>
	);
}
