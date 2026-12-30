// Bake short-range ambient occlusion into the existing linear vertex colours.
// No extra textures, shadow maps or draw calls on a phone. Only for the packed
// Blender V4 accessor layout (float attributes and unsigned short indices).
import { Box3, Ray, Triangle, Vector3 } from "three";

export function bake(gltf, file, start) {
  const primitives = gltf.meshes[0].primitives;
  function read(id, Type, stride) {
    const a = gltf.accessors[id], view = gltf.bufferViews[a.bufferView];
    if (view.byteStride || a.componentType !== (Type === Float32Array ? 5126 : 5123)) {
      throw Error("Re-export the non-interleaved Blender V4 preview");
    }
    return new Type(file.buffer, file.byteOffset + start + view.byteOffset + (a.byteOffset || 0), a.count * stride);
  }
  const triangles = [];
  const parts = primitives.map(({ attributes, indices }) => {
    const positions = read(attributes.POSITION, Float32Array, 3);
    const normals = read(attributes.NORMAL, Float32Array, 3);
    const colors = read(attributes.COLOR_0, Uint16Array, 4);
    const vertices = Array.from({ length: positions.length / 3 }, (_, i) =>
      new Vector3().fromArray(positions, i * 3));
    const ids = read(indices, Uint16Array, 1);
    for (let i = 0; i < ids.length; i += 3) {
      const tri = new Triangle(vertices[ids[i]], vertices[ids[i + 1]], vertices[ids[i + 2]]);
      triangles.push({ tri, center: tri.getMidpoint(new Vector3()) });
    }
    return { vertices, normals, colors };
  });

  function tree(faces) {
    const box = new Box3();
    for (const { tri } of faces) box.expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);
    if (faces.length <= 8) return { box, faces };
    const { x, y, z } = box.getSize(new Vector3());
    const axis = x > y && x > z ? "x" : y > z ? "y" : "z";
    faces.sort((a, b) => a.center[axis] - b.center[axis]);
    const mid = faces.length >> 1;
    return { box, left: tree(faces.slice(0, mid)), right: tree(faces.slice(mid)) };
  }
  const root = tree(triangles);
  const ray = new Ray(), hit = new Vector3(), normal = new Vector3();
  const radius = 0.034;
  function blocked(node) {
    if (!node.box.containsPoint(ray.origin) &&
        (!ray.intersectBox(node.box, hit) || hit.distanceToSquared(ray.origin) > radius ** 2)) return false;
    if (!node.faces) return blocked(node.left) || blocked(node.right);
    for (const { tri } of node.faces) {
      if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hit) &&
          hit.distanceToSquared(ray.origin) <= radius ** 2) return true;
    }
    return false;
  }
  const rays = Array.from({ length: 128 }, (_, i) => {
    const y = (i + 0.5) / 64 - 1;
    const r = Math.sqrt(1 - y*y), angle = i * 2.39996323;
    return new Vector3(r*Math.cos(angle), y, r*Math.sin(angle));
  });
  function illumination(p, normal) {
      ray.origin.copy(p).addScaledVector(normal, 0.00042);
      let total = 0, occluded = 0;
      for (const dir of rays) {
        const cosine = dir.dot(normal);
        if (cosine <= 0.01) continue;
        const weight = cosine * (1 + 0.42 * dir.y);
        total += weight;
        ray.direction.copy(dir);
        if (blocked(root)) occluded += weight;
      }
      return 1 - 0.79 * occluded / Math.max(1, total);
  }
  for (const { vertices, normals, colors } of parts) {
    vertices.forEach((p, i) => {
      normal.fromArray(normals, i * 3);
      let light = illumination(p, normal);
      // The mirrored orange tabs and collar have opposite winding and the
      // renderer uses both sides. Bake the exposed side of those panels.
      if (p.y > 0.54 && colors[i * 4] > colors[i * 4 + 2] * 2) {
        light = Math.max(light, illumination(p, normal.negate()));
      }
      for (let c = i * 4; c < i * 4 + 3; ++c) colors[c] = Math.round(colors[c] * light);
    });
  }
}
