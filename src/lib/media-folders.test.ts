import { test } from "node:test";
import assert from "node:assert/strict";
import { groupIntoFolders } from "./media-folders.ts";

test("joins horizontal, vertical and numbered versions of the same art", () => {
  const folders = groupIntoFolders(
    [
      { id: "1", title: "galo e grano 3" },
      { id: "2", title: "Galo e grano 1" },
      { id: "3", title: "Optica SJ" },
      { id: "4", title: "Optica SJ Vertical" },
      { id: "5", title: "Pet & Carol" },
    ],
    {},
  );
  assert.deepEqual(folders.map((f) => f.items.length), [2, 2, 1]);
});

test("groups Luarts variations by brand even with a person's contact name", () => {
  const folders = groupIntoFolders(
    [{ id: "1", title: "Luarts Pintura" }, { id: "2", title: "Luarts Desenhos" }],
    { "1": "Luan Lima", "2": "Luan Lima" },
  );
  assert.equal(folders.length, 1);
  assert.equal(folders[0]?.name, "Luarts");
});

test("groups city, orientation and version suffixes without manual edits", () => {
  const folders = groupIntoFolders([
    { id: "1", title: "Studio S&A Campo Limpo PTA." },
    { id: "2", title: "Studio S&A Jundiaí Vertical v2" },
    { id: "3", title: "TelaHUB Anuncie Aqui" },
    { id: "4", title: "Telahub video Vertical" },
  ], {});
  assert.deepEqual(folders.map((f) => f.items.map((i) => i.id)), [["1", "2"], ["3", "4"]]);
  assert.equal(folders[0]?.name, "Studio S&A");
});

test("does not merge unrelated businesses sharing a contact", () => {
  const folders = groupIntoFolders([
    { id: "1", title: "Belu Kids" }, { id: "2", title: "Felisberto Assesoria" },
    { id: "3", title: "Mescole Store" }, { id: "4", title: "Salus Design" },
  ], { "1": "Bruna Ramos", "2": "Bruna Ramos", "3": "Igor Mescole", "4": "Igor Mescole" });
  assert.equal(folders.length, 4);
  assert.deepEqual(folders.map((f) => f.name), ["Belu Kids", "Felisberto Assesoria", "Mescole Store", "Salus Design"]);
});

test("names folders after businesses rather than their responsible people", () => {
  const folders = groupIntoFolders([
    { id: "1", title: "WM Soluções" }, { id: "2", title: "WM Soluções Vertical" },
  ], { "1": "Pepe", "2": "Pepe" });
  assert.equal(folders.length, 1);
  assert.equal(folders[0]?.name, "WM Soluções");
});

test("recognizes existing Onix, Optica and VIBE FIT variations", () => {
  const folders = groupIntoFolders([
    { id: "1", title: "Onix Vertical" }, { id: "2", title: "OnixSaude" },
    { id: "3", title: "Optica SJ" }, { id: "4", title: "Optica da Fábrica Centro Vertical" },
    { id: "5", title: "VIBE FIT" }, { id: "6", title: "VIBE FIT INTERNO 6" },
  ], {});
  assert.deepEqual(folders.map((f) => f.items.length), [2, 2, 2]);
});

test("preserves unrelated singleton brands and meaningful numbers", () => {
  const folders = groupIntoFolders([
    { id: "1", title: "3Dêideias" }, { id: "2", title: "EC Pilates" },
    { id: "3", title: "Vida Pilates" },
  ], {});
  assert.deepEqual(folders.map((f) => f.name), ["3Dêideias", "EC Pilates", "Vida Pilates"]);
});

test("groups all four Startlava ads into one folder even without a space before the number", () => {
  const folders = groupIntoFolders(
    [
      { id: "1", title: "Startlava" },
      { id: "2", title: "Startlava2" },
      { id: "3", title: "Startlava3" },
      { id: "4", title: "Startlava4" },
    ],
    {},
  );
  assert.equal(folders.length, 1);
  assert.equal(folders[0]?.name, "Startlava");
  assert.deepEqual(folders[0]?.items.map((item) => item.id), ["1", "2", "3", "4"]);
});
