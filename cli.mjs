#!/usr/bin/env node
// Solana Token Scout — headless agent CLI.
// Usage:
//   node cli.mjs memo <mint|symbol> [--json] [--out file.md]
//   node cli.mjs why <mint|symbol>
//   node cli.mjs brief [--pages 2]
//   node cli.mjs trending
//   node cli.mjs wallet <solana-address>
// Env: COINGECKO_API_KEY (optional), CG_PLAN=demo|pro, SOLANA_RPC_URL (optional)
// Data by CoinGecko API

import { createClient, resolveToken, gatherToken, buildMemo, explainMove, newPoolBrief, trendingMovers, walletLookup, fmtPct, fmtUsd } from "./src/scout-core.mjs";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));

// --- tiny .env loader (no dependency) ---
function loadEnv() {
  const p = join(ROOT, ".env");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv();

// --- file cache wrapper: wrap fetch with disk cache for GETs (TTL 10 min) ---
const CACHE_DIR = join(ROOT, ".cache");
const CACHE_TTL = 10 * 60 * 1000;
const noCache = process.argv.includes("--no-cache");
const origFetch = globalThis.fetch;
if (!noCache) {
  mkdirSync(CACHE_DIR, { recursive: true });
  globalThis.fetch = async (url, init) => {
    const method = (init && init.method) || "GET";
    if (method !== "GET") return origFetch(url, init);
    const key = createHash("sha256").update(String(url)).digest("hex").slice(0, 24);
    const file = join(CACHE_DIR, key + ".json");
    if (existsSync(file)) {
      try {
        const { at, body } = JSON.parse(readFileSync(file, "utf8"));
        if (Date.now() - at < CACHE_TTL) {
          return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
        }
      } catch { /* fall through */ }
    }
    const res = await origFetch(url, init);
    if (res.ok) {
      const clone = res.clone();
      clone.json().then((body) => { try { writeFileSync(file, JSON.stringify({ at: Date.now(), body })); } catch {} }).catch(() => {});
    }
    return res;
  };
}

const client = createClient({
  cgApiKey: process.env.COINGECKO_API_KEY || null,
  cgPlan: process.env.CG_PLAN || "demo",
  rpcUrl: process.env.SOLANA_RPC_URL || undefined,
  onEvent: (e) => {
    if (e.type === "rate-limited") console.error(`[scout] rate limited on ${e.label}; waiting ${Math.round(e.waitMs / 1000)}s…`);
    if (e.type === "fetch-error") console.error(`[scout] fetch error on ${e.label}: ${e.message}`);
  },
});

const args = process.argv.slice(2).filter((a) => a !== "--no-cache");
const cmd = args[0];
const asJson = args.includes("--json");
const outIdx = args.indexOf("--out");
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
const positional = args.slice(1).filter((a) => !a.startsWith("--") && a !== outFile);

function emit(markdown, data) {
  if (outFile) { writeFileSync(outFile, markdown + "\n"); console.error(`[scout] wrote ${outFile}`); }
  if (asJson) console.log(JSON.stringify(data, null, 2));
  else console.log(markdown);
}

async function resolveOrExit(input) {
  const r = await resolveToken(client, input);
  if (r.error) { console.error(`[scout] ${r.error}`); process.exit(1); }
  console.error(`[scout] resolved "${input}" → ${r.mint} (${r.via})`);
  return r;
}

async function main() {
  if (!cmd || cmd === "help" || cmd === "--help") {
    console.log(`Solana Token Scout — agent CLI (Data by CoinGecko API)

  node cli.mjs memo <mint|symbol>     due-diligence memo with risk verdict
  node cli.mjs why <mint|symbol>      explain a 24h move from data
  node cli.mjs brief [--pages 2]      screen newest Solana pools
  node cli.mjs trending               biggest 24h movers in trending pools
  node cli.mjs wallet <address>       read-only wallet valuation

Options: --json  --out <file.md>  --no-cache
Env: COINGECKO_API_KEY (optional), CG_PLAN=demo|pro, SOLANA_RPC_URL`);
    return;
  }

  if (cmd === "memo") {
    if (!positional[0]) { console.error("usage: node cli.mjs memo <mint|symbol>"); process.exit(1); }
    const r = await resolveOrExit(positional[0]);
    const data = await gatherToken(client, r.mint);
    const { markdown, risk } = buildMemo(data, client);
    emit(markdown, { resolved: r, risk, data });
  } else if (cmd === "why") {
    if (!positional[0]) { console.error("usage: node cli.mjs why <mint|symbol>"); process.exit(1); }
    const r = await resolveOrExit(positional[0]);
    const { markdown, points } = await explainMove(client, r.mint);
    emit(markdown, { resolved: r, points });
  } else if (cmd === "brief") {
    const pIdx = args.indexOf("--pages");
    const pages = pIdx >= 0 ? Math.max(1, Math.min(4, Number(args[pIdx + 1]) || 2)) : 2;
    const { markdown, rows } = await newPoolBrief(client, { pages });
    emit(markdown, { rows });
  } else if (cmd === "trending") {
    const { rows, error } = await trendingMovers(client);
    if (error) { console.error(`[scout] trending failed: ${error}`); process.exit(1); }
    const md = ["# Solana trending movers (24h, by absolute move)", "", "Data by CoinGecko API", "",
      "| Pool | 24h | 1h | Reserve | 24h volume | Mint |", "|---|---|---|---|---|---|",
      ...rows.slice(0, 15).map((r) => `| ${r.name} | ${fmtPct(r.h24Pct, 1)} | ${fmtPct(r.h1Pct, 1)} | ${fmtUsd(r.reserveUsd)} | ${fmtUsd(r.vol24hUsd)} | \`${r.mint}\` |`)].join("\n");
    emit(md, { rows });
  } else if (cmd === "wallet") {
    if (!positional[0]) { console.error("usage: node cli.mjs wallet <solana-address>"); process.exit(1); }
    const res = await walletLookup(client, positional[0]);
    if (res.error) { console.error(`[scout] ${res.error}`); process.exit(1); }
    emit(res.markdown, res);
  } else {
    console.error(`unknown command: ${cmd} (try: node cli.mjs help)`);
    process.exit(1);
  }
}

main().catch((e) => { console.error("[scout] fatal:", e); process.exit(1); });
