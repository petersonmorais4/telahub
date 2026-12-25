import { supabase } from "@/integrations/supabase/client";

import type { Json } from "@/integrations/supabase/types";

export type MediaType = "image" | "video" | "weather" | "market" | "news" | "movies";

export interface MediaRow {
  id: string;
  title: string;
  type: MediaType;
  storage_path: string;
  duration: number;
  active: boolean;
  audio_enabled?: boolean;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  content_config: NonNullable<Json>;
}

export function isDynamicMedia(media: Pick<MediaRow, "type">): boolean {
  return media.type === "weather" || media.type === "market" || media.type === "news" || media.type === "movies";
}

export interface PlaylistRow {
  id: string;
  name: string;
  loop: boolean;
  created_at: string;
}

export interface PlaylistItemRow {
  id: string;
  playlist_id: string;
  media_id: string;
  position: number;
}

export interface ScreenRow {
  radio_enabled?: boolean;
  radio_stream_url?: string | null;
  radio_volume?: number;
  audio_enabled?: boolean;
  business_hours?: Json | null;
  orientation?: string;
  rotation?: number | null;
  id: string;
  name: string;
  code: string;
  location: string | null;
  playlist_id: string | null;
  status: string;
  last_seen: string | null;
  created_at: string;
  cep?: string | null;
  street?: string | null;
  address_number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  show_on_map?: boolean;
}

export interface ScheduleRow {
  id: string;
  name: string | null;
  playlist_id: string | null;
  media_id: string | null;
  weekdays: number[];
  start_time: string;
  end_time: string;
  active: boolean;
}

export interface SettingsRow {
  id: number;
  company_name: string;
  logo_url: string | null;
  player_bg: string;
  transition: string;
  default_duration: number;
  idle_message: string;
  weather_city: string;
}

export { buildPlaylistQueue, scheduleMatches, toMinutes } from "./signage-playlist";
export type { PlayableItem } from "./signage-playlist";

export const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const MEDIA_BUCKET = "media";

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/** Links temporários para arquivos do armazenamento privado, com cache. */
const signedUrlInflight = new Map<string, Promise<string | null>>();

export async function getSignedUrl(path: string, ttlSeconds = 60 * 60 * 6): Promise<string | null> {
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url;

  const inflight = signedUrlInflight.get(path);
  if (inflight) return inflight;
  const task = (async () => {
    let signed: string | null = null;
    // TVs sem login vão direto ao servidor (evita ~5 s de recusa por arquivo)
    const { data: sess } = await supabase.auth.getSession();
    if (sess.session) {
      const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, ttlSeconds);
      if (!error && data?.signedUrl) signed = data.signedUrl;
    }
    if (!signed) {
      try {
        const res = await fetch(`/api/public/media-url?path=${encodeURIComponent(path)}`);
        if (res.ok) signed = ((await res.json()) as { url?: string }).url ?? null;
      } catch {
        signed = null;
      }
    }
    return signed;
  })();
  signedUrlInflight.set(path, task);
  let signed: string | null;
  try {
    signed = await task;
  } finally {
    signedUrlInflight.delete(path);
  }
  ttlSeconds = Math.min(ttlSeconds, 60 * 60 * 6);
  if (!signed) return null;

  signedUrlCache.set(path, {
    url: signed,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
  return signed;
}

export function randomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export function formatDateTime(value: string | null): string {
  if (!value) return "Nunca";
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 3 * 60 * 1000;
}
