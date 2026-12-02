"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const build = require("../build.cjs");

async function run() {
  const tempDirectory = path.resolve(os.tmpdir());
  const root = await fs.mkdtemp(path.join(tempDirectory, "kinova-build-test-"));
  try {
    await fs.mkdir(path.join(root, "images"));
    await fs.writeFile(path.join(root, "index.html"), "<main>Test</main>");
    await fs.writeFile(path.join(root, "script.js"), '"use strict";');
    const logo = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    await fs.writeFile(path.join(root, "images/logo.jpg"), logo);
    // Без настоящего ключа: проверяем, что посторонние файлы не публикуются.
    await fs.writeFile(path.join(root, ".env.local"), "TEST_MARKER=not-a-secret");
    await build(root);
    const output = path.join(root, "dist");
    assert.deepEqual((await fs.readdir(output)).sort(), ["images", "index.html", "script.js"]);
    assert.deepEqual(await fs.readdir(path.join(output, "images")), ["logo.jpg"]);
    assert.deepEqual(await fs.readFile(path.join(output, "images/logo.jpg")), logo);
    await assert.rejects(fs.access(path.join(output, ".env.local")), { code: "ENOENT" });
    await build(root); // Повторная сборка также должна проходить.
    const unexpected = path.join(output, "styles.css");
    await fs.writeFile(unexpected, "legacy-output");
    await assert.rejects(build(root), /Unexpected output file/);
    assert.equal(await fs.readFile(unexpected, "utf8"), "legacy-output");
    await fs.unlink(unexpected);
    await fs.writeFile(path.join(output, "images/extra.txt"), "unexpected");
    await assert.rejects(build(root), /Unexpected output file/);
    const { createServer } = require("../server.cjs");
    const server = createServer();
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const response = await fetch(`${base}/images/logo.jpg`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/jpeg");
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await fs.readFile(path.join(__dirname, "../images/logo.jpg")));
      for (const name of ["styles.css", ".env.local", "server.cjs"]) {
        assert.equal((await fetch(`${base}/${name}`)).status, 404);
      }
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
    return "Проверки сборки пройдены: только разрешённые файлы и логотип, без старого CSS и посторонних файлов.";
  } finally {
    // Удаляем только созданный этим тестом каталог внутри временной папки.
    const resolved = path.resolve(root);
    assert.equal(path.dirname(resolved), tempDirectory);
    assert(path.basename(resolved).startsWith("kinova-build-test-"));
    await fs.rm(resolved, { recursive: true, force: true });
  }
}

module.exports = run;
