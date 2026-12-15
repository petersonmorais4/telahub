// Telas internas (site, teste, a definir, demonstração) não geram alertas de TV desligada.
const INTERNAL = [/teste?/i, /\bsite\b/i, /a\s+definir/i, /demo/i, /exemplo/i, /provis[oó]ri/i];
export const isInternalScreen = (name: string | null | undefined) =>
  INTERNAL.some((r) => r.test(name ?? ""));

// Stable identity keeps the sample excluded even after a rename.
export const isSampleScreen = (screen: { id?: string; code?: string; name?: string | null }) =>
  screen.id === "0dabf59c-e83a-43fa-a53b-c57aca56eb95" ||
  screen.code === "6EEAJK" ||
  /^tela de exibi[cç][aã]o site$/i.test(screen.name?.trim() ?? "");

export const isExhibitionScreen = (screen: { id?: string; code?: string; name?: string | null }) =>
  !isSampleScreen(screen) && !/teste/i.test(screen.name ?? "");

export const filterSampleScreens = <T extends { id?: string; code?: string; name?: string | null }>(screens: T[]): T[] =>
  screens.filter((screen) => !isSampleScreen(screen));
