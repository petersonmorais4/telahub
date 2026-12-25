import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineQueue, type OfflineSnapshot } from "./offline-gallery";

const now = new Date("2026-12-25T17:00:00Z");
const media = (id: string, type: "image" | "video" | "news" = "image") => ({
  id, type, title: id, storage_path: id, duration: 1, active: true, audio_enabled: false,
  start_date: null, end_date: null, created_at: "", content_config: {},
});
const snapshot: OfflineSnapshot = {
  screen: null, settings: null, schedules: [],
  items: ["missing", "photo", "video", "news"].map((id, position) => ({ id, position, playlist_id: "p", media_id: id })),
  media: [media("missing"), media("photo"), media("video", "video"), media("news", "news")],
};
test("partial cache skips missing photos and live content, preserving saved photo/video order", () => {
  assert.deepEqual(offlineQueue(snapshot, new Set(["photo", "video", "news"]), now).map(i => i.media.id), ["photo", "video"]);
});
test("one saved photo remains playable when every other file is missing", () => {
  assert.deepEqual(offlineQueue(snapshot, new Set(["photo"]), now).map(i => i.media.id), ["photo"]);
});
test("empty cache cannot invent playable photos", () => {
  assert.equal(offlineQueue(snapshot, new Set(), now).length, 0);
});
test("cached ads still respect inactive status, campaign dates and schedules", () => {
  const changed = { ...snapshot, media: snapshot.media.map(m => ({ ...m, end_date: "2026-12-24" })) };
  assert.equal(offlineQueue(changed, new Set(["photo", "video"]), now).length, 0);
  assert.equal(offlineQueue({ ...snapshot, media: snapshot.media.map(m => ({ ...m, active: false })) }, new Set(["photo"]), now).length, 0);
  assert.equal(offlineQueue({ ...snapshot, schedules: [{ id: "s", name: null, playlist_id: null, media_id: "photo", weekdays: [], active: true, start_time: "00:00", end_time: "23:59" }] }, new Set(["photo"]), now).length, 0);
});