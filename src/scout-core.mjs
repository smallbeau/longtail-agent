// Solana Token Scout — shared core (browser + Node).
// Every figure produced here is copied from a live API response and carries
// its source endpoint. Missing data is reported as missing, never invented.
//
// Data sources:
//  - CoinGecko Onchain / GeckoTerminal public API (no key): pools, tokens, OHLCV, trending, new pools
//  - CoinGecko REST v3 (optional key via env/config): coin metadata, categories, markets, search
//  - Solana JSON-RPC (read-only): mint authorities, largest holders, wallet token accounts
//
// Data by CoinGecko API

export const ATTRIBUTION = "Data by CoinGecko API";
export const GT_BASE = "https://api.geckoterminal.com/api/v2";
export const CG_PUBLIC_BASE = "https://api.coingecko.com/api/v3";
export const CG_PRO_BASE = "https://pro-api.coingecko.com/api/v3";
export const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
// Public read-only fallbacks (no keys). getTokenLargestAccounts is heavily
// rate-limited on the canonical endpoint, so the client fails over + retries.
export const RPC_FALLBACKS = ["https://solana-rpc.publicnode.com"];
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function isMintLike(s) {
  return typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
}

export function fmtUsd(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "n/a";
  const n = Number(v);
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(2)}K`;
  if (Math.abs(n) >= 1) return `$${n.toFixed(digits)}`;
  if (n === 0) return "$0";
  return `$${n.toPrecision(3)}`;
}

export function fmtPct(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "n/a";
  const n = Number(v);
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

export function fmtNum(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "n/a";
  return Number(v).toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function shortAddr(a) {
  if (!a || a.length < 12) return a || "";
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Client with caching + 429-aware retries
// ---------------------------------------------------------------------------

export function createClient(opts = {}) {
  const cgApiKey = opts.cgApiKey || null;
  const cgPlan = (opts.cgPlan || "demo").toLowerCase(); // "demo" | "pro"
  const rpcUrl = opts.rpcUrl || DEFAULT_RPC;
  const cacheTtlMs = opts.cacheTtlMs ?? 90_000;
  const onEvent = opts.onEvent || (() => {});
  const cache = new Map(); // key -> {at, value}
  const sources = []; // {label, url, at, status}

  function recordSource(label, url, status) {
    sources.push({ label, url, at: new Date().toISOString(), status });
  }

  async function fetchJson(url, { headers = {}, method = "GET", body = null, label = url, cacheable = true } = {}) {
    const key = `${method} ${url} ${body || ""}`;
    if (cacheable && method === "GET") {
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < cacheTtlMs) {
        onEvent({ type: "cache-hit", label });
        return hit.value;
      }
    }
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetch(url, {
          method,
          headers: { Accept: "application/json", ...headers },
          body: body || undefined,
        });
        if (res.status === 429) {
          const wait = [2500, 6000, 12000][attempt] || 15000;
          onEvent({ type: "rate-limited", label, waitMs: wait, attempt });
          recordSource(label, url, "429 (retrying)");
          if (attempt < 3) { await sleep(wait); continue; }
          recordSource(label, url, "429 (gave up)");
          return { __error: "rate_limited", status: 429 };
        }
        if (!res.ok) {
          recordSource(label, url, `HTTP ${res.status}`);
          return { __error: `http_${res.status}`, status: res.status };
        }
        const json = await res.json();
        recordSource(label, url, "ok");
        if (cacheable && method === "GET") cache.set(key, { at: Date.now(), value: json });
        return json;
      } catch (e) {
        lastErr = e;
        onEvent({ type: "fetch-error", label, message: String(e && e.message || e) });
        if (attempt < 3) await sleep(1500 * (attempt + 1));
      }
    }
    recordSource(label, url, `network error: ${lastErr ? lastErr.message : "unknown"}`);
    return { __error: "network", message: lastErr ? String(lastErr.message) : "unknown" };
  }

  const gt = (path, label) => fetchJson(`${GT_BASE}${path}`, { label: label || `GT ${path}` });

  function cg(path, label) {
    const base = cgApiKey && cgPlan === "pro" ? CG_PRO_BASE : CG_PUBLIC_BASE;
    const headers = {};
    if (cgApiKey) headers[cgPlan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = cgApiKey;
    return fetchJson(`${base}${path}`, { headers, label: label || `CG ${path}` });
  }

  const rpcEndpoints = [rpcUrl, ...(opts.rpcFallbacks ?? RPC_FALLBACKS)].filter((v, i, a) => a.indexOf(v) === i);

  // Bounded RPC: one attempt per endpoint per round, short backoffs, ~15s ceiling.
  // (fetchJson's own 429 loop is bypassed here to avoid retry multiplication.)
  async function rpc(method, params, label) {
    const lbl = label || `RPC ${method}`;
    let last = { __error: "rpc_unavailable" };
    const backoffs = [1500, 3500, 7000];
    for (let round = 0; round <= backoffs.length; round++) {
      for (const endpoint of rpcEndpoints) {
        const host = (() => { try { return new URL(endpoint).host; } catch { return endpoint; } })();
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          });
          if (res.status === 429) { last = { __error: "rate_limited", status: 429 }; recordSource(lbl, `${endpoint} (${host})`, "HTTP 429"); continue; }
          if (!res.ok) { last = { __error: `http_${res.status}` }; recordSource(lbl, endpoint, `HTTP ${res.status}`); continue; }
          const json = await res.json();
          if (json.error) {
            last = { __error: "rpc_error", message: json.error.message || JSON.stringify(json.error), code: json.error.code };
            recordSource(lbl, endpoint, `RPC error ${json.error.code}: ${last.message}`);
            continue;
          }
          recordSource(lbl, endpoint, "ok");
          return json.result;
        } catch (e) {
          last = { __error: "network", message: String(e && e.message || e) };
          recordSource(lbl, endpoint, `network error: ${last.message}`);
        }
      }
      if (round < backoffs.length) {
        onEvent({ type: "rate-limited", label: lbl, waitMs: backoffs[round], attempt: round });
        await sleep(backoffs[round]);
      }
    }
    return last;
  }

  return { gt, cg, rpc, sources, hasCgKey: !!cgApiKey, cgPlan, rpcUrl };
}

const ok = (r) => r && !r.__error;
const num = (v) => (v === null || v === undefined ? null : Number(v));

// ---------------------------------------------------------------------------
// Token resolution (mint address or symbol/name)
// ---------------------------------------------------------------------------

export async function resolveToken(client, input) {
  const q = String(input || "").trim();
  if (!q) return { error: "empty input" };
  if (isMintLike(q)) return { mint: q, via: "mint address (as given)" };

  // 1) CoinGecko search → coin with a Solana contract
  const search = await client.cg(`/search?query=${encodeURIComponent(q)}`, `CG /search?query=${q}`);
  if (ok(search) && Array.isArray(search.coins)) {
    for (const coin of search.coins.slice(0, 6)) {
      const detail = await client.cg(
        `/coins/${coin.id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`,
        `CG /coins/${coin.id} (platforms)`
      );
      const mint = ok(detail) && detail.platforms ? detail.platforms.solana : null;
      if (mint) {
        return { mint, cgId: coin.id, symbol: coin.symbol, name: coin.name, via: `CoinGecko search "${q}" → ${coin.id}` };
      }
    }
  }

  // 2) GeckoTerminal pool search → base token on Solana
  const pools = await client.gt(`/search/pools?query=${encodeURIComponent(q)}&network=solana&page=1`, `GT /search/pools?query=${q}`);
  if (ok(pools) && Array.isArray(pools.data) && pools.data.length) {
    const p = pools.data[0];
    const baseId = p.relationships?.base_token?.data?.id || "";
    const mint = baseId.replace(/^solana_/, "");
    if (isMintLike(mint)) {
      return { mint, via: `GeckoTerminal pool search "${q}" → pool ${p.attributes?.name || ""}` };
    }
  }
  return { error: `could not resolve "${q}" to a Solana mint via CoinGecko search or GeckoTerminal pool search` };
}

// ---------------------------------------------------------------------------
// Gather: token snapshot from GT + CG + Solana RPC
// ---------------------------------------------------------------------------

export async function gatherToken(client, mint) {
  const missing = [];
  const out = { mint, fetchedAt: new Date().toISOString(), missing };

  const gtToken = await client.gt(`/networks/solana/tokens/${mint}`, `GT /networks/solana/tokens/${mint}`);
  if (ok(gtToken) && gtToken.data) {
    const a = gtToken.data.attributes || {};
    out.gt = {
      name: a.name, symbol: a.symbol, decimals: a.decimals,
      imageUrl: a.image_url, cgCoinId: a.coingecko_coin_id || null,
      priceUsd: num(a.price_usd), fdvUsd: num(a.fdv_usd),
      marketCapUsd: num(a.market_cap_usd),
      totalReserveUsd: num(a.total_reserve_in_usd),
      volume24hUsd: num(a.volume_usd?.h24),
      normalizedSupply: num(a.normalized_total_supply),
    };
  } else missing.push("GeckoTerminal token record (token may be unindexed)");

  const gtPools = await client.gt(`/networks/solana/tokens/${mint}/pools?page=1`, `GT /networks/solana/tokens/${mint}/pools`);
  if (ok(gtPools) && Array.isArray(gtPools.data)) {
    out.pools = gtPools.data.map((p) => {
      const a = p.attributes || {};
      const baseMint = (p.relationships?.base_token?.data?.id || "").replace(/^solana_/, "");
      const quoteMint = (p.relationships?.quote_token?.data?.id || "").replace(/^solana_/, "");
      return {
        address: a.address, name: a.name,
        dex: p.relationships?.dex?.data?.id || null,
        baseMint, quoteMint,
        side: baseMint === mint ? "base" : quoteMint === mint ? "quote" : "unknown",
        createdAt: a.pool_created_at || null,
        reserveUsd: num(a.reserve_in_usd),
        fdvUsd: num(a.fdv_usd), marketCapUsd: num(a.market_cap_usd),
        priceUsd: num(a.base_token_price_usd),
        priceChange: {
          m5: num(a.price_change_percentage?.m5), h1: num(a.price_change_percentage?.h1),
          h6: num(a.price_change_percentage?.h6), h24: num(a.price_change_percentage?.h24),
        },
        volume24hUsd: num(a.volume_usd?.h24),
        txns24h: a.transactions?.h24 || null,
        txns1h: a.transactions?.h1 || null,
      };
    }).sort((x, y) => (y.reserveUsd || 0) - (x.reserveUsd || 0));
  } else { out.pools = []; missing.push("GeckoTerminal pool list"); }

  // CoinGecko coin detail (categories, market data) — by contract, falls back to GT's cg id
  let cgCoin = await client.cg(`/coins/solana/contract/${mint}`, `CG /coins/solana/contract/${mint}`);
  if (!ok(cgCoin) && out.gt?.cgCoinId) {
    cgCoin = await client.cg(`/coins/${out.gt.cgCoinId}?localization=false&tickers=false&community_data=false&developer_data=false`, `CG /coins/${out.gt.cgCoinId}`);
  }
  if (ok(cgCoin) && cgCoin.id) {
    const md = cgCoin.market_data || {};
    out.cg = {
      id: cgCoin.id, name: cgCoin.name, symbol: (cgCoin.symbol || "").toUpperCase(),
      categories: cgCoin.categories || [],
      marketCapRank: cgCoin.market_cap_rank ?? null,
      priceUsd: num(md.current_price?.usd),
      marketCapUsd: num(md.market_cap?.usd),
      fdvUsd: num(md.fully_diluted_valuation?.usd),
      totalVolumeUsd: num(md.total_volume?.usd),
      change24hPct: num(md.price_change_percentage_24h),
      change7dPct: num(md.price_change_percentage_7d),
      change30dPct: num(md.price_change_percentage_30d),
      athUsd: num(md.ath?.usd), athChangePct: num(md.ath_change_percentage?.usd),
      circulatingSupply: num(md.circulating_supply),
      totalSupply: num(md.total_supply),
      description: (cgCoin.description?.en || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 600),
      homepage: (cgCoin.links?.homepage || []).filter(Boolean)[0] || null,
      twitter: cgCoin.links?.twitter_screen_name || null,
    };
  } else missing.push("CoinGecko coin listing (token not listed on CoinGecko, or rate-limited)");

  // Solana RPC: mint account (authorities, supply) — handles SPL + Token-2022 jsonParsed shapes
  const mintInfo = await client.rpc("getAccountInfo", [mint, { encoding: "jsonParsed" }], `RPC getAccountInfo (mint ${shortAddr(mint)})`);
  if (ok(mintInfo) && mintInfo.value) {
    const parsed = mintInfo.value.data?.parsed?.info || {};
    out.chain = {
      program: mintInfo.value.owner,
      isToken2022: mintInfo.value.owner === TOKEN_2022_PROGRAM,
      decimals: parsed.decimals ?? out.gt?.decimals ?? null,
      supplyRaw: parsed.supply ?? null,
      mintAuthority: parsed.mintAuthority ?? null,
      freezeAuthority: parsed.freezeAuthority ?? null,
    };
    if (parsed.supply != null && out.chain.decimals != null) {
      out.chain.supplyUi = Number(parsed.supply) / 10 ** out.chain.decimals;
    }
  } else missing.push("Solana RPC mint account (RPC error or account not found)");

  // Holder concentration via largest token accounts (note: includes pool vaults / CEX wallets).
  // Wrapped SOL's mint supply field is 0 onchain (native SOL sits as lamports in token
  // accounts), so fall back to GeckoTerminal's normalized supply for the denominator.
  const largest = await client.rpc("getTokenLargestAccounts", [mint], `RPC getTokenLargestAccounts (${shortAddr(mint)})`);
  if (ok(largest) && Array.isArray(largest.value) && largest.value.length) {
    const supplyUi = (out.chain?.supplyUi > 0 ? out.chain.supplyUi : null) || out.gt?.normalizedSupply || null;
    const supplySrc = out.chain?.supplyUi > 0 ? "RPC mint supply" : "GT normalized supply (mint supply field is 0 — wrapped-SOL case)";
    const rows = largest.value.map((r) => ({ address: r.address, uiAmount: num(r.uiAmount) }));
    const pct = (n) => (supplyUi ? (rows.slice(0, n).reduce((s, r) => s + (r.uiAmount || 0), 0) / supplyUi) * 100 : null);
    out.holders = {
      supplyUi, supplySrc,
      top: rows.slice(0, 10).map((r) => ({ ...r, pctOfSupply: supplyUi ? (r.uiAmount / supplyUi) * 100 : null })),
      top1Pct: pct(1), top5Pct: pct(5), top10Pct: pct(10),
      accountsReturned: rows.length,
      caveat: "Largest token accounts include DEX pool vaults and exchange wallets; concentration is an upper bound on insider control, not proof of it.",
    };
  } else missing.push("Solana RPC largest-holder accounts");

  // Price history: daily OHLCV from GeckoTerminal. Walk pools by depth until one
  // yields >=7 candles; pass token=quote when our mint is the pool's quote side
  // (otherwise candles describe the other token). Fall back to CoinGecko
  // market_chart when the coin is listed and onchain history is too short.
  out.history = null;
  for (const pool of (out.pools || []).slice(0, 4)) {
    const side = pool.side === "quote" ? "&token=quote" : "";
    const ohlcv = await client.gt(
      `/networks/solana/pools/${pool.address}/ohlcv/day?limit=30${side}`,
      `GT /networks/solana/pools/${shortAddr(pool.address)}/ohlcv/day${side ? "?token=quote" : ""}`
    );
    if (ok(ohlcv) && Array.isArray(ohlcv.data?.attributes?.ohlcv_list) && ohlcv.data.attributes.ohlcv_list.length) {
      const list = ohlcv.data.attributes.ohlcv_list
        .map(([ts, o, h, l, c, v]) => ({ ts, open: o, high: h, low: l, close: c, volumeUsd: v }))
        .sort((a, b) => a.ts - b.ts);
      const closes = list.map((c) => c.close);
      const chg = (days) => {
        if (closes.length < 2) return null;
        const from = closes[Math.max(0, closes.length - 1 - days)];
        const to = closes[closes.length - 1];
        return from ? ((to - from) / from) * 100 : null;
      };
      const hist = {
        source: "GT ohlcv/day", pool: pool.address, poolName: pool.name, side: pool.side,
        candles: list, change7dPct: chg(7), change30dPct: chg(30),
        high30d: Math.max(...list.map((c) => c.high)), low30d: Math.min(...list.map((c) => c.low)),
      };
      if (!out.history || list.length > out.history.candles.length) out.history = hist;
      if (list.length >= 7) break;
    }
  }
  if ((!out.history || out.history.candles.length < 7) && out.cg?.id) {
    const mc = await client.cg(`/coins/${out.cg.id}/market_chart?vs_currency=usd&days=30`, `CG /coins/${out.cg.id}/market_chart?days=30`);
    if (ok(mc) && Array.isArray(mc.prices) && mc.prices.length > 7) {
      const pts = mc.prices.map(([ms, price]) => ({ ts: Math.floor(ms / 1000), close: price }));
      const closes = pts.map((p) => p.close);
      const chgDays = (days) => {
        const target = pts[pts.length - 1].ts - days * 86400;
        let from = closes[0];
        for (const p of pts) { if (p.ts <= target) from = p.close; else break; }
        const to = closes[closes.length - 1];
        return from ? ((to - from) / from) * 100 : null;
      };
      const cgHist = {
        source: "CG market_chart", pool: null, poolName: null,
        candles: pts.map((p) => ({ ...p, open: p.close, high: p.close, low: p.close, volumeUsd: null })),
        change7dPct: chgDays(7), change30dPct: chgDays(30),
        high30d: Math.max(...closes), low30d: Math.min(...closes),
      };
      if (!out.history || cgHist.candles.length > out.history.candles.length) out.history = cgHist;
    }
  }
  if (!out.history) missing.push("price history (no GT OHLCV candles and no CG market_chart)");

  // Category comparables via CoinGecko markets
  if (out.cg?.categories?.length) {
    const catList = await client.cg(`/coins/categories/list`, "CG /coins/categories/list");
    if (ok(catList) && Array.isArray(catList)) {
      const byName = new Map(catList.map((c) => [c.name.toLowerCase(), c.category_id]));
      const generic = new Set(["solana ecosystem", "bnb chain ecosystem", "ethereum ecosystem", "polygon ecosystem", "arbitrum ecosystem", "aptos ecosystem", "base ecosystem"]);
      const preferred = out.cg.categories.find((c) => !generic.has(c.toLowerCase())) || out.cg.categories[0];
      const catId = byName.get(preferred.toLowerCase());
      if (catId) {
        const markets = await client.cg(
          `/coins/markets?vs_currency=usd&category=${encodeURIComponent(catId)}&order=market_cap_desc&per_page=15&page=1&price_change_percentage=24h,7d`,
          `CG /coins/markets?category=${catId}`
        );
        if (ok(markets) && Array.isArray(markets) && markets.length) {
          const changes = markets.map((m) => num(m.price_change_percentage_24h)).filter((v) => v !== null).sort((a, b) => a - b);
          const median = changes.length ? changes[Math.floor(changes.length / 2)] : null;
          out.comparables = {
            category: preferred, categoryId: catId, median24hPct: median,
            rows: markets.slice(0, 8).map((m) => ({
              id: m.id, symbol: (m.symbol || "").toUpperCase(), name: m.name,
              priceUsd: num(m.current_price), marketCapUsd: num(m.market_cap),
              change24hPct: num(m.price_change_percentage_24h),
              change7dPct: num(m.price_change_percentage_7d_in_currency),
            })),
          };
        } else missing.push(`CoinGecko category markets (${preferred})`);
      }
    }
  }

  out.symbol = out.cg?.symbol || out.gt?.symbol || "?";
  out.name = out.cg?.name || out.gt?.name || "Unknown token";
  return out;
}

// ---------------------------------------------------------------------------
// Risk scoring — transparent rules, each flag cites its evidence
// ---------------------------------------------------------------------------

export function scoreRisk(d) {
  const flags = [];
  let score = 0;
  const add = (points, label, evidence) => { score += points; flags.push({ points, label, evidence }); };

  if (d.chain) {
    if (d.chain.mintAuthority) add(30, "Mint authority is live — supply can be inflated", `mintAuthority = ${d.chain.mintAuthority} [RPC getAccountInfo]`);
    else flags.push({ points: 0, label: "Mint authority revoked — supply cannot be inflated via mint", evidence: "mintAuthority = null [RPC getAccountInfo]" });
    if (d.chain.freezeAuthority) add(20, "Freeze authority is live — holder accounts can be frozen", `freezeAuthority = ${d.chain.freezeAuthority} [RPC getAccountInfo]`);
    else flags.push({ points: 0, label: "Freeze authority revoked", evidence: "freezeAuthority = null [RPC getAccountInfo]" });
  } else flags.push({ points: 0, label: "Mint/freeze authority unknown (RPC data missing) — treat as unverified", evidence: "no RPC mint record" });

  const topReserve = d.pools?.[0]?.reserveUsd ?? null;
  const totalReserve = d.gt?.totalReserveUsd ?? null;
  const reserveForScore = totalReserve ?? topReserve;
  if (reserveForScore !== null) {
    if (reserveForScore < 10_000) add(25, "Very thin liquidity — small sells can move price sharply", `total reserve ${fmtUsd(reserveForScore)} [GT token]`);
    else if (reserveForScore < 50_000) add(15, "Thin liquidity", `total reserve ${fmtUsd(reserveForScore)} [GT token]`);
    else if (reserveForScore < 250_000) add(8, "Modest liquidity depth", `total reserve ${fmtUsd(reserveForScore)} [GT token]`);
    else flags.push({ points: 0, label: "Liquidity depth is substantial", evidence: `total reserve ${fmtUsd(reserveForScore)} [GT token]` });
  } else flags.push({ points: 0, label: "Liquidity depth unknown (no reserve data)", evidence: "GT reserve fields empty" });

  if (d.holders?.top10Pct != null) {
    if (d.holders.top10Pct > 50) add(20, "Top-10 accounts hold over half the supply", `top10 = ${fmtPct(d.holders.top10Pct, 1)} of supply [RPC getTokenLargestAccounts; includes pool vaults]`);
    else if (d.holders.top10Pct > 30) add(10, "Holder concentration is elevated", `top10 = ${fmtPct(d.holders.top10Pct, 1)} of supply [RPC getTokenLargestAccounts; includes pool vaults]`);
    else flags.push({ points: 0, label: "Holder concentration looks diffuse", evidence: `top10 = ${fmtPct(d.holders.top10Pct, 1)} of supply [RPC getTokenLargestAccounts]` });
  } else {
    add(5, "Holder concentration unverified — public RPC rate-limited the largest-accounts call; score treats unknown as mild risk", "RPC getTokenLargestAccounts unavailable (see Sources); re-run or set SOLANA_RPC_URL to verify");
  }

  const oldestPool = (d.pools || []).map((p) => p.createdAt).filter(Boolean).sort()[0];
  if (oldestPool) {
    const ageDays = (Date.now() - new Date(oldestPool).getTime()) / 86_400_000;
    if (ageDays < 7) add(15, "Token pools are under a week old — little track record", `oldest pool created ${oldestPool} [GT pools]`);
    else if (ageDays < 30) add(8, "Token pools are under a month old", `oldest pool created ${oldestPool} [GT pools]`);
    else flags.push({ points: 0, label: "Pools have a multi-month track record", evidence: `oldest pool created ${oldestPool} [GT pools]` });
  }

  const vol = d.gt?.volume24hUsd ?? d.pools?.[0]?.volume24hUsd ?? null;
  if (vol !== null && reserveForScore) {
    const ratio = vol / reserveForScore;
    if (ratio > 3) add(10, "24h volume is >3× liquidity — churn/wash-trading pattern possible", `volume24h ${fmtUsd(vol)} vs reserve ${fmtUsd(reserveForScore)} [GT token]`);
  }

  if (!d.cg) add(10, "No CoinGecko listing — less vetted metadata and no category context", "CG /coins/solana/contract returned no coin");
  if (d.cg && d.cg.marketCapUsd && d.cg.fdvUsd && d.cg.fdvUsd > d.cg.marketCapUsd * 3) {
    add(8, "FDV is >3× market cap — large locked/unreleased supply overhang", `FDV ${fmtUsd(d.cg.fdvUsd)} vs mcap ${fmtUsd(d.cg.marketCapUsd)} [CG coin]`);
  }

  score = Math.min(100, score);
  const verdict = score >= 70 ? "HIGH RISK" : score >= 45 ? "ELEVATED RISK" : score >= 20 ? "MODERATE RISK" : "LOWER RISK (relative)";
  return { score, verdict, flags };
}

// ---------------------------------------------------------------------------
// Memo rendering (markdown) — every figure carries a source tag
// ---------------------------------------------------------------------------

export function buildMemo(d, client) {
  const risk = scoreRisk(d);
  const L = [];
  const price = d.cg?.priceUsd ?? d.gt?.priceUsd ?? null;
  const priceSrc = d.cg?.priceUsd != null ? "CG coin" : "GT token";

  L.push(`# Due-diligence memo: ${d.name} (${d.symbol})`);
  L.push("");
  L.push(`- Mint: \`${d.mint}\``);
  L.push(`- Generated: ${d.fetchedAt}`);
  L.push(`- ${ATTRIBUTION} · Solana RPC (read-only)`);
  L.push(`- Risk verdict: **${risk.verdict}** (score ${risk.score}/100 — rule-based, see flags; not financial advice)`);
  L.push("");
  L.push("## Snapshot");
  L.push(`- Price: ${fmtUsd(price)} [${priceSrc}]`);
  if (d.cg) {
    L.push(`- Market cap: ${fmtUsd(d.cg.marketCapUsd)} · rank ${d.cg.marketCapRank ?? "n/a"} [CG coin]`);
    L.push(`- FDV: ${fmtUsd(d.cg.fdvUsd)} [CG coin]`);
    L.push(`- 24h change: ${fmtPct(d.cg.change24hPct)} · 7d: ${fmtPct(d.cg.change7dPct)} · 30d: ${fmtPct(d.cg.change30dPct)} [CG coin]`);
    L.push(`- 24h volume: ${fmtUsd(d.cg.totalVolumeUsd)} [CG coin]`);
    L.push(`- Categories: ${d.cg.categories.join(", ") || "none"} [CG coin]`);
    if (d.cg.description) L.push(`- About (CoinGecko): ${d.cg.description.slice(0, 280)}${d.cg.description.length > 280 ? "…" : ""}`);
  } else if (d.gt) {
    L.push(`- FDV: ${fmtUsd(d.gt.fdvUsd)} · Market cap: ${fmtUsd(d.gt.marketCapUsd)} [GT token]`);
    L.push(`- 24h volume: ${fmtUsd(d.gt.volume24hUsd)} [GT token]`);
    L.push(`- CoinGecko listing: none found [CG /coins/solana/contract]`);
  }
  L.push("");
  L.push("## Liquidity & pools");
  if (d.gt?.totalReserveUsd != null) L.push(`- Total reserve across pools: ${fmtUsd(d.gt.totalReserveUsd)} [GT token]`);
  if (d.pools?.length) {
    for (const p of d.pools.slice(0, 5)) {
      L.push(`- ${p.name} (${p.dex || "dex n/a"}) · reserve ${fmtUsd(p.reserveUsd)} · 24h vol ${fmtUsd(p.volume24hUsd)} · 24h ${fmtPct(p.priceChange.h24)} · created ${p.createdAt || "n/a"} · pool \`${shortAddr(p.address)}\` [GT pools]`);
    }
    const t = d.pools[0].txns24h;
    if (t) L.push(`- Top-pool 24h trades: ${t.buys} buys / ${t.sells} sells · ${t.unique_traders} unique traders [GT pools]`);
  } else L.push("- No pools returned by GeckoTerminal.");
  L.push("");
  L.push("## Price history (30d)");
  if (d.history) {
    if (d.history.source === "GT ohlcv/day") L.push(`- Source pool: ${d.history.poolName} \`${shortAddr(d.history.pool)}\` (token is ${d.history.side} side) [GT ohlcv/day]`);
    else L.push(`- Source: CoinGecko market_chart (onchain candles too short) [CG market_chart]`);
    L.push(`- 7d change (computed from closes): ${fmtPct(d.history.change7dPct)} · 30d: ${fmtPct(d.history.change30dPct)}`);
    L.push(`- 30d range: ${fmtUsd(d.history.low30d)} – ${fmtUsd(d.history.high30d)}`);
    L.push(`- Data points returned: ${d.history.candles.length}`);
  } else L.push("- No price history available.");
  L.push("");
  L.push("## Holders");
  if (d.holders) {
    L.push(`- Top-1 account: ${fmtPct(d.holders.top1Pct, 1)} of supply · Top-5: ${fmtPct(d.holders.top5Pct, 1)} · Top-10: ${fmtPct(d.holders.top10Pct, 1)} [RPC getTokenLargestAccounts; denominator: ${d.holders.supplySrc}]`);
    L.push(`- Note: ${d.holders.caveat}`);
  } else L.push("- Holder data unavailable (RPC rate-limited or returned nothing — see Sources).");
  L.push("");
  L.push("## Security flags (onchain)");
  if (d.chain) {
    L.push(`- Mint authority: ${d.chain.mintAuthority ? `\`${d.chain.mintAuthority}\` (LIVE)` : "revoked (null)"} [RPC getAccountInfo]`);
    L.push(`- Freeze authority: ${d.chain.freezeAuthority ? `\`${d.chain.freezeAuthority}\` (LIVE)` : "revoked (null)"} [RPC getAccountInfo]`);
    L.push(`- Supply: ${d.chain.supplyUi > 0 ? fmtNum(d.chain.supplyUi, 0) : "0 in mint account (wrapped-SOL style: native SOL held as lamports in token accounts; GT normalized supply used for holder math)"} (decimals ${d.chain.decimals}) · Program: ${d.chain.isToken2022 ? "Token-2022" : "SPL Token"} [RPC getAccountInfo]`);
  } else L.push("- Mint account data unavailable — authorities unverified.");
  L.push("");
  L.push("## Category context");
  if (d.comparables) {
    L.push(`- Category: ${d.comparables.category} · median 24h move of top ${d.comparables.rows.length}: ${fmtPct(d.comparables.median24hPct)} [CG /coins/markets?category=${d.comparables.categoryId}]`);
    for (const r of d.comparables.rows.slice(0, 5)) {
      L.push(`- ${r.symbol} (${r.name}): ${fmtUsd(r.priceUsd)} · mcap ${fmtUsd(r.marketCapUsd)} · 24h ${fmtPct(r.change24hPct)} [CG markets]`);
    }
  } else L.push("- No category comparables (no CoinGecko listing or category data missing).");
  L.push("");
  L.push("## Risk flags (rule-based)");
  for (const f of risk.flags) L.push(`- [${f.points > 0 ? `+${f.points}` : "ok"}] ${f.label} — ${f.evidence}`);
  L.push("");
  if (d.missing.length) {
    L.push("## Missing data (not invented)");
    for (const m of d.missing) L.push(`- ${m}`);
    L.push("");
  }
  L.push("## Sources");
  for (const s of client.sources) L.push(`- ${s.label} — ${s.status} — ${s.at}`);
  L.push("");
  L.push(`${ATTRIBUTION}. Solana data via public JSON-RPC (read-only). This memo is an automated summary of public data, not financial advice.`);
  return { markdown: L.join("\n"), risk };
}

// ---------------------------------------------------------------------------
// "Why did it move?" explainer
// ---------------------------------------------------------------------------

export async function explainMove(client, mint) {
  const d = await gatherToken(client, mint);
  const L = [];
  const top = d.pools?.[0];
  const h24 = top?.priceChange.h24 ?? d.cg?.change24hPct ?? null;
  const h24Src = top?.priceChange.h24 != null ? "GT pools (top pool)" : "CG coin";

  L.push(`# Why did ${d.symbol} move? (${d.name})`);
  L.push("");
  L.push(`- Mint: \`${mint}\` · Generated: ${d.fetchedAt} · ${ATTRIBUTION}`);
  L.push(`- 24h move: **${fmtPct(h24)}** [${h24Src}] · 1h: ${fmtPct(top?.priceChange.h1)} · 6h: ${fmtPct(top?.priceChange.h6)} [GT pools]`);
  L.push("");

  const points = [];
  if (d.comparables?.median24hPct != null && h24 != null) {
    const gap = h24 - d.comparables.median24hPct;
    if (Math.abs(gap) <= 5) points.push(`Broad move: ${d.symbol} (${fmtPct(h24)}) tracked its ${d.comparables.category} peers (median ${fmtPct(d.comparables.median24hPct)}) — category beta, not token-specific news [CG markets vs ${h24Src}].`);
    else if (gap > 5) points.push(`Token-specific strength: ${d.symbol} (${fmtPct(h24)}) beat its ${d.comparables.category} peers (median ${fmtPct(d.comparables.median24hPct)}) by ${fmtPct(gap, 1)} [CG markets vs ${h24Src}].`);
    else points.push(`Token-specific weakness: ${d.symbol} (${fmtPct(h24)}) lagged its ${d.comparables.category} peers (median ${fmtPct(d.comparables.median24hPct)}) by ${fmtPct(gap, 1)} [CG markets vs ${h24Src}].`);
  } else points.push("Category comparison unavailable (no CoinGecko category data) — cannot separate broad vs token-specific move.");

  const t = top?.txns24h;
  if (t && (t.buys + t.sells) > 0) {
    const buyShare = (t.buys / (t.buys + t.sells)) * 100;
    points.push(`Order flow (top pool, 24h): ${t.buys} buys vs ${t.sells} sells (${buyShare.toFixed(0)}% buy-side) across ${t.unique_traders} unique traders [GT pools] — ${buyShare > 55 ? "net buying pressure" : buyShare < 45 ? "net selling pressure" : "roughly balanced flow"}.`);
  }
  const t1 = top?.txns1h;
  if (t1 && (t1.buys + t1.sells) > 0) {
    points.push(`Last hour: ${t1.buys} buys vs ${t1.sells} sells, ${t1.unique_traders} unique traders [GT pools] — ${top.priceChange.h1 > 0 ? "momentum still positive" : top.priceChange.h1 < 0 ? "momentum fading/reversing" : "flat"}.`);
  }
  if (d.history?.candles?.length >= 8) {
    const vols = d.history.candles.map((c) => c.volumeUsd || 0);
    const last = vols[vols.length - 1];
    const prior = vols.slice(-8, -1).reduce((s, v) => s + v, 0) / 7;
    if (prior > 0) points.push(`Volume: latest day ${fmtUsd(last)} vs prior-7-day average ${fmtUsd(prior)} (${(last / prior).toFixed(1)}×) [${d.history.source}, computed] — ${last > prior * 1.5 ? "unusually heavy trading confirms the move" : last < prior * 0.6 ? "light volume — move may be thin-book noise" : "volume in line with recent days"}.`);
  }
  if (top?.reserveUsd != null) {
    points.push(`Liquidity context: top-pool reserve ${fmtUsd(top.reserveUsd)} [GT pools] — ${top.reserveUsd < 50_000 ? "thin book: modest orders can swing price, treat the % move with caution" : "depth is meaningful relative to typical retail size"}.`);
  }
  const recentPools = (d.pools || []).filter((p) => p.createdAt && Date.now() - new Date(p.createdAt).getTime() < 7 * 86_400_000);
  if (recentPools.length) points.push(`New pools in last 7 days: ${recentPools.length} (e.g. ${recentPools[0].name}, created ${recentPools[0].createdAt}) [GT pools] — fresh liquidity events can coincide with repricing.`);
  else points.push("No new pools for this token in the last 7 days [GT pools] — move is not explained by a fresh pool launch.");

  // Trending presence
  const trending = await client.gt(`/networks/solana/trending_pools?page=1`, "GT /networks/solana/trending_pools");
  if (ok(trending) && Array.isArray(trending.data)) {
    const hit = trending.data.find((p) => (p.relationships?.base_token?.data?.id || "").endsWith(mint));
    points.push(hit
      ? `Attention: ${d.symbol} appears in Solana trending pools right now (${hit.attributes?.name}) [GT trending_pools] — social/attention flow likely amplified the move.`
      : `Attention: ${d.symbol} is not in the current Solana trending-pools list [GT trending_pools] — no trending-list amplification detected.`);
  }

  L.push("## What the data says");
  for (const p of points) L.push(`- ${p}`);
  L.push("");
  L.push("## What we cannot tell from this data");
  L.push("- News, listings, influencer posts, or offchain catalysts are not in these feeds; this note explains the move only from price, flow, liquidity, category, and attention data above.");
  if (d.missing.length) { L.push(""); L.push("Missing: " + d.missing.join("; ") + "."); }
  L.push("");
  L.push("## Sources");
  for (const s of client.sources) L.push(`- ${s.label} — ${s.status} — ${s.at}`);
  L.push("");
  L.push(`${ATTRIBUTION}. Automated summary of public data, not financial advice.`);
  return { markdown: L.join("\n"), data: d, points };
}

// ---------------------------------------------------------------------------
// New-pool daily brief
// ---------------------------------------------------------------------------

export async function newPoolBrief(client, { pages = 2, checkAuthorities = 14 } = {}) {
  const pools = [];
  for (let page = 1; page <= pages; page++) {
    const res = await client.gt(`/networks/solana/new_pools?page=${page}`, `GT /networks/solana/new_pools?page=${page}`);
    if (ok(res) && Array.isArray(res.data)) pools.push(...res.data);
  }
  const rows = pools.map((p) => {
    const a = p.attributes || {};
    const baseId = p.relationships?.base_token?.data?.id || "";
    return {
      pool: a.address, name: a.name, dex: p.relationships?.dex?.data?.id || null,
      mint: baseId.replace(/^solana_/, ""),
      createdAt: a.pool_created_at || null,
      reserveUsd: num(a.reserve_in_usd), fdvUsd: num(a.fdv_usd),
      priceUsd: num(a.base_token_price_usd),
      h1Pct: num(a.price_change_percentage?.h1), h24Pct: num(a.price_change_percentage?.h24),
      vol1hUsd: num(a.volume_usd?.h1), vol24hUsd: num(a.volume_usd?.h24),
      txns1h: a.transactions?.h1 || null, txns24h: a.transactions?.h24 || null,
    };
  });

  // Batch mint-authority checks via getMultipleAccounts (one RPC call)
  const candidates = [...rows].sort((a, b) => (b.reserveUsd || 0) - (a.reserveUsd || 0)).slice(0, checkAuthorities);
  const mints = [...new Set(candidates.map((r) => r.mint).filter(isMintLike))];
  const authority = new Map();
  if (mints.length) {
    const res = await client.rpc("getMultipleAccounts", [mints, { encoding: "jsonParsed" }], `RPC getMultipleAccounts (${mints.length} mints)`);
    if (ok(res) && Array.isArray(res.value)) {
      mints.forEach((m, i) => {
        const info = res.value[i]?.data?.parsed?.info;
        if (info) authority.set(m, { mintAuthority: info.mintAuthority ?? null, freezeAuthority: info.freezeAuthority ?? null });
      });
    }
  }

  const scored = rows.map((r) => {
    const reasons = [];
    let grade = "watch";
    const auth = authority.get(r.mint);
    if (r.reserveUsd === null) reasons.push("reserve not reported by GT");
    else if (r.reserveUsd < 1_000) { reasons.push(`reserve ${fmtUsd(r.reserveUsd)} — extremely thin`); grade = "avoid"; }
    else if (r.reserveUsd < 5_000) reasons.push(`reserve ${fmtUsd(r.reserveUsd)} — thin`);
    else reasons.push(`reserve ${fmtUsd(r.reserveUsd)}`);
    if (auth) {
      if (auth.mintAuthority) { reasons.push("mint authority LIVE (supply can inflate)"); grade = "avoid"; }
      else reasons.push("mint authority revoked");
      if (auth.freezeAuthority) { reasons.push("freeze authority LIVE"); if (grade !== "avoid") grade = "caution"; }
      else reasons.push("freeze authority revoked");
    } else reasons.push("authorities not checked (outside top-reserve batch)");
    const traders = r.txns1h?.unique_traders ?? r.txns24h?.unique_traders ?? null;
    if (traders !== null) {
      reasons.push(`${traders} unique traders (1h window where available)`);
      if (traders < 5 && grade === "watch") grade = "caution";
    }
    if (r.h1Pct !== null && r.h1Pct <= -90) { reasons.push(`1h change ${fmtPct(r.h1Pct, 1)} — price collapsed`); grade = "avoid"; }
    else if (r.h1Pct !== null && r.h1Pct <= -50) { reasons.push(`1h change ${fmtPct(r.h1Pct, 1)} — sharp drop`); if (grade === "watch") grade = "caution"; }
    if (grade === "watch" && r.reserveUsd >= 5_000 && auth && !auth.mintAuthority && !auth.freezeAuthority) grade = "passes screen";
    return { ...r, grade, reasons, authorityChecked: !!auth };
  });

  const order = { "passes screen": 0, watch: 1, caution: 2, avoid: 3 };
  scored.sort((a, b) => (order[a.grade] - order[b.grade]) || ((b.reserveUsd || 0) - (a.reserveUsd || 0)));

  const L = [];
  L.push(`# Solana new-pool brief — ${new Date().toISOString().slice(0, 10)}`);
  L.push("");
  L.push(`Screened ${rows.length} newest Solana pools [GT /networks/solana/new_pools]. Authority checks via one batched RPC getMultipleAccounts call on the ${mints.length} highest-reserve mints. Screening ≠ endorsement; most new pools fail. ${ATTRIBUTION}.`);
  L.push("");
  L.push("| Grade | Pool | DEX | Reserve | FDV | 1h | Traders(1h) | Reasons |");
  L.push("|---|---|---|---|---|---|---|---|");
  for (const r of scored.slice(0, 20)) {
    L.push(`| ${r.grade} | ${r.name} | ${r.dex || "n/a"} | ${fmtUsd(r.reserveUsd)} | ${fmtUsd(r.fdvUsd)} | ${fmtPct(r.h1Pct, 1)} | ${r.txns1h?.unique_traders ?? "n/a"} | ${r.reasons.join("; ")} |`);
  }
  L.push("");
  L.push("Rules: reserve < $1K, live mint authority, or a ≥90% 1h price collapse → avoid; live freeze authority, <5 traders, or a ≥50% 1h drop → caution; reserve ≥ $5K with both authorities revoked → passes screen. All figures from the endpoints above; pool age is minutes-to-hours for most rows, so treat every row as high-risk by default.");
  L.push("");
  L.push("## Sources");
  for (const s of client.sources) L.push(`- ${s.label} — ${s.status} — ${s.at}`);
  L.push("");
  L.push(`${ATTRIBUTION}. Automated screening of public data, not financial advice.`);
  return { markdown: L.join("\n"), rows: scored };
}

// ---------------------------------------------------------------------------
// Trending movers (for "why" candidates)
// ---------------------------------------------------------------------------

export async function trendingMovers(client) {
  const res = await client.gt(`/networks/solana/trending_pools?page=1`, "GT /networks/solana/trending_pools");
  if (!ok(res) || !Array.isArray(res.data)) return { rows: [], error: res?.__error || "no data" };
  const rows = res.data.map((p) => {
    const a = p.attributes || {};
    return {
      name: a.name, pool: a.address,
      mint: (p.relationships?.base_token?.data?.id || "").replace(/^solana_/, ""),
      h24Pct: num(a.price_change_percentage?.h24), h1Pct: num(a.price_change_percentage?.h1),
      reserveUsd: num(a.reserve_in_usd), vol24hUsd: num(a.volume_usd?.h24),
    };
  }).sort((a, b) => Math.abs(b.h24Pct || 0) - Math.abs(a.h24Pct || 0));
  return { rows };
}

// ---------------------------------------------------------------------------
// Read-only wallet lookup
// ---------------------------------------------------------------------------

export async function walletLookup(client, address) {
  if (!isMintLike(address)) return { error: "not a valid Solana address (base58, 32–44 chars)" };
  const [bal, spl, t22] = await Promise.all([
    client.rpc("getBalance", [address], `RPC getBalance (${shortAddr(address)})`),
    client.rpc("getTokenAccountsByOwner", [address, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed" }], `RPC getTokenAccountsByOwner SPL (${shortAddr(address)})`),
    client.rpc("getTokenAccountsByOwner", [address, { programId: TOKEN_2022_PROGRAM }, { encoding: "jsonParsed" }], `RPC getTokenAccountsByOwner Token-2022 (${shortAddr(address)})`),
  ]);
  const solBalance = ok(bal) ? (bal.value || 0) / 1e9 : null;
  const holdings = [];
  for (const res of [spl, t22]) {
    if (ok(res) && Array.isArray(res.value)) {
      for (const acc of res.value) {
        const info = acc.account?.data?.parsed?.info;
        if (!info) continue;
        const ui = num(info.tokenAmount?.uiAmount);
        if (ui && ui > 0) holdings.push({ mint: info.mint, uiAmount: ui, decimals: info.tokenAmount?.decimals });
      }
    }
  }

  // Price holdings in batches of 30 via GT multi-token endpoint
  const priceMap = new Map();
  const mints = [...new Set(holdings.map((h) => h.mint))];
  for (let i = 0; i < mints.length; i += 30) {
    const batch = mints.slice(i, i + 30);
    const res = await client.gt(`/networks/solana/tokens/multi/${batch.join(",")}`, `GT /networks/solana/tokens/multi (${batch.length} mints)`);
    if (ok(res) && Array.isArray(res.data)) {
      for (const t of res.data) {
        priceMap.set(t.attributes?.address, {
          priceUsd: num(t.attributes?.price_usd),
          symbol: t.attributes?.symbol, name: t.attributes?.name,
        });
      }
    }
  }
  // SOL price for the native balance
  const solGt = await client.gt(`/networks/solana/tokens/So11111111111111111111111111111111111111112`, "GT token (wrapped SOL, for SOL price)");
  const solPrice = ok(solGt) ? num(solGt.data?.attributes?.price_usd) : null;

  const valued = holdings.map((h) => {
    const p = priceMap.get(h.mint);
    return { ...h, symbol: p?.symbol || "?", name: p?.name || "Unknown", priceUsd: p?.priceUsd ?? null, valueUsd: p?.priceUsd != null ? h.uiAmount * p.priceUsd : null };
  }).sort((a, b) => (b.valueUsd || 0) - (a.valueUsd || 0));

  const tokenTotal = valued.reduce((s, h) => s + (h.valueUsd || 0), 0);
  const solValue = solBalance !== null && solPrice !== null ? solBalance * solPrice : null;
  const unpriced = valued.filter((h) => h.valueUsd === null).length;

  const L = [];
  L.push(`# Wallet lookup (read-only): ${address}`);
  L.push("");
  L.push(`- Generated: ${new Date().toISOString()} · ${ATTRIBUTION} · Solana RPC (read-only, no signing)`);
  L.push(`- SOL balance: ${solBalance !== null ? solBalance.toFixed(4) : "n/a"} SOL${solValue !== null ? ` ≈ ${fmtUsd(solValue)} at ${fmtUsd(solPrice)}/SOL [GT wrapped-SOL token]` : ""} [RPC getBalance]`);
  L.push(`- Token accounts with balance: ${valued.length} · Priced token value: ${fmtUsd(tokenTotal)} [GT tokens/multi]${unpriced ? ` · ${unpriced} holding(s) unpriced (no GT price)` : ""}`);
  L.push(`- Total valued (SOL + priced tokens): ${fmtUsd((solValue || 0) + tokenTotal)}`);
  L.push("");
  L.push("| Token | Amount | Price | Value | Mint |");
  L.push("|---|---|---|---|---|");
  for (const h of valued.slice(0, 25)) {
    L.push(`| ${h.symbol} (${h.name}) | ${fmtNum(h.uiAmount, 4)} | ${fmtUsd(h.priceUsd)} | ${fmtUsd(h.valueUsd)} | \`${shortAddr(h.mint)}\` |`);
  }
  if (valued.length > 25) L.push(`| …and ${valued.length - 25} more | | | | |`);
  L.push("");
  L.push("## Sources");
  for (const s of client.sources) L.push(`- ${s.label} — ${s.status} — ${s.at}`);
  L.push("");
  L.push(`${ATTRIBUTION}. Read-only lookup; no transactions were signed or sent.`);
  return { markdown: L.join("\n"), solBalance, solPrice, holdings: valued, tokenTotal, solValue };
}
