import { test } from "node:test";
import assert from "node:assert/strict";
import { allowPlayerWorker, playerNavigationPattern, hashedAssetPattern } from "./player-offline-policy";

test("offline shell is allowed on published domains, never in dev, previews or iframes", () => {
  for (const host of ["telahub.app", "www.telahub.app", "telahub.lovable.app"]) assert.equal(allowPlayerWorker(true, host, false, ""), true);
  for (const host of ["id-preview--abc.lovable.app", "preview-v2--abc.gpt-eng.com", "project--abc-dev.lovable.app", "beta.lovable.dev", "a.lovableproject.com", "lovableproject-dev.com"]) assert.equal(allowPlayerWorker(true, host, false, ""), false);
  assert.equal(allowPlayerWorker(false, "localhost", false, ""), false);
  assert.equal(allowPlayerWorker(true, "telahub.app", true, ""), false);
  assert.equal(allowPlayerWorker(true, "telahub.app", false, "?sw=off"), false);
});
test("only public player navigations and hashed assets are cached", () => {
  for (const path of ["/app", "/app/", "/player/UMNXPQ"]) assert.equal(playerNavigationPattern.test(path), true);
  for (const path of ["/painel", "/acessar", "/~oauth", "/api/public/media-url", "/"]) assert.equal(playerNavigationPattern.test(path), false);
  assert.equal(hashedAssetPattern.test("/assets/player-D8w0xyz1.js"), true);
  assert.equal(hashedAssetPattern.test("/api/private.js"), false);
});