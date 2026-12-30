// Groups advertiser data (ad contacts + revenues) into one client folder.
// Union order: shared e-mail, contact name, revenue media_id, then ad title without orientation suffix.
import { billingReminders } from "./billing";
export interface ClientMedia { id: string; title: string; type: string; active: boolean; start_date: string | null; end_date: string | null; client_name: string | null; client_email: string | null; client_phone?: string | null; client_notes?: string | null; client_type?: string | null; send_report: boolean }
export interface ClientRevenue { id: string; client_name: string; amount: number; payment_date: string; payment_method: string; recurring: boolean; recurrence_days: number; media_id: string | null; description: string | null }
export type ClientType = "pagante" | "parceiro";
export interface ClientArt { key: string; title: string; versions: ClientMedia[] }
export interface ClientGroup { key: string; name: string; emails: string[]; phones: string[]; notes: string | null; type: ClientType | null; explicitType: boolean; media: ClientMedia[]; arts: ClientArt[]; revenues: ClientRevenue[]; total: number; lastPayment: string | null; nextDue: string | null; hasContact: boolean }

export const clientKey = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

export const artKey = (title: string) =>
  clientKey(title.replace(/\.(png|jpe?g|webp|mp4|mov)$/i, "")).replace(/\b(vertical|horizontal)\b/g, "").replace(/\d+\s*$/, "").replace(/\s+/g, " ").trim();

const INTERNAL = [/^noticias\b/, /^tempo\b/, /^ibovespa\b/, /^telahub\b/, /^cinema em cartaz\b/];
export const isInternalMedia = (title: string, type?: string) => type === "movies" || INTERNAL.some((r) => r.test(artKey(title)));

export const clientToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const isClientMediaLive = (m: ClientMedia, date: string) => m.active && (!m.start_date || m.start_date <= date) && (!m.end_date || m.end_date >= date);
export interface ClientActivity { inactive: boolean; reasons: string[]; overdueDate: string | null }
export function clientActivity(client: ClientGroup, date: string, finance: boolean): ClientActivity {
  const reasons: string[] = [];
  const overdueDate = finance && client.type === "pagante"
    ? billingReminders(client.revenues, date, 0).find((r) => r.daysLeft < 0)?.dueDate ?? null
    : null;
  if (overdueDate) reasons.push("Sem renovação registrada");
  if (!client.media.some((m) => isClientMediaLive(m, date))) reasons.push("Sem arte no ar");
  return { inactive: reasons.length > 0, reasons, overdueDate };
}

export function groupClients(media: ClientMedia[], revenues: ClientRevenue[]): ClientGroup[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => { const p = parent.get(x) ?? x; if (p === x) { parent.set(x, x); return x; } const r = find(p); parent.set(x, r); return r; };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(rb, ra); };

  const ads = media.filter((m) => !isInternalMedia(m.title, m.type));
  for (const m of ads) {
    const node = `m:${m.id}`; find(node);
    if (m.client_email?.trim()) union(node, `e:${m.client_email.trim().toLowerCase()}`);
    if (m.client_name?.trim()) union(node, `n:${clientKey(m.client_name)}`);
    else if (!m.client_email?.trim()) union(node, `t:${artKey(m.title)}`);
  }
  const adIds = new Set(ads.map((m) => m.id));
  const internalIds = new Set(media.filter((m) => !adIds.has(m.id)).map((m) => m.id));
  const revs = revenues.filter((r) => !(r.media_id && internalIds.has(r.media_id)));
  for (const r of revs) {
    const node = `r:${r.id}`; find(node);
    if (r.media_id && adIds.has(r.media_id)) union(node, `m:${r.media_id}`);
    else if (r.client_name?.trim()) {
      const k = clientKey(r.client_name);
      union(node, parent.has(`n:${k}`) ? `n:${k}` : `t:${artKey(r.client_name)}`);
    }
  }

  const groups = new Map<string, ClientGroup>();
  const get = (root: string) => {
    let g = groups.get(root);
    if (!g) { g = { key: root, name: "", emails: [], phones: [], notes: null, type: null, explicitType: false, media: [], arts: [], revenues: [], total: 0, lastPayment: null, nextDue: null, hasContact: false }; groups.set(root, g); }
    return g;
  };
  for (const m of ads) {
    const g = get(find(`m:${m.id}`));
    g.media.push(m);
    if (m.client_name?.trim() || m.client_email?.trim()) g.hasContact = true;
    if (m.client_name?.trim() && !g.name) g.name = m.client_name.trim();
    const e = m.client_email?.trim(); if (e && !g.emails.some((x) => x.toLowerCase() === e.toLowerCase())) g.emails.push(e);
    if (!g.explicitType && (m.client_type === "pagante" || m.client_type === "parceiro")) { g.type = m.client_type; g.explicitType = true; }
    if (!g.notes && m.client_notes?.trim()) g.notes = m.client_notes.trim();
    const p = m.client_phone?.trim(); if (p && !g.phones.includes(p)) g.phones.push(p);
  }
  for (const r of revs) {
    const g = get(find(`r:${r.id}`));
    g.revenues.push(r);
    g.total += Number(r.amount) || 0;
    if (!g.lastPayment || r.payment_date > g.lastPayment) g.lastPayment = r.payment_date;
  }
  for (const g of groups.values()) {
    const arts = new Map<string, ClientArt>();
    for (const m of g.media) {
      const k = artKey(m.title);
      const a = arts.get(k) ?? { key: k, title: m.title.replace(/\.(png|jpe?g|webp|mp4|mov)$/i, "").replace(/\s*\b(vertical|horizontal)\b\s*/gi, " ").replace(/\s*\d+\s*$/, "").trim(), versions: [] };
      a.versions.push(m); arts.set(k, a);
    }
    g.arts = [...arts.values()].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    if (!g.name) g.name = g.arts[0]?.title ?? g.revenues[0]?.client_name?.trim() ?? "Sem nome";
    if (!g.explicitType) g.type = g.revenues.length ? "pagante" : null;
    // The earliest outstanding per-ad obligation must not be hidden by another ad's payment.
    g.nextDue = billingReminders(g.revenues, "2000-01-01", Infinity)[0]?.dueDate ?? null;
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
