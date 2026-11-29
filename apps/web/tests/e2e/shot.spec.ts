import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { cashWalletId, signInAsDemoAccount } from "./helpers/demo-account";

// Screenshots for a visual check, not a test: `pnpm test:e2e:shot` sets these.
const routes = process.env.SHOT_ROUTES?.split(",").filter(Boolean) ?? [];
const widths = (process.env.SHOT_WIDTHS ?? "1024,1440").split(",").map(Number);
const directory = process.env.SHOT_DIR ?? "test-results/shots";
// `SHOT_VIDEO=1` also records the run, such as a popover opening.
test.use({ video: process.env.SHOT_VIDEO ? "on" : "off" });

test("shot", { tag: "@matrix" }, async ({ page }, testInfo) => {
  test.skip(routes.length === 0, "Runs only through pnpm test:e2e:shot");
  await signInAsDemoAccount(page);
  // A route may name the Cash wallet as `:cash`, such as /wallets/:cash.
  const cash = await cashWalletId(page);
  const project = testInfo.project.name;
  for (const route of routes) {
    const name =
      route.replace(/^\/|\/$/g, "").replace(/[^\w-]+/g, "-") || "home";
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1100 });
        await page.goto(route.replace(":cash", cash));
        await page.waitForLoadState("networkidle");
        const path = resolve(
          `${directory}/${project}-${name}-${width}-${scheme}.png`,
        );
        await page.screenshot({ path, fullPage: true });
        console.log(path);
        // A screen with a Filters popover is shot again with it open.
        const filters = page.getByRole("button", { name: /^Filters/ });
        if ((await filters.count()) > 0) {
          await filters.click();
          await expect(
            page.getByRole("search", { name: "Filter transactions" }),
          ).toBeVisible();
          const open = path.replace(/\.png$/, "-filters.png");
          await page.screenshot({ path: open, fullPage: true });
          console.log(open);
          await page.keyboard.press("Escape");
        }
        // Shot again with the sidebar toggled, in a short window scrolled so
        // the sticky table header sits under an overlaid panel, then toggled
        // back so the saved choice is unchanged.
        await page.setViewportSize({ width, height: 480 });
        await page.evaluate(() => window.scrollTo(0, 300));
        await page.keyboard.press("ControlOrMeta+b");
        const toggled = path.replace(/\.png$/, "-sidebar.png");
        await page.screenshot({ path: toggled });
        console.log(toggled);
        await page.keyboard.press("ControlOrMeta+b");
      }
    }
  }
});
