/**
 * Kleine, abhängigkeitsfreie Eingabe-Bausteine für das Admin (reines React, Stile in styles.ts).
 */
import * as React from "react";
import { HEX_RE } from "../engine/schema";
import { formatOklch, parseOklch } from "../engine/oklch";

let uid = 0;
const useId = () => React.useMemo(() => `dsa-${++uid}`, []);

export function Field(props: { label: string; help?: React.ReactNode; error?: string; children: (id: string) => React.ReactNode; wide?: boolean }) {
	const id = useId();
	return (
		<div className={`dsa-field${props.wide ? " dsa-field--wide" : ""}${props.error ? " dsa-field--error" : ""}`}>
			<label htmlFor={id} className="dsa-label">
				{props.label}
			</label>
			{props.children(id)}
			{props.error ? <p className="dsa-error">{props.error}</p> : props.help ? <p className="dsa-help">{props.help}</p> : null}
		</div>
	);
}

export function NumberInput(props: {
	id?: string;
	value: number;
	onChange: (v: number) => void;
	min?: number;
	max?: number;
	step?: number;
	unit?: string;
	width?: number;
}) {
	const [text, setText] = React.useState(String(props.value));
	React.useEffect(() => setText(String(props.value)), [props.value]);
	const commit = (raw: string) => {
		const n = Number.parseFloat(raw.replace(",", "."));
		if (!Number.isFinite(n)) return setText(String(props.value));
		const clamped = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, n));
		setText(String(clamped));
		if (clamped !== props.value) props.onChange(clamped);
	};
	return (
		<span className="dsa-num">
			<input
				id={props.id}
				className="dsa-input"
				inputMode="decimal"
				style={props.width ? { width: props.width } : undefined}
				value={text}
				onChange={(e) => {
					setText(e.target.value);
					const n = Number.parseFloat(e.target.value.replace(",", "."));
					if (Number.isFinite(n) && n >= (props.min ?? -Infinity) && n <= (props.max ?? Infinity)) props.onChange(n);
				}}
				onBlur={(e) => commit(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "ArrowUp" || e.key === "ArrowDown") {
						e.preventDefault();
						const s = (props.step ?? 1) * (e.shiftKey ? 10 : 1) * (e.key === "ArrowUp" ? 1 : -1);
						commit(String(Math.round((props.value + s) * 1000) / 1000));
					}
				}}
			/>
			{props.unit ? <span className="dsa-unit">{props.unit}</span> : null}
		</span>
	);
}

export function Select<T extends string | number>(props: {
	id?: string;
	value: T;
	options: Array<{ value: T; label: string; disabled?: boolean }>;
	onChange: (v: T) => void;
	width?: number;
}) {
	return (
		<select
			id={props.id}
			className="dsa-input dsa-select"
			style={props.width ? { width: props.width } : undefined}
			value={String(props.value)}
			onChange={(e) => {
				const opt = props.options.find((o) => String(o.value) === e.target.value);
				if (opt) props.onChange(opt.value);
			}}
		>
			{props.options.map((o) => (
				<option key={String(o.value)} value={String(o.value)} disabled={o.disabled}>
					{o.label}
				</option>
			))}
		</select>
	);
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; help?: React.ReactNode }) {
	const id = useId();
	return (
		<div className="dsa-toggle">
			<input id={id} type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
			<label htmlFor={id}>
				{props.label}
				{props.help ? <span className="dsa-help">{props.help}</span> : null}
			</label>
		</div>
	);
}

export function Segmented<T extends string>(props: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label?: string }) {
	return (
		<div className="dsa-seg" role="radiogroup" aria-label={props.label}>
			{props.options.map((o) => (
				<button
					key={o.value}
					type="button"
					role="radio"
					aria-checked={props.value === o.value}
					className={props.value === o.value ? "is-active" : ""}
					onClick={() => props.onChange(o.value)}
				>
					{o.label}
				</button>
			))}
		</div>
	);
}

/** Eingabe als #rrggbb oder oklch(L C H); gespeichert wird immer Hex. */
export function parseColorInput(raw: string): string | null {
	const v = raw.trim().toLowerCase();
	const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
	if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
	const long = /^#?([0-9a-f]{6}|[0-9a-f]{8})$/.exec(v);
	if (long) return `#${long[1]}`;
	if (v.startsWith("oklch")) return parseOklch(v);
	return null;
}

export function ColorInput(props: { id?: string; value: string; onChange: (hex: string) => void; label: string }) {
	const [text, setText] = React.useState(props.value);
	const [bad, setBad] = React.useState(false);
	React.useEffect(() => {
		setText(props.value);
		setBad(false);
	}, [props.value]);
	const commit = (raw: string) => {
		const hex = parseColorInput(raw);
		if (!hex || !HEX_RE.test(hex)) return setBad(true);
		setBad(false);
		if (hex !== props.value) props.onChange(hex);
		else setText(hex);
	};
	return (
		<span className="dsa-color">
			<input
				type="color"
				aria-label={`${props.label} – Farbwähler`}
				value={props.value.slice(0, 7)}
				onChange={(e) => props.onChange(e.target.value)}
			/>
			<input
				id={props.id}
				className={`dsa-input dsa-mono${bad ? " is-invalid" : ""}`}
				value={text}
				spellCheck={false}
				title={formatOklch(props.value)}
				aria-invalid={bad}
				onChange={(e) => {
					setText(e.target.value);
					const hex = parseColorInput(e.target.value);
					if (hex && HEX_RE.test(hex)) {
						setBad(false);
						props.onChange(hex);
					}
				}}
				onBlur={(e) => commit(e.target.value)}
				onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
			/>
		</span>
	);
}

export function Section(props: { title: string; intro?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
	return (
		<section className="dsa-section">
			<header className="dsa-section__head">
				<h3>{props.title}</h3>
				{props.actions}
			</header>
			{props.intro ? <p className="dsa-intro">{props.intro}</p> : null}
			{props.children}
		</section>
	);
}

export function download(filename: string, content: string, type: string) {
	const blob = new Blob([content], { type });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readFileText(file: File): Promise<string> {
	return file.text();
}
