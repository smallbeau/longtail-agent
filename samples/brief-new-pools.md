# Solana new-pool brief — 2026-12-04

Screened 40 newest Solana pools [GT /networks/solana/new_pools]. Authority checks via one batched RPC getMultipleAccounts call on the 14 highest-reserve mints. Screening ≠ endorsement; most new pools fail. Data by CoinGecko API.

| Grade | Pool | DEX | Reserve | FDV | 1h | Traders(1h) | Reasons |
|---|---|---|---|---|---|---|---|
| passes screen | $GROKC / SOL | pump-fun | $13.18K | $33.66K | +781.0% | 9 | reserve $13.18K; mint authority revoked; freeze authority revoked; 9 unique traders (1h window where available) |
| passes screen | Jordglob / SOL | pumpswap | $11.04K | $5.70K | +1.8% | 20 | reserve $11.04K; mint authority revoked; freeze authority revoked; 20 unique traders (1h window where available) |
| passes screen | USMS / SOL | pump-fun | $6.20K | $16.97K | +336.5% | 7 | reserve $6.20K; mint authority revoked; freeze authority revoked; 7 unique traders (1h window where available) |
| watch | PHILIJ / SOL | meteora-damm-v2 | $2.89K | $46.05K | +64.3% | 130 | reserve $2.89K — thin; mint authority revoked; freeze authority revoked; 130 unique traders (1h window where available) |
| watch | MOOCHASU / SOL | pump-fun | $2.80K | $4.09K | +28.9% | 60 | reserve $2.80K — thin; mint authority revoked; freeze authority revoked; 60 unique traders (1h window where available) |
| watch | clipthat / SOL | pump-fun | $1.88K | $2.36K | -18.6% | 54 | reserve $1.88K — thin; mint authority revoked; freeze authority revoked; 54 unique traders (1h window where available) |
| watch | darla / SOL | pump-fun | $1.64K | $2.09K | -26.7% | 19 | reserve $1.64K — thin; mint authority revoked; freeze authority revoked; 19 unique traders (1h window where available) |
| watch | Darla / SOL | pump-fun | $1.52K | $1.92K | -8.5% | 14 | reserve $1.52K — thin; authorities not checked (outside top-reserve batch); 14 unique traders (1h window where available) |
| caution | GPT-LIVE / OPENAI | pump-fun | $2.70K | $3.40K | -9.4% | 2 | reserve $2.70K — thin; mint authority revoked; freeze authority revoked; 2 unique traders (1h window where available) |
| caution | $GROKC / SOL | pump-fun | $2.64K | $6.68K | +75.0% | 2 | reserve $2.64K — thin; mint authority revoked; freeze authority revoked; 2 unique traders (1h window where available) |
| caution | sol / SOL | pump-fun | $2.47K | $6.40K | +64.1% | 4 | reserve $2.47K — thin; mint authority revoked; freeze authority revoked; 4 unique traders (1h window where available) |
| caution | JUPITERR2011 / SOL | pump-fun | $2.25K | $4.61K | +20.7% | 3 | reserve $2.25K — thin; mint authority revoked; freeze authority revoked; 3 unique traders (1h window where available) |
| caution | LMAO / SOL | pump-fun | $2.17K | $4.70K | +18.1% | 4 | reserve $2.17K — thin; mint authority revoked; freeze authority revoked; 4 unique traders (1h window where available) |
| caution | YAKUB / SOL | pump-fun | $1.73K | $2.19K | -3.5% | 3 | reserve $1.73K — thin; mint authority revoked; freeze authority revoked; 3 unique traders (1h window where available) |
| caution | TNS / SOL | pump-fun | $1.55K | $1.95K | -0.1% | 4 | reserve $1.55K — thin; authorities not checked (outside top-reserve batch); 4 unique traders (1h window where available) |
| caution | WSC / SOL | pump-fun | $1.55K | $1.95K | +1.9% | 4 | reserve $1.55K — thin; authorities not checked (outside top-reserve batch); 4 unique traders (1h window where available) |
| caution | darla / SOL | pump-fun | $1.54K | $1.95K | -14.9% | 4 | reserve $1.54K — thin; authorities not checked (outside top-reserve batch); 4 unique traders (1h window where available) |
| caution | Parcel / SOL | pump-fun | $1.52K | $1.92K | +0.1% | 2 | reserve $1.52K — thin; authorities not checked (outside top-reserve batch); 2 unique traders (1h window where available) |
| caution | SUZY / SOL | pump-fun | $1.52K | $1.92K | +0.0% | 1 | reserve $1.52K — thin; authorities not checked (outside top-reserve batch); 1 unique traders (1h window where available) |
| caution | SUZY / SOL | pump-fun | $1.52K | $1.92K | +0.0% | 1 | reserve $1.52K — thin; authorities not checked (outside top-reserve batch); 1 unique traders (1h window where available) |

Rules: reserve < $1K, live mint authority, or a ≥90% 1h price collapse → avoid; live freeze authority, <5 traders, or a ≥50% 1h drop → caution; reserve ≥ $5K with both authorities revoked → passes screen. All figures from the endpoints above; pool age is minutes-to-hours for most rows, so treat every row as high-risk by default.

## Sources
- GT /networks/solana/new_pools?page=1 — ok — 2026-12-04T02:54:07.760Z
- GT /networks/solana/new_pools?page=2 — ok — 2026-12-04T02:54:07.762Z
- RPC getMultipleAccounts (14 mints) — ok — 2026-12-04T02:54:08.239Z

Data by CoinGecko API. Automated screening of public data, not financial advice.
