const test = require("node:test");
const assert = require("node:assert/strict");
const sync = require("../src/services/sync/policy.js");

test("empty cloud is a push", () => {
  assert.equal(sync.decide({ cloudHasState: false, cloudTs: 0, localTs: 5, localHasData: true }), "push");
});

test("both sides with data are merged", () => {
  assert.equal(sync.decide({ cloudHasState: true, cloudTs: 20, localTs: 10, localHasData: true }), "merge");
  assert.equal(sync.decide({ cloudHasState: true, cloudTs: 10, localTs: 20, localHasData: true }), "merge");
});

test("cloud wins when this device has no meaningful data", () => {
  assert.equal(sync.decide({ cloudHasState: true, cloudTs: 10, localTs: 20, localHasData: false }), "pull");
});

test("meaningful data is tasks, money, points or a finished onboarding", () => {
  assert.equal(sync.hasMeaningfulLocalData(null), false);
  assert.equal(sync.hasMeaningfulLocalData({ tasks: [], points: 0 }), false);
  assert.equal(sync.hasMeaningfulLocalData({ tasks: [{}] }), true);
  assert.equal(sync.hasMeaningfulLocalData({ transactions: [{}] }), true);
  assert.equal(sync.hasMeaningfulLocalData({ points: 2 }), true);
  assert.equal(sync.hasMeaningfulLocalData({ onboardingCompleted: true }), true);
});

test("cloud payload drops local-only blobs and locks the vault", () => {
  const payload = sync.sanitizeCloudPayload({
    tasks: [1],
    snapshots: { a: 1 },
    readerBooks: [2],
    medicalFiles: [3],
    vaultItems: [{ secret: "pin" }],
    vaultEncrypted: { ct: "cipher" },
    profile: { bio: "private", name: "Ann" }
  }, 100);
  assert.deepEqual(payload.tasks, [1]);
  assert.equal(payload.snapshots, undefined);
  assert.equal(payload.readerBooks, undefined);
  assert.equal(payload.medicalFiles, undefined);
  assert.deepEqual(payload.vaultItems, []);
  assert.equal(payload.profile.bio, "");
  assert.equal(payload.profile.name, "Ann");
  assert.equal(payload._updatedAt, 100);
});

test("unencrypted vault stays in the cloud payload", () => {
  const payload = sync.sanitizeCloudPayload({
    vaultItems: [{ secret: "note" }],
    profile: { bio: "about" }
  }, 1);
  assert.equal(payload.vaultItems[0].secret, "note");
  assert.equal(payload.profile.bio, "about");
});

test("merge keeps tasks that exist only on one device", () => {
  const merged = sync.mergeStates(
    { tasks: [{ id: 1, name: "local" }], points: 1, pointsLog: [], readerBooks: [{ id: "book" }] },
    { tasks: [{ id: 2, name: "cloud" }], points: 4, pointsLog: [], theme: "slate" },
    10,
    20
  );
  assert.deepEqual(merged.tasks.map((task) => task.id).sort(), [1, 2]);
  assert.equal(merged.theme, "slate");
  assert.equal(merged.readerBooks[0].id, "book");
});

test("merge drops a task deleted on the newer device", () => {
  const local = { tasks: [{ id: 1, name: "keep" }, { id: 2, name: "gone" }], points: 0, pointsLog: [] };
  sync.noteDeleted(local, "tasks", 2, 50);
  const merged = sync.mergeStates(local, { tasks: [{ id: 2, name: "gone" }], points: 0, pointsLog: [] }, 50, 10);
  assert.deepEqual(merged.tasks.map((task) => task.id), [1]);
});

test("merge adds points earned only on the older device", () => {
  const merged = sync.mergeStates(
    { points: 5, pointsLog: [{ id: "a", type: "earn", pts: 5 }], tasks: [] },
    { points: 3, pointsLog: [{ id: "b", type: "earn", pts: 3 }], tasks: [] },
    10,
    20
  );
  assert.equal(merged.points, 8);
  assert.equal(merged.pointsLog.length, 2);
});
