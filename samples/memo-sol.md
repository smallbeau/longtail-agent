# Due-diligence memo: Wrapped SOL (WSOL)

- Mint: `So11111111111111111111111111111111111111112`
- Generated: 2026-12-04T02:51:41.218Z
- Data by CoinGecko API · Solana RPC (read-only)
- Risk verdict: **LOWER RISK (relative)** (score 5/100 — rule-based, see flags; not financial advice)

## Snapshot
- Price: $67.96 [CG coin]
- Market cap: $942.09M · rank n/a [CG coin]
- FDV: $942.09M [CG coin]
- 24h change: -4.33% · 7d: -4.74% · 30d: -25.94% [CG coin]
- 24h volume: $720.73M [CG coin]
- Categories: Crypto-Backed Tokens, Wrapped-Tokens, Solana Ecosystem [CG coin]

## Liquidity & pools
- Total reserve across pools: $16.09B [GT token]
- XMR / SOL (raydium-clmm) · reserve $2.21B · 24h vol $1.75M · 24h -0.71% · created 2026-12-03T14:15:44Z · pool `2rf6…CgY5` [GT pools]
- MONERO / SOL (raydium-clmm) · reserve $2.19B · 24h vol $2.03M · 24h +2.26% · created 2026-12-03T15:49:36Z · pool `BuUS…uHay` [GT pools]
- MONERO / SOL (raydium-clmm) · reserve $2.19B · 24h vol $2.70M · 24h +4.23% · created 2026-12-03T14:30:19Z · pool `Emcr…MvNp` [GT pools]
- MONERO / SOL (raydium-clmm) · reserve $2.17B · 24h vol $2.78M · 24h -4.26% · created 2026-12-02T17:28:04Z · pool `8cMg…katZ` [GT pools]
- XRP / SOL (raydium-clmm) · reserve $754.40M · 24h vol $1.73M · 24h -3.01% · created 2026-12-02T18:41:50Z · pool `9wMe…qh9b` [GT pools]
- Top-pool 24h trades: 6 buys / 86 sells · 81 unique traders [GT pools]

## Price history (30d)
- Source: CoinGecko market_chart (onchain candles too short) [CG market_chart]
- 7d change (computed from closes): -4.58% · 30d: -25.24%
- 30d range: $63.18 – $96.76
- Data points returned: 721

## Holders
- Holder data unavailable (RPC rate-limited or returned nothing — see Sources).

## Security flags (onchain)
- Mint authority: revoked (null) [RPC getAccountInfo]
- Freeze authority: revoked (null) [RPC getAccountInfo]
- Supply: 0 in mint account (wrapped-SOL style: native SOL held as lamports in token accounts; GT normalized supply used for holder math) (decimals 9) · Program: SPL Token [RPC getAccountInfo]

## Category context
- Category: Crypto-Backed Tokens · median 24h move of top 8: -4.36% [CG /coins/markets?category=asset-backed-tokens]
- WSTETH (Wrapped stETH): $1.99K · mcap $7.41B · 24h -4.36% [CG markets]
- WBETH (Wrapped Beacon ETH): $1.77K · mcap $6.18B · 24h -4.06% [CG markets]
- WBTC (Wrapped Bitcoin): $52.10K · mcap $6.11B · 24h -12.26% [CG markets]
- CBBTC (Coinbase Wrapped BTC): $51.94K · mcap $5.66B · 24h -12.50% [CG markets]
- AWETH (Aave v3 WETH): $1.59K · mcap $3.95B · 24h -4.27% [CG markets]

## Risk flags (rule-based)
- [ok] Mint authority revoked — supply cannot be inflated via mint — mintAuthority = null [RPC getAccountInfo]
- [ok] Freeze authority revoked — freezeAuthority = null [RPC getAccountInfo]
- [ok] Liquidity depth is substantial — total reserve $16.09B [GT token]
- [+5] Holder concentration unverified — public RPC rate-limited the largest-accounts call; score treats unknown as mild risk — RPC getTokenLargestAccounts unavailable (see Sources); re-run or set SOLANA_RPC_URL to verify
- [ok] Pools have a multi-month track record — oldest pool created 2026-05-01T00:00:00Z [GT pools]

## Missing data (not invented)
- Solana RPC largest-holder accounts

## Sources
- GT /networks/solana/tokens/So11111111111111111111111111111111111111112 — ok — 2026-12-04T02:51:41.621Z
- GT /networks/solana/tokens/So11111111111111111111111111111111111111112/pools — ok — 2026-12-04T02:51:41.760Z
- CG /coins/solana/contract/So11111111111111111111111111111111111111112 — ok — 2026-12-04T02:51:42.415Z
- RPC getAccountInfo (mint So11…1112) — ok — 2026-12-04T02:51:42.974Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:51:43.150Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:51:46.487Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:51:48.326Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:51:51.454Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:51:55.285Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:51:58.414Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:52:05.816Z
- RPC getTokenLargestAccounts (So11…1112) — HTTP 429 — 2026-12-04T02:52:09.205Z
- GT /networks/solana/pools/2rf6…CgY5/ohlcv/day?token=quote — ok — 2026-12-04T02:52:10.182Z
- GT /networks/solana/pools/BuUS…uHay/ohlcv/day?token=quote — ok — 2026-12-04T02:52:10.755Z
- GT /networks/solana/pools/Emcr…MvNp/ohlcv/day?token=quote — ok — 2026-12-04T02:52:11.574Z
- GT /networks/solana/pools/8cMg…katZ/ohlcv/day?token=quote — ok — 2026-12-04T02:52:12.205Z
- CG /coins/wrapped-solana/market_chart?days=30 — ok — 2026-12-04T02:52:12.759Z
- CG /coins/categories/list — ok — 2026-12-04T02:52:12.915Z
- CG /coins/markets?category=asset-backed-tokens — ok — 2026-12-04T02:52:13.378Z

Data by CoinGecko API. Solana data via public JSON-RPC (read-only). This memo is an automated summary of public data, not financial advice.
