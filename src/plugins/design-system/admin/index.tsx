/**
 * Design-System – Admin-Seite (nur Administratoren, Route-Permission plugins:manage).
 * Entwurf wird lokal bearbeitet und live in der Vorschau gezeigt; „Speichern“ schreibt
 * ihn auf den Server, der das CSS für die Website erzeugt.
 */
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import * as React from "react";
import type { FontAssets, UploadedFont } from "../engine/fonts";
import { generateCss, type GeneratedCss } from "../engine/generate-css";
import { validateConfig, type DesignSystemConfig, type ValidationIssue } from "../engine/schema";
import { exportCoreFile, importCoreFile, type CoreReport } from "../io/core-format";
import { exportPresetJson, importPresetJson } from "../io/json-format";
import { download, Field, Section, Segmented, Toggle } from "./fields";
import { Preview } from "./preview";
import { ADMIN_CSS } from "./styles";
import { ButtonsTab, ColorsTab, FontsTab, LinksTab, RadiiTab, SpacingTab, TypeTab, type Update } from "./tabs";

const API = "/_emdash/api/plugins/design-system";

interface LoadResponse {
	saved: boolean;
	config: DesignSystemConfig;
	revision: string | null;
	defaults: DesignSystemConfig;
	fonts: FontAssets;
}

type SaveResponse = { ok: true; revision: string; config: DesignSystemConfig } | { ok: false; error: "INVALID" | "CONFLICT"; issues?: ValidationIssue[] };

const TABS = [
	{ id: "farben", label: "Farben" },
	{ id: "schriften", label: "Schriften" },
	{ id: "groessen", label: "Größen" },
	{ id: "abstaende", label: "Abstände" },
	{ id: "buttons", label: "Buttons & Formulare" },
	{ id: "links", label: "Links" },
	{ id: "rundungen", label: "Bilder & Karten" },
	{ id: "daten", label: "Import / Export" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function tabOfIssue(path: string): TabId {
	if (path.startsWith("colors") || path.startsWith("roles")) return "farben";
	if (/^typography\.(heading|body|headingWeight|displayWeight|lineHeight|letterSpacing)/.test(path)) return "schriften";
	if (path.startsWith("typography")) return "groessen";
	if (path.startsWith("spacing")) return "abstaende";
	if (path.startsWith("buttons") || path === "output.formStyles") return "buttons";
	if (path.startsWith("links")) return "links";
	if (path.startsWith("radii")) return "rundungen";
	return "daten";
}

function describeIssue(issue: ValidationIssue, config: DesignSystemConfig): string {
	const m = /^colors\.(\d+)\.(\w+)/.exec(issue.path);
	if (m) {
		const c = config.colors[Number(m[1])];
		const field = { slug: "Technischer Name", label: "Name", light: "Hell", dark: "Dunkel" }[m[2]] ?? m[2];
		return `Farbe „${c?.label ?? m[1]}“ – ${field}: ${issue.message}`;
	}
	const tab = TABS.find((t) => t.id === tabOfIssue(issue.path))?.label ?? "";
	return `${tab}: ${issue.message}`;
}

const cfgKey = (c: DesignSystemConfig) => JSON.stringify({ ...c, meta: { ...c.meta, updatedAt: "" } });

function DesignSystemPage() {
	const [load, setLoad] = React.useState<{ status: "loading" } | { status: "error"; message: string } | { status: "ready" }>({ status: "loading" });
	const [draft, setDraft] = React.useState<DesignSystemConfig | null>(null);
	const [saved, setSaved] = React.useState<{ config: DesignSystemConfig; revision: string | null; exists: boolean } | null>(null);
	const [defaults, setDefaults] = React.useState<DesignSystemConfig | null>(null);
	const [fonts, setFonts] = React.useState<FontAssets>({ catalog: [], catalogUrls: {}, uploads: [] });
	const [tab, setTab] = React.useState<TabId>("farben");
	const [mode, setMode] = React.useState<"light" | "dark">("light");
	const [viewport, setViewport] = React.useState<"desktop" | "tablet" | "mobile">("desktop");
	const [busy, setBusy] = React.useState(false);
	const [message, setMessage] = React.useState<{ kind: "ok" | "error" | "warn"; text: string; list?: string[] } | null>(null);
	const lastGood = React.useRef<GeneratedCss | null>(null);

	const reload = React.useCallback(async () => {
		setLoad({ status: "loading" });
		try {
			const data = await parseApiResponse<LoadResponse>(await apiFetch(`${API}/config/get`), "Einstellungen konnten nicht geladen werden");
			setDraft(data.config);
			setSaved({ config: data.config, revision: data.revision, exists: data.saved });
			setDefaults(data.defaults);
			setFonts(data.fonts ?? { catalog: [], catalogUrls: {}, uploads: [] });
			setLoad({ status: "ready" });
		} catch (err) {
			setLoad({ status: "error", message: err instanceof Error ? err.message : String(err) });
		}
	}, []);
	React.useEffect(() => void reload(), [reload]);

	const update: Update = React.useCallback((fn) => {
		setDraft((d) => {
			if (!d) return d;
			const next = structuredClone(d);
			fn(next);
			return next;
		});
	}, []);

	const validation = React.useMemo(() => (draft ? validateConfig(draft) : null), [draft]);
	const issues = validation && !validation.ok ? validation.issues : [];
	const generated = React.useMemo(() => {
		if (!validation?.ok) return lastGood.current;
		try {
			lastGood.current = generateCss(validation.config, { fonts, scope: ".ds-preview" });
		} catch {
			/* letzte gültige Vorschau behalten */
		}
		return lastGood.current;
	}, [validation, fonts]);

	const dirty = !!draft && !!saved && cfgKey(draft) !== cfgKey(saved.config);
	React.useEffect(() => {
		if (!dirty) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [dirty]);

	const save = async () => {
		if (!draft || !saved || !validation?.ok) return;
		setBusy(true);
		setMessage(null);
		try {
			const res = await apiFetch(`${API}/config/save`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ config: draft, revision: saved.revision }),
			});
			const data = await parseApiResponse<SaveResponse>(res, "Speichern fehlgeschlagen");
			if (data.ok) {
				setSaved({ config: data.config, revision: data.revision, exists: true });
				setDraft(data.config);
				const weak = generated?.contrast.filter((c) => !c.ok).length ?? 0;
				setMessage({
					kind: weak ? "warn" : "ok",
					text: weak ? `Gespeichert – die Website ist aktualisiert. Hinweis: ${weak} Kontrast-Prüfung(en) nicht bestanden.` : "Gespeichert – die Website ist aktualisiert.",
				});
			} else if (data.error === "CONFLICT") {
				setMessage({ kind: "error", text: "Die Einstellungen wurden inzwischen an anderer Stelle gespeichert. Bitte Seite neu laden (deine Änderungen vorher exportieren, falls nötig)." });
			} else {
				setMessage({ kind: "error", text: "Nicht gespeichert – bitte Eingaben prüfen:", list: (data.issues ?? []).map((i) => describeIssue(i, draft)) });
			}
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
		}
		setBusy(false);
	};

	const upload = async (file: File, meta: { family: string; weight: string; style: string }): Promise<string | null> => {
		const q = new URLSearchParams({ filename: file.name, family: meta.family, weight: meta.weight, style: meta.style, contentType: file.type });
		try {
			const res = await apiFetch(`${API}/fonts/upload?${q}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
			const data = await parseApiResponse<{ ok: true; uploads: UploadedFont[] } | { ok: false; error: string }>(res, "Upload fehlgeschlagen");
			if (!data.ok) return data.error;
			setFonts((f) => ({ ...f, uploads: data.uploads }));
			return null;
		} catch (err) {
			return err instanceof Error ? err.message : String(err);
		}
	};

	const removeFont = async (font: UploadedFont): Promise<string | null> => {
		if (draft) {
			const lastOfFamily = fonts.uploads.filter((u) => u.family === font.family).length === 1;
			const inUse = (["heading", "body"] as const).some((r) => draft.typography[r].source === "upload" && draft.typography[r].family === font.family);
			if (lastOfFamily && inUse) return `„${font.family}“ ist im Entwurf noch ausgewählt. Bitte zuerst eine andere Schrift wählen.`;
		}
		try {
			const res = await apiFetch(`${API}/fonts/delete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: font.id }) });
			const data = await parseApiResponse<{ ok: true; uploads: UploadedFont[] } | { ok: false; error: string }>(res, "Löschen fehlgeschlagen");
			if (!data.ok) return data.error;
			setFonts((f) => ({ ...f, uploads: data.uploads }));
			return null;
		} catch (err) {
			return err instanceof Error ? err.message : String(err);
		}
	};

	const resetServer = async () => {
		if (!window.confirm("Alle Design-System-Einstellungen löschen? Die Website sieht danach wieder exakt aus wie die Vorlage. Hochgeladene Schriften bleiben erhalten.")) return;
		setBusy(true);
		try {
			await parseApiResponse(await apiFetch(`${API}/config/reset`, { method: "POST" }), "Zurücksetzen fehlgeschlagen");
			await reload();
			setMessage({ kind: "ok", text: "Zurückgesetzt – die Website nutzt wieder die Vorlagen-Werte." });
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
		}
		setBusy(false);
	};

	if (load.status !== "ready" || !draft || !saved || !defaults) {
		return (
			<div className="dsa">
				<style>{ADMIN_CSS}</style>
				{load.status === "error" ? (
					<div className="dsa-msg dsa-msg--error">
						{load.message}{" "}
						<button type="button" className="dsa-btn dsa-btn--sm" onClick={reload}>
							Erneut versuchen
						</button>
					</div>
				) : (
					<p className="dsa-loading">Lädt …</p>
				)}
			</div>
		);
	}

	const issueCount = (id: TabId) => issues.filter((i) => tabOfIssue(i.path) === id).length;
	const failing = generated?.contrast.filter((c) => !c.ok) ?? [];
	const tabProps = { config: draft, update, issues, generated };

	return (
		<div className="dsa">
			<style>{ADMIN_CSS}</style>
			<div className="dsa-top">
				<div>
					<h2>Design-System</h2>
					<p>{saved.exists ? "Eigene Einstellungen aktiv." : "Noch nichts gespeichert – die Website nutzt die Vorlagen-Werte."}</p>
				</div>
				<div className="dsa-actions">
					<span className={`dsa-status${dirty ? " dsa-status--dirty" : ""}`}>{dirty ? "Ungespeicherte Änderungen" : "Alles gespeichert"}</span>
					<button type="button" className="dsa-btn" disabled={!dirty || busy} onClick={() => (setDraft(saved.config), setMessage(null))}>
						Verwerfen
					</button>
					<button type="button" className="dsa-btn dsa-btn--primary" disabled={(!dirty && saved.exists) || busy || issues.length > 0} onClick={save}>
						{busy ? "Speichert …" : "Speichern"}
					</button>
				</div>
			</div>
			{message ? (
				<div className={`dsa-msg dsa-msg--${message.kind}`} role="status">
					{message.text}
					{message.list?.length ? (
						<ul>
							{message.list.map((t) => (
								<li key={t}>{t}</li>
							))}
						</ul>
					) : null}
				</div>
			) : null}
			{issues.length ? (
				<div className="dsa-msg dsa-msg--error" role="alert">
					Bitte korrigieren, damit gespeichert werden kann:
					<ul>
						{issues.slice(0, 8).map((i) => (
							<li key={i.path + i.message}>{describeIssue(i, draft)}</li>
						))}
					</ul>
				</div>
			) : null}
			<div className="dsa-layout">
				<div>
					<div className="dsa-tabs" role="tablist">
						{TABS.map((t) => (
							<button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
								{t.label}
								{issueCount(t.id) ? <span className="dsa-badge">{issueCount(t.id)}</span> : null}
							</button>
						))}
					</div>
					<div role="tabpanel">
						{tab === "farben" ? <ColorsTab {...tabProps} /> : null}
						{tab === "schriften" ? <FontsTab {...tabProps} fonts={fonts} onUpload={upload} onDelete={removeFont} /> : null}
						{tab === "groessen" ? <TypeTab {...tabProps} /> : null}
						{tab === "abstaende" ? <SpacingTab {...tabProps} /> : null}
						{tab === "buttons" ? <ButtonsTab {...tabProps} /> : null}
						{tab === "links" ? <LinksTab {...tabProps} /> : null}
						{tab === "rundungen" ? <RadiiTab {...tabProps} /> : null}
						{tab === "daten" ? (
							<DataTab
								config={draft}
								defaults={defaults}
								fonts={fonts}
								generated={generated}
								update={update}
								setDraft={setDraft}
								onReset={resetServer}
								savedExists={saved.exists}
								busy={busy}
							/>
						) : null}
					</div>
				</div>
				<aside className="dsa-side">
					<div className="dsa-preview-wrap">
						<div className="dsa-preview-bar">
							<strong>Vorschau</strong>
							<div className="dsa-actions">
								<Segmented
									label="Bildschirm"
									value={viewport}
									options={[
										{ value: "desktop", label: "Breit" },
										{ value: "tablet", label: "Tablet" },
										{ value: "mobile", label: "Mobil" },
									]}
									onChange={setViewport}
								/>
								<Segmented
									label="Modus"
									value={mode}
									options={[
										{ value: "light", label: "Hell" },
										{ value: "dark", label: "Dunkel" },
									]}
									onChange={setMode}
								/>
							</div>
						</div>
						<div className="dsa-preview-scroll">
							<Preview
								config={validation?.ok ? validation.config : draft}
								generated={generated}
								fonts={fonts}
								mode={mode}
								width={viewport === "tablet" ? 768 : viewport === "mobile" ? 390 : null}
							/>
						</div>
					</div>
					<Section title="Kontrast (WCAG AA)">
						{generated ? (
							<div className="dsa-contrast">
								{failing.length === 0 ? (
									<p className="dsa-help">Alle {generated.contrast.length} Prüfungen bestanden (hell und dunkel).</p>
								) : (
									<p className="dsa-help">
										{failing.length} von {generated.contrast.length} Prüfungen unter dem Mindestwert. Speichern ist trotzdem möglich.
									</p>
								)}
								<ul>
									{[...failing, ...generated.contrast.filter((c) => c.ok)].slice(0, failing.length + 6).map((c) => (
										<li key={`${c.label}-${c.mode}`}>
											<span className="dsa-dot" style={{ background: c.ok ? "var(--dsa-ok)" : "var(--dsa-danger)" }} aria-hidden />
											<span style={{ flex: 1 }}>
												{c.label}{" "}
												<span className="dsa-help" style={{ display: "inline" }}>
													({c.mode})
												</span>
											</span>
											<span className="dsa-swatch" style={{ width: 40, height: 20, display: "grid", placeItems: "center", background: c.bg, color: c.fg, fontSize: 11, fontWeight: 600 }}>
												Aa
											</span>
											<span style={{ fontVariantNumeric: "tabular-nums", minWidth: 76, textAlign: "right" }}>
												{c.ratio.toFixed(2)} : 1 {c.ok ? "" : `(min. ${c.required})`}
											</span>
										</li>
									))}
								</ul>
							</div>
						) : (
							<p className="dsa-help">Wird nach gültiger Eingabe berechnet.</p>
						)}
					</Section>
				</aside>
			</div>
		</div>
	);
}

function ReportList(props: { title: string; items: string[] }) {
	if (!props.items.length) return null;
	return (
		<>
			<h4>{props.title}</h4>
			<ul>
				{props.items.map((l) => (
					<li key={l}>{l}</li>
				))}
			</ul>
		</>
	);
}

function DataTab(props: {
	config: DesignSystemConfig;
	defaults: DesignSystemConfig;
	fonts: FontAssets;
	generated: GeneratedCss | null;
	update: Update;
	setDraft: (c: DesignSystemConfig) => void;
	onReset: () => void;
	savedExists: boolean;
	busy: boolean;
}) {
	const { config, update } = props;
	const [report, setReport] = React.useState<{ title: string; kind: "ok" | "error"; core?: CoreReport; lines?: string[] } | null>(null);
	const jsonRef = React.useRef<HTMLInputElement>(null);
	const coreRef = React.useRef<HTMLInputElement>(null);
	const stamp = new Date().toISOString().slice(0, 10);

	const onFile = async (kind: "json" | "core", file: File | undefined) => {
		if (!file) return;
		const text = await file.text();
		if (kind === "json") {
			const r = importPresetJson(text);
			if (r.ok) {
				props.setDraft(r.config);
				setReport({ title: `„${file.name}“ geladen – noch nicht gespeichert.`, kind: "ok", lines: r.report });
			} else setReport({ title: r.error, kind: "error", lines: r.issues?.slice(0, 8).map((i) => `${i.path}: ${i.message}`) });
		} else {
			const r = importCoreFile(text, config, props.fonts.catalog);
			if (r.ok) {
				props.setDraft(r.config);
				setReport({ title: `„${file.name}“ importiert – noch nicht gespeichert. Bitte Vorschau prüfen und speichern.`, kind: "ok", core: r.report });
			} else setReport({ title: r.error, kind: "error", lines: r.issues?.slice(0, 8).map((i) => `${i.path}: ${i.message}`) });
		}
		if (jsonRef.current) jsonRef.current.value = "";
		if (coreRef.current) coreRef.current.value = "";
	};

	const prefixOk = /^(?:[a-z][a-z0-9]{0,9}-)?$/.test(config.variablePrefix);
	return (
		<>
			<Section
				title="Exportieren"
				intro="Das JSON-Preset enthält alle Einstellungen (zum Sichern oder Übertragen auf eine andere EmDash-Seite). Die .core-Datei öffnet sich im CoreFramework (Farben und Skalen)."
			>
				<div className="dsa-actions">
					<button type="button" className="dsa-btn" onClick={() => download(`design-system-${stamp}.json`, exportPresetJson(config, config.meta.name), "application/json")}>
						JSON-Preset herunterladen
					</button>
					<button
						type="button"
						className="dsa-btn"
						onClick={() => {
							const { file, report: lines } = exportCoreFile(config, config.meta.name);
							download(`design-system-${stamp}.core`, file, "text/plain;charset=utf-8");
							setReport({ title: ".core-Datei erstellt.", kind: "ok", lines });
						}}
					>
						.core herunterladen
					</button>
				</div>
			</Section>
			<Section title="Importieren" intro="Ein Import ersetzt den Entwurf. Gespeichert wird erst mit „Speichern“ – vorher in der Vorschau prüfen.">
				<div className="dsa-actions">
					<button type="button" className="dsa-btn" onClick={() => jsonRef.current?.click()}>
						JSON-Preset laden …
					</button>
					<button type="button" className="dsa-btn" onClick={() => coreRef.current?.click()}>
						.core-Datei laden …
					</button>
					<input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={(e) => onFile("json", e.target.files?.[0])} />
					<input ref={coreRef} type="file" accept=".core,.json,text/plain" hidden onChange={(e) => onFile("core", e.target.files?.[0])} />
				</div>
				{report ? (
					<div className={`dsa-msg dsa-msg--${report.kind} dsa-report`} style={{ marginTop: 12, marginBottom: 0 }}>
						<strong>{report.title}</strong>
						{report.lines?.length ? (
							<ul>
								{report.lines.map((l) => (
									<li key={l}>{l}</li>
								))}
							</ul>
						) : null}
						{report.core ? (
							<>
								<ReportList title="Übernommen" items={report.core.applied} />
								<ReportList title="Hinweise" items={report.core.notes} />
								<ReportList title="Nicht übernommen" items={report.core.skipped} />
							</>
						) : null}
					</div>
				) : null}
			</Section>
			<Section title="Vorlagen-Standard">
				<div className="dsa-actions">
					<button
						type="button"
						className="dsa-btn"
						onClick={() => (props.setDraft(structuredClone(props.defaults)), setReport({ title: "Entwurf auf Vorlagen-Standard gesetzt – noch nicht gespeichert.", kind: "ok" }))}
					>
						Entwurf auf Standard setzen
					</button>
					<button type="button" className="dsa-btn dsa-btn--danger" disabled={!props.savedExists || props.busy} onClick={props.onReset}>
						Einstellungen löschen
					</button>
				</div>
				<p className="dsa-help" style={{ marginTop: 8 }}>
					„Einstellungen löschen“ entfernt die gespeicherte Konfiguration und das erzeugte CSS – die Website ist danach exakt im Auslieferungszustand.
				</p>
			</Section>
			<Section title="Erweitert">
				<div className="dsa-grid">
					<Field
						label="Variablen-Präfix"
						error={prefixOk ? undefined : "Kleinbuchstaben/Ziffern, mit Buchstabe beginnend, endet mit „-“ (z. B. ds-)"}
						help="Leer = CoreFramework-Namen (--primary, --text-m). Mit Präfix z. B. --ds-primary."
					>
						{(id) => (
							<input
								id={id}
								className="dsa-input dsa-mono"
								value={config.variablePrefix}
								maxLength={11}
								placeholder="(kein Präfix)"
								onChange={(e) => {
									const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
									update((d) => (d.variablePrefix = v));
								}}
							/>
						)}
					</Field>
					<Field label="Name des Presets" help="Erscheint in Exporten.">
						{(id) => <input id={id} className="dsa-input" value={config.meta.name ?? ""} maxLength={80} onChange={(e) => update((d) => (d.meta.name = e.target.value || undefined))} />}
					</Field>
					<div className="dsa-field dsa-field--wide">
						<Toggle
							checked={config.output.utilityClasses}
							onChange={(v) => update((d) => (d.output.utilityClasses = v))}
							label="CoreFramework-Utility-Klassen ausgeben"
							help="Klassen wie .bg-primary, .text-l, .padding-m für eigene Blöcke. Vergrößert das CSS – nur einschalten, wenn sie genutzt werden."
						/>
					</div>
				</div>
				{props.generated ? (
					<>
						<p className="dsa-help" style={{ margin: "12px 0 6px" }}>
							{props.generated.variables.length} Variablen werden bereitgestellt (zum Kopieren markieren):
						</p>
						<div className="dsa-vars">{props.generated.variables.join("\n")}</div>
					</>
				) : null}
			</Section>
		</>
	);
}

export const pages = { "/": DesignSystemPage };
