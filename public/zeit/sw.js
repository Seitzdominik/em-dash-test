// Service Worker der Zeiterfassung (Bereich /zeit/).
//
// Updates: Bei jeder Änderung an der App VERSION hochzählen. Der Browser lädt den neuen
// Worker im Hintergrund; die App zeigt „Neue Version verfügbar – Aktualisieren“.
// Die Offline-Warteschlange liegt im localStorage und übersteht Updates.

const VERSION = "2026-12-09.4";
const CACHE = `wz-${VERSION}`;
const HUELLE = ["/zeit/", "/zeit/app.js", "/zeit/app.css", "/zeit/manifest.webmanifest", "/zeit/icon.svg", "/zeit/icon-192.png"];

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((c) => c.addAll(HUELLE)));
	// Kein skipWaiting: Die App fragt den Nutzer, damit kein laufender Dialog verloren geht
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			for (const name of await caches.keys()) if (name.startsWith("wz-") && name !== CACHE) await caches.delete(name);
			await self.clients.claim();
		})(),
	);
});

self.addEventListener("message", (event) => {
	if (event.data === "UPDATE_JETZT") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
	const req = event.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	// API und Anmeldung nie aus dem Cache – die App kümmert sich selbst um offline
	if (url.pathname.startsWith("/_emdash/")) return;

	// App-Seite: Netz zuerst (frische Version), offline aus dem Cache
	if (req.mode === "navigate" && url.pathname.startsWith("/zeit")) {
		event.respondWith(
			fetch(req)
				.then((res) => {
					if (res.ok) caches.open(CACHE).then((c) => c.put("/zeit/", res.clone()));
					return res;
				})
				.catch(() => caches.match("/zeit/")),
		);
		return;
	}

	// Eigene Dateien, Astro-Assets (CSS/Schriften): Cache sofort, im Hintergrund auffrischen
	if (url.pathname.startsWith("/zeit/") || url.pathname.startsWith("/_astro/")) {
		event.respondWith(
			caches.open(CACHE).then(async (c) => {
				const treffer = await c.match(req);
				const netz = fetch(req)
					.then((res) => {
						if (res.ok) c.put(req, res.clone());
						return res;
					})
					.catch(() => treffer);
				return treffer || netz;
			}),
		);
	}
});
