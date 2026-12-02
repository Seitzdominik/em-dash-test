/**
 * SMTP-Versand für EmDash (nativer Plugin, läuft im Worker).
 *
 * Stellt den exklusiven `email:deliver`-Hook bereit. Danach im Admin unter
 * Einstellungen → E-Mail „SMTP“ als Anbieter auswählen.
 *
 * Zugangsdaten kommen aus Cloudflare-Secrets/-Variablen (nicht aus der Datenbank):
 *   SMTP_HOST       z. B. smtp.example.com
 *   SMTP_PORT       465 (SSL) oder 587 (STARTTLS) – Port 25 ist auf Workers gesperrt
 *   SMTP_USER       Benutzername
 *   SMTP_PASS       Passwort (als Secret anlegen!)
 *   SMTP_FROM       Absenderadresse, z. B. formular@example.com
 *   SMTP_FROM_NAME  optional, Anzeigename des Absenders
 */
import { env } from "cloudflare:workers";
import { definePlugin } from "emdash";
import type { ResolvedPlugin } from "emdash";
import { WorkerMailer } from "worker-mailer";

type SmtpEnv = Partial<
	Record<"SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASS" | "SMTP_FROM" | "SMTP_FROM_NAME", string>
>;

export function createPlugin(): ResolvedPlugin {
	return definePlugin({
		id: "smtp-mailer",
		version: "0.1.0",
		capabilities: ["hooks.email-transport:register"],
		hooks: {
			"email:deliver": {
				exclusive: true,
				handler: async ({ message }, ctx) => {
					const e = env as unknown as SmtpEnv;
					const host = e.SMTP_HOST;
					const port = Number(e.SMTP_PORT || 465);
					const from = e.SMTP_FROM || e.SMTP_USER;
					if (!host || !e.SMTP_USER || !e.SMTP_PASS || !from) {
						throw new Error(
							"SMTP ist nicht konfiguriert (SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM fehlen).",
						);
					}

					const mailer = await WorkerMailer.connect({
						host,
						port,
						secure: port === 465,
						startTls: port !== 465,
						credentials: { username: e.SMTP_USER, password: e.SMTP_PASS },
						authType: ["plain", "login"],
						socketTimeoutMs: 15000,
						responseTimeoutMs: 15000,
					});

					try {
						await mailer.send({
							from: { email: from, name: e.SMTP_FROM_NAME || undefined },
							to: message.to,
							cc: message.cc,
							reply: message.replyTo,
							subject: message.subject,
							text: message.text,
							html: message.html,
						});
						ctx.log.info("E-Mail per SMTP versendet", { to: message.to });
					} finally {
						await mailer.close().catch(() => {});
					}
				},
			},
		},
	});
}

export default createPlugin;
