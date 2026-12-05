import { expect, test } from "@playwright/test";

test("a homeowner opens and edits a mason's list before requesting a quote", async ({ page, browser, baseURL }) => {
  await page.goto("/request/#bricks");
  await page.getByLabel("Quantity").fill("800");
  await page.getByRole("button", { name: "Add another material" }).click();
  await page.getByRole("combobox").nth(1).selectOption("sand");
  await page.getByLabel("Quantity").nth(1).fill("1.25");
  await page.getByRole("button", { name: "Share material list" }).click();
  const link = new URL(await page.getByLabel("Link to this material list").inputValue());
  expect(link.origin).toBe(new URL(process.env.NEXT_PUBLIC_SHOP_ORIGIN || page.url()).origin);
  expect(link.hash).toBe("#materials?bricks=800&sand=1.25");
  const homeowner = await browser.newContext({ baseURL });
  try {
    const recipient = await homeowner.newPage();
    await recipient.goto(link.pathname + link.hash);
    const quantities = recipient.getByLabel("Quantity");
    await expect(quantities.first()).toHaveValue("800");
    await expect(quantities.nth(1)).toHaveValue("1.25");
    await quantities.first().fill("600");
    await recipient.getByRole("button", { name: "Continue to delivery details" }).click();
    await expect(recipient.getByLabel("Your name")).toHaveValue("");
    await recipient.getByRole("button", { name: "Back to material list" }).click();
    await expect(quantities.first()).toHaveValue("600");
    await recipient.goto("/request/#materials?bricks=800&unknown=2");
    await expect(recipient.getByRole("main").getByRole("alert")).toContainText("could not be opened");
    await expect(quantities).toHaveCount(1);
    await expect(quantities).toHaveValue("");
  } finally { await homeowner.close(); }
});
