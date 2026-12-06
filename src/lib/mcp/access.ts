import { ToolError, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "./supabase";

export const confirmation = z.boolean().default(false).describe("Use true somente após o usuário confirmar esta alteração explicitamente; false não modifica nada.");
export const uuid = z.string().uuid();
export const date = z.iso.date();
export const stages = z.enum(["prospeccao", "contato", "reuniao", "proposta", "negociacao", "ganho", "perdido"]);
type Defined<T> = {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K]
} & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>
};
/** Omitted fields must not overwrite existing values; explicit null still clears them. */
export function defined<T extends object>(value: T): Defined<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Defined<T>;
}
export type Access = "member" | "staff" | "sales" | "finance_read" | "finance_write" | "admin";

export function requireConfirmation(confirmed: boolean) {
  if (!confirmed) throw new ToolError("Aguardando confirmação explícita do usuário. Nenhuma alteração foi realizada.");
}

/** Check fresh database permissions for every call; never trust caller-supplied identity. */
export async function requireAccess(ctx: ToolContext, access: Access) {
  const userId = ctx.getUserId();
  if (!ctx.isAuthenticated() || !userId) throw new ToolError("Entre com sua conta TelaHub para continuar.");
  const db = supabaseForUser(ctx);
  const checks = {
    member: "is_member", staff: "is_staff", sales: "is_sales",
    finance_read: "can_finance_read", finance_write: "can_finance_write",
  } as const;
  const result = access === "admin"
    ? await db.rpc("has_role", { _user_id: userId, _role: "admin" })
    : await db.rpc(checks[access], { _user_id: userId });
  if (result.error || result.data !== true) throw new ToolError("Seu perfil não tem permissão para esta operação.");
  return db;
}

export function respond(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

export function checkResult<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new ToolError(error.message);
  if (data === null) throw new ToolError("Registro não encontrado ou não acessível.");
  return data;
}