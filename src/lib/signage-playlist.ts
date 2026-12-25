import type { MediaRow, PlaylistItemRow, ScheduleRow } from "./signage";

export function toMinutes(time: string): number {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m ?? 0);
}

function withinDateRange(media: MediaRow, now: Date): boolean {
  const today = now.toISOString().slice(0, 10);
  if (media.start_date && today < media.start_date) return false;
  if (media.end_date && today > media.end_date) return false;
  return true;
}

export function scheduleMatches(schedule: ScheduleRow, now: Date): boolean {
  if (!schedule.active) return false;
  if (!schedule.weekdays?.includes(now.getDay())) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(schedule.start_time);
  const end = toMinutes(schedule.end_time);
  if (start <= end) return minutes >= start && minutes <= end;
  // janela que cruza a meia-noite
  return minutes >= start || minutes <= end;
}

export interface PlayableItem {
  itemId: string;
  media: MediaRow;
}

/** Aplica ativação, período de veiculação e agendamentos. */
export function buildPlaylistQueue(
  items: PlaylistItemRow[],
  mediaById: Map<string, MediaRow>,
  schedules: ScheduleRow[],
  playlistId: string | null,
  now: Date = new Date(),
): PlayableItem[] {
  const playlistSchedules = schedules.filter((s) => s.playlist_id && s.playlist_id === playlistId);
  if (playlistSchedules.length > 0 && !playlistSchedules.some((s) => scheduleMatches(s, now))) {
    return [];
  }

  return [...items]
    .sort((a, b) => a.position - b.position)
    .flatMap<PlayableItem>((item) => {
      const media = mediaById.get(item.media_id);
      // Clima e mercado ficam no rodapé; notícias entram como slide de tela cheia.
      if (!media || (media.type === "weather" || media.type === "market") || !media.active || !withinDateRange(media, now)) return [];
      const mediaSchedules = schedules.filter((s) => s.media_id === media.id);
      if (mediaSchedules.length > 0 && !mediaSchedules.some((s) => scheduleMatches(s, now))) return [];
      return [{ itemId: item.id, media }];
    });
}

