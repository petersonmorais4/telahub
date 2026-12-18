export interface RadioSettings {
  radio_enabled?: boolean;
  radio_stream_url?: string | null;
  radio_volume?: number;
}

export function validRadioUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function radioPlayback(settings: RadioSettings | null | undefined, videoWithSound: boolean) {
  const url = settings?.radio_stream_url?.trim() ?? "";
  const enabled = settings?.radio_enabled === true && validRadioUrl(url);
  return {
    url: enabled ? url : "",
    suspended: videoWithSound,
    volume: Math.max(0, Math.min(100, settings?.radio_volume ?? 40)) / 100,
  };
}