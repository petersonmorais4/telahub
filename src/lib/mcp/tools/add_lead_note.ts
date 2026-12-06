import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "add_lead_note",
  title: "Registrar atividade no lead",
  description: "Registra uma anotação ou contato no histórico após confirmação; reutilize o mesmo id em uma tentativa repetida.",
  inputSchema: { id: uuid, lead_id: uuid, kind: z.enum(["nota","ligacao","visita","mensagem","reuniao"]), body: z.string().trim().min(1).max(5000), event_date: z.iso.datetime({ offset: true }), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "sales");
    requireConfirmation(args.confirmed);
    checkResult(await db.from("sales_leads").select("id").eq("id", args.lead_id).single());
    const { confirmed, ...row } = args;
    return respond(checkResult(await db.from("sales_lead_events").upsert(row, { onConflict: "id", ignoreDuplicates: true }).select("id")));
  },
});
