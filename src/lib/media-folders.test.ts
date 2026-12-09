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

test("uses the advertiser name when set", () => {
  const folders = groupIntoFolders(
    [{ id: "1", title: "Luarts Pintura" }, { id: "2", title: "Luarts Desenhos" }],
    { "1": "Luan Lima", "2": "Luan Lima" },
  );
  assert.equal(folders.length, 1);
  assert.equal(folders[0]?.name, "Luan Lima");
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
