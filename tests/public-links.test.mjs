import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLiveUrl, LIVE_REQUEST_HEADERS } from "../scripts/validate-public-links.mjs";

test("live link checks retry 403 responses and use browser-compatible headers", async () => {
  let attempts = 0;
  const fetchImpl = async (_value, options) => {
    attempts += 1;
    assert.equal(options.headers["user-agent"], LIVE_REQUEST_HEADERS["user-agent"]);
    assert.equal(options.headers["accept"], LIVE_REQUEST_HEADERS["accept"]);
    return attempts === 1
      ? new Response("Forbidden", { status: 403 })
      : new Response("<html>ok</html>", { status: 200 });
  };

  const error = await checkLiveUrl("https://gptmarketplus.com/", {
    fetchImpl,
    retries: 1,
    delayMs: 0,
  });

  assert.equal(error, null);
  assert.equal(attempts, 2);
});

test("live link checks do not retry permanent 404 responses", async () => {
  let attempts = 0;
  const fetchImpl = async () => {
    attempts += 1;
    return new Response("Not found", { status: 404 });
  };

  const error = await checkLiveUrl("https://gptmarketplus.com/missing", {
    fetchImpl,
    retries: 2,
    delayMs: 0,
  });

  assert.equal(error, "returned HTTP 404");
  assert.equal(attempts, 1);
});
