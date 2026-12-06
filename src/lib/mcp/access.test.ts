import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmation, requireConfirmation, requireAccess, date, defined } from "./access";
import type { ToolContext } from "@lovable.dev/mcp-js";

test("alterações sem confirmação são recusadas", () => {
  assert.equal(confirmation.parse(undefined), false);
  assert.throws(() => requireConfirmation(false), /Nenhuma alteração/);
  assert.doesNotThrow(() => requireConfirmation(true));
});

test("chamadas sem login não podem consultar ou escrever dados", async () => {
  const ctx = { isAuthenticated: () => false, getUserId: () => null } as unknown as ToolContext;
  for (const access of ["member", "staff", "sales", "finance_read", "finance_write", "admin"] as const) {
    await assert.rejects(requireAccess(ctx, access), /Entre com sua conta/);
  }
});

test("datas inválidas não podem alterar pagamentos e veiculações", () => {
  assert.equal(date.parse("2026-12-06"), "2026-12-06");
  assert.equal(date.safeParse("2026-02-30").success, false);
});

test("omitir um campo não apaga dados; null explícito limpa o campo", () => {
  assert.deepEqual(defined({ name: "Cliente", phone: undefined, notes: null, active: false }), { name: "Cliente", notes: null, active: false });
});