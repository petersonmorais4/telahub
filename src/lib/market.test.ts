import { test } from "node:test";
import assert from "node:assert/strict";
import { loadLiveContent } from "./live-content-source";

test("Ibovespa requests one day and uses the official +1.005% daily variation", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get("range"), "1d");
    return Response.json({ chart: { result: [{ meta: {
      regularMarketPrice: 178348.23,
      chartPreviousClose: 176573.34,
      regularMarketChangePercent: 1.005,
    } }] } });
  });
  const result = await loadLiveContent({ type: "market" });
  assert.equal(result.type, "market");
  if (result.type !== "market") throw new Error("Expected market quote");
  assert.equal(result.changePercent, 1.005);
  assert.ok(Math.abs(result.change - 1774.89) < 0.001);
});

test("missing official percentage falls back to the previous session close, including losses", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ chart: { result: [{ meta: {
    regularMarketPrice: 99000,
    previousClose: 100000,
    chartPreviousClose: 90000,
  } }] } }));
  const result = await loadLiveContent({ type: "market" });
  if (result.type !== "market") throw new Error("Expected market quote");
  assert.equal(result.changePercent, -1);
  assert.equal(result.change, -1000);
});

test("invalid previous close is unavailable instead of displaying a fabricated variation", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ chart: { result: [{ meta: {
    regularMarketPrice: 178348.23,
    chartPreviousClose: 0,
  } }] } }));
  await assert.rejects(loadLiveContent({ type: "market" }), /temporariamente indisponível/);
});