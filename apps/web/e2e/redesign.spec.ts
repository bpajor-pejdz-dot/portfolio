import { expect, test } from "@playwright/test";

const reviewRoutes = [
  ["/", "Błażej Pajor"],
  ["/projects", "Projects"],
  ["/projects/pol-elections-2023-rest-api", "Polish election results API"],
  ["/projects/pay-management-system", "Payment Management System"],
  ["/about", "Experience"],
  ["/blog", "Engineering notes"],
  ["/blog/mcp-as-a-portfolio-interface", "MCP as a portfolio interface for AI agents"],
  ["/blog/designing-low-cost-production-portfolio", "Designing a low-cost production portfolio platform"],
  ["/contact", "Say hello."]
] as const;

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 600 }]) {
  test.describe(`v7.1 design at ${viewport.width}px`, () => {
    test.use({ viewport });

    test("public routes fit the viewport and retain navigation", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const [path, title] of reviewRoutes) {
        const response = await page.goto(path);
        expect(response?.ok(), path).toBeTruthy();
        await expect(page.getByRole("heading", { name: title, level: 1, exact: true })).toBeVisible();
        await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Contact" })).toBeInViewport();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      }
      expect(errors).toEqual([]);
    });

    test("Contact me opens contact and the form previews an email without a request", async ({ page }) => {
      await page.goto("/");
      const contact = page.getByRole("link", { name: "Contact me", exact: true });
      await expect(contact).toBeInViewport();
      await contact.click();
      await expect(page).toHaveURL(/\/contact$/);
      await expect(page.getByRole("heading", { name: "Say hello." })).toBeVisible();
      const form = page.getByRole("form", { name: "Start a message" });
      const requests: string[] = [];
      page.on("request", (request) => { if (request.method() !== "GET") requests.push(request.url()); });
      await form.getByRole("button", { name: "Preview message" }).click();
      await expect(form.locator("input:invalid")).toHaveCount(1);
      await form.getByLabel("Topic").selectOption("Question about a project");
      await form.getByLabel("Your email").fill("reader@example.test");
      await form.getByLabel("Message").fill("Hi & hello!");
      await form.getByRole("button", { name: "Preview message" }).click();
      await expect(form.getByRole("status")).toHaveText("Preview ready. Nothing has been sent.");
      const mail = await form.getByRole("link", { name: "Open email draft →" }).getAttribute("href");
      expect(mail).toMatch(/^mailto:/);
      const fields = new URLSearchParams(mail?.split("?")[1]);
      expect(fields.get("subject")).toBe("Question about a project");
      expect(fields.get("body")).toContain("Hi & hello!");
      await form.getByLabel("Message").fill("Revised");
      await expect(form.getByRole("link", { name: "Open email draft →" })).toHaveCount(0);
      expect(requests).toEqual([]);
    });

    test("explorer opens local search, restores focus, and never calls inference", async ({ page }) => {
      const network: string[] = [];
      page.on("request", req => { if (new URL(req.url()).pathname === "/api/ask") network.push(req.url()); });
      await page.goto("/");
      const opener = page.getByRole("button", { name: "Explore this work" });
      await opener.click();
      const dialog = page.getByRole("dialog", { name: "Explore this work" });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(opener).toBeFocused();
      await opener.click();
      await dialog.getByRole("link", { name: "Search the portfolio" }).click();
      await expect(page).toHaveURL(/\/search$/);
      await page.getByRole("searchbox", { name: "Search public sources" }).fill("contact");
      await expect(page.getByRole("status")).toHaveText("1 result");
      await page.getByRole("link", { name: /Contact blazej/ }).click();
      await expect(page).toHaveURL(/\/contact#email$/);
      expect(network).toEqual([]);
    });

    test("project cards, image zoom and keyboard dismissal", async ({ page }) => {
      await page.goto("/projects");
      const titles = page.locator(".project-index .project h3");
      await expect(titles.filter({ hasText: "Polish election results" })).toBeVisible();
      await expect(titles.filter({ hasText: "Payment Management System" })).toBeVisible();
      if (viewport.width > 620) {
        const firstTwo = await titles.evaluateAll((elements) => elements.slice(0, 2).map((el) => el.getBoundingClientRect().top));
        expect(Math.abs(firstTwo[0] - firstTwo[1])).toBeLessThan(1);
      }
      await page.getByRole("link", { name: "Open Polish election results API" }).click();
      const zoom = page.getByRole("button", { name: "Enlarge original Swagger screenshot" });
      await zoom.click();
      const dialog = page.getByRole("dialog", { name: "Original Swagger screenshot" });
      await expect(dialog.getByRole("img")).toBeVisible();
      await expect.poll(() => dialog.getByRole("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(zoom).toBeFocused();
    });
  });
}

test("featured article, writing filters and table of contents", async ({ page }) => {
  await page.route("**/api/posts", (route) => route.fulfill({ status: 503 }));
  await page.route("**/api/posts/designing-low-cost-production-portfolio", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await page.getByRole("link", { name: /Designing a low-cost production portfolio/ }).click();
  await expect(page).toHaveURL(/\/blog\/designing-low-cost-production-portfolio$/);
  const section = page.getByRole("complementary", { name: "On this page" }).getByRole("link").first();
  const anchor = await section.getAttribute("href");
  await section.click();
  await expect(page.locator(anchor!)).toBeInViewport();
  await page.getByRole("link", { name: "← All writing" }).click();
  const cloud = page.getByRole("button", { name: "Cloud", exact: true });
  await cloud.click();
  await expect(cloud).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: /low-cost production portfolio/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /MCP as a portfolio interface/ })).toHaveCount(0);
  await page.getByRole("button", { name: "MCP", exact: true }).click();
  await expect(page.getByRole("link", { name: /MCP as a portfolio interface/ })).toBeVisible();
});

test("contact form cannot submit before hydration or with JavaScript disabled", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto("/contact");
    await expect(page.getByRole("button", { name: "Preview message" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "blazej.pajor@gmail.com" })).toHaveAttribute("href", "mailto:blazej.pajor@gmail.com");
  } finally {
    await page.close();
  }
});
