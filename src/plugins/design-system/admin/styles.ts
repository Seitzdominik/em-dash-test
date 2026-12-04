/**
 * Stile des Admin-Bereichs. Nutzt die Kumo-Variablen des EmDash-Admins (hell/dunkel),
 * mit neutralen Rückfallwerten. Alle Klassen tragen das Präfix „dsa-“.
 */
export const ADMIN_CSS = `
.dsa{--dsa-bg:var(--color-kumo-base,#fff);--dsa-elev:var(--color-kumo-elevated,#fafafa);--dsa-line:var(--color-kumo-line,#e5e5e5);
--dsa-text:var(--text-color-kumo-default,#171717);--dsa-sub:var(--text-color-kumo-subtle,#6b6b6b);--dsa-brand:var(--color-kumo-brand,#2563eb);
--dsa-danger:var(--text-color-kumo-danger,#dc2626);--dsa-warn:var(--color-kumo-warning,#d97706);--dsa-ok:var(--color-kumo-success,#16a34a);
--dsa-fill:var(--color-kumo-fill,#f4f4f5);--dsa-r:8px;color:var(--dsa-text);font-size:14px;line-height:1.45}
.dsa *{box-sizing:border-box}
.dsa h2{font-size:24px;font-weight:700;margin:0}
.dsa h3{font-size:15px;font-weight:600;margin:0}
.dsa-top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:16px}
.dsa-top p{margin:2px 0 0;color:var(--dsa-sub)}
.dsa-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.dsa-status{font-size:13px;color:var(--dsa-sub)}
.dsa-status--dirty{color:var(--dsa-warn);font-weight:500}
.dsa-btn{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:6px 14px;border-radius:var(--dsa-r);border:1px solid var(--dsa-line);
background:var(--dsa-bg);color:var(--dsa-text);font:inherit;font-weight:500;cursor:pointer}
.dsa-btn:hover:not(:disabled){background:var(--dsa-fill)}
.dsa-btn:disabled{opacity:.5;cursor:not-allowed}
.dsa-btn--primary{background:var(--dsa-brand);border-color:var(--dsa-brand);color:#fff}
.dsa-btn--primary:hover:not(:disabled){background:var(--dsa-brand);filter:brightness(1.08)}
.dsa-btn--danger{color:var(--dsa-danger)}
.dsa-btn--sm{min-height:28px;padding:3px 10px;font-size:13px}
.dsa-btn--icon{min-height:28px;width:28px;padding:0;justify-content:center}
.dsa-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(380px,46%);gap:20px;align-items:start}
@media (max-width:1180px){.dsa-layout{grid-template-columns:minmax(0,1fr)}}
.dsa-tabs{display:flex;flex-wrap:wrap;gap:2px;border-bottom:1px solid var(--dsa-line);margin-bottom:16px}
.dsa-tabs button{border:0;background:none;padding:8px 12px;font:inherit;color:var(--dsa-sub);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}
.dsa-tabs button[aria-selected=true]{color:var(--dsa-text);border-bottom-color:var(--dsa-brand);font-weight:600}
.dsa-tabs .dsa-badge{margin-left:4px}
.dsa-badge{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;font-size:11px;line-height:18px;text-align:center;background:var(--dsa-warn);color:#fff}
.dsa-section{border:1px solid var(--dsa-line);border-radius:10px;background:var(--dsa-bg);padding:16px;margin-bottom:16px}
.dsa-section__head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.dsa-intro{margin:0 0 12px;color:var(--dsa-sub)}
.dsa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px 16px}
.dsa-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.dsa-field--wide{grid-column:1/-1}
.dsa-label{font-size:13px;font-weight:500}
.dsa-help{margin:0;font-size:12px;color:var(--dsa-sub);display:block}
.dsa-error{margin:0;font-size:12px;color:var(--dsa-danger)}
.dsa-input{height:32px;padding:4px 8px;border:1px solid var(--dsa-line);border-radius:6px;background:var(--dsa-bg);color:var(--dsa-text);font:inherit;min-width:0;width:100%}
.dsa-input:focus{outline:2px solid var(--dsa-brand);outline-offset:-1px}
.dsa-input.is-invalid,.dsa-field--error .dsa-input{border-color:var(--dsa-danger)}
.dsa-select{padding-right:4px}
.dsa-mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}
.dsa-num{display:inline-flex;align-items:center;gap:6px;width:100%}
.dsa-num .dsa-input{width:100%}
.dsa-unit{font-size:12px;color:var(--dsa-sub);white-space:nowrap}
.dsa-color{display:flex;gap:6px;align-items:center;width:100%}
.dsa-color input[type=color]{width:32px;height:32px;padding:0;border:1px solid var(--dsa-line);border-radius:6px;background:none;cursor:pointer;flex:none}
.dsa-toggle{display:flex;gap:8px;align-items:flex-start}
.dsa-toggle input{margin-top:3px}
.dsa-toggle label{display:flex;flex-direction:column;gap:2px;font-weight:500}
.dsa-seg{display:inline-flex;border:1px solid var(--dsa-line);border-radius:7px;overflow:hidden}
.dsa-seg button{border:0;background:var(--dsa-bg);color:var(--dsa-sub);padding:5px 10px;font:inherit;font-size:13px;cursor:pointer}
.dsa-seg button+button{border-left:1px solid var(--dsa-line)}
.dsa-seg button.is-active{background:var(--dsa-fill);color:var(--dsa-text);font-weight:600}
.dsa-msg{border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:13px;border:1px solid}
.dsa-msg ul{margin:6px 0 0;padding-left:18px}
.dsa-msg--error{border-color:color-mix(in srgb,var(--dsa-danger) 40%,transparent);background:color-mix(in srgb,var(--dsa-danger) 7%,transparent)}
.dsa-msg--warn{border-color:color-mix(in srgb,var(--dsa-warn) 45%,transparent);background:color-mix(in srgb,var(--dsa-warn) 8%,transparent)}
.dsa-msg--ok{border-color:color-mix(in srgb,var(--dsa-ok) 40%,transparent);background:color-mix(in srgb,var(--dsa-ok) 7%,transparent)}
.dsa-colors{display:flex;flex-direction:column;gap:8px}
.dsa-color-row{border:1px solid var(--dsa-line);border-radius:8px;background:var(--dsa-bg)}
.dsa-color-row__head{display:flex;align-items:center;gap:10px;padding:8px 10px;cursor:pointer}
.dsa-color-row__head:hover{background:var(--dsa-fill)}
.dsa-swatch{width:34px;height:34px;border-radius:7px;flex:none;box-shadow:inset 0 0 0 1px rgb(0 0 0/.12);display:grid;grid-template-columns:1fr 1fr;overflow:hidden}
.dsa-swatch span{display:block}
.dsa-color-row__name{flex:1;min-width:0}
.dsa-color-row__name strong{display:block;font-weight:600}
.dsa-color-row__name code{font-size:12px;color:var(--dsa-sub)}
.dsa-chip{font-size:11px;padding:1px 7px;border-radius:9px;background:var(--dsa-fill);color:var(--dsa-sub);white-space:nowrap}
.dsa-color-row__body{border-top:1px solid var(--dsa-line);padding:12px}
.dsa-ramp{display:flex;height:18px;border-radius:5px;overflow:hidden;margin-top:6px;box-shadow:inset 0 0 0 1px rgb(0 0 0/.08)}
.dsa-ramp span{flex:1}
.dsa-roles{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px 16px}
.dsa-table{width:100%;border-collapse:collapse;font-size:13px}
.dsa-table th,.dsa-table td{text-align:left;padding:5px 8px;border-bottom:1px solid var(--dsa-line);vertical-align:middle}
.dsa-table th{font-weight:500;color:var(--dsa-sub)}
.dsa-table td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.dsa-contrast{display:flex;flex-direction:column;gap:4px;font-size:13px}
.dsa-contrast li{display:flex;gap:8px;align-items:center}
.dsa-contrast ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.dsa-dot{width:9px;height:9px;border-radius:50%;flex:none}
.dsa-side{position:sticky;top:12px;display:flex;flex-direction:column;gap:12px}
.dsa-preview-wrap{border:1px solid var(--dsa-line);border-radius:10px;overflow:hidden;background:var(--dsa-bg)}
.dsa-preview-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-bottom:1px solid var(--dsa-line);background:var(--dsa-elev)}
.dsa-preview-scroll{max-height:calc(100vh - 210px);overflow:auto}
.dsa-preview-frame{margin-inline:auto;transition:width .2s}
.dsa-upload{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;align-items:end}
.dsa-list{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.dsa-list li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border:1px solid var(--dsa-line);border-radius:7px}
.dsa-report h4{margin:10px 0 4px;font-size:13px}
.dsa-report ul{margin:0;padding-left:18px}
.dsa-vars{max-height:220px;overflow:auto;font-family:ui-monospace,Menlo,monospace;font-size:12px;background:var(--dsa-fill);border-radius:6px;padding:8px;white-space:pre;user-select:all}
.dsa-loading{padding:48px;text-align:center;color:var(--dsa-sub)}
.dsa-pair{display:flex;gap:6px;align-items:center}
.dsa-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
`;
