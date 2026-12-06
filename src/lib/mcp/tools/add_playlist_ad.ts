import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAccess, requireConfirmation, confirmation, uuid, date, stages, checkResult, respond } from "../access";

export default defineTool({
  name: "add_playlist_ad",
  title: "Adicionar anúncio à playlist",
  description: "Adiciona um anúncio ao final da grade após confirmação; não altera a ordem existente nem duplica a arte.",
  inputSchema: { playlist_id: uuid, media_id: uuid, confirmed: confirmation },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async (args, ctx) => {
    const db = await requireAccess(ctx, "staff");
    requireConfirmation(args.confirmed);
    checkResult(await db.from("playlists").select("id").eq("id", args.playlist_id).single());
    checkResult(await db.from("media").select("id").eq("id", args.media_id).single());
    const items = checkResult(await db.from("playlist_items").select("id,media_id,position").eq("playlist_id", args.playlist_id).order("position", { ascending: false }).limit(1001));
    if (items.length > 1000) throw new Error("Grade muito grande; faça esta alteração no painel.");
    const existing = items.find(x => x.media_id === args.media_id);
    if (existing) return respond({ id: existing.id, alreadyAdded: true });
    return respond(checkResult(await db.from("playlist_items").insert({ playlist_id: args.playlist_id, media_id: args.media_id, position: (items[0]?.position ?? 0) + 1 }).select("id,playlist_id,media_id,position").single()));
  },
});
