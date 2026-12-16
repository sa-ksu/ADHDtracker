const test = require("node:test");
const assert = require("node:assert/strict");
const store = require("../src/services/state/store.js");

test("daily snapshot drops books, medical files and nested snapshots", () => {
  const state = {
    tasks: [{ id: 1 }],
    readerBooks: [{ id: "book" }],
    medicalFiles: [{ id: "file" }],
    snapshots: { "2026-12-01": { tasks: [] } }
  };
  const snapshots = store.retainSnapshots(state, "2026-12-16", 7);
  assert.equal(snapshots["2026-12-16"].tasks[0].id, 1);
  assert.equal(snapshots["2026-12-16"].readerBooks, undefined);
  assert.equal(snapshots["2026-12-16"].medicalFiles, undefined);
  assert.equal(snapshots["2026-12-16"].snapshots, undefined);
  assert.deepEqual(state.readerBooks, [{ id: "book" }]);
});

test("snapshot retention keeps the seven newest days", () => {
  const snapshots = {};
  for (let day = 1; day <= 8; day++) snapshots["2026-12-0" + day] = { day };
  const state = { snapshots, tasks: [] };
  const next = store.retainSnapshots(state, "2026-12-09", 7);
  assert.equal(next["2026-12-01"], undefined);
  assert.equal(next["2026-12-02"], undefined);
  assert.equal(next["2026-12-03"].day, 3);
  assert.ok(next["2026-12-09"]);
  assert.equal(Object.keys(next).length, 7);
});

test("local mirror strips heavy fields before localStorage", () => {
  const mirror = store.localMirror({
    points: 3,
    readerBooks: [1],
    medicalFiles: [2],
    snapshots: { a: 1 }
  });
  assert.equal(mirror.points, 3);
  assert.equal(mirror.readerBooks, undefined);
  assert.equal(mirror.medicalFiles, undefined);
  assert.equal(mirror.snapshots, undefined);
});
