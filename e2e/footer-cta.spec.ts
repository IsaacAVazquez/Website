import { test, expect } from "@playwright/test";

test.describe("Footer CTA cleanup", () => {
  test("uses the Catalog 97 footer after the homepage closing statement", async ({ page }) => {
    await page.goto("/");

    // The closing statement's sentence is time-bound copy, so the test finds
    // the band by its contact link rather than by the words above it.
    await expect(
      page.getByRole("main").getByRole("link", { name: "Get in touch", exact: true })
    ).toBeVisible();

    const footer = page.getByRole("contentinfo", { name: "Site footer" });
    await expect(footer).toHaveCount(1);
    await expect(footer.getByRole("navigation", { name: "Pages" })).toBeVisible();
  });

  test("uses the Catalog 97 footer on the contact page", async ({ page }) => {
    await page.goto("/contact");

    await expect(
      page.getByRole("heading", { name: /like to hear from you/i })
    ).toBeVisible();

    const footer = page.getByRole("contentinfo", { name: "Site footer" });
    await expect(footer).toHaveCount(1);
    await expect(footer.getByRole("navigation", { name: "Elsewhere" })).toBeVisible();
  });

  test("keeps the portfolio CTA separate from the Catalog 97 footer", async ({ page }) => {
    await page.goto("/portfolio");

    await expect(page.getByRole("link", { name: /ask about one/i })).toBeVisible();

    const footer = page.getByRole("contentinfo", { name: "Site footer" });
    await expect(footer).toHaveCount(1);
    await expect(footer.getByRole("link", { name: /work/i })).toBeVisible();
  });

  test("uses the Catalog 97 footer on writing detail pages", async ({ page }) => {
    await page.goto("/writing/2026-march-madness-bracket-analysis");

    await expect(
      page.getByText(/interested in learning more about product management or working together\?/i)
    ).toHaveCount(0);

    const footer = page.getByRole("contentinfo", { name: "Site footer" });
    await expect(footer).toHaveCount(1);
    await expect(footer.getByRole("navigation", { name: "Pages" })).toBeVisible();
  });
});
