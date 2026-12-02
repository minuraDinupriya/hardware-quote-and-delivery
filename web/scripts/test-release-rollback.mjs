import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { request } from "@playwright/test";

const [previous, candidate] = process.argv.slice(2);
if (!previous || !candidate) throw new Error("Pass the previous and candidate local app image references.");

const project = "shop-rollback-" + randomUUID();
const root = fileURLToPath(new URL("../../", import.meta.url));
const env = {
  ...process.env, COMPOSE_DISABLE_ENV_FILE: "1", SHOP_APP_IMAGE: previous, SHOP_HTTP_PORT: "0",
  DB_PASSWORD: randomBytes(24).toString("hex"), STAFF_USER: "owner", STAFF_PASSWORD: randomBytes(24).toString("hex"),
  QUOTE_LINK_SECRET: randomBytes(32).toString("hex"), SECURE_COOKIES: "false",
};

function docker(...args) {
  return execFileSync("docker", args, { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}
function compose(...args) {
  return docker("compose", "-p", project, "-f", "compose.yaml", "-f", "compose.release.yaml", ...args);
}

const imageId = image => docker("image", "inspect", "--format", "{{.Id}}", image);
const previousId = imageId(previous);
const candidateId = imageId(candidate);
assert.notEqual(previousId, candidateId, "Supply two distinct release images.");

function replaceApp(image, expectedId) {
  env.SHOP_APP_IMAGE = image;
  compose("up", "-d", "--no-deps", "--no-build", "--pull", "never", "--force-recreate", "app");
  const id = compose("ps", "-a", "-q", "app");
  assert.equal(docker("inspect", "--format", "{{.Image}}", id), expectedId);
  return id;
}

async function ready(image, expectedId) {
  const id = replaceApp(image, expectedId);
  const baseURL = "http://" + compose("port", "app", "8080");
  for (let attempt = 0; attempt < 90; attempt++) {
    const response = await fetch(baseURL + "/api/materials", { signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (response?.ok) return request.newContext({ baseURL, timeout: 10000 });
    assert.equal(docker("inspect", "--format", "{{.State.Running}}", id), "true", "App exited before serving the catalogue.");
    await sleep(1000);
  }
  throw new Error("Catalogue did not become ready.");
}

async function get(api, path, headers = {}) {
  const response = await api.get(path, { headers });
  assert.equal(response.status(), 200, path);
  return response.json();
}
async function post(api, path, options = {}, extraHeaders = {}) {
  const { csrf } = await get(api, "/api/session");
  const response = await api.post(path, { ...options, headers: { ...extraHeaders, "X-CSRF-TOKEN": csrf } });
  assert.ok(response.ok(), `${path} returned ${response.status()}`);
  return response;
}
async function signIn(api) {
  await post(api, "/api/staff/login", { form: { username: env.STAFF_USER, password: env.STAFF_PASSWORD } });
}

// Exercise the same database and signing key across three separate app containers.
const id = randomUUID();
const path = "/api/staff/requests/" + id;
const day = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
const slot = { day, start: "12:00", end: "13:00" };
const order = { key: id, name: "Demo Builder", phone: "0770000000", destination: "Demo Lane",
  preferredDate: day, items: [{ code: "bricks", quantity: 800 }] };

function cleanup() { compose("down", "--volumes"); }
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => { cleanup(); process.exit(1); });
try {
  compose("up", "-d", "--wait", "--wait-timeout", "90", "db");
  const database = compose("ps", "-q", "db");
  const old = await ready(previous, previousId);
  const receipt = await post(old, "/api/requests", {
    multipart: { request: { name: "request.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(order)) } },
  });
  const { reference } = await receipt.json();
  await signIn(old);
  await post(old, path + "/quote", { data: { items: [{ code: "bricks", quantity: 800, unitPrice: 50 }], deliveryFee: 4000, proposed: slot } });
  const { token } = await get(old, path + "/link");
  await old.dispose();

  const headers = { "X-Quote-Token": token };
  const next = await ready(candidate, candidateId);
  await post(next, "/api/customer/accept", {}, headers);
  await signIn(next);
  await post(next, path + "/schedule", { data: slot });
  const booked = await get(next, "/api/customer/quote", headers);
  assert.equal(booked.reference, reference);
  assert.equal(booked.bill.total, 44000);
  assert.equal(booked.stage, "SCHEDULED");
  await next.dispose();

  // A misconfigured candidate must fail visibly before the previous image is selected.
  const signingKey = env.QUOTE_LINK_SECRET;
  env.QUOTE_LINK_SECRET = "drill-short-key";
  const failed = replaceApp(candidate, candidateId);
  for (let attempt = 0; attempt < 90 && docker("inspect", "--format", "{{.State.Running}}", failed) === "true"; attempt++) {
    await sleep(1000);
  }
  assert.equal(docker("inspect", "--format", "{{.State.Status}}", failed), "exited");
  assert.notEqual(docker("inspect", "--format", "{{.State.ExitCode}}", failed), "0");
  const logs = compose("logs", "--no-color", "app");
  assert.ok(logs.includes("Configure a random quote-link key"), "Expected a diagnostic for the invalid key.");
  for (const privateValue of [env.QUOTE_LINK_SECRET, signingKey, env.STAFF_PASSWORD, env.DB_PASSWORD, token]) {
    assert.ok(!logs.includes(privateValue), "Startup logs contained a private value.");
  }
  env.QUOTE_LINK_SECRET = signingKey;

  const reverted = await ready(previous, previousId);
  assert.deepEqual(await get(reverted, "/api/customer/quote", headers), booked);
  await signIn(reverted);
  const diary = await get(reverted, "/api/staff/deliveries?date=" + day);
  assert.equal(diary.length, 1);
  assert.equal(diary[0].request.reference, reference);
  assert.deepEqual(diary[0].slot, booked.scheduled);
  assert.equal(compose("ps", "-q", "db"), database);
  await reverted.dispose();
  console.log("Rollback verified. The original customer token, quoted price and booked delivery survived.");
} finally {
  cleanup();
}
