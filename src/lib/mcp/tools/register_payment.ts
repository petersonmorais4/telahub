import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond, defined } from "../access";

export default defineTool({
  name: "register_payment",
  title: "Registrar pagamento recebido",
  description: "Registra um pagamento já recebido, não cobra nem transfere dinheiro; reutilize o mesmo id para evitar duplicação.",
  inputSchema: { id: uuid, client_name: z.string().trim().min(1).max(200), amount: z.number().finite().positive(), payment_date: date, payment_method: z.enum(["pix","dinheiro","cartao","transferencia","boleto"]), recurring: z.boolean(), media_id: uuid.nullable().optional(), description: z.string().max(1000).nullable().optional(), notes: z.string().max(5000).nullable().optional(), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "finance_write");
    requireConfirmation(args.confirmed);
    const { confirmed, ...row } = args;
    const previous = checkResult(await db.from("revenues").select("id").eq("id", args.id));
    if (previous.length) return respond({ id: args.id, alreadyRecorded: true });
    return respond(checkResult(await db.from("revenues").insert(defined({ ...row, recurrence_days: 30 })).select("id,client_name,amount").single()));
  },
});
