import { expect, test } from "@playwright/test";

test("staff can open the photo submitted with a customer's quote request", async ({ page }) => {
  const password = process.env.E2E_STAFF_PASSWORD;
  if (!password) throw new Error("Set E2E_STAFF_PASSWORD to the test shop's staff password.");
  await page.setContent('<div style="width:240px;height:80px;background:white">Demo list: 800 bricks</div>');
  const photo = await page.getByText("Demo list: 800 bricks").screenshot({ scale: "css" });

  await page.goto("/request/#photo");
  await page.getByLabel("Choose a photo").setInputFiles({ name: "demo-list.png", mimeType: "image/png", buffer: photo });
  await page.getByRole("button", { name: "Continue to delivery details" }).click();
  await page.getByLabel("Your name").fill("Demo Photo Customer");
  await page.getByLabel("Phone number").fill("0770000000");
  await page.getByLabel("Delivery village or landmark").fill("Demo Lane");
  await page.getByLabel("Preferred delivery date").fill(new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Send quote request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  const reference = (await page.locator(".eyebrow").innerText()).trim();

  await page.goto("/staff/");
  await page.getByLabel("Username").fill(process.env.E2E_STAFF_USER ?? "owner");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(reference) }).click();
  const popup = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open customer’s handwritten material list" }).click();
  const savedPhoto = await popup;
  const image = savedPhoto.locator("img");
  await expect(image).toHaveJSProperty("naturalWidth", 240);
  await expect(image).toHaveJSProperty("naturalHeight", 80);
});

test("a customer can recover from an invalid replacement photo", async ({ page }) => {
  await page.goto("/request/#photo");
  const photo = {
    name: "list.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXkAAAAASUVORK5CYII=", "base64"),
  };
  const choose = page.getByLabel("Choose a photo");
  const preview = page.getByAltText("Preview of your material list");
  const next = page.getByRole("button", { name: "Continue to delivery details" });
  await choose.setInputFiles(photo);
  await expect(preview).toBeVisible();
  await page.getByLabel("Replace photo").setInputFiles({
    name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("bricks"),
  });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Choose a JPEG or PNG");
  await expect(choose).toHaveValue("");
  await expect(preview).toHaveCount(0);
  await expect(next).toBeDisabled();

  await choose.setInputFiles(photo);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(choose).toHaveValue("");
  await expect(next).toBeDisabled();
  await choose.setInputFiles(photo);
  await next.click();
  await expect(page.getByLabel("Your name")).toBeVisible();
});
