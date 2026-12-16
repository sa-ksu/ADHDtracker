const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

test("package.json and version.json have matching version", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const ver = JSON.parse(fs.readFileSync(path.join(root, "version.json"), "utf8"));
  assert.equal(pkg.version, ver.version);
});

test("health-templates.json is valid and has age-scoped packs", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(root, "src/data/health-templates.json"), "utf8"));
  assert.ok(Array.isArray(raw.packs) && raw.packs.length >= 6);
  for (const pack of raw.packs) {
    assert.ok(pack.id && pack.title);
    assert.equal(typeof pack.minAge, "number");
    assert.equal(typeof pack.maxAge, "number");
    assert.ok(Array.isArray(pack.groups) && pack.groups.length > 0);
  }
});

test("www/index.html loads v2104-auth-fix and v2105-full-update", () => {
  const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
  assert.ok(html.includes('js/v2104-auth-fix.js'));
  assert.ok(html.includes('js/v2105-full-update.js'));
});
