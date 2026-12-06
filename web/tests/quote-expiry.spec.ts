import { expect, test } from "@playwright/test";

const expired = { status: 404, json: { message: "This quote link is invalid or has expired." } };
const quote = {
  reference: "WH-00123", stage: "QUOTED", scheduled: null,
  proposed: { day: "2027-01-07", start: "09:00", end: "10:00" },
  bill: { items: [{ name: "Bricks", quantity: 10, unit: "pieces", unitPrice: 50, amount: 500 }],
    subtotal: 500, deliveryFee: 100, total: 600 },
};

for (const action of ["Refresh quote", "Accept quote"]) {
  test(`an open quote expires on ${action}`, async ({ page }) => {
    await page.route("**/api/customer/quote", route => route.fulfill({ json: quote }));
    await page.goto("/quote/#fictional-link");
    const main = page.getByRole("main");
    await expect(main.getByRole("region", { name: "Delivered price" })).toBeVisible();
    const endpoint = action === "Refresh quote" ? "quote" : "accept";
    await page.route("**/api/customer/" + endpoint, route => route.fulfill(expired));
    await main.getByRole("button", { name: action }).click();
    await expect(main.getByRole("alert")).toContainText("has expired");
    await expect(main.getByText(quote.reference)).toHaveCount(0);
    await expect(main.getByRole("region", { name: "Delivered price" })).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Accept quote" })).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Share material list" })).toHaveCount(0);
  });
}

test("refresh recovers after a temporary connection failure", async ({ page }) => {
  await page.route("**/api/customer/quote", route => route.fulfill({ json: quote }));
  await page.goto("/quote/#fictional-link");
  const main = page.getByRole("main");
  const price = main.getByRole("region", { name: "Delivered price" });
  await expect(price).toBeVisible();
  await page.route("**/api/customer/quote", route => route.abort("failed"), { times: 1 });
  await main.getByRole("button", { name: "Refresh quote" }).click();
  await expect(main.getByRole("alert")).toContainText("retry");
  await expect(price).toHaveCount(0);
  await main.getByRole("button", { name: "Refresh quote" }).click();
  await expect(price).toBeVisible();
  await expect(main.getByRole("alert")).toHaveCount(0);
});
