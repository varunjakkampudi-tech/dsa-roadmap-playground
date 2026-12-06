const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/CodeRunner.js"), "utf8");

function harness({ startupError = false, postError = false } = {}) {
  const calls = { revoked: [], terminated: 0, cleared: [], results: [] };
  let worker;
  let timeout;
  const DSA = {};
  vm.runInNewContext(source, {
    window: { DSA },
    DSA,
    Blob,
    URL: {
      createObjectURL: () => "blob:practice",
      revokeObjectURL: (url) => calls.revoked.push(url),
    },
    Worker: class {
      constructor() {
        if (startupError) throw new Error("worker unavailable");
        worker = this;
      }
      postMessage() {
        if (postError) throw new Error("post failed");
      }
      terminate() { calls.terminated += 1; }
    },
    setTimeout: (callback) => { timeout = callback; return 1; },
    clearTimeout: (id) => calls.cleared.push(id),
  });
  new DSA.CodeRunner().run("console.log(1)", (result) => calls.results.push(result));
  return { calls, worker, timeout };
}

for (const [name, settle, expected] of [
  ["result", (h) => h.worker.onmessage({ data: { ok: true } }), true],
  ["runtime failure", (h) => h.worker.onerror({ message: "runtime error" }), false],
  ["timeout", (h) => h.timeout(), false],
]) {
  test(name + " releases the worker and its URL exactly once", () => {
    const h = harness();
    settle(h);
    h.worker.onmessage({ data: { ok: true } });
    assert.deepEqual(h.calls.revoked, ["blob:practice"]);
    assert.deepEqual(h.calls.cleared, [1]);
    assert.equal(h.calls.terminated, 1);
    assert.equal(h.calls.results.length, 1);
    assert.equal(h.calls.results[0].ok, expected);
  });
}

test("worker creation failure revokes the allocated URL", () => {
  const h = harness({ startupError: true });
  assert.deepEqual(h.calls.revoked, ["blob:practice"]);
  assert.equal(h.calls.terminated, 0);
  assert.equal(h.calls.results[0].ok, false);
});

test("posting failure stops the timer and reports the error", () => {
  const h = harness({ postError: true });
  assert.deepEqual(h.calls.revoked, ["blob:practice"]);
  assert.deepEqual(h.calls.cleared, [1]);
  assert.equal(h.calls.terminated, 1);
  assert.equal(h.calls.results[0].ok, false);
});
