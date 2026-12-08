import { test, expect, type Page } from "@playwright/test";

const SHOTS = process.env.E2E_SHOTS_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/");
}

test.describe.serial("core journeys", () => {
  test("public discovery and honest prices", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Barber booking");
    await shot(page, "01-home");

    await page.goto("/search?service=skin_fade&area=Bangsar");
    await expect(page.getByText("Local estimate").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Copper & Sage Barbers" })).toBeVisible();
    await shot(page, "02-search");

    await page.goto("/search?service=kids_cut");
    await expect(page.getByText(/Not enough local data/)).toBeVisible();

    await page.goto("/shops/copper-and-sage");
    await expect(page.getByRole("heading", { name: "Services and prices" })).toBeVisible();
    await expect(page.getByText("Quote on consultation")).toBeVisible();
    await shot(page, "03-shop");
  });

  test("customer: consultation → booking request shared with the shop", async ({ page }) => {
    await login(page, "customer@demo.test");
    await page.goto("/consult");
    await page.getByLabel("Job interview").check();
    await page.getByLabel("Length you want").selectOption("short");
    await page.getByLabel("Upkeep you’re happy with").selectOption("moderate");
    await page.getByLabel("Rules you need to follow").fill("Nothing below the collar");
    await shot(page, "04-consult-form");
    await page.getByRole("button", { name: "Get suggestions" }).click();
    await page.waitForURL(/\/consult\/con_/);
    await expect(page.getByText("For your barber")).toBeVisible();
    await expect(page.getByText("Nothing below the collar").first()).toBeVisible();
    await shot(page, "05-consult-result");
    const consultUrl = page.url();

    // Book Do-hyun, day after tomorrow, first open slot, sharing the consultation.
    await page.goto("/shops/copper-and-sage");
    await page.getByRole("link", { name: "Book Low taper" }).click();
    await page.waitForURL(/service=/);
    await page.getByRole("link", { name: "Do-hyun Kim" }).click();
    await page.waitForURL(/staff=stf_/);
    const chip = page.getByRole("group", { name: "Date" }).getByRole("link").nth(2);
    const wanted = new URL((await chip.getAttribute("href"))!, "http://x").searchParams.get("date")!;
    await chip.click();
    await page.waitForURL((u) => u.searchParams.get("date") === wanted && u.searchParams.has("staff"));
    await page.locator("ul.grid a").first().click();
    await page.waitForURL(/slot=/);
    await expect(page.getByRole("region", { name: "3. Review & request" }).getByRole("definition").filter({ hasText: "Do-hyun Kim" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "3. Review & request" })).toBeVisible();
    await page.getByLabel("Share a consultation").selectOption({ index: 1 });
    await page.getByLabel("Note for your barber").fill("Prefer a quiet chat");
    await shot(page, "06-book-review");
    await page.getByRole("button", { name: "Send booking request" }).click();
    await page.waitForURL(/\/me\/bookings\/apt_/);
    await expect(page.getByText("Request sent")).toBeVisible();
    await expect(page.getByText("Awaiting barber").first()).toBeVisible();
    await shot(page, "07-booking-pending");

    await page.goto(consultUrl);
    await expect(page.getByText(/Shared with/)).toBeVisible();
    await logout(page);
  });

  test("owner cannot decide the barber's request; barber can", async ({ page }) => {
    await login(page, "owner@demo.test");
    await page.goto("/studio/bookings?tab=requests");
    const row = page.locator("li", { hasText: "Prefer a quiet chat" });
    await expect(row).toBeVisible();
    await expect(row.getByRole("button", { name: "Accept" })).toHaveCount(0);
    await expect(row.getByText(/Only the performing barber decides/)).toBeVisible();
    await shot(page, "08-owner-requests");
    await logout(page);

    await login(page, "barber@demo.test");
    await page.goto("/studio/bookings?tab=requests");
    const mine = page.locator("li", { hasText: "Prefer a quiet chat" });
    await mine.getByRole("link", { name: "View shared consultation" }).click();
    await expect(page.getByText("Customer’s brief")).toBeVisible();
    await expect(page.getByText("Nothing below the collar").first()).toBeVisible();
    await page.goto("/studio/bookings?tab=requests");
    await page.locator("li", { hasText: "Prefer a quiet chat" }).getByRole("button", { name: "Accept" }).click();
    await expect(page.locator("li", { hasText: "Prefer a quiet chat" })).toHaveCount(0);
    await page.goto("/studio/bookings?tab=upcoming");
    await expect(page.locator("li", { hasText: "Prefer a quiet chat" }).getByText("Confirmed")).toBeVisible();
    await logout(page);
  });

  test("reception: walk-in with impact check; display hides names", async ({ page }) => {
    await login(page, "desk@demo.test");
    await page.goto("/studio/queue");
    await page.getByLabel("First name or label").fill("Amir");
    const beard = await page.locator("#service option", { hasText: "Beard trim" }).getAttribute("value");
    await page.getByLabel("Service", { exact: true }).selectOption(beard!);
    await page.getByRole("button", { name: "Check impact" }).click();
    await expect(page.getByText("Impact on the schedule")).toBeVisible();
    await shot(page, "09-walkin-impact");
    const ack = page.getByLabel("I’ve checked the impact and accept responsibility for it.");
    if (await ack.count()) {
      await ack.check();
      await page.getByLabel("Reason (logged)").fill("Quick trim");
    }
    await page.getByRole("button", { name: "Add Amir to queue" }).click();
    await page.waitForURL(/created=/);
    await expect(page.getByText(/Ticket W\d{3} added/)).toBeVisible();
    await shot(page, "10-queue");

    await page.goto("/display/copper-and-sage");
    await expect(page.getByText(/W\d{3}/).first()).toBeVisible();
    await expect(page.getByText("Amir")).toHaveCount(0);
    await shot(page, "11-display");

    // Reception can't see services management.
    await page.goto("/studio/services");
    await page.waitForURL(/denied=1/);
    await logout(page);
  });

  test("owner studio pages render", async ({ page }) => {
    await login(page, "owner@demo.test");
    for (const [path, name] of [
      ["/studio", "12-studio-today"],
      ["/studio/calendar", "13-calendar"],
      ["/studio/services", "14-services"],
      ["/studio/integrations", "15-integrations"],
      ["/studio/audit", "16-audit"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await shot(page, name);
    }
  });

  test("signed-out studio access redirects to sign in", async ({ page }) => {
    await page.goto("/studio");
    await page.waitForURL(/\/login/);
  });
});
