import { test } from "node:test";
import assert from "node:assert/strict";
import { isInternalScreen, isExhibitionScreen, isSampleScreen, filterSampleScreens } from "./internal-screens";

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

test("panel lists and dashboard counts exclude the sample but preserve other screens", () => {
  const screens = [
    { id: "real", name: "Evandro Barbearia", code: "MEJLNC", online: true },
    { id: "0dabf59c-e83a-43fa-a53b-c57aca56eb95", name: "Tela de exibição Site", code: "6EEAJK", online: true },
    { id: "test", name: "Tela Teste", code: "TEST", online: false },
  ];
  const visible = filterSampleScreens(screens);
  assert.deepEqual(visible.map((screen) => screen.id), ["real", "test"]);
  assert.equal(visible.length, 2);
  assert.equal(visible.filter((screen) => screen.online).length, 1);
  assert.equal(Math.round(visible.filter((screen) => screen.online).length / visible.length * 100), 50);
  assert.equal(screens.length, 3);
});
