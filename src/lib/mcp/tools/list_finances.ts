import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "list_finances",
  title: "Consultar receitas e despesas",
  description: "Consulta receitas e despesas em um período de até 93 dias, com totais apenas do período solicitado.",
  inputSchema: { start: date, end: date },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "finance_read");
    
    const days = (Date.parse(args.end) - Date.parse(args.start)) / 86400000;
    if (days < 0 || days > 92) throw new Error("Informe um período de até 93 dias, com início anterior ao fim.");
    const [r, e] = await Promise.all([
      db.from("revenues").select("id,client_name,amount,payment_date,payment_method,recurring,media_id,description").gte("payment_date", args.start).lte("payment_date", args.end).order("payment_date").limit(1001),
      db.from("expenses").select("id,description,amount,expense_date,category,supplier").gte("expense_date", args.start).lte("expense_date", args.end).order("expense_date").limit(1001),
    ]);
    const revenues = checkResult(r), expenses = checkResult(e);
    if (revenues.length > 1000 || expenses.length > 1000) throw new Error("Muitos registros; consulte um período menor para obter totais completos.");
    const income = revenues.reduce((sum, x) => sum + x.amount, 0);
    const costs = expenses.reduce((sum, x) => sum + x.amount, 0);
    return respond({ revenues, expenses, income, costs, balance: income - costs });
  },
});
