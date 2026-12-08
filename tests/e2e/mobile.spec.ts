import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const SHOTS = process.env.E2E_SHOTS_DIR;

test("public pages have no horizontal overflow on a phone", async ({ page }) => {
  for (const p of ["/", "/search", "/shops/copper-and-sage", "/shops/copper-and-sage/book", "/consult", "/login", "/how-prices-work", "/privacy"]) {
    await page.goto(p);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow on ${p}`).toBeLessThanOrEqual(0);
    if (SHOTS && (p === "/" || p === "/shops/copper-and-sage")) {
      await page.screenshot({ path: `${SHOTS}/m${p.replace(/\//g, "_") || "_home"}.png` });
    }
  }
});
