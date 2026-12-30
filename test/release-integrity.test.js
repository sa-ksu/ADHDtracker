const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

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

test("legacy patch folders and versioned scripts are removed", () => {
  assert.equal(fs.existsSync(path.join(root, "src/legacy")), false);
  assert.equal(fs.existsSync(path.join(root, "src/services/features")), false);
  assert.equal(fs.existsSync(path.join(root, "www/js/legacy-patches.js")), false);
  const wwwJs = fs.readdirSync(path.join(root, "www/js"));
  assert.deepEqual(wwwJs.sort(), ["app-services.js", "bundled.js", "core.js", "services.js"]);
});

test("www/index.html loads the 4 clean bundles only", () => {
  const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
  for (const bundle of ["js/services.js", "js/bundled.js", "js/core.js", "js/app-services.js"]) {
    assert.ok(html.includes(bundle), `missing ${bundle}`);
  }
  assert.equal(/js\/v2\d+/.test(html), false);
});

test("www/index.html preserves all core modal dialogs", () => {
  const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
  for (const id of ["modal-settings", "modal-onboarding", "modal-vault-item", "modal-med-file-view", "modal-butler-chat"]) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id} in www/index.html`);
  }
});

test("APP_VERSION in cloud-sync.js, www/index.html and build-apk.yml match package.json", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const v = pkg.version;
  const syncJs = fs.readFileSync(path.join(root, "src/services/sync/cloud-sync.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
  const wf = fs.readFileSync(path.join(root, ".github/workflows/build-apk.yml"), "utf8");
  assert.ok(syncJs.includes(`const APP_VERSION = "${v}"`), "APP_VERSION mismatch in cloud-sync.js");
  assert.ok(html.includes(`Версия v${v}`), "Version label mismatch in www/index.html");
  assert.ok(wf.includes("versionName \\\"" + v + "\\\"") || wf.includes("versionName \"" + v + "\""), "versionName mismatch in build-apk.yml");
});

test("Profile removes duplicate reminders tab and wires Helper, App Settings and KBZHU modals", () => {
  const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
  assert.equal(html.includes('id="set-tab-reminders"'), false);
  assert.equal(html.includes('id="set-pane-reminders"'), false);
  for (const id of ["btn-clear-personal-data", "body-mod-workouts", "modal-workouts", "kb-workout-mode", "modal-rhythms", "modal-birthdays", "sr-start-date", "ws-birthday-select", "food-screen-dish-builder", "food-screen-dish-log", "modal-reschedule-task", "cal-marks-drawer", "modal-today-order", "modal-day-plan", "nt-remind-before", "planner-day-title", "cycle-delay-prompt", "nt-bulk-text", "med-edit-id", "sel-day-boundary-hour", "boot-loader", "btn-save-task-more", "rec-time", "update-card-dot", "set-tab-helper", "set-pane-helper", "modal-app-settings", "modal-kbzhu", "modal-finance-budget", "modal-farm-bonus"]) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id} in www/index.html`);
  }
});

test("all 4 built bundles parse cleanly as valid JavaScript without syntax errors", () => {
  for (const name of ["services.js", "bundled.js", "core.js", "app-services.js"]) {
    const code = fs.readFileSync(path.join(root, "www/js", name), "utf8");
    new vm.Script(code, { filename: name });
    assert.equal(code.includes("window._window"), false, `malformed window._window in ${name}`);
  }
});
