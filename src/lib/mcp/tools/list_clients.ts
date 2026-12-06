import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";
import { groupClients } from "../../clients";
export default defineTool({
  name: "list_clients",
  title: "Consultar clientes",
  description: "Consulta clientes agrupados como no painel, com contatos e ids das artes; não retorna valores financeiros.",
  inputSchema: { limit: z.number().int().min(1).max(200).default(100) },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "member");
    
    const media = checkResult(await db.from("media").select("id,title,type,active,start_date,end_date").order("id").limit(1000));
    const contacts = checkResult(await db.from("media_contacts").select("media_id,client_name,client_email,client_phone,client_notes,client_type,send_report").order("media_id").limit(1000));
    const byId = new Map(contacts.map(c => [c.media_id, c]));
    const clients = groupClients(media.map(m => {
      const c = byId.get(m.id);
      return { ...m, client_name: c?.client_name ?? null, client_email: c?.client_email ?? null, client_phone: c?.client_phone ?? null, client_notes: c?.client_notes ?? null, client_type: c?.client_type ?? null, send_report: c?.send_report ?? false };
    }), []);
    return respond({ clients: clients.slice(0, args.limit).map(c => ({ key: c.key, name: c.name, emails: c.emails, phones: c.phones, type: c.type, media: c.media.map(m => ({ id: m.id, title: m.title, active: m.active })) })), truncated: media.length === 1000 || contacts.length === 1000 || clients.length > args.limit });
  },
});
