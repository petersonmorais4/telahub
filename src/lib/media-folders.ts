/** Groups ads into folders by advertiser name, or by title without orientation/number suffixes. */
export function folderKey(title: string, clientName?: string | null): string {
  const base = (clientName?.trim() || title)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(vertical|horizontal|video|v[ií]deo)\b/g, " ")
    .replace(/[^a-z0-9&]+/g, " ")
    .replace(/(\s*\d+)+\s*$/, " ")
    .trim();
  return base || title.toLowerCase();
}

export type Folder<T> = { key: string; name: string; items: T[] };

export function groupIntoFolders<T extends { id: string; title: string }>(
  items: T[],
  clientNames: Record<string, string | null | undefined>,
): Folder<T>[] {
  const map = new Map<string, Folder<T>>();
  for (const item of items) {
    const client = clientNames[item.id];
    const key = folderKey(item.title, client);
    let folder = map.get(key);
    if (!folder) {
      const name = client?.trim() || item.title.replace(/\s+(vertical|horizontal)\s*$/i, "").replace(/\s*\d+\s*$/, "").trim();
      folder = { key, name: name || item.title, items: [] };
      map.set(key, folder);
    }
    folder.items.push(item);
  }
  return [...map.values()];
}
