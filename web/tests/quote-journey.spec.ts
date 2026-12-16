import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("a retry, a delivered price and a reserved lorry slot", async ({ page, browser, baseURL }, info) => {
  const password = process.env.E2E_STAFF_PASSWORD;
  if (!password) throw new Error("Set E2E_STAFF_PASSWORD to the test shop's staff password.");
  const name = "Demo Builder " + randomUUID().slice(0, 8);
  const day = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const start = info.project.name === "mobile" ? "09:00" : "14:00";
  const end = info.project.name === "mobile" ? "10:00" : "15:00";

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Building materials delivered to your site" })).toBeVisible();
  await page.getByRole("link", { name: "Get a delivery quote" }).click();
  await page.getByRole("button", { name: /Help me build a list/ }).click();
  await page.getByLabel("Quantity").fill("800");
  await page.getByRole("button", { name: "Continue to delivery details" }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Phone number").fill("0770000000");
  await page.getByLabel("Delivery village or landmark").fill("Demo Lane");
  await page.getByLabel("Preferred delivery date").fill(day);

  await page.route("**/api/requests", route => route.abort("failed"), { times: 1 });
  await page.getByRole("button", { name: "Send quote request" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("retry");
  await page.getByRole("button", { name: "Send quote request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  const reference = (await page.locator(".eyebrow").innerText()).trim();

  const staff = await browser.newContext({ baseURL, viewport: page.viewportSize() });
  try {
    const counter = await staff.newPage();
    await counter.goto("/staff/");
    await counter.getByLabel("Username").fill(process.env.E2E_STAFF_USER ?? "owner");
    await counter.getByLabel("Password", { exact: true }).fill(password);
    await counter.getByRole("button", { name: "Sign in", exact: true }).click();
    const row = counter.getByRole("button", { name: new RegExp(reference) });
    await expect(row).toHaveCount(1);
    await row.click();
    await counter.getByLabel("Unit price").fill("50");
    await counter.getByLabel("Lorry delivery charge").fill("4000");
    await counter.getByLabel("From", { exact: true }).fill(start);
    await counter.getByLabel("To", { exact: true }).fill(end);
    let releasePreview!: () => void;
    const pending = new Promise<void>(resolve => { releasePreview = resolve; });
    await counter.route("**/preview", async route => {
      await pending;
      await route.continue();
    }, { times: 1 });
    await counter.getByRole("button", { name: "Preview customer quote" }).click();
    try {
      await expect(counter.getByLabel("Unit price")).toBeDisabled();
      await expect(counter.getByLabel("Lorry delivery charge")).toBeDisabled();
      await expect(counter.getByLabel("From", { exact: true })).toBeDisabled();
    } finally {
      releasePreview();
    }
    await expect(counter.locator(".grand")).toContainText("44,000.00");
    await counter.getByRole("button", { name: "Issue quote" }).click();
    await counter.getByRole("button", { name: "Get customer link" }).click();
    const link = new URL(await counter.getByLabel("Private customer link").inputValue());
    const expectedOrigin = process.env.NEXT_PUBLIC_SHOP_ORIGIN?.trim() || counter.url();
    expect(link.origin).toBe(new URL(expectedOrigin).origin);
    expect(link.pathname).toBe("/quote/");
    expect(link.search).toBe("");
    expect(link.hash.length).toBeGreaterThan(1);
    const share = new URL((await counter.getByRole("link", { name: "Share on WhatsApp" }).getAttribute("href"))!);
    expect(share.searchParams.get("text")).toContain(link.href);
    // Exercise this run's disposable database even when the build advertises a public hostname.
    await page.goto(new URL(link.pathname + link.hash, baseURL).href);
    await page.getByRole("button", { name: "Accept quote" }).click();
    await expect(page.getByText("Awaiting booking")).toBeVisible();
    await counter.getByRole("button", { name: "Refresh request" }).click();
    const diary = counter.getByRole("region", { name: "Existing lorry bookings" });
    await expect(diary.getByRole("heading")).toBeVisible();
    // Exercise a diary outage and recovery on another day without changing the real booking.
    const otherDay = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const otherDiary = "**/api/staff/deliveries?date=" + otherDay;
    await counter.route(otherDiary, route => route.fulfill({ json: [{ slot: { day: otherDay, start: "11:00", end: "12:00" } }] }));
    await counter.route(otherDiary, route => route.abort("failed"), { times: 1 });
    await counter.getByLabel("Delivery date", { exact: true }).fill(otherDay);
    await expect(diary.getByRole("alert")).toContainText("Could not load the diary");
    await diary.getByRole("button", { name: "Refresh diary" }).click();
    await expect(diary).toContainText("11:00–12:00");
    await counter.getByLabel("Delivery date", { exact: true }).fill(day);
    await expect(diary.getByText("Checking the lorry diary…")).toHaveCount(0);
    await expect(diary.getByRole("alert")).toHaveCount(0);
    await expect(diary).not.toContainText("11:00–12:00");
    const bookedStart = info.project.name === "mobile" ? "09:30" : "14:30";
    await expect(counter.getByRole("link", { name: "Share booking on WhatsApp" })).toHaveCount(0);
    await counter.getByLabel("From", { exact: true }).fill(bookedStart);
    const confirmBooking = counter.getByRole("button", { name: "Confirm lorry booking" });
    const schedule = "**/api/staff/requests/*/schedule";
    await counter.route(schedule, route => route.abort("failed"), { times: 1 });
    await confirmBooking.click();
    await expect(counter.getByRole("main").getByRole("alert")).toContainText("retry");
    await expect(counter.getByLabel("From", { exact: true })).toHaveValue(bookedStart);
    await expect(counter.getByRole("heading", { name: "Lorry booking" })).toHaveCount(0);

    // Commit the real booking, then drop its response on the way back to staff.
    await counter.route(schedule, async route => {
      const response = await route.fetch();
      expect(response.ok()).toBeTruthy();
      await route.abort("failed");
    }, { times: 1 });
    await confirmBooking.click();
    await expect(counter.getByRole("heading", { name: "Lorry booking" })).toBeVisible();
    const confirmation = new URL((await counter.getByRole("link", { name: "Share booking on WhatsApp" }).getAttribute("href"))!);
    expect(confirmation.origin + confirmation.pathname).toBe("https://wa.me/94770000000");
    expect(confirmation.searchParams.get("text")).toContain(reference);
    expect(confirmation.searchParams.get("text")).toContain(bookedStart + "–" + end);
    await page.reload();
    await expect(page.getByText("Scheduled", { exact: true })).toBeVisible();
    const card = page.getByRole("region", { name: "Delivered price" });
    await expect(card).toContainText("Confirmed delivery");
    await expect(card).toContainText(bookedStart + "–" + end);
    await expect(card).not.toContainText(start + "–" + end);
    await counter.getByRole("button", { name: "Back to workspace" }).click();
    await counter.getByRole("button", { name: "Lorry diary" }).click();
    await counter.getByLabel("Diary date").fill(day);
    const stop = counter.getByRole("button", { name: new RegExp(name) });
    await expect(stop).toContainText("800 pieces");
    await stop.click();
    const dispatch = counter.getByRole("link", { name: "Share dispatch on WhatsApp" });
    for (const stage of ["Loading", "On the way", "Delivered"]) {
      await counter.getByRole("button", { name: "Mark as " + stage.toLowerCase() }).click();
      await expect(counter.getByText(stage, { exact: true })).toBeVisible();
      if (stage === "On the way") {
        const message = new URL((await dispatch.getAttribute("href"))!);
        expect(message.origin + message.pathname).toBe("https://wa.me/94770000000");
        expect(message.searchParams.get("text")).toContain(reference);
        expect(message.searchParams.get("text")).toContain("on the way");
      } else {
        await expect(dispatch).toHaveCount(0);
      }
      await page.getByRole("button", { name: "Refresh quote" }).click();
      await expect(page.getByText(stage, { exact: true })).toBeVisible();
      await expect(card).toContainText(bookedStart + "–" + end);
    }
    await expect(counter.getByRole("button", { name: /^Mark as/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.evaluate(() => { window.location.hash = "expired-link"; });
    await expect(page.getByRole("main").getByRole("alert")).toContainText("invalid or has expired");
    await expect(page.getByRole("region", { name: "Delivered price" })).toHaveCount(0);
  } finally {
    await staff.close();
  }
});
