// Use the same six door centres as the saloon, in world metres. Only a
// representative subset of the load is modelled; physics uses the full count.
function buildTransit(scene, kit) {
  const platform = scene.userData.platform;
  const doors = ["A", "B"]
    .flatMap((car) => saloonDoors.map((d) => (d - carOffset) * carSign(car)))
    .sort((a, b) => a - b);
  const barriers = new THREE.Group();
  platform.add(barriers);
  const rack = kit.batch(barriers, false);
  const glass = new THREE.MeshStandardMaterial({
    transparent: true,
    opacity: 0.34,
    roughness: 0.14,
    metalness: 0.2,
    depthWrite: false,
  });
  const panels = [];
  for (const x of doors) {
    for (const s of [-1, 1]) {
      rack.put(0x36555c, x + s * 1.56, -1.81, 2.19, 0.12, 0.13, 1.32);
      rack.put(0xb6ccd0, x + s * 1.19, -1.82, 1.89, 0.68, 0.12, 0.71);
      rack.put(0x16706e, x + s * 1.19, -1.82, 2.22, 0.68, 0.13, 0.11);
      rack.put(0xffd565, x + s * 1.19, -1.82, 2.28, 0.68, 0.13, 0.022);
    }
  }
  rack.finish();
  // Each sliding leaf set is a single transform, not a mesh per fitting.
  for (const s of [-1, 1]) {
    const panel = new THREE.Group();
    const set = kit.batch(panel, false);
    for (const x of doors) {
      const a = x + s * 0.406;
      set.put(
        0x79c3c6,
        a,
        -1.73,
        2.22,
        0.805,
        0.037,
        1.24,
        0,
        undefined,
        glass,
      );
      for (const z of [1.65, 2.79])
        set.put(0x82989b, a, -1.73, z, 0.81, 0.06, 0.107);
      set.put(0x0c8789, a, -1.73, 2.55, 0.81, 0.055, 0.065);
      set.put(0x374349, x + s * 0.03, -1.73, 2.21, 0.054, 0.06, 1.24);
      set.put(
        0xffc447,
        x + s * 0.106,
        -1.73,
        2.57,
        0.105,
        0.065,
        0.11,
        0,
        undefined,
        kit.glow,
      );
    }
    set.finish();
    barriers.add(panel);
    panels.push([s, panel]);
  }

  // A single instanced draw for walkers. Local +Y is forward. Swing paired
  // legs about the hips and counter-swing the arms as they cross the sill.
  const people = new THREE.InstancedMesh(
    kit.ball,
    new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    24 * 27,
  );
  people.frustumCulled = false;
  scene.add(people);
  const bone = new THREE.Object3D(),
    tint = new THREE.Color();
  const coats = [
    0x176f73, 0xc97145, 0x294361, 0x917790, 0x9b3548, 0x798845, 0x4985af,
    0xe7c488,
  ];
  const skins = [0xbc8768, 0xeab18a, 0xe6bb9f, 0x915e44];
  let cursor = 0;
  function walker(id, x, y, facing, step, clock) {
    const skin = skins[id % 4],
      pants = id % 3 ? 0x2d3442 : 0x665c50,
      coat = coats[id % coats.length],
      hair = id % 3 ? 0x242329 : 0x433323;
    const height = 0.95 + ((id * 13) % 7) * 0.016;
    const angle = step * Math.sin(clock * 9 + id) * 0.48;
    const bounce = Math.abs(angle) * 0.06;
    const lean = 0.018 * Math.sin(clock * 1.75 + id);
    function part(color, dx, dy, z, w, d, h, rot = 0) {
      bone.position.set(x + dx, y + facing * dy, 1.54 + z * height);
      bone.scale.set(w, d, h * height);
      bone.rotation.x = facing * rot;
      bone.updateMatrix();
      people.setMatrixAt(cursor, bone.matrix);
      people.setColorAt(cursor++, tint.setHex(color));
    }
    part(pants, 0, 0, 0.85 + bounce, 0.36, 0.275, 0.32);
    part(coat, 0, lean, 1.15 + bounce, 0.41, 0.297, 0.69, -lean);
    part(skin, 0, lean, 1.46 + bounce, 0.125, 0.138, 0.18);
    part(skin, 0, lean + 0.013, 1.59 + bounce, 0.215, 0.226, 0.277);
    part(skin, 0, lean + 0.122, 1.564 + bounce, 0.034, 0.034, 0.041);
    part(0x834938, 0, lean + 0.114, 1.534 + bounce, 0.044, 0.008, 0.008);
    part(hair, 0, lean - 0.024, 1.658 + bounce, 0.242, 0.249, 0.205);
    part(
      hair,
      0,
      lean - 0.083,
      1.565 + bounce,
      0.209,
      0.106,
      id % 3 ? 0.133 : 0.36,
    );
    if (id % 3 === 1)
      part(0x394952, 0, lean - 0.157, 1.16 + bounce, 0.31, 0.162, 0.425, 0.13);
    for (const s of [-1, 1]) {
      part(
        0x261d1a,
        s * 0.041,
        lean + 0.117,
        1.598 + bounce,
        0.015,
        0.012,
        0.016,
      );
      part(hair, s * 0.041, lean + 0.113, 1.621 + bounce, 0.037, 0.01, 0.009);
      part(skin, s * 0.105, lean + 0.006, 1.574 + bounce, 0.04, 0.042, 0.063);
      const a = angle * s,
        arm = a * 0.75 + s * 0.065;
      part(
        pants,
        s * 0.094,
        Math.sin(a) * 0.21,
        0.65 + bounce,
        0.165,
        0.192,
        0.505,
        a,
      );
      part(
        pants,
        s * 0.099,
        Math.sin(a) * 0.59,
        0.286 + bounce,
        0.14,
        0.159,
        0.487,
        a,
      );
      part(
        0x202634,
        s * 0.099,
        Math.sin(a) * 0.76 + 0.04,
        0.065 + bounce,
        0.157,
        0.278,
        0.122,
        a * 0.33,
      );
      part(
        coat,
        s * 0.216,
        lean - Math.sin(arm) * 0.16,
        1.172 + bounce,
        0.127,
        0.156,
        0.406,
        -arm,
      );
      part(
        skin,
        s * 0.22,
        lean - Math.sin(arm) * 0.445,
        0.898 + bounce,
        0.093,
        0.102,
        0.282,
        -arm,
      );
    }
  }
  function crowd(t, location, view, delta) {
    people.visible = location !== "concourse" && !(t.end && view !== "outside");
    if (!people.visible) return;
    cursor = 0;
    const time = reducedMotion.matches ? 0 : t.clock;
    const p = t.exchangeProgress;
    const exchanging = !!t.service && t.service.phase !== "open";
    const alight = exchanging ? Math.min(1, 2 * p) : 0;
    const board =
      exchanging && !t.service?.entry?.terminal ? Math.max(0, p * 2 - 1) : 0;
    for (let i = 0; i < doors.length; i++) {
      const x = doors[i];
      // People keep their appearance between stops. Alternate sides so the
      // last boarder's position is also the next alighting position.
      const id = i + t.served * 4 + 140000;
      const lane = t.served % 2 ? 1 : -1;
      const departed = t.result && !t.result.missed && !t.leg && !t.service;
      const motion = reducedMotion.matches ? 0 : 1;
      const showCar = view !== "outside" && t.passengers > 0;
      if (showCar && !t.lowPower)
        walker(i + 11, x + (i % 2 ? 0.65 : -0.65), 0.55, -1, 0, time);
      if (showCar || alight > 0)
        walker(
          id,
          x + lane * (0.29 + alight * 0.22),
          -0.53 - alight * 2.91,
          departed ? 1 : -1,
          alight > 0 && alight < 1 ? motion : 0,
          time,
        );
      if (departed) walker(id - 4, x - lane * 0.51, -3.44, -1, 0, time);
      if (Math.abs(delta) < 75 && !t.finished && !departed) {
        const align = t.station.arrived ? 0 : delta;
        walker(
          id + 4,
          x + align - lane * (0.64 - 0.35 * board),
          -2.97 + board * 2.45,
          1,
          board > 0 && board < 1 ? motion : 0,
          time,
        );
        if (!t.lowPower) walker(id + 12, x + align + 1.21, -3.68, 1, 0, time);
      }
    }
    people.count = cursor;
    people.instanceMatrix.needsUpdate = true;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
  }

  // Shared platform / concourse furniture. The lift doors conceal the level
  // change; the escalator follows the existing open stairwell, not the slab.
  const house = kit.batch(platform, false),
    lifts = [],
    flaps = [],
    treads = [];
  for (const floor of [-2.24, 1.53]) {
    house.put(0x48656b, -12.5, -3.47, floor + 1.29, 1.94, 1.57, 2.58);
    house.put(0x233f42, -12.5, -4.27, floor + 1.14, 1.54, 0.05, 2.28);
    house.put(
      0xc2ec80,
      -12.5,
      -4.29,
      floor + 2.4,
      0.39,
      0.035,
      0.07,
      0,
      undefined,
      kit.glow,
    );
    const plate = kit.display(
      platform,
      -12.5,
      -4.3,
      floor + 2.39,
      1.7,
      0.28,
      0,
      256,
    );
    plate.mesh.rotation.z = 0;
    plate.ctx.fillStyle = "#14323c";
    plate.ctx.fillRect(0, 0, 256, 64);
    plate.ctx.fillStyle = "#e5fbcb";
    plate.ctx.font = "bold 24px sans-serif";
    plate.ctx.textAlign = "center";
    plate.ctx.fillText(
      floor > 0 ? "↓ 電梯   LIFT   2F" : "↑ 電梯   LIFT   1F",
      128,
      30,
    );
    for (const sign of [-1, 1]) {
      const leaf = kit.single(
        platform,
        0xaababd,
        -12.5 + sign * 0.35,
        -4.32,
        floor + 1.1,
        0.684,
        0.067,
        2.19,
      );
      lifts.push([sign, leaf]);
    }
  }
  for (const sign of [-1, 1]) {
    const flap = kit.single(
      platform,
      0x138389,
      -5.2,
      -5.55 + sign * 0.3,
      -1.57,
      0.072,
      0.565,
      0.62,
    );
    flaps.push([sign, flap]);
  }
  const escalator = new THREE.Group();
  platform.add(escalator);
  for (const y of [-6.01, -4.98]) {
    house.put(
      0x5e888b,
      -17.5,
      y,
      0.234,
      7.98,
      0.075,
      0.89,
      Math.atan2(3.77, 7),
    );
    house.put(
      0x182e32,
      -17.5,
      y,
      0.733,
      7.98,
      0.093,
      0.09,
      Math.atan2(3.77, 7),
    );
  }
  house.finish();
  for (let i = 0; i < 22; i++) {
    const tread = new THREE.Group();
    const step = kit.batch(tread, false);
    step.put(0x4a565d, 0, 0, 0, 0.319, 0.954, 0.175);
    step.put(0xffc345, 0.13, 0, 0.091, 0.038, 0.96, 0.014);
    step.finish();
    treads.push(tread);
    escalator.add(tread);
  }
  return (t, camera, location, view, trip) => {
    const delta = Math.round(t.position / 500) * 500 - t.position;
    barriers.position.x = t.station.arrived ? -delta : 0;
    const slide = clamp((t.doorProgress - 0.13) / 0.87, 0, 1);
    for (const [s, panel] of panels)
      panel.position.x = s * 0.805 * slide * slide * (3 - 2 * slide);
    crowd(t, location, view, delta);
    const id = trip?.id,
      down = trip?.from === "platform",
      lift = id === "elevator",
      gate = id === "tapCard";
    const u = trip
      ? clamp(
          (t.clock - trip.start) /
            (reducedMotion.matches ? 0.65 : gate ? 2 : lift ? 3.5 : 5),
          0,
          1,
        )
      : 0;
    const open = clamp(Math.min(u, 1 - u) * 5, 0, 1);
    for (const [sign, flap] of flaps)
      flap.position.y = -5.55 + sign * (0.3 + (gate ? 0.53 * open : 0));
    for (const [sign, leaf] of lifts)
      leaf.position.x =
        -12.5 +
        sign * (0.35 + (lift ? 0.58 * Math.abs(Math.sin(u * 2 * Math.PI)) : 0));
    escalator.visible = t.onPlatform;
    if (t.onPlatform)
      treads.forEach((tread, i) => {
        const s = (i + (((down ? u : 1 - u) * 22) % 1)) / 22;
        tread.position.set(-20.84 + 7 * s, -5.5, 1.49 - 3.77 * s);
      });
    if (!trip) return null;
    const smooth = u * u * (3 - 2 * u);
    const p = down ? smooth : 1 - smooth;
    if (gate) {
      const sign = trip.sign;
      const x = -5.2 + sign * (smooth * 3.9 - 1.95);
      camera.position.set(x + delta, -5.55, -0.69);
      camera.lookAt(vec(x + sign * 2 + delta, -5.55, -1.35));
      if (u === 1)
        return { place: "concourse", pose: [x, -5.55, sign > 0 ? Math.PI : 0] };
    } else if (lift) {
      const z = p < 0.5 ? 3.1 : -0.64;
      const y = -5.87 + 1.27 * Math.sin(Math.PI * u);
      camera.position.set(-12.5 + delta, y, z);
      camera.lookAt(vec(-12.5 + delta, -4.13, z - 0.15));
      if (u === 1)
        return {
          place: down ? "concourse" : "platform",
          pose: [-12.5, -5.87, Math.PI],
        };
    } else {
      const x = -21.45 + 7.95 * p;
      const z = 3.1 - 3.74 * clamp((x + 21) / 7, 0, 1);
      camera.position.set(x + delta, -5.5, z);
      camera.lookAt(
        vec(x + delta + (down ? 2 : -2), -5.5, z + (down ? -1.42 : 0.26)),
      );
      if (u === 1)
        return {
          place: down ? "concourse" : "platform",
          pose: [x, -5.5, down ? Math.PI : 0],
        };
    }
    return null;
  };
}
