const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8").replace(/^\uFEFF/, "").replace(/\s+$/, "") + "\n";
}

function write(rel, text) {
  const dest = path.join(root, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
}

write("www/js/services.js", [
  read("src/services/state/store.js"),
  read("src/services/state/persist.js"),
  read("src/services/sync/policy.js"),
  read("src/services/today/screen.js"),
  read("src/services/ui/dialogs.js")
].join("\n"));

write("www/js/bundled.js", [
  read("src/data/bundled.js"),
  read("src/data/grammar-db.js"),
  read("src/data/curated-movies.js")
].join("\n"));

write("www/js/core.js", [
  "00-utils.js",
  "01-themes.js",
  "03-state.js",
  "02-themes-engine.js",
  "04-points.js",
  "05-helpers.js",
  "06-today.js",
  "07-recurring.js",
  "08-calendar.js",
  "09-notes.js",
  "10-farm.js",
  "11-study.js",
  "12-words.js",
  "13-grammar.js",
  "14-library.js",
  "15-reader.js",
  "16-body.js",
  "17-finance.js",
  "18-compass.js",
  "19-profile.js",
  "20-extras.js"
].map((name) => read("src/legacy/domains/" + name)).join("\n"));

write("www/js/onboarding.js", read("src/legacy/onboarding.js"));

write("www/js/app-services.js", [
  read("src/services/native/bridge.js"),
  read("src/services/pedometer/pedometer.js"),
  read("src/services/sync/cloud-sync.js")
].join("\n"));

const copies = [
  ["src/legacy/v207-core.js", "www/js/v207-core.js"],
  ["src/legacy/v208-vault-crypto.js", "www/js/v208-vault-crypto.js"],
  ["src/legacy/v208-reader-formats.js", "www/js/v208-reader-formats.js"],
  ["src/legacy/v209-reader-foreign.js", "www/js/v209-reader-foreign.js"],
  ["src/legacy/v210-polish.js", "www/js/v210-polish.js"],
  ["src/legacy/v2101-ui-polish.js", "www/js/v2101-ui-polish.js"],
  ["src/legacy/v2102-user-fixes.js", "www/js/v2102-user-fixes.js"],
  ["src/legacy/v2103-sync-and-today.js", "www/js/v2103-sync-and-today.js"],
  ["src/services/auth/auth-fix.js", "www/js/v2104-auth-fix.js"],
  ["src/services/features/v2105-update.js", "www/js/v2105-full-update.js"],
  ["src/data/health-templates.json", "www/data/health-templates.json"]
];
for (const [from, to] of copies) write(to, read(from));

console.log("built www/js from src");
