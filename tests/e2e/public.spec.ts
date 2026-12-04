import { siteConfig } from "@/config/site";
import { expect, expectAccessible, test } from "./fixtures";

const PAGES = [
  "/",
  "/top-government-contractors",
  "/top-government-contractors/2025",
  "/search?q=lockheed",
  "/company/LMT",
  "/programs",
  "/program/chips-act",
  "/program/space",
  "/grant-programs",
  "/grant-programs/11.037",
  "/digest",
  "/methodology",
  "/program/sector-aerospace-defense",
  "/ipo-lockups",
  "/company/SPCX",
  "/pricing",
  "/signin",
  "/disclaimer",
];

for (const path of PAGES) {
  test(`${path} renders with the disclaimer and passes axe`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByText("Not investment advice.").first()).toBeVisible();
    await expectAccessible(page);
  });
}

test("company page shows source links, last updated and the free-tier delay", async ({ page }) => {
  await page.goto("/company/LMT");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("LMT");
  await expect(page.getByText(/Last updated/).first()).toBeVisible();
  await expect(page.locator('a[href^="https://www.usaspending.gov/award/"]').first()).toBeAttached();
  await expect(page.getByRole("link", { name: "Get daily updates with Pro" }).first()).toBeVisible();
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(canonical).toMatch(/\/company\/LMT$/);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
  expect(ld["@type"]).toBe("Dataset");
});

test("search finds a company by recipient name", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").first().fill("lockheed");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=lockheed/);
  await expect(page.getByRole("link", { name: /LMT/ }).first()).toBeVisible();
});

test("unknown company shows not-found with a search box and noindex", async ({ page }) => {
  // Streamed pages keep the 200 already sent; Next marks the not-found render noindex.
  await page.goto("/company/NOPE123");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.locator("main").getByRole("searchbox")).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});

test("robots, sitemap and the Open Graph image are served", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Sitemap:");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/company/LMT</loc>");
  expect(sitemap).toContain("/program/chips-act</loc>");
  const og = await request.get("/opengraph-image");
  expect(og.headers()["content-type"]).toBe("image/png");
  expect(siteConfig.name.length).toBeGreaterThan(0);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["x-powered-by"]).toBeUndefined();
});

test("announced commitments show on the program page and the named company's page, outside the totals", async ({ page }) => {
  await page.goto("/program/quantum");
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Announced deals not in the award data" }) });
  await expect(section).toBeVisible();
  await expect(section.getByText("Letter of intent")).toBeVisible();
  await expect(section.getByRole("cell", { name: "PsiQuantum" })).toBeVisible();
  await expect(section.getByText("$2,013,000,000")).toBeVisible();
  await section.getByRole("link", { name: "QNT" }).click();
  await expect(page).toHaveURL(/\/company\/QNT$/);
  const onCompany = page.locator("section", { has: page.getByRole("heading", { name: "Announced deals not in the award data" }) });
  await expect(onCompany.getByRole("cell", { name: "Quantinuum" })).toBeVisible();
  await expect(onCompany.getByRole("cell", { name: "IBM" })).toHaveCount(0);
  await expectAccessible(page);
});

test("programs page groups sector themes and links every federal grant program", async ({ page }) => {
  await page.goto("/programs");
  await expect(page.getByRole("heading", { name: "Investing themes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Industry sectors" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Aerospace & defense manufacturing" })).toBeVisible();
  for (const name of ["Space", "Artificial intelligence", "Health & biotech", "Cannabis", "Nuclear energy"]) {
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("link", { name: /All \d+ official grant programs/ }).click();
  await expect(page).toHaveURL(/\/grant-programs$/);
  await page.getByLabel("Search grant programs").fill("chips");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("link", { name: "CHIPS Incentives Program" })).toBeVisible();
  await page.getByRole("link", { name: "CHIPS Incentives Program" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CHIPS Incentives Program");
  await expect(page.getByRole("link", { name: /MU/ }).first()).toBeVisible();
  await expect(page.getByText(/Last updated/).first()).toBeVisible();
});

test("AI theme lists announced AI deals the award data misses, with ceilings kept out of totals", async ({ page }) => {
  await page.goto("/program/ai");
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Announced deals not in the award data" }) });
  await expect(section.getByText("Contract ceiling announced").first()).toBeVisible();
  await expect(section.getByRole("cell", { name: "Palantir Technologies" }).first()).toBeVisible();
  await expect(section.getByRole("cell", { name: "Google (Alphabet)" })).toBeVisible();
  // Full amount on desktop, compact ("$10B") on phones.
  await expect(section.getByText(/^\$10(,000,000,000|(\.0)?B)$/).filter({ visible: true }).first()).toBeVisible();
});

test("Pro waitlist: a visitor joins with an email and a price answer", async ({ page }) => {
  await page.goto("/screener");
  await page.getByRole("link", { name: "Join the Pro waitlist" }).click();
  await expect(page).toHaveURL(/\/pricing\?from=feature%3Ascreener/);
  await page.getByLabel("Email").fill(`visitor-${Date.now()}@example.com`);
  await page.getByLabel("About $19/month").check();
  await page.getByRole("button", { name: "Join the Pro waitlist" }).click();
  await expect(page.getByRole("status")).toContainText("on the Pro waitlist");
});

test("top contractors ranks linked companies and the home page links to it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Government contracts and grants to public companies");
  await page.getByRole("link", { name: "Top 100 →" }).click();
  await expect(page).toHaveURL(/\/top-government-contractors$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Top government contractors");
  await expect(page.getByRole("link", { name: /LMT/ }).first()).toBeVisible();
});

test("company page title names the company and its 12-month total", async ({ page }) => {
  await page.goto("/company/LMT");
  await expect(page).toHaveTitle(/\(LMT\) government contracts and federal awards/);
});

test("yearly rankings link from the rolling ranking, and unknown years are not found", async ({ page }) => {
  await page.goto("/top-government-contractors");
  await page.getByRole("link", { name: "2025", exact: true }).click();
  await expect(page).toHaveURL(/\/top-government-contractors\/2025$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Top government contractors of 2025");
  await expect(page).toHaveTitle(/Top government contractors 2025/);
  await page.goto("/top-government-contractors/1999");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("free weekly email: sign up from the home page and get asked to confirm", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("region", { name: "Free weekly email" });
  await box.getByLabel("Email address").fill(`reader-${Date.now()}@example.com`);
  await box.getByRole("button", { name: "Get the weekly email" }).click();
  await expect(page).toHaveURL(/\/digest\?status=sent/);
  await expect(page.getByRole("status")).toContainText("Check your inbox");
});

test("an unknown confirm link says so, and unsubscribe needs a button press", async ({ page }) => {
  await page.goto("/digest/confirm/not-a-real-token");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("isn’t valid");
  await page.goto("/digest/unsubscribe/not-a-real-token");
  await page.getByRole("button", { name: "Unsubscribe" }).click();
  await expect(page.getByRole("status")).toContainText("isn't valid");
});

test("company page shows reported share counts and offering filings", async ({ page }) => {
  await page.goto("/company/LMT");
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Shares outstanding and dilution" }) });
  await expect(section.getByText("231.9M").first()).toBeVisible();
  await expect(section.getByText("Shares registered for employee stock plans")).toBeVisible();
  await expect(section.getByRole("link", { name: "SEC filing" })).toHaveAttribute("href", /sec\.gov/);
});

test("IPO lock-up schedule on the company page and the lock-up calendar", async ({ page }) => {
  await page.goto("/company/SPCX");
  await expect(page.getByRole("heading", { name: /Dilution & Lock-up Tracker/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /SEC 424B4 final prospectus/ })).toHaveAttribute("href", /sec\.gov/);
  await expect(page.getByText("Condition not met").first()).toBeVisible();
  await page.goto("/ipo-lockups");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Upcoming IPO lock-up expirations");
  await expect(page.getByRole("link", { name: /SPCX/ }).first()).toBeVisible();
});

test("companies without federal money don't show the dilution tracker", async ({ page }) => {
  await page.goto("/company/NOFED");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("NOFED");
  await expect(page.getByRole("heading", { name: "Shares outstanding and dilution" })).toHaveCount(0);
});

