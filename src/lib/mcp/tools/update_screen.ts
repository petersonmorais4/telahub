import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond, defined } from "../access";

export default defineTool({
  name: "update_screen",
  title: "Atualizar tela",
  description: "Altera nome, local ou playlist de uma tela existente após confirmação, sem mexer no sinal de conectividade.",
  inputSchema: { screen_id: uuid, name: z.string().trim().min(1).max(200).optional(), location: z.string().max(500).nullable().optional(), playlist_id: uuid.nullable().optional(), confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "staff");
    requireConfirmation(args.confirmed);
    const { screen_id, confirmed, ...changes } = args;
    if (!Object.keys(changes).length) throw new Error("Informe o que deve ser alterado.");
    if (changes.playlist_id) checkResult(await db.from("playlists").select("id").eq("id", changes.playlist_id).single());
    return respond(checkResult(await db.from("screens").update(defined(changes)).eq("id", screen_id).select("id,name,location,playlist_id").single()));
  },
});
