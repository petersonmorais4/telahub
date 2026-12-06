import { test } from "node:test";
import assert from "node:assert/strict";
import { consentRedirect } from "./oauth-consent";
import { oauthReturnPath } from "./oauth-return-path";

test("consentimento aceita os dois campos de retorno do provedor", () => {
  assert.equal(consentRedirect({ redirect_url: "https://client.example/callback" }), "https://client.example/callback");
  assert.equal(consentRedirect({ redirect_to: "https://client.example/denied" }), "https://client.example/denied");
  assert.equal(consentRedirect(null), null);
  assert.equal(consentRedirect({}), null);
});

test("login mantém o id de autorização e não permite retorno externo", () => {
  const path = "/.lovable/oauth/consent?authorization_id=example#consent";
  assert.equal(oauthReturnPath(path), path);
  for (const target of ["//outside.example", "/\\outside.example", "/\noutside.example", "https://outside.example"]) {
    assert.equal(oauthReturnPath(target), "/");
  }
});