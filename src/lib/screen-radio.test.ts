import { test } from "node:test";
import assert from "node:assert/strict";
import { radioPlayback, validRadioUrl } from "./screen-radio";

test("radio stays off until enabled with a valid direct HTTPS URL", () => {
  assert.equal(radioPlayback(null, false).url, "");
  assert.equal(radioPlayback({ radio_enabled: false, radio_stream_url: "https://radio.example/live" }, false).url, "");
  assert.equal(radioPlayback({ radio_enabled: true }, false).url, "");
  for (const url of ["http://radio.example/live", "javascript:alert(1)", "https://user:password@radio.example/live", "not a URL"]) {
    assert.equal(validRadioUrl(url), false);
  }
});

test("radio pauses during videos with sound and resumes for other content", () => {
  const settings = { radio_enabled: true, radio_stream_url: "https://radio.example/live", radio_volume: 60 };
  assert.equal(radioPlayback(settings, true).suspended, true);
  assert.deepEqual(radioPlayback(settings, false), { url: settings.radio_stream_url, suspended: false, volume: 0.6 });
});

test("radio volume is bounded and defaults to forty percent", () => {
  assert.equal(radioPlayback({}, false).volume, 0.4);
  assert.equal(radioPlayback({ radio_volume: -1 }, false).volume, 0);
  assert.equal(radioPlayback({ radio_volume: 150 }, false).volume, 1);
});