import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const LIVE_REQUEST_HEADERS = {
  "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
  "cache-control": "no-cache",
  "user-agent": "Mozilla/5.0 (compatible; agentid-services-link-check/1.0; +https://gptmarketplus.com/)",
};

export async function checkLiveUrl(value, {
  fetchImpl = globalThis.fetch,
  retries = 2,
  timeoutMs = 15_000,
  delayMs = 500,
} = {}) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetchImpl(value, {
        headers: LIVE_REQUEST_HEADERS,
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status < 400) return null;

      const transient = response.status === 408
        || response.status === 429
        || response.status === 403
        || response.status >= 500;
      if (!transient || attempt === retries) {
        return `returned HTTP ${response.status}`;
      }
      lastError = `returned HTTP ${response.status}`;
    } catch (error) {
      lastError = `failed: ${error.message}`;
      if (attempt === retries) break;
    }

    await new Promise((resolveDelay) => setTimeout(resolveDelay, delayMs));
  }

  return lastError;
}

export function validatePublicLinks({ live = false, fetchImpl = globalThis.fetch } = {}) {
  const registry = JSON.parse(
    readFileSync(new URL("../deployment/public-links.json", import.meta.url), "utf8"),
  );
  const entries = Object.entries(registry.links || {});
  const failures = [];
  const seen = new Set();

  if (registry.repository !== "https://github.com/nrk8286/agentid-services") {
    failures.push("repository must point to the canonical GitHub repository");
  }
  if (registry.site !== "https://gptmarketplus.com") {
    failures.push("site must point to the canonical production origin");
  }
  if (entries.length < 10) failures.push("public-link registry is unexpectedly small");

  for (const [name, value] of entries) {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      failures.push(`${name} is not a valid URL`);
      continue;
    }
    if (parsed.protocol !== "https:") failures.push(`${name} must use HTTPS`);
    if (parsed.hostname !== "gptmarketplus.com") {
      failures.push(`${name} must use the canonical gptmarketplus.com hostname`);
    }
    if (seen.has(value)) failures.push(`${name} duplicates another public URL`);
    seen.add(value);
  }

  return (async () => {
    if (live) {
      for (const [name, value] of entries) {
        const liveError = await checkLiveUrl(value, { fetchImpl });
        if (liveError) failures.push(`${name} ${liveError}`);
      }
    }
    return { entries, failures };
  })();
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] || "")).href) {
  const live = process.argv.includes("--live");
  const { entries, failures } = await validatePublicLinks({ live });
  if (failures.length) {
    for (const failure of failures) console.error(`link validation: ${failure}`);
    process.exit(1);
  }
  console.log(`Validated ${entries.length} canonical public links${live ? " live" : ""}.`);
}
