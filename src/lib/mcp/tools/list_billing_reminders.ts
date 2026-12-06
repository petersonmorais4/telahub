import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";
import { billingReminders } from "../../billing";
export default defineTool({
  name: "list_billing_reminders",
  title: "Consultar lembretes de cobrança",
  description: "Consulta os mesmos lembretes de cobrança do painel, respeitando pagamentos não recorrentes.",
  inputSchema: { today: date },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "finance_read");
    
    const rows = checkResult(await db.from("revenues").select("id,client_name,amount,payment_date,recurring,recurrence_days,media_id").order("payment_date", { ascending: false }).limit(2001));
    if (rows.length > 2000) throw new Error("Limite de histórico atingido; consulte os lembretes no painel.");
    return respond(billingReminders(rows, args.today));
  },
});
