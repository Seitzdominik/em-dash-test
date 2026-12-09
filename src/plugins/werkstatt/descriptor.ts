import { fileURLToPath } from "node:url";
import type { PluginDescriptor } from "emdash";

/** Registrierung in astro.config.mjs: emdash({ plugins: [werkstatt()] }) */
export function werkstatt(): PluginDescriptor {
	return {
		id: "werkstatt",
		displayName: "Werkstatt",
		description: "Zeiterfassung für die Werkstatt: Stammdaten, Offline-Abgleich, Zeiteinträge.",
		version: "0.1.0",
		entrypoint: fileURLToPath(new URL("./index.ts", import.meta.url)),
		format: "native",
		capabilities: ["content:read", "content:write"],
	} as PluginDescriptor;
}
