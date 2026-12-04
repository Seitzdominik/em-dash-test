import { fileURLToPath } from "node:url";
import type { PluginDescriptor } from "emdash";

/** Registrierung in astro.config.mjs: emdash({ plugins: [designSystem()] }) */
export function designSystem(): PluginDescriptor {
	return {
		id: "design-system",
		displayName: "Design-System",
		description: "Farben, Schriften, Größen, Abstände, Buttons, Links und Rundungen visuell einstellen.",
		version: "0.1.0",
		entrypoint: fileURLToPath(new URL("./index.ts", import.meta.url)),
		adminEntry: fileURLToPath(new URL("./admin/index.tsx", import.meta.url)),
		adminPages: [{ path: "/", label: "Design-System", icon: "palette" }],
		format: "native",
		capabilities: ["hooks.page-fragments:register"],
	} as PluginDescriptor;
}
