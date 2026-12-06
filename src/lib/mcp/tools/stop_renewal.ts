import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "stop_renewal",
  title: "Cancelar lembrete de renovação",
  description: "Marca o pagamento indicado como não recorrente após confirmação, preservando o histórico; use o id do último pagamento no lembrete.",
  inputSchema: { revenue_id: uuid, confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "finance_write");
    requireConfirmation(args.confirmed);
    return respond(checkResult(await db.from("revenues").update({ recurring: false }).eq("id", args.revenue_id).select("id,client_name,recurring").single()));
  },
});
