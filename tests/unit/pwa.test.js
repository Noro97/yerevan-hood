import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

/** Reads a PNG file's IHDR width and height and validates its 8-byte PNG signature. */
function parsePngSize(buf) {
  assert.ok(buf.length >= 24, "PNG buffer too small");
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    assert.equal(buf[i], sig[i], `Invalid PNG signature byte ${i}`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function assertExactCasedFileExists(absPath) {
  const entries = await readdir(dirname(absPath));
  assert.ok(
    entries.includes(basename(absPath)),
    `Expected exact-cased file ${absPath} on disk`,
  );
}

async function verifyManifest(relManifestPath, expectedDisplayModes) {
  const manifestPath = resolve(ROOT, relManifestPath);
  const baseDir = dirname(manifestPath);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

  assert.ok(manifest.name && manifest.name.length > 0, `${relManifestPath}: missing name`);
  assert.ok(manifest.short_name && manifest.short_name.length > 0, `${relManifestPath}: missing short_name`);
  assert.ok(manifest.start_url, `${relManifestPath}: missing start_url`);
  assert.ok(manifest.scope, `${relManifestPath}: missing scope`);
  assert.ok(
    expectedDisplayModes.includes(manifest.display),
    `${relManifestPath}: display=${manifest.display} not in ${expectedDisplayModes.join(", ")}`,
  );
  assert.ok(manifest.background_color, `${relManifestPath}: missing background_color`);
  assert.ok(manifest.theme_color, `${relManifestPath}: missing theme_color`);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, `${relManifestPath}: missing icons`);

  const pngSizes = new Set();
  for (const icon of manifest.icons) {
    assert.notEqual(
      icon.purpose,
      "any maskable",
      `${relManifestPath}: split "any" and "maskable" into separate icon entries`,
    );
    const iconFile = resolve(baseDir, icon.src);
    await assertExactCasedFileExists(iconFile);
    if (icon.type === "image/png") {
      const { width, height } = parsePngSize(await readFile(iconFile));
      assert.equal(
        `${width}x${height}`,
        icon.sizes,
        `${relManifestPath}: ${icon.src} actual size ${width}x${height} !== declared ${icon.sizes}`,
      );
      pngSizes.add(icon.sizes);
    }
  }
  assert.ok(pngSizes.has("192x192"), `${relManifestPath}: missing 192x192 PNG icon`);
  assert.ok(pngSizes.has("512x512"), `${relManifestPath}: missing 512x512 PNG icon`);
}

describe("PWA manifests, icons, meta tags & Service Worker", () => {
  it("root manifest.webmanifest is valid with exact-cased 192x192 and 512x512 PNG icons", async () => {
    await verifyManifest("manifest.webmanifest", ["standalone", "fullscreen"]);
  });

  it("pad/manifest.webmanifest is valid with exact-cased 192x192 and 512x512 PNG icons", async () => {
    await verifyManifest("pad/manifest.webmanifest", ["standalone", "fullscreen"]);
  });

  it("index.html links manifest, Apple/macOS meta tags, and existing 180x180 apple-touch-icon", async () => {
    const html = await readFile(resolve(ROOT, "index.html"), "utf8");
    assert.match(html, /<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"/);
    assert.match(html, /<meta\s+name="theme-color"\s+content="#120d1d"/);
    assert.match(html, /<meta\s+name="apple-mobile-web-app-capable"\s+content="yes"/);
    assert.match(html, /<meta\s+name="apple-mobile-web-app-title"\s+content="Yerevan Hood"/);
    assert.match(html, /<meta\s+name="apple-mobile-web-app-status-bar-style"\s+content="black-translucent"/);
    assert.match(html, /<link\s+rel="apple-touch-icon"\s+sizes="180x180"\s+href="\.\/assets\/icons\/apple-touch-icon\.png"/);

    const appleIcon = resolve(ROOT, "assets/icons/apple-touch-icon.png");
    await assertExactCasedFileExists(appleIcon);
    const { width, height } = parsePngSize(await readFile(appleIcon));
    assert.equal(`${width}x${height}`, "180x180");
  });

  it("sw.js exists and src/main.js registers it outside ?test mode", async () => {
    await assertExactCasedFileExists(resolve(ROOT, "sw.js"));
    const mainJs = await readFile(resolve(ROOT, "src/main.js"), "utf8");
    assert.match(mainJs, /serviceWorker\.register\("\.\/sw\.js"/);
    assert.match(mainJs, /if\s*\(isTest\)/);
  });
});
