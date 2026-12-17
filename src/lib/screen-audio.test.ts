import { test } from "node:test";
import assert from "node:assert/strict";
import { screenHasAudio } from "./screen-audio";

test("screens stay silent unless sound was turned on for them", () => {
  for (const screen of [null, undefined, {}, { audio_enabled: null }, { audio_enabled: false }]) {
    assert.equal(screenHasAudio(screen), false);
  }
});

test("a screen with sound turned on plays video audio", () => {
  assert.equal(screenHasAudio({ audio_enabled: true }), true);
});
