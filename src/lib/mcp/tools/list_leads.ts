import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "list_leads",
  title: "Consultar funil de vendas",
  description: "Consulta leads por etapa, incluindo identificadores para atualizar ou registrar atividades.",
  inputSchema: { stage: stages.optional(), limit: z.number().int().min(1).max(200).default(50) },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "sales");
    
    let query = db.from("sales_leads").select("id,business_name,city,contact_name,phone,source,stage,monthly_value,next_action_date,notes,lost_reason,owner_id").order("updated_at", { ascending: false }).limit(args.limit);
    if (args.stage) query = query.eq("stage", args.stage);
    return respond(checkResult(await query));
  },
});
