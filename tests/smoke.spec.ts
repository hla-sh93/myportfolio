import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke tests: the pages a visitor or a crawler meets first, on a phone and
 * a desktop. They check what would embarrass the site in production (a
 * crash, a blank first screen, a broken form, an open admin), not layout
 * details. Nothing here sends a real message or writes content.
 */

/** Uncaught errors on the page fail the test that caused them. */
function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

for (const locale of ["ar", "en"] as const) {
  test(`home (${locale}) opens on the headline, with work right after it`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(`/${locale}`);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");

    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    await expect(h1).toBeInViewport();
    await expect(page.locator("main a[href*='/projects/detail/']").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("prerendered pages carry their content without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ["/en", "/ar/projects", "/en/blog", "/ar/about"]) {
    // The HTML is what is checked. Waiting for "load" also waited for every
    // image to be resized on a cold CI runner, which took up to 30 s.
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1"), path).toBeVisible();
  }
  await context.close();
});

test("projects: filter, sort, and open a case study", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/en/projects");
  const cards = page.locator("main a[href*='/projects/detail/']");
  // Opens on the selected six; the rest come on demand.
  await expect(cards).toHaveCount(6);
  await page.getByRole("button", { name: /^Show more/ }).click();
  await expect(cards).toHaveCount(18);

  // Each category button carries its count, and the list agrees with it.
  const videos = page.getByRole("button", { name: /^Videos \d+$/ });
  const count = Number((await videos.innerText()).match(/\d+/)![0]);
  await videos.click();
  await expect(cards).toHaveCount(Math.min(count, 12));

  // A search with no match says so, and one click brings everything back.
  // On a phone the search row folds away once the page is scrolled.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.getByLabel("Search projects").fill("zzzz");
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "Show all projects" }).click();
  await expect(cards).toHaveCount(18); // as far as it was opened before

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.getByLabel("Sort projects").selectOption("az");
  // Retried: cards on their way out stay in the list for a moment.
  await expect(async () => {
    const titles = await cards.locator("h2").allInnerTexts();
    expect(titles).toHaveLength(12);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b, "en")));
  }).toPass({ timeout: 8000 });

  await page.goto("/en/projects");
  await cards.first().click();
  // A tap made before the page is interactive is held until hydration, then
  // navigates (checked: 8 of 8 on a 6x-throttled phone, 3-4 s). The 55
  // animated cards make this page the slowest to hydrate, and a busy CI
  // runner can pass the default 5 s, so the wait here is longer.
  await expect(page).toHaveURL(/\/projects\/detail\//, { timeout: 15_000 });
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator("#related-heading")).toBeVisible();
  expect(errors).toEqual([]);
});

test("an article renders with its structured data and related reading", async ({ page }) => {
  await page.goto("/en/blog");
  const href = await page.locator("main a[href*='/blog/']:not([href*='/tag/'])").first().getAttribute("href");
  await page.goto(href!);
  await expect(page.locator("h1")).toBeVisible();

  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = blocks.map((b) => JSON.parse(b)["@type"]);
  expect(types).toContain("BlogPosting");
  await expect(page.locator("#related-heading")).toBeVisible();
});

test("a start-a-project button opens the form on a project inquiry", async ({ page }) => {
  await page.goto("/en/contact");
  await expect(page.locator("select[name=subject]")).toHaveValue(/general/i);
  await page.goto("/en");
  await page.locator("main a[href*='/contact?subject=project']").first().click();
  await expect(page.locator("select[name=subject]")).toHaveValue(/project/i);
  await expect(page.locator("form a[href$='/privacy']")).toBeVisible();
});

test("the admin console only runs scripts named by its own response", async ({ page, request }) => {
  const policy = async () => (await request.get("/admin/login")).headers()["content-security-policy"];
  const [first, second] = [await policy(), await policy()];
  expect(first).toMatch(/script-src 'self' 'nonce-[^']+'/);
  expect(first).not.toMatch(/script-src[^;]*unsafe-inline/);
  expect(first).not.toBe(second);

  // A blocked script is a console message, not an exception.
  const errors = trackErrors(page);
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("Content Security Policy")) errors.push(m.text());
  });
  await page.goto("/admin/login");
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("contact form flags empty fields and keeps a failed send on screen", async ({ page }) => {
  // Never reaches the real endpoint: a send that fails is what is tested.
  await page.route("**/api/contact", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"Server is down"}' })
  );
  await page.goto("/en/contact");
  await page.locator("form button[type=submit]").click();
  await expect(page.locator("form [aria-invalid=true]")).not.toHaveCount(0);

  await page.locator("input[name=name]").fill("Smoke Test");
  await page.locator("input[name=email]").fill("smoke@example.com");
  await page.locator("textarea[name=message]").fill("A message long enough to pass validation.");
  await page.locator("form button[type=submit]").click();

  const alert = page.locator("form div[role=alert]");
  await expect(alert).toContainText("Server is down");
  await page.waitForTimeout(5000); // longer than a toast lives
  await expect(alert).toBeVisible();
});

test("admin stays closed to anonymous visitors", async ({ page }) => {
  await page.goto("/admin/projects");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.locator("input[type=password]")).toBeVisible();
});

test("crawler files and a missing page answer correctly", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain("Disallow: /admin");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain("<lastmod>");

  expect((await request.get("/en/no-such-page")).status()).toBe(404);
  // Its own client address: the rest of the suite shares one, and the live
  // counters on every page it opens can fill that address's rate limit.
  const unknown = await request.get("/api/track?type=project&slug=no-such-project", {
    headers: { "x-forwarded-for": "203.0.113.7" },
  });
  expect(unknown.status()).toBe(404);
});

test("feeds, manifest and icons are served", async ({ request }) => {
  for (const locale of ["ar", "en"]) {
    const feed = await request.get(`/${locale}/rss.xml`);
    expect(feed.ok()).toBe(true);
    expect(feed.headers()["content-type"]).toContain("rss+xml");
    expect((await feed.text()).match(/<item>/g)?.length ?? 0).toBeGreaterThan(5);
  }
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).icons.length).toBeGreaterThan(1);
  expect((await request.get("/icons/icon-512.png")).ok()).toBe(true);
});

for (const locale of ["ar", "en"] as const) {
  test(`tools strip (${locale}) shows words at every point of its loop`, async ({ page }) => {
    await page.goto(`/${locale}`);
    const strip = page.locator("section .marquee-mask").first();
    await strip.scrollIntoViewIfNeeded();
    // Step the CSS animation through its cycle and count words inside the box.
    const counts = await strip.evaluate(async (box) => {
      const track = box.querySelector(".animate-marquee") as HTMLElement;
      const [anim] = track.getAnimations();
      const duration = Number(anim.effect!.getTiming().duration);
      anim.pause();
      const out: number[] = [];
      for (let i = 0; i < 10; i++) {
        anim.currentTime = (duration * i) / 10;
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const b = box.getBoundingClientRect();
        out.push(
          [...track.querySelectorAll(".marquee-word")].filter((w) => {
            const r = w.getBoundingClientRect();
            return r.right > b.left && r.left < b.right;
          }).length
        );
      }
      return out;
    });
    expect(Math.min(...counts), JSON.stringify(counts)).toBeGreaterThan(1);
  });
}

