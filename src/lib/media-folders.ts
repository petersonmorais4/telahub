function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9&]+/g, " ").trim();
}

/** Only trailing presentation labels are removed; meaningful brand words stay intact. */
function brandTitle(title: string): string {
  let name = title.trim();
  let previous: string;
  do {
    previous = name;
    name = name
      .replace(/\s*\b(vertical|horizontal|v[ií]deo|imagem|anuncie aqui)\s*$/i, "")
      .replace(/\s*v?\d+\s*$/i, "")
      .replace(/\s+(jundia[ií]|campo limpo(?: paulista| pta\.?)?|v[aá]rzea(?: paulista| pta\.?)?|centro)\s*$/i, "")
      .trim();
  } while (name !== previous);
  return name || title.trim();
}

// Explicit variants avoid guessing that unrelated businesses with the same contact are one brand.
const brandAliases: Record<string, string> = {
  "luarts pintura": "Luarts", "luarts pinturas": "Luarts", "luarts desenhos": "Luarts",
  "onix": "Onix Saúde", "onixsaude": "Onix Saúde", "onix saude": "Onix Saúde",
  "optica sj": "Óptica da Fábrica", "optica da fabrica": "Óptica da Fábrica",
  "salus": "Salus Design", "salus design": "Salus Design",
  "vibe fit interno": "VIBE FIT", "vibe fit": "VIBE FIT",
};

function folderName(title: string, clientName?: string | null): string {
  const brand = brandTitle(title);
  const key = normalize(brand);
  // A contact can supply the preferred spelling, but cannot merge different brands.
  return brandAliases[key] ?? (clientName?.trim() && normalize(brandTitle(clientName)) === key
    ? brandTitle(clientName) : brand);
}

export function folderKey(title: string, clientName?: string | null): string {
  return normalize(folderName(title, clientName));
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
      const name = folderName(item.title, client);
      folder = { key, name: name || item.title, items: [] };
      map.set(key, folder);
    }
    folder.items.push(item);
  }
  return [...map.values()];
}
