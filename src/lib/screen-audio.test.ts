import { test } from "node:test";
import assert from "node:assert/strict";
import { screenHasAudio, videoHasAudio } from "./screen-audio";

test("screens stay silent unless sound was turned on for them", () => {
  for (const screen of [null, undefined, {}, { audio_enabled: null }, { audio_enabled: false }]) {
    assert.equal(screenHasAudio(screen), false);
  }
});

test("a screen with sound turned on plays video audio", () => {
  assert.equal(screenHasAudio({ audio_enabled: true }), true);
});

test("an individually silenced video stays silent on a screen with audio", () => {
  assert.equal(videoHasAudio({ audio_enabled: true }, { type: "video", audio_enabled: false }), false);
});

test("enabled and legacy videos preserve sound on a screen with audio", () => {
  for (const media of [{ type: "video", audio_enabled: true }, { type: "video" }]) {
    assert.equal(videoHasAudio({ audio_enabled: true }, media), true);
  }
});

test("an enabled video never overrides a silent screen", () => {
  assert.equal(videoHasAudio({ audio_enabled: false }, { type: "video", audio_enabled: true }), false);
});

test("images and missing media do not interrupt background radio", () => {
  assert.equal(videoHasAudio({ audio_enabled: true }, { type: "image" }), false);
  assert.equal(videoHasAudio({ audio_enabled: true }, null), false);
});
