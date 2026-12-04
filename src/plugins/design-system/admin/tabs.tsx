/**
 * Die Bereiche des Design-System-Admins. Jeder Tab bekommt die Entwurfs-Konfiguration
 * und eine update-Funktion (Immer-artig: Kopie wird übergeben und darf verändert werden).
 */
import * as React from "react";
import { resolveColor, resolveDark } from "../engine/colors";
import type { FontAssets, UploadedFont } from "../engine/fonts";
import type { GeneratedCss } from "../engine/generate-css";
import { formatOklch } from "../engine/oklch";
import { buildScale, stepNames, type ScaleStep } from "../engine/scales";
import {
	CORE_ROLES,
	OPTIONAL_ROLES,
	rolesUsingColor,
	type CoreRole,
	type DesignSystemConfig,
	type FluidScale,
	type FontChoice,
	type PaletteColor,
	type ValidationIssue,
} from "../engine/schema";
import { toSlug } from "../io/core-format";
import { ColorInput, Field, NumberInput, Section, Segmented, Select, Toggle } from "./fields";

export type Update = (fn: (draft: DesignSystemConfig) => void) => void;

export interface TabProps {
	config: DesignSystemConfig;
	update: Update;
	issues: ValidationIssue[];
	generated: GeneratedCss | null;
}

const issueAt = (issues: ValidationIssue[], path: string) => issues.find((i) => i.path === path)?.message;

const GROUP_LABELS: Record<PaletteColor["group"], string> = {
	brand: "Marke",
	neutral: "Neutral",
	status: "Status",
	custom: "Eigene",
};

export const ROLE_INFO: Record<CoreRole, { label: string; help: string }> = {
	brand: { label: "Primär / Marke", help: "Buttons, Links-Akzente, Fokus. Text auf Buttons wird automatisch lesbar gewählt." },
	text: { label: "Text", help: "Haupttextfarbe für Überschriften und Fließtext." },
	textSecondary: { label: "Text sekundär", help: "Einleitungen, Untertitel." },
	muted: { label: "Text gedämpft", help: "Metadaten, Beschriftungen. Leer = Wert der Vorlage." },
	background: { label: "Hintergrund", help: "Seitenhintergrund." },
	surface: { label: "Fläche", help: "Karten, Eingabefelder, Menüs, Cookie-Banner." },
	border: { label: "Rahmen", help: "Trennlinien und Rahmen; hellere/kräftigere Varianten werden abgeleitet." },
};

const ROLE_SHORT: Record<string, string> = {
	brand: "Primär",
	text: "Text",
	textSecondary: "Text sek.",
	muted: "Gedämpft",
	background: "Hintergrund",
	surface: "Fläche",
	border: "Rahmen",
	"links.color": "Link",
	"links.hoverColor": "Link-Hover",
};

const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: w, label: String(w) }));

// ===========================================================================
// Farben
// ===========================================================================

function uniqueSlug(base: string, taken: Set<string>): string {
	const letters = "abcdefghijklmnopqrstuvwxyz";
	let slug = toSlug(base);
	for (let i = 0; taken.has(slug); i++) slug = `${toSlug(base).slice(0, 36)}-${letters[i % 26]}${i >= 26 ? letters[Math.floor(i / 26) % 26] : ""}`;
	return slug;
}

function ColorRow(props: {
	color: PaletteColor;
	index: number;
	count: number;
	config: DesignSystemConfig;
	update: Update;
	issues: ValidationIssue[];
	open: boolean;
	onToggle: () => void;
	autoSlug: boolean;
	setAutoSlug: (on: boolean) => void;
}) {
	const { color, index, config, update } = props;
	const resolved = React.useMemo(() => resolveColor(color), [color]);
	const used = rolesUsingColor(config, color.id);
	const dark = resolveDark(color);
	const set = (fn: (c: PaletteColor) => void) => update((d) => fn(d.colors[index]));
	const slugError = issueAt(props.issues, `colors.${index}.slug`);
	const lightError = issueAt(props.issues, `colors.${index}.light`);
	const labelError = issueAt(props.issues, `colors.${index}.label`);
	return (
		<div className="dsa-color-row">
			<div className="dsa-color-row__head" onClick={props.onToggle} role="button" aria-expanded={props.open} tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), props.onToggle())}>
				<span className="dsa-swatch" title={`hell ${color.light} · dunkel ${dark}`}>
					<span style={{ background: color.light }} />
					<span style={{ background: dark }} />
				</span>
				<span className="dsa-color-row__name">
					<strong>{color.label}</strong>
					<code>
						--{config.variablePrefix}
						{color.slug}
					</code>
				</span>
				{used.map((r) => (
					<span key={r} className="dsa-chip">
						{ROLE_SHORT[r] ?? r}
					</span>
				))}
				<span className="dsa-chip">{GROUP_LABELS[color.group]}</span>
				{slugError || lightError || labelError ? <span className="dsa-badge">!</span> : null}
				<span aria-hidden>{props.open ? "▾" : "▸"}</span>
			</div>
			{props.open ? (
				<div className="dsa-color-row__body">
					<div className="dsa-grid">
						<Field label="Name" error={labelError} help="Nur zur Anzeige im Admin.">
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
						<Field label="Technischer Name" error={slugError} help={`Variable --${config.variablePrefix}${color.slug}`}>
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
							{(id) => (
								<Select
									id={id}
									value={color.group}
									options={(Object.keys(GROUP_LABELS) as PaletteColor["group"][]).map((g) => ({ value: g, label: GROUP_LABELS[g] }))}
									onChange={(g) => set((c) => (c.group = g))}
								/>
							)}
						</Field>
						<Field label="Hell" error={lightError} help={formatOklch(color.light)}>
							{(id) => <ColorInput id={id} label="Hell" value={color.light} onChange={(hex) => set((c) => (c.light = hex))} />}
						</Field>
						<Field label="Dunkel" help={color.dark === "auto" ? `automatisch: ${dark}` : formatOklch(color.dark)}>
							{(id) => (
								<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
									<Segmented
										label="Dunkelwert"
										value={color.dark === "auto" ? "auto" : "manual"}
										options={[
											{ value: "auto", label: "Automatisch" },
											{ value: "manual", label: "Eigener Wert" },
										]}
										onChange={(v) => set((c) => (c.dark = v === "auto" ? "auto" : dark))}
									/>
									{color.dark !== "auto" ? <ColorInput id={id} label="Dunkel" value={color.dark} onChange={(hex) => set((c) => (c.dark = hex))} /> : null}
								</div>
							)}
						</Field>
						<Field label="Dunklere Stufen (Shades)" help={`--${config.variablePrefix}${color.slug}-d-1 …`}>
							{(id) => <NumberInput id={id} value={color.shades} min={0} max={10} onChange={(v) => set((c) => ((c.shades = Math.round(v)), delete c.locked))} />}
						</Field>
						<Field label="Hellere Stufen (Tints)" help={`--${config.variablePrefix}${color.slug}-l-1 …`}>
							{(id) => <NumberInput id={id} value={color.tints} min={0} max={10} onChange={(v) => set((c) => ((c.tints = Math.round(v)), delete c.locked))} />}
						</Field>
						<div className="dsa-field">
							<span className="dsa-label">Transparenzen</span>
							<Toggle checked={color.transparencies} onChange={(v) => set((c) => (c.transparencies = v))} label="5 % – 90 %" help={`--${config.variablePrefix}${color.slug}-50 …`} />
						</div>
						<Field label="Beschreibung" wide>
							{(id) => (
								<input
									id={id}
									className="dsa-input"
									value={color.description ?? ""}
									maxLength={200}
									placeholder="optional, z. B. Einsatzzweck"
									onChange={(e) => set((c) => (c.description = e.target.value || undefined))}
								/>
							)}
						</Field>
					</div>
					{resolved.shades.length || resolved.tints.length ? (
						<div style={{ marginTop: 10 }}>
							<span className="dsa-help">Abstufungen hell / dunkel</span>
							{(["light", "dark"] as const).map((m) => (
								<div key={m} className="dsa-ramp" title={m === "light" ? "hell" : "dunkel"}>
									{[...resolved.shades].reverse().map((s, i) => (
										<span key={`d${i}`} style={{ background: s[m] }} />
									))}
									<span style={{ background: resolved.base[m], flex: 1.6 }} />
									{resolved.tints.map((s, i) => (
										<span key={`l${i}`} style={{ background: s[m] }} />
									))}
								</div>
							))}
						</div>
					) : null}
					{color.locked ? (
						<p className="dsa-help" style={{ marginTop: 8 }}>
							Abstufungen stammen exakt aus einer .core-Datei.{" "}
							<button type="button" className="dsa-btn dsa-btn--sm" onClick={() => set((c) => delete c.locked)}>
								Neu berechnen
							</button>
						</p>
					) : null}
					<div className="dsa-actions" style={{ marginTop: 12 }}>
						<button type="button" className="dsa-btn dsa-btn--sm" disabled={index === 0} onClick={() => update((d) => d.colors.splice(index - 1, 0, ...d.colors.splice(index, 1)))}>
							↑ Nach oben
						</button>
						<button
							type="button"
							className="dsa-btn dsa-btn--sm"
							disabled={index === props.count - 1}
							onClick={() => update((d) => d.colors.splice(index + 1, 0, ...d.colors.splice(index, 1)))}
						>
							↓ Nach unten
						</button>
						<button
							type="button"
							className="dsa-btn dsa-btn--sm"
							disabled={props.count >= 60}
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
						<button
							type="button"
							className="dsa-btn dsa-btn--sm dsa-btn--danger"
							disabled={used.length > 0 || props.count <= 1}
							title={used.length ? `Wird verwendet von: ${used.map((r) => ROLE_SHORT[r] ?? r).join(", ")} – zuerst andere Farbe zuweisen.` : undefined}
							onClick={() => {
								if (window.confirm(`Farbe „${color.label}“ löschen? Die Variable --${config.variablePrefix}${color.slug} entfällt dann auf der Website.`)) {
									update((d) => d.colors.splice(index, 1));
								}
							}}
						>
							Löschen
						</button>
						{used.length ? <span className="dsa-help">Löschen erst möglich, wenn keine Rolle diese Farbe nutzt.</span> : null}
					</div>
				</div>
			) : null}
		</div>
	);
}

export function ColorsTab({ config, update, issues }: TabProps) {
	const [open, setOpen] = React.useState<string | null>(null);
	const [autoSlug, setAutoSlug] = React.useState<Set<string>>(new Set());
	const colorOptions = config.colors.map((c) => ({ value: c.id, label: `${c.label} (--${config.variablePrefix}${c.slug})` }));
	const add = () => {
		const id = `c${Date.now().toString(36)}`;
		update((d) => {
			const taken = new Set(d.colors.map((x) => x.slug));
			d.colors.push({ id, label: "Neue Farbe", slug: uniqueSlug("neue-farbe", taken), group: "custom", light: "#3b82f6", dark: "auto", shades: 0, tints: 0, transparencies: false });
		});
		setAutoSlug((s) => new Set(s).add(id));
		setOpen(id);
	};
	return (
		<>
			<Section
				title="Palette"
				intro="Jede Farbe wird als CSS-Variable bereitgestellt – mit Hell- und Dunkelwert, optional mit Abstufungen und Transparenzen. Eingabe als Hex (#0f766e) oder OKLCH (oklch(52% 0.1 185))."
				actions={
					<button type="button" className="dsa-btn dsa-btn--sm" onClick={add} disabled={config.colors.length >= 60}>
						+ Farbe hinzufügen
					</button>
				}
			>
				<div className="dsa-colors">
					{config.colors.map((c, i) => (
						<ColorRow
							key={c.id}
							color={c}
							index={i}
							count={config.colors.length}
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
					))}
				</div>
			</Section>
			<Section title="Rollen" intro="Rollen verbinden die Palette mit der Vorlage. Was hier zugeordnet ist, ändert die Website; reine Palettenfarben stehen nur als Variablen bereit.">
				<div className="dsa-roles">
					{CORE_ROLES.map((role) => (
						<Field key={role} label={ROLE_INFO[role].label} help={ROLE_INFO[role].help} error={issueAt(issues, `roles.${role}`)}>
							{(id) => (
								<Select
									id={id}
									value={config.roles[role] ?? ""}
									options={[...(OPTIONAL_ROLES.includes(role) ? [{ value: "", label: "– Vorlage –" }] : []), ...colorOptions]}
									onChange={(v) => update((d) => ((d.roles as Record<CoreRole, string | null>)[role] = v === "" ? null : v))}
								/>
							)}
						</Field>
					))}
				</div>
			</Section>
		</>
	);
}

// ===========================================================================
// Schriften
// ===========================================================================

function FontRole(props: { role: "heading" | "body"; title: string; config: DesignSystemConfig; update: Update; fonts: FontAssets }) {
	const { role, config, update, fonts } = props;
	const choice = config.typography[role];
	const set = (next: Partial<FontChoice>) => update((d) => (d.typography[role] = { ...d.typography[role], ...next }));
	const families = [...new Set(fonts.uploads.map((u) => u.family))];
	const catalogFont = choice.source === "catalog" ? fonts.catalog.find((f) => f.id === choice.family) : undefined;
	const categories = { sans: "Serifenlos", serif: "Serif", mono: "Monospace" } as const;
	return (
		<Section title={props.title}>
			<div className="dsa-grid">
				<Field label="Quelle" wide>
					{() => (
						<Segmented
							label="Quelle"
							value={choice.source}
							options={[
								{ value: "template", label: "Vorlage (Inter)" },
								{ value: "catalog", label: "Katalog" },
								{ value: "upload", label: "Eigene" },
								{ value: "system", label: "Systemschrift" },
							]}
							onChange={(source) => {
								if (source === "template") set({ source, family: "Inter", fallback: "sans" });
								else if (source === "catalog") {
									const f = fonts.catalog.find((x) => x.id === choice.family) ?? fonts.catalog[0];
									set({ source, family: f.id, fallback: f.category, italic: false });
								} else if (source === "upload") set({ source, family: families[0] ?? "Eigene Schrift", italic: false });
								else set({ source, family: "System", italic: false });
							}}
						/>
					)}
				</Field>
				{choice.source === "catalog" ? (
					<>
						<Field label="Schrift" help={catalogFont ? `${categories[catalogFont.category]} · variabel ${catalogFont.weights[0]}–${catalogFont.weights[1]} · selbst gehostet` : undefined}>
							{(id) => (
								<Select
									id={id}
									value={choice.family}
									options={fonts.catalog.map((f) => ({ value: f.id, label: `${f.label} (${categories[f.category]})` }))}
									onChange={(family) => set({ family, fallback: fonts.catalog.find((f) => f.id === family)?.category ?? choice.fallback, italic: false })}
								/>
							)}
						</Field>
						<div className="dsa-field">
							<span className="dsa-label">Kursiv</span>
							<Toggle
								checked={choice.italic}
								onChange={(italic) => set({ italic })}
								label="Kursiv-Schnitt laden"
								help={catalogFont?.italic ? "Nur nötig, wenn Texte kursiv sind." : "Für diese Schrift nicht verfügbar."}
							/>
						</div>
					</>
				) : null}
				{choice.source === "upload" ? (
					families.length ? (
						<Field label="Eigene Schrift">
							{(id) => <Select id={id} value={choice.family} options={families.map((f) => ({ value: f, label: f }))} onChange={(family) => set({ family })} />}
						</Field>
					) : (
						<p className="dsa-help dsa-field--wide">Noch keine eigene Schrift hochgeladen – unten unter „Eigene Schriften“ eine WOFF2-Datei hochladen.</p>
					)
				) : null}
				{choice.source !== "template" ? (
					<Field label={choice.source === "system" ? "Art" : "Ersatzschrift"} help={choice.source === "system" ? "Keine Datei wird geladen." : "Wird bis zum Laden der Schrift angezeigt."}>
						{(id) => (
							<Select
								id={id}
								value={choice.fallback}
								options={[
									{ value: "sans", label: "Serifenlos" },
									{ value: "serif", label: "Serif" },
									{ value: "mono", label: "Monospace" },
								]}
								onChange={(fallback) => set({ fallback })}
							/>
						)}
					</Field>
				) : null}
			</div>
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
			setMsg({ kind: "ok", text: `„${family}“ hochgeladen. Jetzt oben als Schrift auswählen.` });
			setFile(null);
			if (inputRef.current) inputRef.current.value = "";
		}
	};
	return (
		<Section
			title="Eigene Schriften"
			intro="Nur WOFF2 (max. 2 MB). Andere Formate vorher offline umwandeln, z. B. mit fonttools. Bitte die Lizenz der Schrift beachten (Webfont-Nutzung). Die Dateien werden von der eigenen Domain ausgeliefert."
		>
			{msg ? <div className={`dsa-msg dsa-msg--${msg.kind}`}>{msg.text}</div> : null}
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
				<Field label="Familienname">{(id) => <input id={id} className="dsa-input" value={family} maxLength={60} onChange={(e) => setFamily(e.target.value)} />}</Field>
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

export function FontsTab(props: TabProps & { fonts: FontAssets; onUpload: Parameters<typeof UploadFonts>[0]["onUpload"]; onDelete: Parameters<typeof UploadFonts>[0]["onDelete"] }) {
	const { config, update } = props;
	const t = config.typography;
	return (
		<>
			<FontRole role="heading" title="Überschriften" config={config} update={update} fonts={props.fonts} />
			<FontRole role="body" title="Fließtext" config={config} update={update} fonts={props.fonts} />
			<Section title="Schnitt und Zeilen">
				<div className="dsa-grid">
					<Field label="Stärke H1 / Seitentitel">{(id) => <Select id={id} value={t.displayWeight} options={WEIGHTS} onChange={(v) => update((d) => (d.typography.displayWeight = v))} />}</Field>
					<Field label="Stärke H2–H6">{(id) => <Select id={id} value={t.headingWeight} options={WEIGHTS} onChange={(v) => update((d) => (d.typography.headingWeight = v))} />}</Field>
					<Field label="Zeilenhöhe Überschriften">
						{(id) => <NumberInput id={id} value={t.lineHeightHeading} min={0.8} max={2.5} step={0.05} onChange={(v) => update((d) => (d.typography.lineHeightHeading = v))} />}
					</Field>
					<Field label="Zeilenhöhe Fließtext">
						{(id) => <NumberInput id={id} value={t.lineHeightBody} min={1} max={2.5} step={0.05} onChange={(v) => update((d) => (d.typography.lineHeightBody = v))} />}
					</Field>
					<Field label="Laufweite Überschriften" help="negativ = enger">
						{(id) => <NumberInput id={id} value={t.letterSpacingHeading} min={-0.1} max={0.2} step={0.005} unit="em" onChange={(v) => update((d) => (d.typography.letterSpacingHeading = v))} />}
					</Field>
				</div>
			</Section>
			<UploadFonts fonts={props.fonts} onUpload={props.onUpload} onDelete={props.onDelete} />
		</>
	);
}

// ===========================================================================
// Skalen (Größen + Abstände)
// ===========================================================================

const RATIOS = [
	{ value: 1.067, label: "1,067 – Kleine Sekunde" },
	{ value: 1.125, label: "1,125 – Große Sekunde" },
	{ value: 1.2, label: "1,2 – Kleine Terz" },
	{ value: 1.25, label: "1,25 – Große Terz" },
	{ value: 1.333, label: "1,333 – Quarte" },
	{ value: 1.414, label: "1,414 – Tritonus" },
	{ value: 1.5, label: "1,5 – Quinte" },
	{ value: 1.618, label: "1,618 – Goldener Schnitt" },
];

function RatioInput(props: { id: string; value: number; onChange: (v: number) => void }) {
	const preset = RATIOS.some((r) => r.value === props.value);
	return (
		<div style={{ display: "flex", gap: 6 }}>
			<Select id={props.id} value={preset ? props.value : 0} options={[...RATIOS, { value: 0, label: "Eigener Wert" }]} onChange={(v) => v && props.onChange(v)} />
			{!preset ? <NumberInput value={props.value} min={1} max={2} step={0.001} width={80} onChange={props.onChange} /> : null}
		</div>
	);
}

function ScaleEditor(props: { scale: FluidScale; onChange: (fn: (s: FluidScale) => void) => void; steps: ScaleStep[]; unitLabel: string; issuesPrefix: string; issues: ValidationIssue[] }) {
	const s = props.scale;
	const set = props.onChange;
	return (
		<>
			<div className="dsa-grid">
				<Field label={`Basis mobil (${props.unitLabel})`} help="Stufe „m“ bei kleinem Bildschirm">
					{(id) => <NumberInput id={id} value={s.minBase} min={4} max={64} step={0.5} unit="px" onChange={(v) => set((x) => (x.minBase = v))} />}
				</Field>
				<Field label={`Basis Desktop (${props.unitLabel})`} help="Stufe „m“ bei großem Bildschirm">
					{(id) => <NumberInput id={id} value={s.maxBase} min={4} max={96} step={0.5} unit="px" onChange={(v) => set((x) => (x.maxBase = v))} />}
				</Field>
				<Field label="Verhältnis mobil">{(id) => <RatioInput id={id} value={s.minRatio} onChange={(v) => set((x) => (x.minRatio = v))} />}</Field>
				<Field label="Verhältnis Desktop">{(id) => <RatioInput id={id} value={s.maxRatio} onChange={(v) => set((x) => (x.maxRatio = v))} />}</Field>
				<Field label="Bildschirm von" help="Ab hier beginnt das Mitwachsen">
					{(id) => <NumberInput id={id} value={s.minViewport} min={240} max={1200} step={10} unit="px" onChange={(v) => set((x) => (x.minViewport = Math.round(v)))} />}
				</Field>
				<Field label="Bildschirm bis" error={issueAt(props.issues, `${props.issuesPrefix}.maxViewport`)}>
					{(id) => <NumberInput id={id} value={s.maxViewport} min={600} max={2560} step={10} unit="px" onChange={(v) => set((x) => (x.maxViewport = Math.round(v)))} />}
				</Field>
				<Field label="Stufen kleiner als m">{(id) => <NumberInput id={id} value={s.stepsBelow} min={0} max={6} onChange={(v) => set((x) => (x.stepsBelow = Math.round(v)))} />}</Field>
				<Field label="Stufen größer als m">{(id) => <NumberInput id={id} value={s.stepsAbove} min={0} max={8} onChange={(v) => set((x) => (x.stepsAbove = Math.round(v)))} />}</Field>
				<div className="dsa-field dsa-field--wide">
					<Toggle
						checked={s.fixSmallSteps}
						onChange={(v) => set((x) => (x.fixSmallSteps = v))}
						label="Kleine Stufen mitwachsen lassen"
						help="Bei stark unterschiedlichen Verhältnissen werden kleine Stufen sonst auf dem Desktop kleiner als mobil."
					/>
				</div>
			</div>
			<table className="dsa-table" style={{ marginTop: 12 }}>
				<thead>
					<tr>
						<th>Stufe</th>
						<th>Variable</th>
						<th>mobil</th>
						<th>Desktop</th>
					</tr>
				</thead>
				<tbody>
					{props.steps.map((st) => (
						<tr key={st.step}>
							<td>
								<strong>{st.step}</strong>
							</td>
							<td>
								<code title={st.value}>--{st.name}</code>
							</td>
							<td className="num" style={st.min > st.max ? { color: "var(--dsa-warn)" } : undefined}>
								{st.min} px
							</td>
							<td className="num">{st.max} px</td>
						</tr>
					))}
				</tbody>
			</table>
		</>
	);
}

export function TypeTab({ config, update, issues, generated }: TabProps) {
	const t = config.typography;
	const steps = generated?.typeScale ?? safeScale(t.scale, "text");
	const stepOptions = steps.map((s) => ({ value: s.step, label: `${s.step} (${s.min}–${s.max} px)` }));
	return (
		<>
			<Section title="Schriftgrößen-Skala" intro="Fließende Größen (clamp) wachsen zwischen den Bildschirmbreiten mit – ohne Breakpoints. Berechnet mit der CoreFramework-Engine.">
				<ScaleEditor scale={t.scale} steps={steps} unitLabel="px" issuesPrefix="typography.scale" issues={issues} onChange={(fn) => update((d) => fn(d.typography.scale))} />
			</Section>
			<Section title="Überschriften" intro="Welche Stufe jede Überschrift bekommt (Variablen --h1 … --h6).">
				<div className="dsa-grid">
					{(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((h) => (
						<Field key={h} label={h.toUpperCase()} error={issueAt(issues, `typography.headingMap.${h}`)}>
							{(id) => (
								<Select
									id={id}
									value={t.headingMap[h]}
									options={stepOptions.some((o) => o.value === t.headingMap[h]) ? stepOptions : [{ value: t.headingMap[h], label: `${t.headingMap[h]} (nicht in Skala)` }, ...stepOptions]}
									onChange={(v) => update((d) => (d.typography.headingMap[h] = v))}
								/>
							)}
						</Field>
					))}
				</div>
				<div style={{ marginTop: 12 }}>
					<Toggle
						checked={t.applyToTemplate}
						onChange={(v) => update((d) => (d.typography.applyToTemplate = v))}
						label="Skala auf die Vorlage anwenden"
						help="An: Schriftgrößen der Vorlage (Fließtext, Überschriften, Seitentitel) folgen dieser Skala. Aus: nur die Variablen --text-* und --h1 … stehen bereit, die Seite sieht aus wie bisher."
					/>
				</div>
			</Section>
		</>
	);
}

function safeScale(scale: FluidScale, kind: "text" | "space"): ScaleStep[] {
	try {
		return buildScale(scale, kind);
	} catch {
		return stepNames(scale.stepsBelow, scale.stepsAbove).map((step) => ({ step, name: `${kind}-${step}`, value: "", min: 0, max: 0 }));
	}
}

export function SpacingTab({ config, update, issues, generated }: TabProps) {
	const sp = config.spacing;
	const steps = generated?.spaceScale ?? safeScale(sp.scale, "space");
	const names = steps.map((s) => s.step);
	const stepOptions = steps.map((s) => ({ value: s.step, label: `${s.step} (${s.min}–${s.max} px)` }));
	const sectionOptions = [
		...sp.pairs.filter(([a, b]) => names.includes(a) && names.includes(b)).map(([a, b]) => ({ value: `${a}-${b}`, label: `Paar ${a} → ${b}` })),
		...stepOptions,
	];
	if (!sectionOptions.some((o) => o.value === sp.sectionSpace)) sectionOptions.unshift({ value: sp.sectionSpace, label: `${sp.sectionSpace} (nicht verfügbar)` });
	return (
		<>
			<Section title="Abstands-Skala" intro="Fließende Abstände (--space-xs … --space-4xl) für Innen- und Außenabstände.">
				<ScaleEditor scale={sp.scale} steps={steps} unitLabel="px" issuesPrefix="spacing.scale" issues={issues} onChange={(fn) => update((d) => fn(d.spacing.scale))} />
			</Section>
			<Section
				title="Abstands-Paare"
				intro="Ein Paar wächst von der ersten Stufe (mobil) zur zweiten (Desktop) – z. B. --space-s-l für Abstände, die auf großen Bildschirmen deutlich wachsen sollen."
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
				{sp.pairs.length === 0 ? <p className="dsa-help">Keine Paare.</p> : null}
				<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
					{sp.pairs.map(([a, b], i) => (
						<div key={i} className="dsa-pair">
							<Select value={a} options={stepOptions} width={150} onChange={(v) => update((d) => (d.spacing.pairs[i][0] = v))} />
							<span>→</span>
							<Select value={b} options={stepOptions} width={150} onChange={(v) => update((d) => (d.spacing.pairs[i][1] = v))} />
							<code className="dsa-help" style={{ display: "inline" }}>
								--{config.variablePrefix}space-{a}-{b}
							</code>
							<button type="button" className="dsa-btn dsa-btn--icon" aria-label="Paar entfernen" onClick={() => update((d) => d.spacing.pairs.splice(i, 1))}>
								×
							</button>
						</div>
					))}
				</div>
			</Section>
			<Section title="Seitenlayout">
				<div className="dsa-grid">
					<Field label="Abstand zwischen Sektionen" help="Oben und unten jeder Sektion">
						{(id) => <Select id={id} value={sp.sectionSpace} options={sectionOptions} onChange={(v) => update((d) => (d.spacing.sectionSpace = v))} />}
					</Field>
					<Field label="Seitenrand innen" help="Abstand vom Rahmen zum Inhalt">
						{(id) => <Select id={id} value={sp.pagePadding} options={stepOptions} onChange={(v) => update((d) => (d.spacing.pagePadding = v))} />}
					</Field>
					<Field label="Maximale Inhaltsbreite" help="Vorlage: 1200 px">
						{(id) => <NumberInput id={id} value={sp.containerWidth} min={640} max={2400} step={10} unit="px" onChange={(v) => update((d) => (d.spacing.containerWidth = Math.round(v)))} />}
					</Field>
				</div>
				<div style={{ marginTop: 12 }}>
					<Toggle
						checked={sp.applyToTemplate}
						onChange={(v) => update((d) => (d.spacing.applyToTemplate = v))}
						label="Skala auf die Vorlage anwenden"
						help="An: Abstände der Vorlage (--spacing-*), Sektionsabstand und Seitenrand folgen der Skala. Aus: nur die Variablen --space-* stehen bereit. Die Inhaltsbreite gilt immer."
					/>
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
				<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
					<Segmented
						label={props.label}
						value={isStep ? "step" : "px"}
						options={[
							{ value: "px", label: "Pixel" },
							{ value: "step", label: "Abstands-Stufe" },
						]}
						onChange={(m) => props.onChange(m === "px" ? 12 : "s")}
					/>
					{isStep ? (
						<Select id={id} value={props.value as string} options={props.steps.map((s) => ({ value: s.step, label: `${s.step} (${s.min}–${s.max} px)` }))} onChange={props.onChange} />
					) : (
						<NumberInput id={id} value={props.value as number} min={0} max={200} unit="px" onChange={props.onChange} />
					)}
				</div>
			)}
		</Field>
	);
}

export function ButtonsTab(props: TabProps) {
	const { config, update } = props;
	return (
		<>
			<ButtonsSection {...props} />
			<Section title="Formulare" intro="Die Vorlage zeigt Formulare (Kontaktformular-Block) mit Browser-Standardfeldern.">
				<Toggle
					checked={config.output.formStyles}
					onChange={(v) => update((d) => (d.output.formStyles = v))}
					label="Formulare im Design-System-Stil"
					help="Eingabefelder, Auswahlfelder und Absende-Button nutzen Farben, Rundungen und Button-Einstellungen von hier."
				/>
			</Section>
		</>
	);
}

function ButtonsSection({ config, update, generated }: TabProps) {
	const b = config.buttons;
	const steps = generated?.spaceScale ?? safeScale(config.spacing.scale, "space");
	return (
		<Section title="Buttons" intro="Gilt für alle Buttons der Vorlage (.btn), auch im Formular und im Cookie-Banner. „Primär“ ist der Haupt-Button, „Sekundär“ der zurückhaltende (.btn--ghost).">
			<div className="dsa-grid">
				<Field label="Rundung">
					{(id) => (
						<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
							<Segmented
								label="Rundung"
								value={b.radius === "pill" ? "pill" : "px"}
								options={[
									{ value: "pill", label: "Pille" },
									{ value: "px", label: "Eigener Radius" },
								]}
								onChange={(v) => update((d) => (d.buttons.radius = v === "pill" ? "pill" : 6))}
							/>
							{b.radius !== "pill" ? <NumberInput id={id} value={b.radius} min={0} max={100} unit="px" onChange={(v) => update((d) => (d.buttons.radius = v))} /> : null}
						</div>
					)}
				</Field>
				<LengthOrStep label="Innenabstand oben/unten" value={b.paddingY} steps={steps} onChange={(v) => update((d) => (d.buttons.paddingY = v))} help="Vorlage: 8 px" />
				<LengthOrStep label="Innenabstand links/rechts" value={b.paddingX} steps={steps} onChange={(v) => update((d) => (d.buttons.paddingX = v))} help="Vorlage: 20 px" />
				<Field label="Schriftstärke">{(id) => <Select id={id} value={b.fontWeight} options={WEIGHTS} onChange={(v) => update((d) => (d.buttons.fontWeight = v))} />}</Field>
				<Field label="Laufweite">
					{(id) => <NumberInput id={id} value={b.letterSpacing} min={-0.05} max={0.3} step={0.01} unit="em" onChange={(v) => update((d) => (d.buttons.letterSpacing = v))} />}
				</Field>
				<div className="dsa-field">
					<span className="dsa-label">Schreibweise</span>
					<Toggle checked={b.uppercase} onChange={(v) => update((d) => (d.buttons.uppercase = v))} label="GROSSBUCHSTABEN" />
				</div>
				<Field label="Primär-Button">
					{() => (
						<Segmented
							label="Primär-Button"
							value={b.primaryStyle}
							options={[
								{ value: "filled", label: "Gefüllt" },
								{ value: "outline", label: "Kontur" },
							]}
							onChange={(v) => update((d) => (d.buttons.primaryStyle = v))}
						/>
					)}
				</Field>
				<Field label="Sekundär-Button">
					{() => (
						<Segmented
							label="Sekundär-Button"
							value={b.secondaryStyle}
							options={[
								{ value: "filled", label: "Gefüllt" },
								{ value: "outline", label: "Kontur" },
							]}
							onChange={(v) => update((d) => (d.buttons.secondaryStyle = v))}
						/>
					)}
				</Field>
				<Field label="Hover-Effekt">
					{() => (
						<Segmented
							label="Hover-Effekt"
							value={b.hover}
							options={[
								{ value: "color", label: "Farbe" },
								{ value: "lift", label: "Anheben" },
								{ value: "none", label: "Keiner" },
							]}
							onChange={(v) => update((d) => (d.buttons.hover = v))}
						/>
					)}
				</Field>
			</div>
		</Section>
	);
}

export function LinksTab({ config, update, issues }: TabProps) {
	const l = config.links;
	const options = config.colors.map((c) => ({ value: c.id, label: c.label }));
	return (
		<Section title="Links im Fließtext" intro="Gilt für Links in Texten (Beiträge, Seiten). Navigation und Buttons sind nicht betroffen.">
			<div className="dsa-grid">
				<Field label="Farbe" error={issueAt(issues, "links.color")}>
					{(id) => <Select id={id} value={l.color} options={options} onChange={(v) => update((d) => (d.links.color = v))} />}
				</Field>
				<Field label="Farbe beim Überfahren" error={issueAt(issues, "links.hoverColor")}>
					{(id) => <Select id={id} value={l.hoverColor} options={options} onChange={(v) => update((d) => (d.links.hoverColor = v))} />}
				</Field>
				<Field label="Unterstreichung">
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
				<Field label="Linienstärke">{(id) => <NumberInput id={id} value={l.thickness} min={0.5} max={6} step={0.5} unit="px" onChange={(v) => update((d) => (d.links.thickness = v))} />}</Field>
				<Field label="Abstand zur Schrift">{(id) => <NumberInput id={id} value={l.offset} min={0} max={0.6} step={0.05} unit="em" onChange={(v) => update((d) => (d.links.offset = v))} />}</Field>
			</div>
			{l.underline === "never" ? <p className="dsa-msg dsa-msg--warn" style={{ marginTop: 12 }}>Ohne Unterstreichung sind Links nur an der Farbe erkennbar – achte auf deutlichen Kontrast zum Text (WCAG 1.4.1).</p> : null}
		</Section>
	);
}

type Radius = "none" | "sm" | "md" | "lg" | number;

function RadiusField(props: { label: string; help: string; value: Radius | "concentric"; allowConcentric?: boolean; onChange: (v: Radius | "concentric") => void }) {
	const mode = typeof props.value === "number" ? "px" : props.value;
	return (
		<Field label={props.label} help={props.help} wide>
			{(id) => (
				<div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
					<Segmented
						label={props.label}
						value={mode}
						options={[
							{ value: "none", label: "Eckig" },
							{ value: "sm", label: "Klein (6)" },
							{ value: "md", label: "Mittel (12)" },
							{ value: "lg", label: "Groß (18)" },
							{ value: "px", label: "Eigener" },
							...(props.allowConcentric ? [{ value: "concentric", label: "Passend zum Bild" }] : []),
						]}
						onChange={(v) => props.onChange(v === "px" ? 10 : (v as Radius | "concentric"))}
					/>
					{typeof props.value === "number" ? <NumberInput id={id} value={props.value} min={0} max={200} unit="px" width={90} onChange={props.onChange} /> : null}
				</div>
			)}
		</Field>
	);
}

export function RadiiTab({ config, update }: TabProps) {
	return (
		<Section title="Bilder und Karten" intro="Rundungen für Bilder (in Karten und Beiträgen) und für Karten/Panels. Vorlage: Bilder 12 px, Karten 18 px.">
			<div className="dsa-grid">
				<RadiusField label="Bilder" help="--radius-lg" value={config.radii.image} onChange={(v) => update((d) => (d.radii.image = v as Radius))} />
				<RadiusField
					label="Karten"
					help="--radius-xl · „Passend zum Bild“ = Bildradius + Innenabstand der Karte, damit die Ecken parallel laufen."
					value={config.radii.card}
					allowConcentric
					onChange={(v) => update((d) => (d.radii.card = v))}
				/>
			</div>
		</Section>
	);
}
