import { buildPlaylistQueue } from "./signage-playlist";
import type { MediaRow, PlaylistItemRow, ScheduleRow, ScreenRow, SettingsRow } from "./signage";
import { videoHasAudio } from "./screen-audio";

export const MEDIA_CACHE = "telahub-media-v1";
export const mediaCacheKey = (path: string) => `https://cache.telahub.local/${encodeURIComponent(path)}`;

export interface OfflineSnapshot {
  screen: ScreenRow | null;
  items: PlaylistItemRow[];
  media: MediaRow[];
  schedules: ScheduleRow[];
  settings: SettingsRow | null;
}

/** Use the same campaign/schedule rules; only files actually on this device can play. */
export function offlineQueue(snapshot: OfflineSnapshot, available: Set<string>, now = new Date()) {
  return buildPlaylistQueue(snapshot.items, new Map(snapshot.media.map(m => [m.id, m])), snapshot.schedules,
    snapshot.screen?.playlist_id ?? null, now).filter(({ media }) =>
      (media.type === "image" || media.type === "video") && available.has(media.storage_path));
}

export async function readCachedMedia(path: string): Promise<Blob | null> {
  try {
    if (typeof caches === "undefined") return null;
    const response = await (await caches.open(MEDIA_CACHE)).match(mediaCacheKey(path));
    return response ? await response.blob() : null;
  } catch { return null; }
}

/** Packaged emergency viewer: no remote scripts, no server reads, no private-page cache. */
export async function startOfflineGallery() {
  const stage = document.getElementById("stage");
  const message = document.getElementById("message");
  if (!stage || !message) return;
  let cursor = 0;
  let previous: HTMLImageElement | HTMLVideoElement | null = null;
  let previousUrl: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unavailable = new Set<string>();
  const read = (): OfflineSnapshot | null => {
    try {
      const code = localStorage.getItem("telahub_screen_code");
      const raw = code && localStorage.getItem(`telahub_player_snapshot_${code}`);
      return raw ? JSON.parse(raw) as OfflineSnapshot : null;
    } catch { return null; }
  };
  const next = async () => {
    if (timer) clearTimeout(timer);
    const snapshot = read();
    if (!snapshot) { timer = setTimeout(next, 10_000); return; }
    const available = new Set<string>();
    try {
      const keys = new Set((await (await caches.open(MEDIA_CACHE)).keys()).map(request => request.url));
      for (const media of snapshot.media) {
        if (!unavailable.has(media.storage_path) && keys.has(mediaCacheKey(media.storage_path))) available.add(media.storage_path);
      }
    } catch { /* Empty/unavailable storage cannot fabricate playable files. */ }
    const queue = offlineQueue(snapshot, available);
    if (!queue.length) {
      previous?.remove(); previous = null;
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      previousUrl = null; message.hidden = false;
      timer = setTimeout(next, 10_000); return;
    }
    const item = queue[cursor++ % queue.length];
    if (!item) return;
    const blob = await readCachedMedia(item.media.storage_path);
    if (!blob) { timer = setTimeout(next, 0); return; }
    const url = URL.createObjectURL(blob);
    const el = document.createElement(item.media.type === "video" ? "video" : "img");
    el.setAttribute("aria-label", item.media.title);
    el.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain";
    const rotation = snapshot.screen?.rotation ?? (snapshot.screen?.orientation === "vertical" && innerWidth > innerHeight ? 90 : 0);
    stage.style.transform = `translate(-50%,-50%) rotate(${rotation}deg)`;
    const sideways = Math.abs(rotation) % 180 === 90;
    stage.style.width = sideways ? "100vh" : "100vw";
    stage.style.height = sideways ? "100vw" : "100vh";
    let done = false;
    const advance = () => { if (done) return; done = true; void next(); };
    el.onerror = () => { unavailable.add(item.media.storage_path); el.remove(); URL.revokeObjectURL(url); advance(); };
    const present = () => {
      if (done) return;
      if (timer) clearTimeout(timer);
      previous?.remove();
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      previous = el; previousUrl = url;
      message.hidden = true;
      timer = setTimeout(advance, Math.max(1, item.media.duration || snapshot.settings?.default_duration || 10) * 1000);
    };
    if (el instanceof HTMLVideoElement) {
      el.muted = !videoHasAudio(snapshot.screen, item.media); el.autoplay = true; el.playsInline = true;
      el.onloadeddata = () => {
        present();
        void el.play().catch(() => { el.muted = true; void el.play().catch(advance); });
      };
      el.onended = advance;
    } else { el.alt = item.media.title; el.onload = present; }
    stage.append(el);
    timer = setTimeout(() => { unavailable.add(item.media.storage_path); el.remove(); URL.revokeObjectURL(url); advance(); }, 5_000);
    el.src = url;
  };
  await next();
  // Return online only after a successful response; failures never replace saved ads.
  setInterval(() => {
    void fetch("https://telahub.app/app", { cache: "no-store", credentials: "omit" })
      .then(response => { if (response.ok) location.replace("https://telahub.app/app"); }).catch(() => {});
  }, 60_000);
}