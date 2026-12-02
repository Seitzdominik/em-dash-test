import { fileURLToPath } from "node:url";
import type { PluginDescriptor } from "emdash";

/** Registrierung in astro.config.mjs: emdash({ plugins: [smtpMailer()] }) */
export function smtpMailer(): PluginDescriptor {
	return {
		id: "smtp-mailer",
		displayName: "SMTP-Versand",
		description: "Versendet E-Mails über einen eigenen SMTP-Server.",
		version: "0.1.0",
		entrypoint: fileURLToPath(new URL("./index.ts", import.meta.url)),
		format: "native",
		capabilities: ["hooks.email-transport:register"],
	} as PluginDescriptor;
}
