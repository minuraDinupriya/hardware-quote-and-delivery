import { expect, test } from "@playwright/test";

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
