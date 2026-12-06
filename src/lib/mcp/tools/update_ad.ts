import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond, defined } from "../access";

export default defineTool({
  name: "update_ad",
  title: "Atualizar veiculação do anúncio",
  description: "Altera ativação, título ou datas de veiculação de um anúncio existente após confirmação.",
  inputSchema: { media_id: uuid, active: z.boolean().optional(), title: z.string().trim().min(1).max(200).optional(), start_date: date.nullable().optional(), end_date: date.nullable().optional(), duration: z.number().int().min(1).max(3600).optional(), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "staff");
    requireConfirmation(args.confirmed);
    const { media_id, confirmed, ...changes } = args;
    if (!Object.keys(changes).length) throw new Error("Informe o que deve ser alterado.");
    const current = checkResult(await db.from("media").select("start_date,end_date").eq("id", media_id).single());
    const start = changes.start_date === undefined ? current.start_date : changes.start_date;
    const end = changes.end_date === undefined ? current.end_date : changes.end_date;
    if (start && end && start > end) throw new Error("O fim da veiculação não pode ser anterior ao início.");
    return respond(checkResult(await db.from("media").update(defined(changes)).eq("id", media_id).select("id,title,active,start_date,end_date,duration").single()));
  },
});
