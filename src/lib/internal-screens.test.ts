import { test } from "node:test";
import assert from "node:assert/strict";
import { isInternalScreen, isExhibitionScreen, isSampleScreen } from "./internal-screens";

test("internal screens are ignored in offline alerts", () => {
  for (const n of ["Tela de exibição Site", "Ponto a definir", "Tela Teste", "Test TV"]) assert.equal(isInternalScreen(n), true, n);
});
test("real points still trigger alerts", () => {
  for (const n of ["Fazendinha do Leo", "VIBE FIT", "Studio S&A Jundiaí", "Evandro Barbearia"]) assert.equal(isInternalScreen(n), false, n);
});

test("sample screen never counts as an exhibition, even after a rename", () => {
  for (const screen of [
    { name: "Tela de exibição Site" },
    { code: "6EEAJK", name: "Amostra" },
    { id: "0dabf59c-e83a-43fa-a53b-c57aca56eb95", name: "Renomeada" },
  ]) {
    assert.equal(isSampleScreen(screen), true);
    assert.equal(isExhibitionScreen(screen), false);
  }
  assert.equal(isExhibitionScreen({ name: "Evandro Barbearia" }), true);
  assert.equal(isSampleScreen({ name: "Evandro Barbearia" }), false);
});
