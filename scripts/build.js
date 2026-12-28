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
  read("src/data/curated-movies.js"),
  read("src/data/activities.js")
].join("\n"));

write("www/js/core.js", [
  "00-utils.js",
  "01-themes.js",
  "02-state.js",
  "03-themes-engine.js",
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
  "20-extras.js",
  "21-onboarding.js"
].map((name) => read("src/domains/" + name)).join("\n"));

write("www/js/app-services.js", [
  read("src/services/native/bridge.js"),
  read("src/services/pedometer/pedometer.js"),
  read("src/services/sync/cloud-sync.js"),
  read("src/services/auth/auth.js"),
  read("src/services/vault/crypto.js"),
  read("src/services/reader/formats.js"),
  read("src/services/reader/foreign.js"),
  read("src/services/ui/color-picker.js"),
  read("src/services/health/cycle-and-meds.js"),
  read("src/services/health/medical-files.js"),
  read("src/services/health/workouts.js"),
  read("src/services/health/dishes.js"),
  read("src/services/calendar/rhythms-and-birthdays.js"),
  read("src/services/calendar/day-plan-modal.js"),
  read("src/services/helpers/ai-assistant.js"),
  read("src/services/ui/ux-enhancements.js")
].join("\n"));

write("www/data/health-templates.json", read("src/data/health-templates.json"));

console.log("built www/js from src");
