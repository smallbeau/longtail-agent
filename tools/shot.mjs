// Capture real UI screenshots from the live Pages demo (used by the
// "Capture UI screenshots" GitHub Actions workflow). Drives the four tabs
// with live data and saves PNGs to screenshots/.
// Data by CoinGecko API
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "https://smallbeau.github.io/longtail-agent/";
const OUT = "screenshots";
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("console", (m) => { if (m.type() === "error") console.log("[page]", m.text().slice(0, 200)); });

async function waitResult(sel, label, timeoutMs = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const len = await page.evaluate((s) => {
      const el = document.querySelector(s);
      return el ? el.innerText.length : 0;
    }, sel).catch(() => 0);
    if (len > 200) {
      console.log(`ready: ${label} after ${Math.round((Date.now() - t0) / 1000)}s (${len} chars)`);
      return true;
    }
    await sleep(2000);
  }
  console.log(`TIMEOUT (still screenshotting): ${label}`);
  return false;
}

// 1. Memo — BONK via deep link (auto-runs)
await page.goto(`${BASE}?mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`, { waitUntil: "domcontentloaded" });
await waitResult("#memo-result", "memo BONK");
await sleep(1500);
await page.screenshot({ path: `${OUT}/ui-memo-bonk.png` });

// 2. Why — today's biggest trending mover
await page.click('.tabs button[data-tab="why"]');
await page.click("#why-top");
await waitResult("#why-result", "why top mover");
await sleep(1500);
await page.screenshot({ path: `${OUT}/ui-why-mover.png` });

// 3. Brief — new pools
await page.click('.tabs button[data-tab="brief"]');
await page.click("#brief-run");
await waitResult("#brief-result", "brief");
await sleep(1500);
await page.screenshot({ path: `${OUT}/ui-brief.png` });

// 4. Wallet — read-only lookup
await page.click('.tabs button[data-tab="wallet"]');
await page.fill("#wallet-input", "GJvewfRjqTUPtx6WsBSUnaFbdgXwgXnWfpDyLm65T4YA");
await page.click('#wallet-form button[type="submit"]');
await waitResult("#wallet-result", "wallet");
await sleep(1500);
await page.screenshot({ path: `${OUT}/ui-wallet.png` });

await browser.close();
console.log("DONE");
