"use strict";

const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const base = "http://localhost:9080";
const slug = "designing-low-cost-production-portfolio";
const title = "Designing a low-cost production portfolio platform";

async function check() {
  assert.equal(process.env.GITHUB_ACTIONS, "true", "The check is only for the isolated CI stack");
  const article = base + "/blog/" + slug;
  const response = await fetch(article);
  const html = await response.text();
  assert.ok(!html.includes(title), "Withdrawn article must not appear in the initial response");
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  assert.ok(!sitemap.includes("/blog/" + slug), "Withdrawn article must not be in the sitemap");

  const browser = await chromium.launch();
  try {
    const noScript = await browser.newPage({ javaScriptEnabled: false });
    await noScript.goto(article);
    await noScript.getByRole("heading", { name: "Post not found", exact: true }).waitFor();
    await noScript.close();

    const unavailable = await browser.newPage();
    await unavailable.route("**/api/posts**", route => route.fulfill({ status: 503, json: {} }));
    await unavailable.goto(article);
    await unavailable.getByRole("heading", { name: "Writing is temporarily unavailable.", exact: true }).waitFor();
    assert.equal(await unavailable.getByRole("heading", { name: title, exact: true }).count(), 0);
    await unavailable.goto(base + "/blog");
    await unavailable.getByText("Writing is temporarily unavailable.", { exact: true }).waitFor();
    assert.equal(await unavailable.getByRole("link", { name: new RegExp(title, "i") }).count(), 0);
    await unavailable.close();
  } finally {
    await browser.close();
  }
  console.log("CMS withdrawal respected in HTML, sitemap, no-JS and JS with an unavailable API.");
}

check().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
