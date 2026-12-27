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

test("a guided request reaches WhatsApp and is saved on the way", async ({ page, context }) => {
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "whatsapp" }));
  let saved: Record<string, string> | undefined;
  await page.route("**/api/contact", (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ status: 200, contentType: "application/json", body: '{"success":true}' });
  });
  const errors = trackErrors(page);

  await page.goto("/en");
  await page.locator("main a[href$='/contact#request']").first().click();
  const pick = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await pick("A website");
  await pick("New site");
  await pick("2 to 5");
  await pick("Within a month");
  await page.locator("input[name=budget]").fill("500 USD");
  await pick("Next");
  await pick("Nothing to add");
  await page.locator("input[name=name]").fill("Smoke Test");
  await pick("Next");
  await page.locator("input[name=contact]").fill("not a contact");
  await pick("Next");
  await expect(page.locator("input[name=contact]")).toHaveAttribute("aria-invalid", "true");
  await page.locator("input[name=contact]").fill("+\u0669\u0666\u0663 991 000 000");
  await pick("Next");

  // Changing one answer from the summary keeps all the others.
  await pick("Edit: Pages");
  await pick("One page");
  await expect(page.locator("main a[href$='/privacy']")).toBeVisible();

  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Send on WhatsApp" }).click();
  const text = new URL((await opened).url()).searchParams.get("text");
  expect(text).toContain("Pages: One page");
  expect(text).toContain("Budget: 500 USD");
  await expect(page.getByRole("status").filter({ hasText: "saved copy" })).toBeVisible();
  expect(saved).toMatchObject({ name: "Smoke Test", contact: "+963991000000", subject: "PROJECT_INQUIRY" });
  expect(errors).toEqual([]);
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

test("a request the site could not take stays on screen", async ({ page }) => {
  // Never reaches the real endpoint: a send that fails is what is tested.
  await page.route("**/api/contact", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await page.goto("/en/contact");
  const pick = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await pick("Something else");
  await pick("Next");
  await expect(page.locator("textarea[aria-invalid=true]")).toBeVisible();
  await page.locator("textarea[name=question]").fill("Do you take on small projects?");
  await pick("Next");
  await page.locator("input[name=name]").fill("Smoke Test");
  await pick("Next");
  await page.locator("input[name=contact]").fill("smoke@example.com");
  await pick("Next");
  await pick("Send without WhatsApp");
  await expect(page.getByRole("heading", { name: "Could not send" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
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

