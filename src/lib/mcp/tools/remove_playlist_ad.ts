import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "remove_playlist_ad",
  title: "Remover anúncio da playlist",
  description: "Retira somente o item indicado da playlist após confirmação, sem excluir a mídia ou afetar outras grades.",
  inputSchema: { item_id: uuid, confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "staff");
    requireConfirmation(args.confirmed);
    return respond(checkResult(await db.from("playlist_items").delete().eq("id", args.item_id).select("id,playlist_id,media_id").single()));
  },
});
