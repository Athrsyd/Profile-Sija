// Rebuild just the two browser assets after editing Rust or re-exporting V4.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bake } from "./bake.mjs";

const local = (path) => fileURLToPath(new URL(path, import.meta.url));
const target = "wasm32-unknown-unknown";
const out = local("../public/wp/");
mkdirSync(out, { recursive: true });
const rustupCargo = join(homedir(), ".cargo", "bin", process.platform === "win32" ? "cargo.exe" : "cargo");
const cargo = process.env.CARGO || (existsSync(rustupCargo) ? rustupCargo : "cargo");
execFileSync(cargo, ["build", "--release", "--locked", "--target", target, "--target-dir", "target"], {
  cwd: local("rust-core/"), stdio: "inherit",
});
copyFileSync(local(`rust-core/target/${target}/release/wearpack_core.wasm`), out + "wearpack_core.wasm");

if (!process.argv.includes("--rust-only")) repackGarment();

function repackGarment() {
  // Repack the embedded texture, removing even the unused bytes of the original name.
  const input = readFileSync(local("../blender/SMKN26/Wearpack-SMKN26-V4.glb"));
  const jsonEnd = 20 + input.readUInt32LE(12);
  const gltf = JSON.parse(input.subarray(20, jsonEnd));
  bake(gltf, input, jsonEnd + 8);
  const tag = gltf.materials.find((m) => m.name === "Embroidery | name");
  const image = gltf.images[gltf.textures[tag.pbrMetallicRoughness.baseColorTexture.index].source];
  image.name = "YOUR NAME";
  image.mimeType = "image/png";
  delete tag.alphaMode;
  const views = [];
  let offset = 0;
  for (const [i, view] of gltf.bufferViews.entries()) {
    const start = jsonEnd + 8 + (view.byteOffset ?? 0);
    const bytes = i === image.bufferView
      ? readFileSync(local("assets/your-name.png"))
      : input.subarray(start, start + view.byteLength);
    view.byteLength = bytes.length;
    view.byteOffset = offset;
    const padding = (4 - bytes.length % 4) % 4;
    views.push(bytes, Buffer.alloc(padding));
    offset += bytes.length + padding;
  }
  gltf.buffers[0].byteLength = offset;
  function chunk(type, data) {
    const padding = (4 - data.length % 4) % 4;
    const header = Buffer.alloc(8);
    header.writeUInt32LE(data.length + padding);
    header.write(type, 4);
    return Buffer.concat([header, data, Buffer.alloc(padding, 32)]);
  }
  const output = Buffer.concat([
    input.subarray(0, 12),
    chunk("JSON", Buffer.from(JSON.stringify(gltf))),
    chunk("BIN", Buffer.concat(views)),
  ]);
  output.writeUInt32LE(output.length, 8);
  writeFileSync(out + "wearpack-v4.glb", output);
}

// Keep the client cache in sync even when asset filenames stay the same.
const hash = file => createHash("sha256").update(readFileSync(out + file)).digest("hex");
writeFileSync(local("assetHashes.json"), JSON.stringify({
  garment: hash("wearpack-v4.glb"),
  core: hash("wearpack_core.wasm"),
}, null, 2) + "\n");
