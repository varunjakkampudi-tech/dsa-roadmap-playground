const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function makeApp({ modelChange = false, confirm = () => true, beforeSave = () => {} } = {}) {
  const data = new Map();
  const timers = new Map();
  let latest = 0;
  let exported;
  let reloadCount = 0;
  const sandbox = vm.createContext({
    document: {
      addEventListener() {},
      body: { appendChild() {} },
      createElement() { return { click() {}, remove() {} }; },
    },
    Blob: class { constructor(parts) { exported = parts[0]; } },
    URL: { createObjectURL() { return "blob:fake"; } },
    FileReader: class {
      readAsText(file) { this.result = file.text; this.onload(); }
    },
    location: { reload() { reloadCount++; } },
    localStorage: {
      getItem(key) { return data.get(key) ?? null; },
      setItem(key, value) { beforeSave(); data.set(key, value); },
    },
    setTimeout(callback) { timers.set(++latest, callback); return latest; },
    clearTimeout(id) { timers.delete(id); },
    confirm,
  });
  sandbox.window = sandbox;
  for (const script of ["util", "StorageService", "AppController"]) {
    const source = readFileSync(path.resolve(__dirname, "../js", script + ".js"), "utf8");
    vm.runInContext(source, sandbox, { filename: script + ".js" });
  }

  const app = Object.create(sandbox.DSA.AppController.prototype);
  const problem = { id: "example", title: "Sample Problem" };
  const file = (slot) => sandbox.DSA.util.fileName(problem, slot);
  let value = "";
  app.current = problem;
  app.storage = new sandbox.DSA.StorageService();
  app.activeSlot = 1;
  app.editorView = {
    getValue: () => value,
    setValue(next) {
      value = next;
      // Monaco emits a synchronous content-change event; textarea fallback does not.
      if (modelChange) app._autosave(value);
    },
    setFile() {},
    focus() {},
  };
  for (const method of ["_renderTabs", "_renderPerf", "_updateCompleteBtn",
    "renderSidebar", "refreshProgress", "refreshStats"]) {
    app[method] = () => {};
  }
  app.toast = { show() {} };
  return {
    app,
    download: () => exported,
    reloads: () => reloadCount,
    persisted: () => data.get("dsa_playground_v2"),
    file,
    value: () => value,
    type(text) { value = text; app._autosave(text); },
    tick() {
      for (const [id, callback] of Array.from(timers)) {
        if (timers.delete(id)) callback();
      }
    },
  };
}

test("fallback editor reset does not let the pending draft return", () => {
  const { app, file, type, tick, value } = makeApp();
  type("draft waiting for autosave");
  app.resetCode();
  tick();
  assert.equal(app.storage.getCode(file(1)), undefined);
  assert.equal(value(), "");
});

test("closing the active tab discards its pending code even when its slot is reused", () => {
  const { app, file, type, tick, value } = makeApp();
  app.addSolution();
  type("pending deleted solution");
  app.removeSolution(2);
  tick();
  assert.equal(app.storage.getCode(file(2)), undefined);
  app.addSolution();
  assert.equal(app.activeSlot, 2);
  assert.equal(value(), "");
});

test("closing a different tab preserves current unsaved typing in Monaco", () => {
  const { app, file, type, tick, value } = makeApp({ modelChange: true });
  app.addSolution();
  type("keep this current solution");
  app.removeSolution(1);
  tick();
  assert.equal(value(), "keep this current solution");
  assert.equal(app.storage.getCode(file(2)), "keep this current solution");
});

test("switching tabs flushes the latest edit to its original slot", () => {
  const { app, file, type, tick, value } = makeApp({ modelChange: true });
  app.addSolution();
  type("slot two");
  app.switchSolution(1);
  type("slot one");
  tick();
  assert.equal(app.storage.getCode(file(2)), "slot two");
  assert.equal(app.storage.getCode(file(1)), "slot one");
  app.switchSolution(2);
  assert.equal(value(), "slot two");
});

test("reset all cancels pending writes and returns the UI to the first slot", () => {
  const { app, file, type, tick, value } = makeApp();
  app.addSolution();
  type("pending before full reset");
  app.resetAll();
  tick();
  assert.equal(app.activeSlot, 1);
  assert.equal(value(), "");
  assert.equal(app.storage.getCode(file(2)), undefined);
  type("fresh first slot");
  tick();
  assert.equal(app.storage.getCode(file(1)), "fresh first slot");
});

test("canceling a reset leaves the pending draft intact", () => {
  const { app, file, type, tick } = makeApp({ confirm: () => false });
  type("do not discard");
  app.resetAll();
  tick();
  assert.equal(app.storage.getCode(file(1)), "do not discard");
});


test("export includes the latest edit even before autosave fires", () => {
  const { app, file, type, download } = makeApp();
  type("include this pending draft");
  app._exportProgress();
  assert.equal(JSON.parse(download()).code[file(1)], "include this pending draft");
});

test("verified import replaces the pending draft without a later stale write", () => {
  const { app, file, type, tick, reloads } = makeApp();
  type("old unsaved draft");
  const text = JSON.stringify({ code: { [file(1)]: "from backup" } });
  app._importProgress({ target: { files: [{ text }], value: "backup.json" } });
  app._persistCode(); // beforeunload
  tick();
  assert.equal(reloads(), 1);
  assert.equal(app.storage.getCode(file(1)), "from backup");
});

test("an invalid import does not clear the pending draft", () => {
  const { app, file, type, tick, reloads } = makeApp();
  type("keep this draft when import fails");
  app._importProgress({ target: { files: [{ text: "invalid JSON" }], value: "bad.json" } });
  tick();
  assert.equal(reloads(), 0);
  assert.equal(app.storage.getCode(file(1)), "keep this draft when import fails");
});


test("wrong-shaped backup fields cannot replace saved progress or reload", () => {
  const { app, file, type, tick, reloads } = makeApp();
  type("existing draft");
  tick();
  app.storage.toggleComplete("problem");
  const previous = app.storage.exportState();
  for (const backup of [[], {}, { unrelated: true }, { code: null }, { solutions: { problem: "bad" } }, { xp: "5" }]) {
    app._importProgress({ target: { files: [{ text: JSON.stringify(backup) }], value: "bad.json" } });
    assert.equal(reloads(), 0);
    assert.equal(app.storage.exportState(), previous);
  }
  assert.equal(app.storage.getCode(file(1)), "existing draft");
});

test("backup round trip preserves active solutions, time and completed work", () => {
  const source = makeApp();
  const destination = makeApp();
  source.app.addSolution();
  source.type("second slot");
  source.tick();
  source.app.storage.toggleComplete("example");
  source.app.storage.awardXp("example", 10);
  source.app.storage.setTime("example", 2, 0.25);
  const text = source.app.storage.exportState();
  destination.app._importProgress({ target: { files: [{ text }], value: "ok.json" } });
  assert.equal(destination.reloads(), 1);
  assert.equal(destination.app.storage.exportState(), text);
});

test("an import that browser storage cannot save does not replace the session", () => {
  let rejectWrite = false;
  const { app, file, type, tick, reloads, persisted } = makeApp({
    beforeSave() { if (rejectWrite) throw new Error("Storage quota exceeded"); },
  });
  type("existing draft");
  tick();
  const before = app.storage.exportState();
  rejectWrite = true;
  const text = JSON.stringify({ code: { [file(1)]: "invalid write" } });
  app._importProgress({ target: { files: [{ text }], value: "quota.json" } });
  assert.equal(reloads(), 0);
  assert.equal(app.storage.exportState(), before);
  assert.deepEqual(JSON.parse(persisted()), JSON.parse(before));
});

test("an asynchronous format can only replace the current editor revision", async () => {
  const events = new Map();
  const jobs = [];
  const changes = [];
  const textarea = {
    setAttribute() {},
    addEventListener(name, callback) { events.set(name, callback); },
  };
  const sandbox = vm.createContext({
    document: { createElement: () => textarea },
    prettier: { format: (code) => new Promise((resolve, reject) => jobs.push({ code, resolve, reject })) },
    prettierPlugins: {},
  });
  sandbox.window = sandbox;
  vm.runInContext(readFileSync(path.resolve(__dirname, "../js/MonacoEditor.js"), "utf8"), sandbox);
  const host = { innerHTML: "", appendChild() {} };
  const editor = new sandbox.DSA.MonacoEditor(host, { textContent: "" }, {
    onChange: (text) => changes.push(text),
  });
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  editor.setEnabled(true);
  editor.setFile("first.js");
  editor.setValue("a");
  editor.format();
  assert.equal(jobs[0].code, "a");
  editor.setFile("second.js");
  editor.setValue("b");
  jobs.shift().resolve("obsolete first");
  await flush();
  assert.equal(editor.getValue(), "b");
  assert.deepEqual(changes, []);

  editor.format();
  textarea.value = "edited";
  events.get("input")();
  jobs.shift().resolve("obsolete edit");
  await flush();
  assert.equal(editor.getValue(), "edited");

  editor.format();
  textarea.selectionStart = textarea.selectionEnd = 0;
  events.get("keydown")({ key: "Tab", preventDefault() {} });
  jobs.shift().resolve("obsolete indent");
  await flush();
  assert.equal(editor.getValue(), "    edited");
  assert.deepEqual(changes, ["edited", "    edited"]);

  editor.format();
  editor.format();
  jobs.pop().resolve("formatted\n");
  await flush();
  jobs.shift().resolve("out-of-order");
  await flush();
  assert.equal(editor.getValue(), "formatted");

  let fallbacks = 0;
  editor._monacoFormat = () => fallbacks++;
  editor.format();
  editor.setValue("");
  jobs.shift().reject(new Error("stale formatter failure"));
  await flush();
  assert.equal(fallbacks, 0);
  assert.equal(editor.getValue(), "");
  assert.deepEqual(changes, ["edited", "    edited", "formatted"]);
});
