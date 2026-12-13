// Solana Token Scout — web UI (static, runs fully in the browser).
// Data by CoinGecko API
import {
  createClient, resolveToken, gatherToken, buildMemo, explainMove,
  newPoolBrief, trendingMovers, walletLookup,
  fmtUsd, fmtPct, fmtNum, shortAddr, ATTRIBUTION,
} from "./src/scout-core.mjs";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function makeClient(statusEl) {
  return createClient({
    onEvent: (e) => {
      if (e.type === "rate-limited") statusEl.textContent = `Rate-limited by an upstream API — retrying in ${Math.round(e.waitMs / 1000)}s… (public endpoints are throttled; the scout waits instead of guessing)`;
      if (e.type === "fetch-error") statusEl.textContent = `Network hiccup on ${e.label} — retrying…`;
    },
  });
}

// Tabs
document.querySelectorAll(".tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    $(`#tab-${b.dataset.tab}`).classList.add("active");
  });
});
function gotoTab(name) { document.querySelector(`.tabs button[data-tab="${name}"]`).click(); }

function sparkline(candles) {
  if (!candles || candles.length < 2) return "";
  const vals = candles.map((c) => c.close);
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = 640, H = 90, P = 6;
  const pts = vals.map((v, i) => {
    const x = P + (i / (vals.length - 1)) * (W - 2 * P);
    const y = max === min ? H / 2 : H - P - ((v - min) / (max - min)) * (H - 2 * P);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const up = vals[vals.length - 1] >= vals[0];
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="30 day price sparkline">
    <polyline points="${pts}" fill="none" stroke="${up ? "#2ee6a8" : "#ff5c5c"}" stroke-width="2"/></svg>
    <div class="hint">30d range ${fmtUsd(min)} – ${fmtUsd(max)} · ${candles.length} points</div>`;
}

function verdictBadge(v) {
  const cls = v.startsWith("LOWER") ? "low" : v.startsWith("MODERATE") ? "mod" : v.startsWith("ELEVATED") ? "elev" : "high";
  return `<span class="badge ${cls}">${esc(v)}</span>`;
}

function sourcesHtml(client) {
  return `<details><summary>Sources (${client.sources.length} calls) — every figure traces to one of these</summary>
    <ul class="sources">${client.sources.map((s) => `<li>${esc(s.label)} — ${esc(s.status)} — ${esc(s.at)}</li>`).join("")}</ul>
    <p class="hint">${ATTRIBUTION}. Solana data via public JSON-RPC (read-only).</p></details>`;
}

function memoHtml(d, risk, markdown, client) {
  const price = d.cg?.priceUsd ?? d.gt?.priceUsd;
  const chg = d.cg?.change24hPct ?? d.pools?.[0]?.priceChange.h24;
  const cells = [
    ["Price", fmtUsd(price), d.cg ? "CG coin" : "GT token"],
    ["24h change", `<span class="${(chg ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(chg)}</span>`, d.cg ? "CG coin" : "GT pools"],
    ["Market cap", fmtUsd(d.cg?.marketCapUsd ?? d.gt?.marketCapUsd), d.cg ? "CG coin" : "GT token"],
    ["Total liquidity", fmtUsd(d.gt?.totalReserveUsd), "GT token"],
    ["24h volume", fmtUsd(d.cg?.totalVolumeUsd ?? d.gt?.volume24hUsd), d.cg ? "CG coin" : "GT token"],
    ["Top-10 holders", d.holders ? fmtPct(d.holders.top10Pct, 1) : "n/a", "RPC largest accounts*"],
  ];
  const pools = (d.pools || []).slice(0, 5).map((p) =>
    `<tr><td>${esc(p.name)}</td><td>${esc(p.dex || "n/a")}</td><td>${fmtUsd(p.reserveUsd)}</td><td>${fmtUsd(p.volume24hUsd)}</td><td class="${(p.priceChange.h24 ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(p.priceChange.h24, 1)}</td><td>${esc((p.createdAt || "").slice(0, 10))}</td></tr>`).join("");
  const flags = risk.flags.map((f) =>
    `<div class="flag"><div class="pts">${f.points > 0 ? `+${f.points}` : "ok"}</div><div>${esc(f.label)}<div class="ev">${esc(f.evidence)}</div></div></div>`).join("");
  const comps = d.comparables ? `<div class="card"><h3>Category context — ${esc(d.comparables.category)} (median 24h ${fmtPct(d.comparables.median24hPct)})</h3>
    <table><tr><th>Token</th><th>Price</th><th>Mcap</th><th>24h</th></tr>
    ${d.comparables.rows.slice(0, 5).map((r) => `<tr><td>${esc(r.symbol)} · ${esc(r.name)}</td><td>${fmtUsd(r.priceUsd)}</td><td>${fmtUsd(r.marketCapUsd)}</td><td class="${(r.change24hPct ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(r.change24hPct, 1)}</td></tr>`).join("")}</table>
    <p class="hint">Source: CG /coins/markets?category=${esc(d.comparables.categoryId)}</p></div>` : "";
  const missing = d.missing.length ? `<div class="card"><h3>Missing data (reported, not invented)</h3><ul>${d.missing.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></div>` : "";

  return `
  <div class="card">
    <div class="verdict"><div class="score">${risk.score}<span style="font-size:15px;color:var(--muted)">/100</span></div>
      <div>${verdictBadge(risk.verdict)}<div style="font-size:19px;font-weight:700;margin-top:4px">${esc(d.name)} (${esc(d.symbol)})</div>
      <div class="hint">Mint <code>${esc(d.mint)}</code> · ${ATTRIBUTION} · rule-based score, not financial advice</div></div></div>
    <div class="kv">${cells.map(([k, v, s]) => `<div class="cell"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join("")}</div>
    ${d.holders ? `<p class="hint">* ${esc(d.holders.caveat)}</p>` : ""}
    ${sparkline(d.history?.candles)}
    <p class="hint">History source: ${esc(d.history?.source || "unavailable")}${d.history?.poolName ? ` · pool ${esc(d.history.poolName)}` : ""} · 7d ${fmtPct(d.history?.change7dPct)} · 30d ${fmtPct(d.history?.change30dPct)} (computed from closes)</p>
  </div>
  <div class="card"><h3>Risk flags</h3>${flags}</div>
  <div class="card"><h3>Top pools by liquidity [GT pools]</h3>
    <table><tr><th>Pool</th><th>DEX</th><th>Reserve</th><th>24h vol</th><th>24h</th><th>Created</th></tr>${pools || "<tr><td colspan=6>No pools returned.</td></tr>"}</table></div>
  ${comps}${missing}
  <div class="actions"><button id="copy-memo" type="button">Copy full memo (markdown)</button>
  <button id="goto-why" type="button">Why did it move? →</button></div>
  <details open><summary>Full memo (same text the CLI prints)</summary><div class="memo">${esc(markdown)}</div></details>
  ${sourcesHtml(client)}`;
}

async function runMemo(input) {
  const status = $("#memo-status"), out = $("#memo-result");
  out.innerHTML = "";
  const client = makeClient(status);
  status.textContent = "Resolving token…";
  const r = await resolveToken(client, input);
  if (r.error) { status.innerHTML = `<span class="err">${esc(r.error)}</span>`; return; }
  status.textContent = `Resolved → ${r.mint} (${r.via}). Gathering CoinGecko + onchain data…`;
  const d = await gatherToken(client, r.mint);
  const { markdown, risk } = buildMemo(d, client);
  status.textContent = `Done in ${client.sources.length} API calls · ${ATTRIBUTION}`;
  out.innerHTML = memoHtml(d, risk, markdown, client);
  $("#copy-memo").addEventListener("click", async (e) => {
    await navigator.clipboard.writeText(markdown);
    e.target.textContent = "Copied ✓";
  });
  $("#goto-why").addEventListener("click", () => { gotoTab("why"); $("#why-input").value = r.mint; runWhy(r.mint); });
}

$("#memo-form").addEventListener("submit", (e) => { e.preventDefault(); runMemo($("#memo-input").value); });
document.querySelectorAll("#presets button[data-mint]").forEach((b) =>
  b.addEventListener("click", () => { $("#memo-input").value = b.dataset.mint; runMemo(b.dataset.mint); }));

async function biggestMover() {
  const status = $("#why-status");
  const client = makeClient(status);
  status.textContent = "Finding today's biggest trending mover…";
  const { rows, error } = await trendingMovers(client);
  if (error || !rows.length) { status.innerHTML = `<span class="err">Trending lookup failed (${esc(error || "empty")}) — try again shortly.</span>`; return null; }
  return rows[0];
}
$("#chip-trending").addEventListener("click", async () => {
  gotoTab("why");
  const top = await biggestMover();
  if (top) { $("#why-input").value = top.mint; runWhy(top.mint); }
});
$("#why-top").addEventListener("click", async () => {
  const top = await biggestMover();
  if (top) { $("#why-input").value = top.mint; runWhy(top.mint); }
});

async function runWhy(input) {
  const status = $("#why-status"), out = $("#why-result");
  out.innerHTML = "";
  const client = makeClient(status);
  status.textContent = "Resolving token…";
  const r = await resolveToken(client, input);
  if (r.error) { status.innerHTML = `<span class="err">${esc(r.error)}</span>`; return; }
  status.textContent = `Resolved → ${r.mint}. Comparing price, flow, liquidity, category and attention data…`;
  const { markdown, points, data } = await explainMove(client, r.mint);
  status.textContent = `Done · ${ATTRIBUTION}`;
  out.innerHTML = `<div class="card"><h3>${esc(data.name)} (${esc(data.symbol)}) — what the data says</h3>
    <ul>${points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
    <p class="hint">News and offchain catalysts are not in these feeds; this explains the move only from the data above.</p></div>
    <details open><summary>Full note (same text the CLI prints)</summary><div class="memo">${esc(markdown)}</div></details>
    ${sourcesHtml(client)}`;
}
$("#why-form").addEventListener("submit", (e) => { e.preventDefault(); runWhy($("#why-input").value); });

$("#brief-run").addEventListener("click", async () => {
  const status = $("#brief-status"), out = $("#brief-result");
  out.innerHTML = "";
  const client = makeClient(status);
  status.textContent = "Fetching newest Solana pools and batch-checking mint authorities onchain…";
  const { markdown, rows } = await newPoolBrief(client, { pages: 2 });
  status.textContent = `Screened ${rows.length} pools · ${ATTRIBUTION}`;
  const gradeCls = (g) => g === "avoid" ? "grade-avoid" : g === "caution" ? "grade-caution" : g === "passes screen" ? "grade-pass" : "grade-watch";
  out.innerHTML = `<div class="card"><h3>New-pool brief — ${new Date().toISOString().slice(0, 10)}</h3>
    <table><tr><th>Grade</th><th>Pool</th><th>DEX</th><th>Reserve</th><th>FDV</th><th>1h</th><th>Reasons</th></tr>
    ${rows.slice(0, 20).map((r) => `<tr><td class="${gradeCls(r.grade)}">${esc(r.grade)}</td><td>${esc(r.name)}<div class="hint"><code>${esc(shortAddr(r.mint))}</code></div></td><td>${esc(r.dex || "n/a")}</td><td>${fmtUsd(r.reserveUsd)}</td><td>${fmtUsd(r.fdvUsd)}</td><td class="${(r.h1Pct ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(r.h1Pct, 1)}</td><td>${esc(r.reasons.join("; "))}</td></tr>`).join("")}</table>
    <p class="hint">Rules: reserve &lt; $1K or live mint authority → avoid; live freeze authority or &lt;5 traders → caution; reserve ≥ $5K with both authorities revoked → passes screen. Click a mint into the memo tab for full diligence.</p></div>
    <details><summary>Full brief (markdown)</summary><div class="memo">${esc(markdown)}</div></details>
    ${sourcesHtml(client)}`;
});

$("#wallet-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("#wallet-status"), out = $("#wallet-result");
  out.innerHTML = "";
  const client = makeClient(status);
  status.textContent = "Reading wallet accounts via public RPC and pricing holdings… (read-only)";
  const res = await walletLookup(client, $("#wallet-input").value.trim());
  if (res.error) { status.innerHTML = `<span class="err">${esc(res.error)}</span>`; return; }
  status.textContent = `Done · ${ATTRIBUTION} · no transactions signed`;
  const total = (res.solValue || 0) + res.tokenTotal;
  out.innerHTML = `<div class="card"><h3>Wallet valuation (read-only)</h3>
    <div class="kv">
      <div class="cell"><div class="k">SOL balance</div><div class="v">${res.solBalance !== null ? res.solBalance.toFixed(4) : "n/a"} SOL</div><div class="s">RPC getBalance</div></div>
      <div class="cell"><div class="k">SOL value</div><div class="v">${fmtUsd(res.solValue)}</div><div class="s">at ${fmtUsd(res.solPrice)}/SOL [GT]</div></div>
      <div class="cell"><div class="k">Token value</div><div class="v">${fmtUsd(res.tokenTotal)}</div><div class="s">GT tokens/multi</div></div>
      <div class="cell"><div class="k">Total valued</div><div class="v">${fmtUsd(total)}</div><div class="s">${res.holdings.length} token accounts</div></div>
    </div>
    <table><tr><th>Token</th><th>Amount</th><th>Price</th><th>Value</th><th>Mint</th></tr>
    ${res.holdings.slice(0, 25).map((h) => `<tr><td>${esc(h.symbol)} · ${esc(h.name)}</td><td>${fmtNum(h.uiAmount, 4)}</td><td>${fmtUsd(h.priceUsd)}</td><td>${fmtUsd(h.valueUsd)}</td><td><code>${esc(shortAddr(h.mint))}</code></td></tr>`).join("") || "<tr><td colspan=5>No token balances found.</td></tr>"}</table>
    <p class="hint">Unpriced holdings (no GeckoTerminal price) show n/a and are excluded from totals — never estimated.</p></div>
    <details><summary>Full report (markdown)</summary><div class="memo">${esc(res.markdown)}</div></details>
    ${sourcesHtml(client)}`;
});

// Deep link: ?mint=... auto-runs the memo
const q = new URLSearchParams(location.search).get("mint");
if (q) { $("#memo-input").value = q; runMemo(q); }
