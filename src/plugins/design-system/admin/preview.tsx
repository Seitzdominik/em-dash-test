/**
 * Live-Vorschau im Admin. Grundlage sind die echten Vorlagen-Tokens (tokens.css) und
 * Lesetypografie (prose.css), auf .ds-preview umgeschrieben, plus eine Nachbildung der
 * globalen Stile aus Base.astro. Darüber liegt dasselbe CSS, das die Website bekommt
 * (generateCss mit scope ".ds-preview").
 */
import * as React from "react";
import proseCss from "../../../styles/prose.css?raw";
import tokensCss from "../../../styles/tokens.css?raw";
import type { FontAssets } from "../engine/fonts";
import { fontFaces } from "../engine/fonts";
import type { GeneratedCss } from "../engine/generate-css";
import type { DesignSystemConfig, FontChoice } from "../engine/schema";

const SCOPE = ".ds-preview";

/** Nachbildung der relevanten globalen Stile aus Base.astro (Stand Vorlage). */
const BASE_CSS = `@layer dspv{
${SCOPE}{--font-body:"Inter Variable","Inter Variable Fallback",system-ui,sans-serif;--font-mono:"JetBrains Mono Variable",ui-monospace,monospace;
font-family:var(--font-body);font-size:var(--font-size-base);line-height:var(--leading-normal);color:var(--color-text);background:var(--color-bg);
-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-align:start}
${SCOPE} *,${SCOPE} *::before,${SCOPE} *::after{box-sizing:border-box}
${SCOPE} :is(h1,h2,h3,h4,h5,h6){font-family:var(--font-heading);line-height:var(--leading-tight);font-weight:var(--font-weight-heading);letter-spacing:var(--tracking-snug);text-wrap:balance;margin:0}
${SCOPE} h1{font-weight:var(--font-weight-display);letter-spacing:var(--tracking-tight)}
${SCOPE} p{margin:0;text-wrap:pretty}
${SCOPE} a:where(:not([class*="emdash"]):not([class*="ec-"])){color:var(--color-brand);text-decoration-line:underline;text-decoration-thickness:1px;text-decoration-color:var(--color-border-strong);text-underline-offset:.2em;transition:color var(--transition-fast),text-decoration-color var(--transition-fast)}
${SCOPE} a:where(:not([class*="emdash"]):not([class*="ec-"])):hover{text-decoration-color:currentColor}
${SCOPE} .frame{width:var(--frame-width);margin-inline:auto;padding-inline:var(--frame-padding);border-inline:1px solid var(--color-border)}
${SCOPE} .section{padding-block:clamp(2.5rem,1.75rem + 2.5vw,4rem)}
${SCOPE} .intro{padding-block:clamp(3rem,2rem + 4vw,5.5rem) clamp(2.5rem,1.75rem + 2.5vw,3.5rem)}
${SCOPE} .intro__title{font-size:var(--font-size-display);line-height:1.05;max-width:22ch}
${SCOPE} .intro__lead{margin-top:var(--spacing-5);font-size:var(--font-size-lg);color:var(--color-text-secondary);max-width:60ch}
${SCOPE} .eyebrow{font-family:var(--font-mono);font-size:var(--font-size-label);font-weight:500;line-height:var(--leading-snug);letter-spacing:var(--tracking-wider);text-transform:uppercase;color:var(--color-muted)}
${SCOPE} .eyebrow+.intro__title{margin-top:var(--spacing-4)}
${SCOPE} .section-head__title{font-size:var(--font-size-xl);margin-bottom:var(--spacing-6)}
${SCOPE} .btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--spacing-2);min-height:2.5rem;padding:var(--spacing-2) var(--spacing-5);border:0;border-radius:var(--radius-full);background:var(--color-brand);color:var(--color-on-brand);font:inherit;font-size:var(--font-size-sm);font-weight:500;line-height:1;white-space:nowrap;text-decoration:none;cursor:pointer;transition:background-color var(--transition-fast),color var(--transition-fast),box-shadow var(--transition-fast),scale var(--transition-fast)}
${SCOPE} .btn:hover{background:var(--color-brand-hover)}
${SCOPE} .btn:active{scale:.96}
${SCOPE} .btn--ghost{background:var(--color-surface);color:var(--color-text);box-shadow:inset 0 0 0 1px var(--color-border),var(--shadow-sm)}
${SCOPE} .btn--ghost:hover{background:var(--color-surface);box-shadow:inset 0 0 0 1px var(--color-border-strong),var(--shadow-sm)}
${SCOPE} .btn--sm{min-height:2rem;padding:var(--spacing-1) var(--spacing-3);font-size:var(--font-size-xs)}
${SCOPE} .pv-header{display:flex;align-items:center;justify-content:space-between;gap:var(--spacing-4);height:var(--nav-height);border-bottom:1px solid var(--color-border);background:var(--color-bg)}
${SCOPE} .pv-header nav{display:flex;align-items:center;gap:var(--spacing-5);font-size:var(--font-size-sm)}
${SCOPE} .pv-header nav a:not(.btn){color:var(--color-text-secondary);text-decoration:none}
${SCOPE} .pv-logo{font-family:var(--font-heading);font-weight:var(--font-weight-heading);letter-spacing:var(--tracking-snug)}
${SCOPE} .pv-actions{display:flex;flex-wrap:wrap;gap:var(--spacing-3);margin-top:var(--spacing-8)}
${SCOPE} .pv-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:var(--spacing-6)}
${SCOPE} .pv-card{background:var(--color-surface);border-radius:var(--radius-xl);padding:var(--card-padding);box-shadow:var(--shadow-card)}
${SCOPE} .pv-card__media{aspect-ratio:16/10;border-radius:var(--radius-lg);background:linear-gradient(135deg,var(--color-brand),var(--color-fill-strong));box-shadow:inset 0 0 0 1px var(--color-media-outline)}
${SCOPE} .pv-card__body{padding:var(--spacing-4) var(--spacing-3) var(--spacing-3)}
${SCOPE} .pv-card__title{font-size:var(--font-size-lg)}
${SCOPE} .pv-card__meta{margin-top:var(--spacing-2);font-size:var(--font-size-sm);color:var(--color-muted)}
${SCOPE} .block-form__card{padding:clamp(1.5rem,1rem + 2vw,2.5rem);background:var(--color-surface);border-radius:var(--radius-xl);box-shadow:inset 0 0 0 1px var(--color-border),var(--shadow-card);max-width:34rem}
${SCOPE} .ec-form-field{display:block;margin-bottom:.5rem}
${SCOPE} .ec-form-label{display:block}
${SCOPE} :is(.ec-form-input,.ec-form textarea){border:1px solid #767676;border-radius:2px;padding:1px 2px;background:Field;color:FieldText;font:13.33px system-ui,sans-serif}
${SCOPE} .ec-form-submit{border:1px solid #767676;border-radius:3px;padding:1px 6px;background:ButtonFace;color:ButtonText;font:13.33px system-ui,sans-serif}
${SCOPE} .pv-cookie{margin:var(--spacing-6) var(--frame-padding) var(--spacing-8);padding:var(--spacing-5);border-radius:var(--radius-xl);background:var(--color-surface);box-shadow:var(--shadow-lg);font-size:var(--font-size-sm);display:grid;gap:var(--spacing-4)}
${SCOPE} .pv-cookie .pv-actions{margin-top:0}
${SCOPE} .pv-swatches{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:var(--spacing-3)}
${SCOPE} .pv-swatch{border-radius:var(--radius);overflow:hidden;box-shadow:inset 0 0 0 1px var(--color-border);font-size:11px}
${SCOPE} .pv-swatch b{display:grid;place-items:center;height:44px;font-weight:600}
${SCOPE} .pv-swatch span{display:block;padding:4px 6px;font-family:var(--font-mono);color:var(--color-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${SCOPE} .pv-scale{display:grid;gap:var(--spacing-2)}
${SCOPE} .pv-scale div{display:flex;gap:var(--spacing-4);align-items:baseline;white-space:nowrap;overflow:hidden}
${SCOPE} .pv-scale code{font-family:var(--font-mono);font-size:11px;color:var(--color-muted);min-width:4.5rem}
${SCOPE} .pv-space{display:grid;gap:6px}
${SCOPE} .pv-space div{display:flex;align-items:center;gap:var(--spacing-3);font-family:var(--font-mono);font-size:11px;color:var(--color-muted)}
${SCOPE} .pv-space i{display:block;height:10px;border-radius:3px;background:var(--color-brand);opacity:.75}
}`;

/*
 * Ebenen-Reihenfolge im Admin: theme, base, components, utilities (Tailwind/Kumo), dann
 * dspv (Vorlagen-Nachbildung), dann ds (generierte Regeln). So schlagen die Vorlagen-Stile
 * die Admin-Utilities (z. B. Tailwind Typography „.prose“), und ds schlägt beide – wie auf
 * der Website, wo ds über base liegt.
 */
const toPreviewLayer = (css: string) => css.replace(/@layer base\b/g, "@layer dspv");
const scoped = (css: string) => toPreviewLayer(css.replace(/:root/g, SCOPE));
const scopedProse = (css: string) => toPreviewLayer(css.replace(/\.prose\b/g, `${SCOPE} .prose`));
export const PREVIEW_BASE_CSS = `@layer dspv,ds;${scoped(tokensCss)}${scopedProse(proseCss)}${BASE_CSS}`;

const TEMPLATE_FONTS: FontChoice[] = [
	{ source: "catalog", family: "inter", weights: [400], italic: false, fallback: "sans" },
	{ source: "catalog", family: "jetbrains-mono", weights: [400], italic: false, fallback: "mono" },
];

const stop = (e: React.MouseEvent) => e.preventDefault();

export function Preview(props: {
	config: DesignSystemConfig;
	generated: GeneratedCss | null;
	fonts: FontAssets;
	mode: "light" | "dark";
	width: number | null;
}) {
	const { config, generated, fonts } = props;
	const p = config.variablePrefix;
	const faces = React.useMemo(
		() => fontFaces([...TEMPLATE_FONTS, config.typography.body, config.typography.heading], fonts),
		[config.typography.body, config.typography.heading, fonts],
	);
	return (
		<>
			<style>{PREVIEW_BASE_CSS}</style>
			<style>{faces}</style>
			{generated ? <style>{generated.css}</style> : null}
			<div className="dsa-preview-frame" style={{ width: props.width ?? "100%" }}>
				<div className="ds-preview" style={{ colorScheme: props.mode }} onClick={stop}>
					<header className="pv-header frame">
						<span className="pv-logo">Musterfirma</span>
						<nav>
							<a href="#">Leistungen</a>
							<a href="#">Über uns</a>
							<a href="#" className="btn btn--sm">
								Kontakt
							</a>
						</nav>
					</header>
					<section className="intro frame">
						<p className="eyebrow">Design-System</p>
						<h1 className="intro__title">Klare Gestaltung, die wirkt</h1>
						<p className="intro__lead">So sehen Überschriften, Fließtext und Buttons mit den aktuellen Einstellungen aus – hell und dunkel.</p>
						<div className="pv-actions">
							<a href="#" className="btn">
								Jetzt anfragen
							</a>
							<a href="#" className="btn btn--ghost">
								Mehr erfahren
							</a>
						</div>
					</section>
					<section className="section frame">
						<div className="prose">
							<h2>Überschrift zweiter Ebene</h2>
							<p>
								Fließtext mit <a href="#">einem Link im Text</a> und genug Inhalt, um Zeilenhöhe, Schriftgröße und Lesbarkeit zu beurteilen. Gute Typografie fällt
								nicht auf – sie macht Inhalte leicht zugänglich.
							</p>
							<h3>Dritte Ebene</h3>
							<p>Noch ein Absatz für den Rhythmus zwischen Überschrift und Text.</p>
							<h4>Vierte Ebene</h4>
						</div>
					</section>
					<section className="section frame">
						<h2 className="section-head__title">Karten mit Bild</h2>
						<div className="pv-cards">
							{["Projekt Alpha", "Projekt Beta"].map((t) => (
								<article key={t} className="pv-card">
									<div className="pv-card__media" />
									<div className="pv-card__body">
										<h3 className="pv-card__title">{t}</h3>
										<p className="pv-card__meta">12. März · 4 Min. Lesezeit</p>
									</div>
								</article>
							))}
						</div>
					</section>
					<section className="section frame">
						<h2 className="section-head__title">Formular</h2>
						<div className="block-form__card">
							{/* Markup wie FormEmbed.astro des Forms-Plugins; ohne Option bleiben die Felder im Browser-Standard (wie die Vorlage). */}
							<form className="ec-form" onSubmit={(e) => e.preventDefault()}>
								<div className="ec-form-page">
									<div className="ec-form-field ec-form-field--half">
										<label className="ec-form-label" htmlFor="pv-name">
											Name<span className="ec-form-required">*</span>
										</label>
										<input id="pv-name" className="ec-form-input" placeholder="Max Mustermann" />
									</div>
									<div className="ec-form-field ec-form-field--half">
										<label className="ec-form-label" htmlFor="pv-mail">
											E-Mail
										</label>
										<input id="pv-mail" className="ec-form-input" type="email" placeholder="max@beispiel.de" />
									</div>
									<div className="ec-form-field">
										<label className="ec-form-label" htmlFor="pv-msg">
											Nachricht
										</label>
										<textarea id="pv-msg" className="ec-form-input" rows={3} />
										<span className="ec-form-help">Wir antworten innerhalb von zwei Werktagen.</span>
									</div>
									<div className="ec-form-field">
										<label className="ec-form-checkbox-label">
											<input type="checkbox" defaultChecked /> Ich stimme der Datenschutzerklärung zu.
										</label>
									</div>
								</div>
								<div className="ec-form-nav">
									<button type="button" className="ec-form-submit">
										Absenden
									</button>
								</div>
							</form>
						</div>
					</section>
					<section className="section frame">
						<h2 className="section-head__title">Farben</h2>
						<div className="pv-swatches">
							{config.colors.map((c) => (
								<div key={c.id} className="pv-swatch">
									<b style={{ background: `var(--${p}${c.slug})`, color: `var(--${p}on-${c.slug})` }}>Aa</b>
									<span title={`--${p}${c.slug}`}>{c.label}</span>
								</div>
							))}
						</div>
					</section>
					{generated ? (
						<section className="section frame">
							<h2 className="section-head__title">Schriftgrößen</h2>
							<div className="pv-scale">
								{[...generated.typeScale].reverse().map((s) => (
									<div key={s.step}>
										<code>--{p + s.name}</code>
										<span style={{ fontSize: `var(--${p}${s.name})`, fontFamily: "var(--font-heading)", lineHeight: 1.15 }}>Gestaltung {s.step}</span>
									</div>
								))}
							</div>
							<h2 className="section-head__title" style={{ marginTop: "var(--spacing-10)" }}>
								Abstände
							</h2>
							<div className="pv-space">
								{generated.spaceScale.map((s) => (
									<div key={s.step}>
										<span style={{ minWidth: "5.5rem" }}>--{p + s.name}</span>
										<i style={{ width: `var(--${p}${s.name})` }} />
									</div>
								))}
							</div>
						</section>
					) : null}
					<div className="pv-cookie">
						<strong>Cookie-Hinweis</strong>
						<p>Wir verwenden nur notwendige Cookies. Mehr dazu in der Datenschutzerklärung.</p>
						<div className="pv-actions">
							<button type="button" className="btn btn--sm">
								Alle akzeptieren
							</button>
							<button type="button" className="btn btn--sm btn--ghost">
								Nur notwendige
							</button>
						</div>
					</div>
				</div>
			</div>
		</>
	);
}
