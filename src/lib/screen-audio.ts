/** Som dos vídeos: desligado em todas as telas, exceto nas que o ligam explicitamente. */
export function screenHasAudio(screen: { audio_enabled?: boolean | null } | null | undefined): boolean {
  return screen?.audio_enabled === true;
}

/** O anúncio pode silenciar o vídeo, mas nunca liberar som em uma TV silenciosa. */
export function videoHasAudio(
  screen: { audio_enabled?: boolean | null } | null | undefined,
  media: { type: string; audio_enabled?: boolean | null } | null | undefined,
): boolean {
  return screenHasAudio(screen) && media?.type === "video" && media.audio_enabled !== false;
}
