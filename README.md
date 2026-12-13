# Solana Token Scout

An agent that does token due diligence and market-move explanations on Solana,
grounded entirely in CoinGecko data. Paste a mint address and the scout gathers
price history, liquidity depth, holder concentration, onchain security flags
and category context — then writes a memo where **every figure cites its source
endpoint**. Missing data is labelled missing, never invented.

**Live demo:** https://smallbeau.github.io/longtail-agent/
**Data by CoinGecko API** · Solana data via public JSON-RPC (read-only)

Built for the Superteam × CoinGecko "Long Tail" hackathon (AI Agents track),
2026-12-04 → 2026-12-15.

## What it does

1. **Due-diligence memo** — input a Solana mint address or symbol (e.g. `BONK`).
   The agent resolves the token, pulls its pools/reserves/trades and daily
   OHLCV from CoinGecko Onchain (GeckoTerminal), its listing/categories/market
   data from CoinGecko REST, and its mint/freeze authorities, supply and
   largest holders from Solana RPC. It scores risk with transparent rules
   (live mint authority, thin liquidity, holder concentration, pool age,
   volume churn, FDV overhang) and prints a memo with a risk verdict, the
   evidence behind every flag, a missing-data section, and a full source list
   with fetch timestamps.
2. **"Why did it move?"** — for a token with a sharp 24h move, the agent
   separates broad category beta from token-specific moves (category median),
   reads buy/sell flow and unique traders, compares volume against its 7-day
   average, checks for fresh pools and trending-list presence, and states
   plainly what the data cannot explain (news, listings, offchain catalysts).
3. **New-pool daily brief** — screens the newest Solana pools against simple
   risk rules (reserve depth, live mint/freeze authority checked in one
   batched RPC `getMultipleAccounts` call, trader count, 1h price collapse)
   and ranks them with reasons. Screening, not endorsement.
4. **Read-only wallet lookup** — paste any Solana address to value its SOL and
   token holdings (SPL + Token-2022) with CoinGecko prices. No signing, no
   transactions — public RPC reads only. Unpriced holdings are shown as n/a
   and excluded from totals, never estimated.

Two front doors, one brain (`src/scout-core.mjs`):

- **Web UI** (`index.html` + `app.mjs`): static single page, runs fully in the
  browser, deployable to GitHub Pages. Paste a mint, watch the memo generate
  live from API calls; copy the markdown; deep-link with `?mint=...`.
- **CLI agent** (`cli.mjs`): the same pipeline headlessly, for terminals and
  other agents. `--json` for machine consumption, `--out` to save memos.

## Quick start (under 2 minutes)

Requires Node.js 18+ (for the CLI / local preview). No dependencies, no build
step, no API key needed.

```bash
git clone https://github.com/smallbeau/longtail-agent.git
cd longtail-agent

# CLI agent
node cli.mjs memo BONK                 # due-diligence memo by symbol
node cli.mjs memo So11111111111111111111111111111111111111112
node cli.mjs why 8TiMkgvsrat9tM2esko8zVTt99LZLpefUM4SnZaziXaQ
node cli.mjs brief                     # screen newest Solana pools
node cli.mjs trending                  # biggest 24h movers right now
node cli.mjs wallet <solana-address>   # read-only valuation
node cli.mjs memo JUP --json --out memo.md

# Web UI locally
node tools/serve.mjs                   # http://localhost:8787/
```

Public endpoints are rate-limited; the scout caches GET responses (90s in
memory, 10 min on disk for the CLI in `.cache/`), retries 429s with backoff,
and reports any data it could not fetch instead of guessing. A typical memo
takes ~10–35s cold, faster warm. If the public Solana RPC rate-limits the
largest-holders call, the memo says holder concentration is unverified and
adds a small uncertainty penalty to the score — set `SOLANA_RPC_URL` to your
own RPC to verify it.

### Optional: CoinGecko API key

Works keyless via public endpoints. With a key, rate limits are higher:

```bash
cp .env.example .env   # then fill in COINGECKO_API_KEY; never commit .env
```

`CG_PLAN=demo` uses `api.coingecko.com` with `x-cg-demo-api-key`;
`CG_PLAN=pro` uses `pro-api.coingecko.com` with `x-cg-pro-api-key`
(Analyst plan and above). The key is read from the environment only — it never
appears in code, git history, or output.

## How CoinGecko API is used

CoinGecko data is the core of every output; Solana RPC supplies only onchain
facts CoinGecko does not carry (authorities, holders, wallet accounts).

**CoinGecko Onchain / GeckoTerminal public API** (`api.geckoterminal.com/api/v2`, no key):

| Endpoint | Used for |
|---|---|
| `GET /networks/solana/tokens/{mint}` | price, FDV, market cap, total reserve, 24h volume, CoinGecko coin id |
| `GET /networks/solana/tokens/{mint}/pools` | per-pool reserve, price change (1h/6h/24h), volume, buys/sells, unique traders, pool age |
| `GET /networks/solana/pools/{pool}/ohlcv/day` | 30-day price history (with `token=quote` when the mint is the pool's quote side) |
| `GET /networks/solana/new_pools` | new-pool brief candidates |
| `GET /networks/solana/trending_pools` | trending movers + attention check in move explanations |
| `GET /networks/solana/tokens/multi/{mints}` | batch pricing of wallet holdings (30 mints per call) |
| `GET /search/pools?query=` | symbol/name → mint resolution fallback |

**CoinGecko REST v3** (`api.coingecko.com/api/v3`, optional key):

| Endpoint | Used for |
|---|---|
| `GET /search?query=` + `GET /coins/{id}` | symbol → Solana mint resolution |
| `GET /coins/solana/contract/{mint}` | listing metadata: categories, market cap, FDV, 24h/7d/30d changes, ATH, supply, description |
| `GET /coins/categories/list` + `GET /coins/markets?category=` | category comparables + median 24h move |
| `GET /coins/{id}/market_chart?days=30` | price-history fallback when onchain candles are too short |

Every screen and every memo carries the attribution **"Data by CoinGecko API"**,
and each figure is tagged with its endpoint (e.g. `[GT pools]`, `[CG coin]`,
`[RPC getAccountInfo]`). Computed figures (7d/30d changes from closes, volume
ratios, concentration percentages) are labelled "computed" with their inputs
visible in the source list.

## How Solana is used

Solana is both the data domain and an integration surface — all reads, no
writes, no signing, no wallet connection:

- **Onchain security checks** via JSON-RPC `getAccountInfo` (jsonParsed) on the
  mint account: mint authority, freeze authority, supply, decimals, SPL vs
  Token-2022 program. A live mint authority (supply can inflate) is the
  heaviest risk flag.
- **Holder concentration** via `getTokenLargestAccounts`: top-1/5/10 share of
  supply, with the explicit caveat that largest accounts include DEX pool
  vaults and exchange wallets. Wrapped SOL's mint supply field is 0 onchain
  (native SOL sits as lamports in token accounts), so the denominator falls
  back to GeckoTerminal's normalized supply and the memo says so.
- **Batched authority screening** in the new-pool brief via one
  `getMultipleAccounts` call for up to 14 mints.
- **Read-only wallet valuation**: `getBalance` + `getTokenAccountsByOwner`
  (SPL and Token-2022 programs), priced through CoinGecko Onchain. Paste an
  address, get a valuation — the scout never asks for keys or signatures.
- **RPC resilience**: canonical `api.mainnet-beta.solana.com` with a public
  fallback endpoint, bounded retries with backoff, and honest missing-data
  reporting when public quotas are exhausted. Override with `SOLANA_RPC_URL`.

## Risk scoring (transparent rules)

Score 0–100, higher = riskier. Each flag prints its evidence:

| Signal | Points |
|---|---|
| Mint authority live | +30 |
| Freeze authority live | +20 |
| Total liquidity < $10K / < $50K / < $250K | +25 / +15 / +8 |
| Top-10 holders > 50% / > 30% of supply | +20 / +10 |
| Holder concentration unverified (RPC rate-limited) | +5 |
| Oldest pool < 7d / < 30d | +15 / +8 |
| 24h volume > 3× liquidity (churn pattern) | +10 |
| No CoinGecko listing | +10 |
| FDV > 3× market cap (supply overhang) | +8 |

Verdicts: <20 LOWER RISK (relative) · 20–44 MODERATE · 45–69 ELEVATED · ≥70
HIGH. This is an automated summary of public data, not financial advice.

## Project layout

```
index.html          static web UI (GitHub Pages)
app.mjs             browser UI logic (imports the shared core)
style.css
src/scout-core.mjs  shared agent core: API clients, gathering, scoring, memo/why/brief/wallet
cli.mjs             headless agent CLI (same core)
tools/serve.mjs     zero-dependency local preview server
samples/            real outputs generated 2026-12-04 (see samples/README.md)
.env.example        optional key/RPC configuration (no real keys)
```

## Samples

`samples/` contains real, unedited outputs from 2026-12-04: memos for SOL,
BONK and JUP; a "why did it move" note for the day's biggest trending mover
(QI, +946% 24h); the new-pool brief; trending movers; and a read-only wallet
valuation. Regenerate any of them with the CLI commands above — figures will
differ because the market moved, which is the point.

## Screenshots

Live UI on 2026-12-13, real data (captured from the deployed demo above):

![Due-diligence memo for BONK — 5/100, lower risk; price, 24h change, market cap, liquidity and volume, all sourced](screenshots/ui-memo-bonk.png)

*Due-diligence memo (BONK): 5/100 lower risk, $0.00000190, −0.69% 24h, $167.10M market cap, $1.26M liquidity, $10.23M 24h volume. Top-10 holder share honestly shown as n/a — RPC rate-limited at capture time, never filled in.*

![Why did it move — CONCENTRIC, the day's biggest trending mover](screenshots/ui-why-mover.png)

*Why did it move (CONCENTRIC, +378.43% 24h): 29,234 buys vs 22,645 sells (56% buy-side) across 6,654 traders, $25.03K top-pool reserve, 14 new pools in 7 days, trending attention — plus what the data cannot tell you.*

![New-pool brief — 20 newest Solana pools graded](screenshots/ui-brief.png)

*New-pool brief: 20 newest pools screened and graded watch / caution / avoid against liquidity depth, authority checks and trader counts.*

![Wallet lookup — read-only valuation](screenshots/ui-wallet.png)

*Wallet lookup (read-only): 14.9960 SOL = $872.52, 0 token accounts. No signing, no transactions.*

## Demo video

[Watch the 94-second demo (MP4, 8.9 MB)](demo.mp4) — the problem, the BONK memo, the CONCENTRIC move explainer, the new-pool brief and the read-only wallet lookup, narrated with subtitles.

## License

MIT. Data by CoinGecko API. Not financial advice.
