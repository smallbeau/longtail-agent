# Due-diligence memo: Jupiter (JUP)

- Mint: `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`
- Generated: 2026-12-04T02:55:25.154Z
- Data by CoinGecko API · Solana RPC (read-only)
- Risk verdict: **LOWER RISK (relative)** (score 5/100 — rule-based, see flags; not financial advice)

## Snapshot
- Price: $0.234 [CG coin]
- Market cap: $776.52M · rank 76 [CG coin]
- FDV: $1.61B [CG coin]
- 24h change: +0.58% · 7d: -2.20% · 30d: -4.20% [CG coin]
- 24h volume: $69.53M [CG coin]
- Categories: Decentralized Exchange (DEX), Exchange-based Tokens, Decentralized Finance (DeFi), Perpetuals, Solana Ecosystem, Launchpad, GMCI DeFi Index, Dex Aggregator, GMCI Index, Made in USA, Unichain Ecosystem [CG coin]
- About (CoinGecko): Jupiter is a cryptocurrency exchange platform on the Solana blockchain, offering features such as token swapping, limit orders, dollar-cost averaging, and a bridge for asset transfers to Solana. It provides users with tools to find the best trading prices and includes a beta vers…

## Liquidity & pools
- Total reserve across pools: $3.23M [GT token]
- JUP / SOL (meteora) · reserve $1.60M · 24h vol $2.55M · 24h +0.48% · created 2024-03-19T03:11:43Z · pool `C8Gr…NNwg` [GT pools]
- JUP / SOL (orca) · reserve $467.66K · 24h vol $2.29M · 24h +0.42% · created 2026-05-01T00:00:03Z · pool `C1Mg…W8Wz` [GT pools]
- JUP / JitoSOL (meteora) · reserve $345.20K · 24h vol $165.20K · 24h +0.85% · created 2024-03-19T03:11:43Z · pool `2QrW…SxBL` [GT pools]
- JUP / USDC (meteora) · reserve $197.77K · 24h vol $515.57K · 24h +0.84% · created 2024-05-27T22:12:00Z · pool `Hfgj…RHhL` [GT pools]
- JUP / bSOL (meteora) · reserve $183.01K · 24h vol $41.00K · 24h +10.52% · created 2024-03-19T03:11:43Z · pool `6cDt…zJ7U` [GT pools]
- Top-pool 24h trades: 1544 buys / 1370 sells · 386 unique traders [GT pools]

## Price history (30d)
- Source pool: JUP / SOL `C8Gr…NNwg` (token is base side) [GT ohlcv/day]
- 7d change (computed from closes): -5.36% · 30d: -2.02%
- 30d range: $0.207 – $0.275
- Data points returned: 30

## Holders
- Holder data unavailable (RPC rate-limited or returned nothing — see Sources).

## Security flags (onchain)
- Mint authority: revoked (null) [RPC getAccountInfo]
- Freeze authority: revoked (null) [RPC getAccountInfo]
- Supply: 6,861,485,400 (decimals 6) · Program: SPL Token [RPC getAccountInfo]

## Category context
- Category: Decentralized Exchange (DEX) · median 24h move of top 8: -5.61% [CG /coins/markets?category=decentralized-exchange]
- HYPE (Hyperliquid): $63.59 · mcap $15.11B · 24h -0.42% [CG markets]
- UNI (Uniswap): $4.45 · mcap $2.70B · 24h -7.38% [CG markets]
- ASTER (Aster): $0.391 · mcap $1.01B · 24h -17.27% [CG markets]
- PUMP (Pump.fun): $0.00258 · mcap $904.98M · 24h -9.72% [CG markets]
- JUP (Jupiter): $0.234 · mcap $775.83M · 24h +0.55% [CG markets]

## Risk flags (rule-based)
- [ok] Mint authority revoked — supply cannot be inflated via mint — mintAuthority = null [RPC getAccountInfo]
- [ok] Freeze authority revoked — freezeAuthority = null [RPC getAccountInfo]
- [ok] Liquidity depth is substantial — total reserve $3.23M [GT token]
- [+5] Holder concentration unverified — public RPC rate-limited the largest-accounts call; score treats unknown as mild risk — RPC getTokenLargestAccounts unavailable (see Sources); re-run or set SOLANA_RPC_URL to verify
- [ok] Pools have a multi-month track record — oldest pool created 2024-02-08T02:04:35Z [GT pools]

## Missing data (not invented)
- Solana RPC largest-holder accounts

## Sources
- GT /networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN — ok — 2026-12-04T02:55:25.159Z
- GT /networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN/pools — ok — 2026-12-04T02:55:25.161Z
- CG /coins/solana/contract/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN — ok — 2026-12-04T02:55:25.167Z
- RPC getAccountInfo (mint JUPy…DvCN) — ok — 2026-12-04T02:55:25.576Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 429 — 2026-12-04T02:55:25.719Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 403 — 2026-12-04T02:55:29.024Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 429 — 2026-12-04T02:55:30.853Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 403 — 2026-12-04T02:55:33.963Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 429 — 2026-12-04T02:55:37.881Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 403 — 2026-12-04T02:55:40.990Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 429 — 2026-12-04T02:55:48.494Z
- RPC getTokenLargestAccounts (JUPy…DvCN) — HTTP 403 — 2026-12-04T02:55:51.932Z
- GT /networks/solana/pools/C8Gr…NNwg/ohlcv/day — ok — 2026-12-04T02:55:51.932Z
- CG /coins/categories/list — ok — 2026-12-04T02:55:51.934Z
- CG /coins/markets?category=decentralized-exchange — ok — 2026-12-04T02:55:51.937Z

Data by CoinGecko API. Solana data via public JSON-RPC (read-only). This memo is an automated summary of public data, not financial advice.
