// Coordinates are in metres, Z up. Each car's nose points along local −X.
const carOffset = 9.38;
const carSign = (car) => (car === "A" ? 1 : -1);
// Door geometry, platform gates, foot traffic and collision tests all use
// the same six centres, even when the other cab leads the train.
const saloonDoors = [-4.81, 0.36, 5.53];
const doorCenters = ["A", "B"]
  .flatMap((car) => saloonDoors.map((x) => (x - carOffset) * carSign(car)))
  .sort((a, b) => a - b);
function saloonDoorCenters() {
  return doorCenters;
}
function doorsPassable(t) {
  return (
    t.station.arrived &&
    !t.moving &&
    t.controls.door === "left" &&
    t.doorProgress === 1 &&
    !t.doorWarning
  );
}
function platformOffset(position) {
  return Math.round(position / 500) * 500 - position;
}
function drivingEnd(t) {
  return t.scenario === "passenger" ? t.assignedEnd : t.end;
}
const vec = (...v) => new THREE.Vector3(...v);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
function placeCar(group, car) {
  group.position.x = -carSign(car) * carOffset;
  group.rotation.z = car === "A" ? 0 : Math.PI;
  return group;
}

// The source mesh stops at the last gangway hoop. Each car carries one
// half of the flexible weather seal, ending exactly at the centre plane.
function fitRoofEquipment(blocks) {
  function cover(x, y, z, width, depth, height, rubber = false) {
    const shape = new THREE.RoundedBoxGeometry(width, depth, height, 1, 0.009);
    shape.translate(x, y, z);
    const pos = shape.attributes.position.array;
    const ns = Int8Array.from(shape.attributes.normal.array, (v) =>
      Math.round(v * 127),
    );
    const count = pos.length / 3;
    blocks.push({
      g: 39,
      p: 0,
      id: blocks.length,
      pos,
      ns,
      ix: Uint16Array.from({ length: count }, (_, i) => i),
      m: rubber ? 2 : 28,
      shadow: new Uint8Array(count).fill(235),
      color: rubber ? [54, 62, 67] : [180, 191, 193],
      attr: rubber ? [0, 180, 2] : [158, 125, 28],
      box: new THREE.Box3().setFromArray(pos),
    });
    shape.dispose();
  }
  // Keep the two fan decks above the crown while recessing their bases.
  for (const b of blocks) {
    if (b.g !== 38) continue;
    for (let i = 2; i < b.pos.length; i += 3) b.pos[i] -= 0.105;
    b.box.setFromArray(b.pos);
  }
  cover(9.035, 0, 3.97, 0.69, 1.96, 0.22, true);
  cover(8.75, 0, 4.105, 0.15, 2.04, 0.065);
  for (let i = 0; i < 6; i++)
    cover(8.86 + i * 0.093, 0, 4.085, 0.068, 1.97, 0.071, true);
  cover(carOffset - 0.032, 0, 4.088, 0.064, 2, 0.074);
}
function railGeometry(blocks) {
  const n = blocks.reduce((sum, b) => sum + b.pos.length / 3, 0);
  const geometry = new THREE.BufferGeometry();
  function attribute(name, array, size = 3) {
    geometry.setAttribute(
      name,
      new THREE.BufferAttribute(array, size, !(array instanceof Float32Array)),
    );
    return array;
  }
  const pos = attribute("position", new Float32Array(n * 3));
  const normal = attribute("normal", new Int8Array(n * 3));
  const color = attribute("albedo", new Uint8Array(n * 3));
  const finish = attribute("finish", new Uint8Array(n * 3));
  const origin = attribute("origin", new Float32Array(n * 3));
  const shadow = attribute("cavity", new Uint8Array(n), 1);
  const role = attribute("partRole", new Uint8Array(n), 1);
  const indices = new Uint32Array(
    blocks.reduce((sum, b) => sum + b.ix.length, 0),
  );
  let vertex = 0,
    index = 0;
  for (const b of blocks) {
    pos.set(b.pos, vertex * 3);
    normal.set(b.ns, vertex * 3);
    shadow.set(b.shadow, vertex);
    for (const i of b.ix) indices[index++] = vertex + i;
    const kind =
      b.g >= 28 && b.g <= 33 && (b.p === 8 || b.p === 16)
        ? 1
        : b.m === 10
          ? 2
          : (b.g === 10 || b.g === 11) &&
              b.m === 28 &&
              b.box.max.y - b.box.min.y < 0.029
            ? 3
            : 0;
    const center = b.m === 27 || kind ? b.box.getCenter(vec()) : null;
    const end = vertex + b.pos.length / 3;
    for (; vertex < end; vertex++) {
      role[vertex] = kind;
      color.set(b.color, vertex * 3);
      finish.set(b.attr, vertex * 3);
      if (center) center.toArray(origin, vertex * 3);
    }
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
function railMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, chosen: { value: 0 }, aoMix: { value: 1 } },
    vertexShader: railVertexShader,
    fragmentShader: railFragmentShader,
    side: THREE.DoubleSide,
  });
}
