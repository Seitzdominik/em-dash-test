// Werkstatt-Zeiterfassung – App-Logik (ohne Build, läuft direkt im Browser).
//
// Grundsatz offline: Jede Änderung (Start, Stopp, Speichern, neuer Kunde/Projekt) wird
// zuerst lokal gespeichert (localStorage) und in eine Warteschlange gelegt. Der Abgleich
// schickt die Warteschlange an /_emdash/api/plugins/werkstatt/sync, sobald Netz da ist.
// Jeder Datensatz hat eine vom Gerät erzeugte uid → mehrfaches Senden erzeugt keine Doppelten.

const API = "/_emdash/api/plugins/werkstatt";
const LOGIN = "/_emdash/admin/login?redirect=/zeit/";
const SPEICHER = "wz.v1";
const SYNC_INTERVALL = 30_000;

// --- Zustand -------------------------------------------------------------------

const leer = () => ({
	ich: null, // { id, name, email, rolle }
	kunden: [],
	projekte: [],
	taetigkeiten: [],
	laufend: null, // uid des laufenden Eintrags (eigener)
	eintraege: {}, // uid → Eintrag (Server-Stand + lokale Änderungen)
	warteschlange: { kunden: {}, projekte: {}, eintraege: {} }, // uid → Datensatz
	fehler: {}, // uid → Fehlercode vom Server
	auswahl: { kunde: null, projekt: null },
	stand: null, // Zeit des letzten erfolgreichen Abgleichs
});

let S = laden();
let online = navigator.onLine;
let angemeldet = null; // null = unbekannt, true/false
let syncLaeuft = false;

function laden() {
	try {
		return { ...leer(), ...JSON.parse(localStorage.getItem(SPEICHER) || "{}") };
	} catch {
		return leer();
	}
}
function speichern() {
	localStorage.setItem(SPEICHER, JSON.stringify(S));
}

const $ = (id) => document.getElementById(id);
const uid = () =>
	crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

// --- Hilfen Zeit/Format -------------------------------------------------------

const pad = (n) => String(n).padStart(2, "0");
function dauerText(min) {
	if (min == null) return "–";
	return `${Math.floor(min / 60)}:${pad(min % 60)} h`;
}
function minuten(e) {
	if (!e.start) return 0;
	const ende = e.ende ? Date.parse(e.ende) : Date.now();
	return Math.max(0, Math.round((ende - Date.parse(e.start)) / 60000));
}
function zuLokal(iso) {
	if (!iso) return "";
	const d = new Date(iso);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function vonLokal(wert) {
	if (!wert) return null;
	const d = new Date(wert); // datetime-local wird als Ortszeit gelesen
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
const uhrzeit = (iso) => (iso ? new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "…");
const tagText = (iso) =>
	new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });

function zeitraum(art) {
	const jetzt = new Date();
	const tag0 = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
	const wochentag = (tag0.getDay() + 6) % 7; // Montag = 0
	if (art === "woche" || art === "vorwoche") {
		const von = new Date(tag0);
		von.setDate(von.getDate() - wochentag - (art === "vorwoche" ? 7 : 0));
		const bis = new Date(von);
		bis.setDate(bis.getDate() + 7);
		return { von, bis };
	}
	const m = jetzt.getMonth() - (art === "vormonat" ? 1 : 0);
	return { von: new Date(jetzt.getFullYear(), m, 1), bis: new Date(jetzt.getFullYear(), m + 1, 1) };
}

// --- Server -------------------------------------------------------------------

async function api(pfad, optionen = {}) {
	const res = await fetch(`${API}/${pfad}`, {
		credentials: "same-origin",
		...optionen,
		headers: { "X-EmDash-Request": "1", ...(optionen.body ? { "Content-Type": "application/json" } : {}) },
	});
	if (res.status === 401 || res.status === 403) {
		const err = new Error("NICHT_ANGEMELDET");
		err.code = "NICHT_ANGEMELDET";
		throw err;
	}
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const json = await res.json();
	const daten = json && "data" in json ? json.data : json;
	if (daten && daten.ok === false && daten.fehler === "NICHT_ANGEMELDET") {
		const err = new Error("NICHT_ANGEMELDET");
		err.code = "NICHT_ANGEMELDET";
		throw err;
	}
	return daten;
}

async function stammdatenHolen() {
	const d = await api("stammdaten");
	S.ich = d.ich;
	S.kunden = d.kunden;
	S.projekte = d.projekte;
	S.taetigkeiten = d.taetigkeiten;
	// Offline angelegte, noch nicht abgeglichene Kunden/Projekte behalten
	for (const k of Object.values(S.warteschlange.kunden)) if (!S.kunden.some((x) => x.uid === k.uid)) S.kunden.push(k);
	for (const p of Object.values(S.warteschlange.projekte)) if (!S.projekte.some((x) => x.uid === p.uid)) S.projekte.push(p);
	// Laufenden Eintrag vom Server übernehmen (z. B. an anderem Gerät gestartet)
	const serverLaufend = d.laufend?.[0];
	if (serverLaufend && !S.warteschlange.eintraege[serverLaufend.uid]) {
		S.eintraege[serverLaufend.uid] = serverLaufend;
		if (!S.laufend) S.laufend = serverLaufend.uid;
	}
	if (S.laufend && !serverLaufend && !S.warteschlange.eintraege[S.laufend]) {
		// Auf dem Server beendet (anderes Gerät/Admin) → lokal nicht mehr laufend
		S.laufend = null;
	}
	angemeldet = true;
	speichern();
}

async function eintraegeHolen() {
	const { von, bis } = zeitraum($("filter-zeitraum").value);
	const q = new URLSearchParams({ von: von.toISOString(), bis: bis.toISOString() });
	const d = await api(`eintraege?${q}`);
	// Server-Stand übernehmen, lokal geänderte (in Warteschlange) behalten
	for (const [k, e] of Object.entries(S.eintraege)) {
		if (!S.warteschlange.eintraege[k] && e.start >= von.toISOString() && e.start < bis.toISOString()) delete S.eintraege[k];
	}
	for (const e of d.eintraege) if (!S.warteschlange.eintraege[e.uid]) S.eintraege[e.uid] = e;
	speichern();
}

async function abgleichen() {
	if (syncLaeuft || !online) return;
	const w = S.warteschlange;
	const paket = {
		kunden: Object.values(w.kunden),
		projekte: Object.values(w.projekte),
		eintraege: Object.values(w.eintraege),
	};
	const anzahl = paket.kunden.length + paket.projekte.length + paket.eintraege.length;
	syncLaeuft = true;
	statusZeigen();
	try {
		if (anzahl > 0) {
			const gesendet = JSON.stringify(paket);
			const d = await api("sync", { method: "POST", body: gesendet });
			const nachher = JSON.parse(gesendet);
			for (const r of d.ergebnisse || []) {
				for (const art of ["kunden", "projekte", "eintraege"]) {
					const lokal = w[art][r.uid];
					if (!lokal) continue;
					const verschickt = nachher[art].find((x) => x.uid === r.uid);
					if (r.ok) {
						delete S.fehler[r.uid];
						// Nur entfernen, wenn seit dem Senden nicht erneut geändert
						if (JSON.stringify(lokal) === JSON.stringify(verschickt)) delete w[art][r.uid];
					} else {
						S.fehler[r.uid] = r.fehler || "FEHLER";
						if (r.fehler === "NICHT_ERLAUBT" || r.fehler === "UNGUELTIGE_UID") delete w[art][r.uid];
					}
				}
			}
			speichern();
		}
		await stammdatenHolen();
		await eintraegeHolen();
		S.stand = new Date().toISOString();
		speichern();
	} catch (err) {
		if (err.code === "NICHT_ANGEMELDET") angemeldet = false;
		else if (!navigator.onLine) online = false;
		console.warn("Abgleich fehlgeschlagen", err);
	} finally {
		syncLaeuft = false;
		allesZeigen();
	}
}

// --- Änderungen (immer lokal zuerst) ------------------------------------------

function eintragSetzen(e) {
	e.minuten = e.ende ? minuten(e) : null;
	e.zustand = e.ende ? "fertig" : "laeuft";
	S.eintraege[e.uid] = e;
	S.warteschlange.eintraege[e.uid] = sendeform(e);
	delete S.fehler[e.uid];
	speichern();
	allesZeigen();
	abgleichen();
}

function sendeform(e) {
	return {
		uid: e.uid,
		start: e.start,
		ende: e.ende || null,
		kunde: e.kunde || null,
		kunde_name: e.kunde_name || null,
		projekt: e.projekt || null,
		projekt_nr: e.projekt_nr || null,
		projekt_name: e.projekt_name || null,
		taetigkeit: e.taetigkeit || null,
		notiz: e.notiz || null,
		geloescht: e.geloescht === true,
	};
}

function projektDaten(projektUid) {
	const p = S.projekte.find((x) => x.uid === projektUid);
	const k = p ? S.kunden.find((x) => x.uid === p.kunde) : null;
	return {
		projekt: p?.uid ?? null,
		projekt_nr: p?.nummer ?? null,
		projekt_name: p?.name ?? null,
		kunde: k?.uid ?? p?.kunde ?? null,
		kunde_name: k?.name ?? null,
	};
}

function starten() {
	if (!S.auswahl.projekt || S.laufend) return;
	const e = {
		uid: uid(),
		start: new Date().toISOString(),
		ende: null,
		mitarbeiter_id: S.ich?.id,
		mitarbeiter_name: S.ich?.name,
		...projektDaten(S.auswahl.projekt),
	};
	S.laufend = e.uid;
	eintragSetzen(e);
}

function stoppen() {
	const e = S.eintraege[S.laufend];
	S.laufend = null;
	if (!e) return allesZeigen();
	e.ende = new Date().toISOString();
	eintragSetzen(e); // Stopp ist sofort gespeichert – der Dialog ergänzt nur
	eintragDialog(e.uid, { nachStopp: true });
}

// --- Anzeige ------------------------------------------------------------------

function statusZeigen() {
	const el = $("status");
	const w = S.warteschlange;
	const offen = Object.keys(w.kunden).length + Object.keys(w.projekte).length + Object.keys(w.eintraege).length;
	const fehler = Object.keys(S.fehler).length;
	let txt;
	let art = "ok";
	if (angemeldet === false) {
		txt = "Anmeldung nötig";
		art = "fehler";
	} else if (!online) {
		txt = offen ? `Offline · ${offen} warten` : "Offline";
		art = "offline";
	} else if (syncLaeuft) {
		txt = "Abgleich …";
	} else if (fehler) {
		txt = `${fehler} Fehler`;
		art = "fehler";
	} else if (offen) {
		txt = `${offen} warten`;
	} else {
		txt = "✓ Gespeichert";
	}
	el.textContent = txt;
	el.dataset.art = art;
	el.title = S.stand ? `Letzter Abgleich: ${new Date(S.stand).toLocaleString("de-DE")}` : "";
}

function allesZeigen() {
	statusZeigen();
	const habeDaten = !!S.ich;
	// Bei abgelaufener Sitzung mit lokalen Daten: weiterarbeiten, Anmelde-Hinweis zusätzlich zeigen
	$("anmelden").hidden = !(angemeldet === false || (!habeDaten && !online));
	$("app").hidden = !habeDaten;
	if (!habeDaten) return;
	$("ich").textContent = S.ich.name;

	const k = S.kunden.find((x) => x.uid === S.auswahl.kunde);
	const p = S.projekte.find((x) => x.uid === S.auswahl.projekt);
	$("wert-kunde").textContent = k ? k.name : "Alle Kunden";
	$("wert-projekt").textContent = p ? [p.nummer, p.name].filter(Boolean).join(" · ") : "Projekt wählen";

	const laufend = S.laufend ? S.eintraege[S.laufend] : null;
	const knopf = $("startstopp");
	knopf.textContent = laufend ? "Stopp" : "Start";
	knopf.dataset.laeuft = laufend ? "true" : "false";
	knopf.disabled = !laufend && !S.auswahl.projekt;
	$("wahl-kunde").disabled = !!laufend;
	$("wahl-projekt").disabled = !!laufend;
	$("uhr-info").textContent = laufend
		? `Läuft seit ${uhrzeit(laufend.start)} · ${laufend.projekt_name ?? ""}`
		: S.auswahl.projekt
			? "Bereit."
			: "Projekt wählen und Start drücken.";
	uhrZeigen();
	listeZeigen();
}

function uhrZeigen() {
	const laufend = S.laufend ? S.eintraege[S.laufend] : null;
	const sek = laufend ? Math.max(0, Math.floor((Date.now() - Date.parse(laufend.start)) / 1000)) : 0;
	$("uhr-hm").textContent = `${Math.floor(sek / 3600)}:${pad(Math.floor(sek / 60) % 60)}`;
	$("uhr-s").textContent = `:${pad(sek % 60)}`;
}

function sichtbareEintraege() {
	const { von, bis } = zeitraum($("filter-zeitraum").value);
	const nurIch = $("filter-wer").value === "ich";
	return Object.values(S.eintraege)
		.filter((e) => !e.geloescht && e.start >= von.toISOString() && e.start < bis.toISOString())
		.filter((e) => !nurIch || e.mitarbeiter_id === S.ich?.id)
		.sort((a, b) => (a.start < b.start ? 1 : -1));
}

function listeZeigen() {
	const liste = $("liste");
	const eintraege = sichtbareEintraege();
	liste.replaceChildren();
	if (!eintraege.length) {
		const p = document.createElement("p");
		p.className = "wz-leer";
		p.textContent = "Keine Einträge in diesem Zeitraum.";
		liste.append(p);
	}
	const tage = new Map();
	for (const e of eintraege) {
		const tag = zuLokal(e.start).slice(0, 10);
		if (!tage.has(tag)) tage.set(tag, []);
		tage.get(tag).push(e);
	}
	let gesamt = 0;
	for (const [, es] of tage) {
		const summe = es.reduce((s, e) => s + minuten(e), 0);
		gesamt += summe;
		const block = document.createElement("div");
		block.className = "wz-tag";
		const kopf = document.createElement("div");
		kopf.className = "wz-tag-kopf";
		kopf.append(span(tagText(es[0].start)), span(dauerText(summe)));
		block.append(kopf);
		for (const e of es) block.append(eintragZeile(e));
		liste.append(block);
	}
	$("summe").textContent = eintraege.length ? `Summe: ${dauerText(gesamt)} · ${eintraege.length} Einträge` : "";
}

function span(text, klasse) {
	const s = document.createElement("span");
	if (klasse) s.className = klasse;
	s.textContent = text;
	return s;
}

function eintragZeile(e) {
	const b = document.createElement("button");
	b.type = "button";
	b.className = "wz-eintrag";
	const darf = e.mitarbeiter_id === S.ich?.id || (S.ich?.rolle ?? 0) >= 40;
	b.disabled = !darf;
	const haupt = span([e.projekt_nr, e.projekt_name].filter(Boolean).join(" · ") || "Ohne Projekt", "wz-eintrag-haupt");
	if (!e.ende) haupt.append(span("läuft", "wz-markierung"));
	if (S.warteschlange.eintraege[e.uid]) haupt.append(span(online ? "wird gesendet" : "offline", "wz-markierung"));
	if (S.fehler[e.uid]) haupt.append(span(`Fehler: ${S.fehler[e.uid]}`, "wz-markierung"));
	const neben = span(
		[`${uhrzeit(e.start)}–${e.ende ? uhrzeit(e.ende) : "…"}`, e.mitarbeiter_name, e.taetigkeit].filter(Boolean).join(" · "),
		"wz-eintrag-neben",
	);
	b.append(haupt, span(dauerText(minuten(e)), "wz-eintrag-dauer"), neben);
	if (darf) b.addEventListener("click", () => eintragDialog(e.uid));
	return b;
}

// --- Auswahl-Dialog (Kunde/Projekt mit Suche) ---------------------------------

let wahlArt = "kunde";
let wahlZiel = null; // Rückruf für Auswahl im Eintrag-Dialog

function wahlOeffnen(art, ziel = null) {
	wahlArt = art;
	wahlZiel = ziel;
	$("wahl-titel").textContent = art === "kunde" ? "Kunde wählen" : "Projekt wählen";
	$("wahl-suche").value = "";
	wahlListe();
	$("dlg-wahl").showModal();
	$("wahl-suche").focus();
}

function wahlListe() {
	const q = $("wahl-suche").value.trim().toLowerCase();
	const ziel = $("wahl-liste");
	ziel.replaceChildren();
	const passt = (...t) => !q || t.some((x) => x && String(x).toLowerCase().includes(q));
	if (wahlArt === "kunde") {
		const alle = document.createElement("button");
		alle.type = "button";
		alle.className = "wz-wahl-eintrag";
		alle.textContent = "Alle Kunden";
		alle.addEventListener("click", () => wahlTreffen(null));
		if (!q) ziel.append(alle);
		for (const k of [...S.kunden].sort((a, b) => a.name.localeCompare(b.name, "de"))) {
			if (!passt(k.name, k.ort)) continue;
			ziel.append(wahlKnopf(k.uid, k.name, k.ort, k.uid === S.auswahl.kunde));
		}
	} else {
		const kunde = wahlZiel ? null : S.auswahl.kunde;
		const projekte = S.projekte
			.filter((p) => !kunde || p.kunde === kunde)
			.sort((a, b) => String(b.nummer ?? "").localeCompare(String(a.nummer ?? "")));
		for (const p of projekte) {
			const kName = S.kunden.find((k) => k.uid === p.kunde)?.name;
			if (!passt(p.nummer, p.name, kName)) continue;
			ziel.append(wahlKnopf(p.uid, [p.nummer, p.name].filter(Boolean).join(" · "), kName, p.uid === S.auswahl.projekt));
		}
	}
	if (!ziel.children.length) {
		const p = document.createElement("p");
		p.className = "wz-leer";
		p.textContent = "Nichts gefunden – unten neu anlegen.";
		ziel.append(p);
	}
}

function wahlKnopf(wert, titel, unter, aktiv) {
	const b = document.createElement("button");
	b.type = "button";
	b.className = "wz-wahl-eintrag";
	b.setAttribute("aria-current", aktiv ? "true" : "false");
	b.append(document.createTextNode(titel));
	if (unter) {
		const s = document.createElement("small");
		s.textContent = unter;
		b.append(s);
	}
	b.addEventListener("click", () => wahlTreffen(wert));
	return b;
}

function wahlTreffen(wert) {
	$("dlg-wahl").close();
	if (wahlZiel) return wahlZiel(wert);
	if (wahlArt === "kunde") {
		S.auswahl.kunde = wert;
		const p = S.projekte.find((x) => x.uid === S.auswahl.projekt);
		if (wert && p && p.kunde !== wert) S.auswahl.projekt = null;
	} else {
		S.auswahl.projekt = wert;
		const p = S.projekte.find((x) => x.uid === wert);
		if (p) S.auswahl.kunde = p.kunde;
	}
	speichern();
	allesZeigen();
}

// --- Neu anlegen ---------------------------------------------------------------

function neuOeffnen() {
	const art = wahlArt;
	$("dlg-wahl").close();
	const form = $("form-neu");
	form.reset();
	form.dataset.art = art;
	const kunde = S.kunden.find((k) => k.uid === S.auswahl.kunde);
	$("neu-titel").textContent = art === "kunde" ? "Neuer Kunde" : "Neues Projekt";
	$("neu-nummer-feld").hidden = art !== "projekt";
	$("neu-ort-feld").hidden = art !== "kunde";
	$("neu-kunde-hinweis").textContent =
		art === "projekt" ? (kunde ? `Für Kunde: ${kunde.name}` : "Bitte zuerst oben einen Kunden wählen.") : "";
	form.name.value = $("wahl-suche").value;
	$("dlg-neu").showModal();
}

function neuSpeichern(ev) {
	ev.preventDefault();
	const form = ev.currentTarget;
	const name = form.name.value.trim();
	if (!name) return;
	if (form.dataset.art === "kunde") {
		const k = { uid: uid(), name, ort: form.ort.value.trim() || null };
		S.kunden.push(k);
		S.warteschlange.kunden[k.uid] = k;
		S.auswahl.kunde = k.uid;
		S.auswahl.projekt = null;
	} else {
		const kunde = S.kunden.find((k) => k.uid === S.auswahl.kunde);
		if (!kunde) return;
		const p = { uid: uid(), name, nummer: form.nummer.value.trim() || null, kunde: kunde.uid, kunde_name: kunde.name };
		S.projekte.push(p);
		S.warteschlange.projekte[p.uid] = p;
		S.auswahl.projekt = p.uid;
	}
	speichern();
	$("dlg-neu").close();
	allesZeigen();
	abgleichen();
}

// --- Eintrag-Dialog -----------------------------------------------------------

let bearbeitet = null; // Kopie des Eintrags im Dialog

function eintragDialog(eintragUid, { nachStopp = false, neu = false } = {}) {
	const vorlage = neu
		? {
				uid: uid(),
				start: new Date(Date.now() - 3600_000).toISOString(),
				ende: new Date().toISOString(),
				mitarbeiter_id: S.ich?.id,
				mitarbeiter_name: S.ich?.name,
				...projektDaten(S.auswahl.projekt),
			}
		: S.eintraege[eintragUid];
	if (!vorlage) return;
	bearbeitet = { ...vorlage };
	const form = $("form-eintrag");
	form.dataset.neu = neu ? "1" : "";
	$("eintrag-titel").textContent = neu ? "Eintrag nachtragen" : nachStopp ? "Gestoppt – Eintrag ergänzen" : "Eintrag bearbeiten";
	form.start.value = zuLokal(bearbeitet.start);
	form.ende.value = zuLokal(bearbeitet.ende);
	form.ende.required = !!bearbeitet.ende || neu;
	form.taetigkeit.value = bearbeitet.taetigkeit && !S.taetigkeiten.includes(bearbeitet.taetigkeit) ? bearbeitet.taetigkeit : "";
	form.notiz.value = bearbeitet.notiz ?? "";
	$("eintrag-loeschen").hidden = neu;
	projektImDialog();
	chipsZeigen();
	dauerImDialog();
	$("dlg-eintrag").showModal();
}

function projektImDialog() {
	const p = [bearbeitet.projekt_nr, bearbeitet.projekt_name].filter(Boolean).join(" · ");
	$("eintrag-projekt-wert").textContent = p || "Projekt wählen";
	$("eintrag-projekt").textContent = bearbeitet.kunde_name ? `Kunde: ${bearbeitet.kunde_name}` : "";
}

function chipsZeigen() {
	const box = $("taetigkeit-liste");
	box.replaceChildren();
	for (const t of S.taetigkeiten) {
		const b = document.createElement("button");
		b.type = "button";
		b.className = "wz-chip";
		b.textContent = t;
		b.setAttribute("aria-pressed", bearbeitet.taetigkeit === t ? "true" : "false");
		b.addEventListener("click", () => {
			bearbeitet.taetigkeit = bearbeitet.taetigkeit === t ? null : t;
			$("form-eintrag").taetigkeit.value = "";
			chipsZeigen();
		});
		box.append(b);
	}
}

function dauerImDialog() {
	const form = $("form-eintrag");
	const start = vonLokal(form.start.value);
	const ende = vonLokal(form.ende.value);
	let txt = "";
	if (start && ende) {
		const m = Math.round((Date.parse(ende) - Date.parse(start)) / 60000);
		txt = m < 0 ? "Ende liegt vor dem Start." : `Dauer: ${dauerText(m)}`;
	} else if (start) txt = "Läuft noch (kein Ende).";
	$("eintrag-dauer").textContent = txt;
}

function eintragSpeichern(ev) {
	ev.preventDefault();
	const form = ev.currentTarget;
	// Unveränderte Felder behalten ihre sekundengenaue Zeit
	const start = form.start.value === zuLokal(bearbeitet.start) ? bearbeitet.start : vonLokal(form.start.value);
	const ende = form.ende.value === zuLokal(bearbeitet.ende) ? bearbeitet.ende : vonLokal(form.ende.value);
	if (!start) return;
	if (ende && ende < start) return dauerImDialog();
	if (!bearbeitet.projekt) {
		$("eintrag-dauer").textContent = "Bitte ein Projekt wählen.";
		return;
	}
	const frei = form.taetigkeit.value.trim();
	const e = {
		...bearbeitet,
		start,
		ende,
		taetigkeit: frei || bearbeitet.taetigkeit || null,
		notiz: form.notiz.value.trim() || null,
	};
	if (!ende && S.laufend && S.laufend !== e.uid) {
		$("eintrag-dauer").textContent = "Es läuft schon ein anderer Eintrag – bitte ein Ende eintragen.";
		return;
	}
	if (!ende) S.laufend = e.uid;
	else if (S.laufend === e.uid) S.laufend = null;
	$("dlg-eintrag").close();
	eintragSetzen(e);
}

function eintragLoeschen() {
	if (!bearbeitet || !confirm("Diesen Eintrag wirklich löschen?")) return;
	const e = { ...bearbeitet, geloescht: true };
	if (S.laufend === e.uid) S.laufend = null;
	$("dlg-eintrag").close();
	eintragSetzen(e);
}

// --- Export (CSV für die Rechnung) --------------------------------------------

function csvExport() {
	const eintraege = sichtbareEintraege().filter((e) => e.ende).reverse();
	const zelle = (v) => {
		const s = v == null ? "" : String(v);
		return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
	};
	const zeilen = [["Datum", "Mitarbeiter", "Kunde", "Projekt-Nr.", "Projekt", "Tätigkeit", "Start", "Ende", "Stunden", "Notiz"]];
	for (const e of eintraege) {
		zeilen.push([
			new Date(e.start).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }),
			e.mitarbeiter_name,
			e.kunde_name,
			e.projekt_nr,
			e.projekt_name,
			e.taetigkeit,
			uhrzeit(e.start),
			uhrzeit(e.ende),
			(minuten(e) / 60).toFixed(2).replace(".", ","),
			e.notiz,
		]);
	}
	const csv = "﻿" + zeilen.map((z) => z.map(zelle).join(";")).join("\r\n");
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
	const { von } = zeitraum($("filter-zeitraum").value);
	a.download = `Zeiten_${zuLokal(von.toISOString()).slice(0, 10)}_${$("filter-zeitraum").value}.csv`;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// --- Service Worker + Updates -------------------------------------------------

async function serviceWorker() {
	if (!("serviceWorker" in navigator)) return;
	const reg = await navigator.serviceWorker.register("/zeit/sw.js", { scope: "/zeit/" });
	const zeigeUpdate = (sw) => {
		$("update-banner").hidden = false;
		$("update-jetzt").onclick = () => sw.postMessage("UPDATE_JETZT");
	};
	if (reg.waiting && navigator.serviceWorker.controller) zeigeUpdate(reg.waiting);
	reg.addEventListener("updatefound", () => {
		const neu = reg.installing;
		neu?.addEventListener("statechange", () => {
			if (neu.state === "installed" && navigator.serviceWorker.controller) zeigeUpdate(neu);
		});
	});
	let neuGeladen = false;
	navigator.serviceWorker.addEventListener("controllerchange", () => {
		if (neuGeladen) return;
		neuGeladen = true;
		location.reload();
	});
	// Beim Zurückkehren in die App nach Updates schauen
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") reg.update().catch(() => {});
	});
}

// --- Start --------------------------------------------------------------------

function verdrahten() {
	$("startstopp").addEventListener("click", () => (S.laufend ? stoppen() : starten()));
	$("wahl-kunde").addEventListener("click", () => wahlOeffnen("kunde"));
	$("wahl-projekt").addEventListener("click", () => wahlOeffnen("projekt"));
	$("wahl-suche").addEventListener("input", wahlListe);
	$("wahl-neu").addEventListener("click", neuOeffnen);
	$("form-neu").addEventListener("submit", neuSpeichern);
	$("form-eintrag").addEventListener("submit", eintragSpeichern);
	$("form-eintrag").start.addEventListener("input", dauerImDialog);
	$("form-eintrag").ende.addEventListener("input", dauerImDialog);
	$("form-eintrag").taetigkeit.addEventListener("input", () => {
		if ($("form-eintrag").taetigkeit.value.trim()) {
			bearbeitet.taetigkeit = null;
			chipsZeigen();
		}
	});
	$("eintrag-loeschen").addEventListener("click", eintragLoeschen);
	$("eintrag-projekt-wahl").addEventListener("click", () =>
		wahlOeffnen("projekt", (wert) => {
			if (!wert) return;
			Object.assign(bearbeitet, projektDaten(wert));
			projektImDialog();
		}),
	);
	for (const b of document.querySelectorAll("[data-schliessen]")) {
		b.addEventListener("click", () => b.closest("dialog").close());
	}
	$("nachtragen").addEventListener("click", () => eintragDialog(null, { neu: true }));
	$("filter-zeitraum").addEventListener("change", () => {
		listeZeigen();
		if (online) eintraegeHolen().then(allesZeigen).catch(() => {});
	});
	$("filter-wer").addEventListener("change", listeZeigen);
	$("export").addEventListener("click", csvExport);
	$("status").addEventListener("click", () => {
		if (angemeldet === false) location.href = LOGIN;
		else abgleichen();
	});
	window.addEventListener("online", () => {
		online = true;
		abgleichen();
	});
	window.addEventListener("offline", () => {
		online = false;
		allesZeigen();
	});
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") {
			allesZeigen();
			abgleichen();
		}
	});
	setInterval(uhrZeigen, 1000);
	setInterval(() => {
		const w = S.warteschlange;
		if (Object.keys(w.eintraege).length + Object.keys(w.kunden).length + Object.keys(w.projekte).length) abgleichen();
	}, SYNC_INTERVALL);
}

verdrahten();
allesZeigen();
abgleichen().then(() => {
	if (angemeldet === null && !online) allesZeigen();
});
serviceWorker().catch((err) => console.warn("Service Worker", err));
