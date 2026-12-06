import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "list_lead_events",
  title: "Consultar histórico do lead",
  description: "Consulta as atividades recentes de um lead do funil.",
  inputSchema: { lead_id: uuid, limit: z.number().int().min(1).max(100).default(30) },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "sales");
    
    return respond(checkResult(await db.from("sales_lead_events").select("id,kind,body,event_date,from_stage,to_stage").eq("lead_id", args.lead_id).order("event_date", { ascending: false }).limit(args.limit)));
  },
});
