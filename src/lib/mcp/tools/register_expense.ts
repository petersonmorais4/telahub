import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond, defined } from "../access";

export default defineTool({
  name: "register_expense",
  title: "Registrar despesa",
  description: "Registra uma despesa após confirmação; reutilize o mesmo id para evitar lançamentos duplicados.",
  inputSchema: { id: uuid, description: z.string().trim().min(1).max(1000), amount: z.number().finite().min(0), expense_date: date, category: z.enum(["suporte_tv","tv","tv_box","plaquinha","desenvolvimento","patrocinado","instalacao","outros"]), quantity: z.number().int().min(1), funding_source: z.enum(["caixa","peterson","jonathan"]), supplier: z.string().max(200).nullable().optional(), notes: z.string().max(5000).nullable().optional(), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "finance_write");
    requireConfirmation(args.confirmed);
    const { confirmed, ...row } = args;
    const previous = checkResult(await db.from("expenses").select("id").eq("id", args.id));
    if (previous.length) return respond({ id: args.id, alreadyRecorded: true });
    return respond(checkResult(await db.from("expenses").insert(defined(row)).select("id,description,amount").single()));
  },
});
