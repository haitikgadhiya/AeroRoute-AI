import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  const button = name => page.getByRole("button", { name, exact: true });
  const capture = name => page.screenshot({ path: "../docs/screenshots/" + name + ".png" });
  await page.goto("http://127.0.0.1:5173");
  await page.getByText("backend online").waitFor();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1500);
  await capture("dashboard");
  await page.getByLabel("Generations").fill("3");
  await button("Optimize").click();
  await button("Download JSON").waitFor({ timeout: 90000 });
  await page.waitForTimeout(1500);
  await capture("results");
  const download = page.waitForEvent("download");
  await button("Download JSON").click();
  const result = JSON.parse(await readFile(await (await download).path(), "utf8"));
  assert.equal(result.selected_route.metrics.feasible, true);
  console.log(result.job_id, result.routes.length, result.stats);
  await button("Simulate changing wind").click();
  await page.getByText(/Re-evaluated current route/).waitFor();
  await button("Replan").click();
  await page.getByText(/Weather impact/).waitFor({ timeout: 90000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
