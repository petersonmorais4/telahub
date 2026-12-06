import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond, defined } from "../access";

export default defineTool({
  name: "save_client_contact",
  title: "Atualizar contato do cliente",
  description: "Cadastra ou altera o contato de uma arte após confirmação; para clientes com várias artes atualize cada id indicado.",
  inputSchema: { media_id: uuid, client_name: z.string().trim().min(1).max(200), client_email: z.email().nullable().optional(), client_phone: z.string().max(50).nullable().optional(), client_notes: z.string().max(5000).nullable().optional(), client_type: z.enum(["pagante","parceiro"]).nullable().optional(), send_report: z.boolean().optional(), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "staff");
    requireConfirmation(args.confirmed);
    checkResult(await db.from("media").select("id").eq("id", args.media_id).single());
    const { confirmed, ...row } = args;
    return respond(checkResult(await db.from("media_contacts").upsert(defined(row), { onConflict: "media_id" }).select("media_id,client_name").single()));
  },
});
