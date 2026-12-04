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
import { download, Field, More, Section, Segmented, Toggle } from "./fields";
import { Preview, PreviewStyles } from "./preview";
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

const ICONS: Record<string, string> = {
	farben: "M12 22a10 10 0 1 1 10-10c0 2.5-2 3.5-3.5 3.5H16a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22ZM7.5 11.5h.01M10.5 7.5h.01M15.5 8.5h.01",
	schriften: "M4 7V5h16v2M9 19h6M12 5v14",
	groessen: "M3 20 8 6l5 14M4.7 15h6.6M15 20l3-8 3 8M15.9 17.6h4.2",
	abstaende: "M3 4v16M21 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3",
	buttons: "M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5ZM8 12h8",
	links: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
	rundungen: "M4 20v-8a8 8 0 0 1 8-8h8M4 20h0M20 4h0",
	daten: "M12 3v12M7 10l5 5 5-5M5 21h14",
	einstellungen: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z",
};

const TABS = [
	{ id: "farben", label: "Farben", intro: "Palette, Farbschema und wo welche Farbe eingesetzt wird." },
	{ id: "schriften", label: "Schriften", intro: "Schriftarten für Überschriften und Fließtext – alles selbst gehostet." },
	{ id: "groessen", label: "Schriftgrößen", intro: "Fließende Schriftgrößen von Handy bis Desktop." },
	{ id: "abstaende", label: "Abstände", intro: "Fließende Abstände und das Seitenlayout." },
	{ id: "buttons", label: "Buttons & Formulare", intro: "Form und Verhalten der Buttons, Gestaltung der Formulare." },
	{ id: "links", label: "Links", intro: "Wie Links im Text aussehen." },
	{ id: "rundungen", label: "Bilder & Karten", intro: "Ecken von Bildern und Karten." },
	{ id: "daten", label: "Import / Export", intro: "Einstellungen sichern, übertragen oder zurücksetzen.", bottom: true },
	{ id: "einstellungen", label: "Einstellungen", intro: "Technische Optionen für Entwickler.", bottom: true },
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
	if (path.startsWith("variablePrefix") || path.startsWith("meta") || path.startsWith("output")) return "einstellungen";
	if (path === "colorMode") return "farben";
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
	const [showPreview, setShowPreview] = React.useState<boolean>(() => {
		try {
			const v = window.localStorage.getItem("dsa-preview");
			if (v !== null) return v === "1";
		} catch {
			/* kein Speicher */
		}
		return window.innerWidth >= 1500;
	});
	const togglePreview = (on: boolean) => {
		setShowPreview(on);
		try {
			window.localStorage.setItem("dsa-preview", on ? "1" : "0");
		} catch {
			/* egal */
		}
	};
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
	const failing = generated?.contrast.filter((c) => !c.ok).length ?? 0;
	const tabProps = { config: draft, update, issues, generated, fonts };
	const current = TABS.find((t) => t.id === tab)!;
	const previewMode = draft.colorMode === "both" ? mode : draft.colorMode;
	const navButton = (t: (typeof TABS)[number]) => {
		const n = issueCount(t.id) || (t.id === "farben" && failing ? failing : 0);
		return (
			<button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
					<path d={ICONS[t.id]} />
				</svg>
				{t.label}
				{n ? <span className="dsa-badge" title={issueCount(t.id) ? "Eingaben prüfen" : "Kontrast-Hinweise"}>{n}</span> : null}
			</button>
		);
	};

	return (
		<div className="dsa">
			<style>{ADMIN_CSS}</style>
			<PreviewStyles config={validation?.ok ? validation.config : draft} generated={generated} fonts={fonts} />
			<header className="dsa-head">
				<div>
					<h2>Design-System</h2>
					<p>{saved.exists ? "Eigene Einstellungen sind auf der Website aktiv." : "Noch nichts gespeichert – die Website nutzt die Werte der Vorlage."}</p>
				</div>
				<div className="dsa-actions">
					<span className={`dsa-status${dirty ? " dsa-status--dirty" : ""}`}>{dirty ? "Ungespeicherte Änderungen" : "Alles gespeichert"}</span>
					<button type="button" className={`dsa-btn dsa-btn--sm${showPreview ? " is-on" : ""}`} aria-pressed={showPreview} onClick={() => togglePreview(!showPreview)}>
						Vorschau
					</button>
					<button type="button" className="dsa-btn" disabled={!dirty || busy} onClick={() => (setDraft(saved.config), setMessage(null))}>
						Verwerfen
					</button>
					<button type="button" className="dsa-btn dsa-btn--primary" disabled={(!dirty && saved.exists) || busy || issues.length > 0} onClick={save}>
						{busy ? "Speichert …" : "Speichern"}
					</button>
				</div>
			</header>
			<div className={`dsa-shell${showPreview ? " dsa-shell--preview" : ""}`}>
				<nav className="dsa-nav" aria-label="Bereiche">
					{TABS.filter((t) => !("bottom" in t)).map(navButton)}
					<div className="dsa-nav__sep" />
					{TABS.filter((t) => "bottom" in t).map(navButton)}
				</nav>
				<main className="dsa-main">
					<div className="dsa-pagehead">
						<h2>{current.label}</h2>
						<p>{current.intro}</p>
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
					{tab === "farben" ? <ColorsTab {...tabProps} /> : null}
					{tab === "schriften" ? <FontsTab {...tabProps} onUpload={upload} onDelete={removeFont} /> : null}
					{tab === "groessen" ? <TypeTab {...tabProps} /> : null}
					{tab === "abstaende" ? <SpacingTab {...tabProps} /> : null}
					{tab === "buttons" ? <ButtonsTab {...tabProps} /> : null}
					{tab === "links" ? <LinksTab {...tabProps} /> : null}
					{tab === "rundungen" ? <RadiiTab {...tabProps} /> : null}
					{tab === "daten" ? (
						<DataTab config={draft} defaults={defaults} fonts={fonts} setDraft={setDraft} onReset={resetServer} savedExists={saved.exists} busy={busy} />
					) : null}
					{tab === "einstellungen" ? <SettingsTab config={draft} generated={generated} update={update} /> : null}
				</main>
				{showPreview ? (
					<aside className="dsa-side" aria-label="Vorschau">
						<div className="dsa-preview-wrap">
							<div className="dsa-preview-bar">
								<strong>Vorschau</strong>
								<div className="dsa-actions" style={{ gap: 6 }}>
									<Segmented
										label="Bildschirm"
										value={viewport}
										options={[
											{ value: "desktop", label: "Desktop" },
											{ value: "tablet", label: "Tablet" },
											{ value: "mobile", label: "Handy" },
										]}
										onChange={setViewport}
									/>
									{draft.colorMode === "both" ? (
										<Segmented
											label="Farbschema"
											value={mode}
											options={[
												{ value: "light", label: "Hell" },
												{ value: "dark", label: "Dunkel" },
											]}
											onChange={setMode}
										/>
									) : null}
								</div>
							</div>
							<div className="dsa-preview-scroll">
								<Preview
									config={validation?.ok ? validation.config : draft}
									generated={generated}
									fonts={fonts}
									mode={previewMode}
									width={viewport === "tablet" ? 768 : viewport === "mobile" ? 390 : null}
								/>
							</div>
						</div>
					</aside>
				) : null}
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
	setDraft: (c: DesignSystemConfig) => void;
	onReset: () => void;
	savedExists: boolean;
	busy: boolean;
}) {
	const { config } = props;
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
				setReport({ title: `„${file.name}“ importiert – noch nicht gespeichert. Bitte in der Vorschau prüfen und speichern.`, kind: "ok", core: r.report });
			} else setReport({ title: r.error, kind: "error", lines: r.issues?.slice(0, 8).map((i) => `${i.path}: ${i.message}`) });
		}
		if (jsonRef.current) jsonRef.current.value = "";
		if (coreRef.current) coreRef.current.value = "";
	};

	return (
		<>
			{report ? (
				<div className={`dsa-msg dsa-msg--${report.kind} dsa-report`}>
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
			<Section title="Sichern & übertragen" intro="Die Preset-Datei enthält alle Einstellungen – zum Sichern oder für die nächste EmDash-Website. Ein Import ersetzt den Entwurf; gespeichert wird erst mit „Speichern“.">
				<div className="dsa-actions">
					<button type="button" className="dsa-btn" onClick={() => download(`design-system-${stamp}.json`, exportPresetJson(config, config.meta.name), "application/json")}>
						Preset herunterladen
					</button>
					<button type="button" className="dsa-btn" onClick={() => jsonRef.current?.click()}>
						Preset laden …
					</button>
					<input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={(e) => onFile("json", e.target.files?.[0])} />
				</div>
			</Section>
			<Section title="CoreFramework" intro="Austausch mit CoreFramework über .core-Dateien. Übernommen werden Farben und Skalen; Komponenten und eigene Stylesheets nicht – der Bericht zeigt die Details.">
				<div className="dsa-actions">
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
					<button type="button" className="dsa-btn" onClick={() => coreRef.current?.click()}>
						.core-Datei laden …
					</button>
					<input ref={coreRef} type="file" accept=".core,.json,text/plain" hidden onChange={(e) => onFile("core", e.target.files?.[0])} />
				</div>
			</Section>
			<Section title="Zurücksetzen">
				<div className="dsa-stack">
					<div className="dsa-row" style={{ justifyContent: "space-between" }}>
						<div>
							<strong>Entwurf auf Vorlage setzen</strong>
							<span className="dsa-help">Alle Felder zurück auf die Werte der Vorlage. Wirkt erst nach „Speichern“.</span>
						</div>
						<button
							type="button"
							className="dsa-btn"
							onClick={() => (props.setDraft(structuredClone(props.defaults)), setReport({ title: "Entwurf auf die Vorlage gesetzt – noch nicht gespeichert.", kind: "ok" }))}
						>
							Auf Vorlage setzen
						</button>
					</div>
					<div className="dsa-row" style={{ justifyContent: "space-between" }}>
						<div>
							<strong>Einstellungen löschen</strong>
							<span className="dsa-help">Entfernt alles Gespeicherte sofort – die Website sieht danach exakt aus wie die Vorlage. Hochgeladene Schriften bleiben.</span>
						</div>
						<button type="button" className="dsa-btn dsa-btn--danger" disabled={!props.savedExists || props.busy} onClick={props.onReset}>
							Einstellungen löschen
						</button>
					</div>
				</div>
			</Section>
		</>
	);
}

function SettingsTab(props: { config: DesignSystemConfig; generated: GeneratedCss | null; update: Update }) {
	const { config, update } = props;
	const prefixOk = /^(?:[a-z][a-z0-9]{0,9}-)?$/.test(config.variablePrefix);
	return (
		<>
			<Section title="CSS-Variablen">
				<div className="dsa-grid dsa-grid--2">
					<Field
						label="Präfix"
						error={prefixOk ? undefined : "Kleinbuchstaben/Ziffern, mit Buchstabe beginnend, endet mit „-“ (z. B. ds-)"}
						help="Leer = Namen wie im CoreFramework (--primary, --text-m). Mit Präfix z. B. --ds-primary."
					>
						{(id) => (
							<input
								id={id}
								className="dsa-input dsa-mono"
								value={config.variablePrefix}
								maxLength={11}
								placeholder="kein Präfix"
								onChange={(e) => {
									const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
									update((d) => (d.variablePrefix = v));
								}}
							/>
						)}
					</Field>
					<Field label="Name des Presets" help="Erscheint in exportierten Dateien.">
						{(id) => <input id={id} className="dsa-input" value={config.meta.name ?? ""} maxLength={80} onChange={(e) => update((d) => (d.meta.name = e.target.value || undefined))} />}
					</Field>
				</div>
				{props.generated ? (
					<More label={`Alle ${props.generated.variables.length} Variablen anzeigen`}>
						<div className="dsa-vars">{props.generated.variables.join("\n")}</div>
					</More>
				) : null}
			</Section>
			<Section title="Hilfsklassen">
				<Toggle
					checked={config.output.utilityClasses}
					onChange={(on) => update((d) => (d.output.utilityClasses = on))}
					label="CoreFramework-Hilfsklassen ausgeben"
					help="Klassen wie .bg-primary, .text-l oder .padding-m für eigene Blöcke. Macht das CSS größer – nur einschalten, wenn sie genutzt werden."
				/>
			</Section>
		</>
	);
}

export const pages = { "/": DesignSystemPage };
