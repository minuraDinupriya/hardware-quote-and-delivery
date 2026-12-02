import { expect, test } from "@playwright/test";
import { configuredShopOrigin } from "../lib/shop-origin.mjs";

test("accepts a public shop origin and leaves local demos on the current host", () => {
  expect(configuredShopOrigin(undefined)).toBe("");
  expect(configuredShopOrigin("   ")).toBe("");
  expect(configuredShopOrigin(" https://Shop.example:8443/ ")).toBe("https://shop.example:8443");
});

test("rejects unusable public quote origins at build time", () => {
  for (const origin of ["shop.example", "http://shop.example", "https://shop.example/quote/",
    "https://user@shop.example", "https://shop.example/?query", "https://shop.example/#fragment"]) {
    expect(() => configuredShopOrigin(origin)).toThrow("NEXT_PUBLIC_SHOP_ORIGIN");
  }
});
