import { allowPlayerWorker, playerNavigationPattern } from "./player-offline-policy";

/** Called only from playback effects. The generated worker never handles private pages. */
export async function registerPlayerOffline() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const allowed = allowPlayerWorker(import.meta.env.PROD, window.location.hostname, window.self !== window.top, window.location.search);
    if (!allowed) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.filter((r) => [r.active, r.waiting, r.installing].some((w) => w && new URL(w.scriptURL).pathname === "/sw.js"))
        .map((r) => r.unregister()));
      return;
    }
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    if (!("caches" in window)) return;
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    // Seed both APK entry and current player: the first visit may precede SW control.
    const paths = new Set(["/app", window.location.pathname]);
    await Promise.all([...paths].filter((path) => playerNavigationPattern.test(path)).map(async (path) => {
      if (!(await cache.match(path))) {
        const response = await fetch(path, { credentials: "omit" });
        if (response.ok && response.headers.get("content-type")?.includes("text/html")) await cache.put(path, response);
      }
    }));
  } catch {
    // Unsupported WebViews/full storage must never interrupt playback.
  }
}