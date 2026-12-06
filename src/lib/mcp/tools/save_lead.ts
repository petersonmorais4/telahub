import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond, defined } from "../access";

export default defineTool({
  name: "save_lead",
  title: "Criar ou editar lead",
  description: "Cria ou edita um lead após confirmação; passe o id existente para editar e um UUID novo para criar.",
  inputSchema: { id: uuid, business_name: z.string().trim().min(2).max(200), city: z.string().max(200).nullable().optional(), contact_name: z.string().max(200).nullable().optional(), phone: z.string().max(50).nullable().optional(), source: z.string().max(200).nullable().optional(), stage: stages, monthly_value: z.number().finite().min(0), next_action_date: date.nullable().optional(), notes: z.string().max(5000).nullable().optional(), lost_reason: z.string().trim().max(1000).nullable().optional(), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "sales");
    requireConfirmation(args.confirmed);
    if (args.stage === "perdido" && !args.lost_reason) throw new Error("Informe o motivo da perda.");
    const { confirmed, ...row } = args;
    return respond(checkResult(await db.from("sales_leads").upsert(defined({ ...row, lost_reason: args.stage === "perdido" ? args.lost_reason : null }), { onConflict: "id" }).select("id,business_name,stage").single()));
  },
});
