/** Som dos vídeos: desligado em todas as telas, exceto nas que o ligam explicitamente. */
export function screenHasAudio(screen: { audio_enabled?: boolean | null } | null | undefined): boolean {
  return screen?.audio_enabled === true;
}
