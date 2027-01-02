// The station edge stays fixed in station coordinates. Only cut six apertures
// when a train berths, then latch that registration until the next station.
// Cells outside those openings keep the same positions even for a ±12 m stop.
const screenHalfOpening = 0.823;
function platformScreenSpans(doors, offset) {
  const spans = [];
  let edge = -31;
  for (const centre of doors) {
    spans.push([edge, centre + offset - screenHalfOpening]);
    edge = centre + offset + screenHalfOpening;
  }
  spans.push([edge, 31]);
  return spans;
}

function buildPlatformScreens(platform, kit, doors) {
  const rail = new THREE.Group();
  rail.name = "Platform screen";
  platform.add(rail);
  const glass = new THREE.MeshStandardMaterial({
    transparent: true,
    opacity: 0.31,
    roughness: 0.18,
    metalness: 0.21,
    depthWrite: false,
  });
  const metal = new THREE.MeshStandardMaterial({
    roughness: 0.44,
    metalness: 0.36,
  });
  const slab = new THREE.BoxGeometry();
  const fixed = new THREE.InstancedMesh(slab, metal, 160);
  const panes = new THREE.InstancedMesh(slab, glass, doors.length + 1);
  fixed.name = "Fixed screen mullions";
  panes.name = "Fixed screen glass";
  rail.add(fixed, panes);
  const tile = new THREE.Object3D(),
    tint = new THREE.Color();
  function fit(mesh, color, x, y, z, w, d, h) {
    tile.position.set(x, y, z);
    tile.scale.set(w, d, h);
    tile.updateMatrix();
    mesh.setMatrixAt(mesh.count, tile.matrix);
    mesh.setColorAt(mesh.count++, tint.setHex(color));
  }
  function align(offset) {
    fixed.count = panes.count = 0;
    for (const [left, right] of platformScreenSpans(doors, offset)) {
      const x = (left + right) / 2,
        width = right - left;
      fit(panes, 0x98d0d4, x, -1.843, 2.36, width, 0.035, 0.908);
      fit(fixed, 0x405760, x, -1.843, 1.611, width, 0.097, 0.153);
      fit(fixed, 0xbfcdd0, x, -1.843, 1.802, width, 0.084, 0.245);
      fit(fixed, 0x257976, x, -1.843, 1.934, width, 0.094, 0.055);
      fit(fixed, 0x0b777c, x, -1.843, 2.495, width, 0.05, 0.071);
      fit(fixed, 0xe1ba55, x, -1.843, 2.549, width, 0.051, 0.019);
      fit(fixed, 0x35505a, x, -1.843, 2.809, width, 0.108, 0.089);
      fit(fixed, 0xb2c2c5, x, -1.843, 2.864, width, 0.115, 0.028);
      for (const jamb of [left + 0.055, right - 0.055]) {
        fit(fixed, 0x33505b, jamb, -1.843, 2.197, 0.11, 0.123, 1.328);
        fit(fixed, 0xffce62, jamb, -1.843, 2.683, 0.111, 0.132, 0.083);
      }
      // Stationary 1.55 m glazing bays. Keep each end post flush with its
      // jamb instead of stretching all the mullions to follow the train.
      for (let n = -19; n <= 19; n++) {
        const post = n * 1.55;
        if (post - left < 0.23 || right - post < 0.23) continue;
        fit(fixed, 0x708889, post, -1.843, 2.36, 0.065, 0.078, 0.906);
      }
    }
    for (const mesh of [fixed, panes]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  const leaves = [];
  for (const sign of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.name = sign < 0 ? "Screen left" : "Screen right";
    const { put, finish } = kit.batch(leaf, false);
    for (const centre of doors) {
      const w = screenHalfOpening,
        x = centre + (sign * w) / 2;
      put(0x92ced2, x, -1.738, 2.351, w, 0.029, 0.975, 0, undefined, glass);
      put(0x536a72, x, -1.738, 1.603, w, 0.073, 0.133);
      put(0xc6d1d3, x, -1.738, 1.778, w, 0.059, 0.237);
      put(0x217878, x, -1.738, 1.925, w, 0.063, 0.062);
      put(0x247d7e, x, -1.738, 2.495, w, 0.048, 0.071);
      put(0xffcd55, x, -1.738, 2.549, w, 0.052, 0.019);
      put(0x506a72, x, -1.738, 2.812, w, 0.074, 0.096);
      put(0x283942, centre + sign * 0.019, -1.738, 2.201, 0.038, 0.08, 1.335);
      put(
        0x617780,
        centre + sign * (w - 0.014),
        -1.738,
        2.352,
        0.028,
        0.06,
        0.904,
      );
      put(
        0xffc447,
        centre + sign * 0.097,
        -1.738,
        2.63,
        0.094,
        0.066,
        0.102,
        0,
        undefined,
        kit.glow,
      );
    }
    finish();
    rail.add(leaf);
    leaves.push([sign, leaf]);
  }

  let station, alignment;
  return (t, delta) => {
    const index = Math.round(t.position / 500);
    const arrived = t.station.arrived && Math.abs(delta) <= 12;
    const next = arrived ? -delta : index === station ? alignment : 0;
    if (next !== alignment) {
      alignment = next;
      align(next);
    }
    station = index;
    const side = t.doorSide ?? t.controls.door;
    const progress =
      arrived && (side === "left" || side === "both") ? t.doorProgress : 0;
    // Same plug and slide timing as the physical vehicle doors.
    const u = clamp((progress - 0.13) / 0.87, 0, 1);
    const slide = screenHalfOpening * u * u * (3 - 2 * u);
    for (const [sign, leaf] of leaves)
      leaf.position.x = alignment + sign * slide;
    return alignment;
  };
}

// A single instanced cube mesh carries every passenger. Characters have their
// own palette, hairstyle and outfit; their feet and wrists follow joint pivots.
// They are visual only: neither the player sweep nor picking uses this mesh.
function buildTransitCrowd(scene, doors) {
  const people = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ roughness: 0.84 }),
    doors.length * 4 * 72,
  );
  people.name = "Block passengers";
  people.frustumCulled = false;
  people.raycast = () => {};
  scene.add(people);
  const root = new THREE.Object3D(),
    bone = new THREE.Object3D(),
    box = new THREE.Object3D();
  const frame = new THREE.Matrix4(),
    matrix = new THREE.Matrix4(),
    tint = new THREE.Color();
  const coats = [
    0x147470, 0xb5643f, 0x354a72, 0x9e75a7, 0xb03f51, 0x728242, 0x437da8,
    0xe5b145, 0x3f5d63, 0xb38772, 0x5e617d,
  ];
  const accents = [0xf7cf69, 0x97cccb, 0xe4ba8e, 0xf2dacb, 0xf4eded, 0xb5e3e1];
  const skins = [0xc5865d, 0xf2b58a, 0xe6b694, 0x976249, 0xd99d76];
  const hairs = [
    0x292534, 0x493126, 0x2b2726, 0x704a35, 0x282832, 0x514943, 0x342429,
  ];
  const pants = [0x364355, 0x544743, 0x363441, 0x365377, 0x4f5854];
  const sides = [-1, 1];
  let count = 0;

  function transitRole(id) {
    const role =
      id % 29 === 0 ? "crew" : id % 23 === 0 ? "station" : "passenger";
    if (role === "crew")
      return {
        role,
        coat: 0x26384c,
        cloth: 0xb84d47,
        denim: 0x28313d,
      };
    if (role === "station")
      return {
        role,
        coat: 0x26384c,
        cloth: 0xf3bd32,
        denim: 0x29343e,
      };
    return {
      role,
      coat: coats[id % coats.length],
      cloth: accents[(id * 7 + 1) % accents.length],
      denim: pants[(id * 3 + 1) % pants.length],
    };
  }

  // The active frame is either the pelvis, jacket or independently turned head.
  function pivot(y, z, yaw = 0, pitch = 0) {
    bone.position.set(0, y, z);
    bone.rotation.set(pitch, 0, yaw, "ZXY");
    bone.updateMatrix();
    frame.multiplyMatrices(root.matrix, bone.matrix);
  }
  function part(color, x, y, z, w, d, h, angle = 0) {
    box.position.set(x, y, z);
    box.rotation.x = angle;
    box.scale.set(w, d, h);
    box.updateMatrix();
    people.setMatrixAt(count, matrix.multiplyMatrices(frame, box.matrix));
    people.setColorAt(count++, tint.setHex(color));
  }
  function walker(id, x, y, facing, motion, clock, camera, light) {
    const eye = camera.position;
    const d2 = (eye.x - x) ** 2 + (eye.y - y) ** 2;
    // The player can walk straight through a crowd. Omit the entire nearby
    // figure, not just the face, before it fills a first-person view.
    if (d2 < 0.79 ** 2 && eye.z > 1.18 && eye.z < 3.93) return;
    if (d2 > (light ? 41 ** 2 : 75 ** 2)) return;
    const detail = d2 < (light ? 6.5 ** 2 : 12 ** 2);
    const skin = skins[id % skins.length],
      hair = hairs[id % hairs.length];
    const character = transitRole(id);
    const role = character.role,
      coat = character.coat,
      cloth = character.cloth,
      denim = character.denim;
    const style = id % 9;
    const idle = Math.sin(clock * 1.73 + id * 1.32);
    const cycle = clock * 7.65 + id * 2.61;
    const gait = motion * motion * (3 - 2 * motion);
    const stride = Math.sin(cycle) * gait;
    const stepWeight = (1 + Math.cos(cycle * 2)) * 0.5;
    const hip =
      0.808 -
      gait * (0.027 + 0.013 * Math.abs(stride)) -
      0.014 * gait * stepWeight;
    const chest = hip + 0.004 * idle - 0.012 * gait * Math.sin(cycle);
    const height = 0.87 + ((id * 13) % 9) * 0.013;
    const width = 1.03 + ((id * 3) % 7) * 0.018;
    root.position.set(
      x,
      y,
      1.535 + 0.017 * gait * (1 + Math.cos(cycle * 2)) * 0.5,
    );
    root.rotation.z =
      (facing < 0 ? Math.PI : 0) + 0.11 * Math.sin(id * 1.83) * (1 - motion);
    root.scale.set(width, width, height);
    root.updateMatrix();

    pivot(0, chest, stride * 0.064);
    part(denim, 0, 0, 0.032, 0.362, 0.258, 0.126);
    part(coat, 0, 0, 0.324, 0.391, 0.269, 0.452);
    part(cloth, 0, 0.137, 0.347, 0.107, 0.016, 0.464);
    part(skin, 0, 0, 0.568, 0.149, 0.154, 0.128);
    if (detail) {
      part(0x31383e, 0, 0, 0.065, 0.394, 0.274, 0.035);
      part(0xc1ad80, 0, 0.144, 0.064, 0.056, 0.018, 0.033);
      for (const s of sides) {
        part(coat, s * 0.072, 0.148, 0.409, 0.04, 0.017, 0.329);
        part(0xf2e8d3, s * 0.054, 0.153, 0.56, 0.064, 0.017, 0.048);
      }
      if (style === 2) {
        part(0x942e43, 0, 0.155, 0.417, 0.036, 0.014, 0.276);
        part(0x682d37, 0, 0.163, 0.536, 0.05, 0.017, 0.048);
      } else {
        part(0xeff2eb, -0.129, 0.146, 0.395, 0.082, 0.019, 0.056);
        part(coat, -0.129, 0.157, 0.396, 0.049, 0.008, 0.014);
      }
    }
    if (style === 0 || style === 4) {
      part(0x35465a, 0, -0.197, 0.307, 0.326, 0.159, 0.426);
      part(0x475c6d, 0, -0.288, 0.225, 0.259, 0.041, 0.163);
      part(cloth, 0, -0.313, 0.272, 0.205, 0.012, 0.021);
      for (const s of sides)
        part(0x374754, s * 0.14, 0.137, 0.35, 0.043, 0.035, 0.472);
    } else if (style === 1) {
      part(cloth, 0, 0, 0.587, 0.361, 0.321, 0.094);
      part(cloth, 0.097, 0.166, 0.418, 0.099, 0.035, 0.288);
      part(0x2b5358, 0.097, 0.187, 0.321, 0.099, 0.01, 0.028);
    } else if (style === 5 || style === 7) {
      part(0x7c4838, 0.099, 0.177, 0.092, 0.23, 0.093, 0.171);
      part(0xb8774e, 0.099, 0.228, 0.122, 0.211, 0.015, 0.08);
      if (detail)
        for (let j = 0; j < 7; j++)
          part(
            0x865442,
            -0.131 + j * 0.035,
            0.156,
            0.554 - j * 0.061,
            0.046,
            0.018,
            0.069,
          );
    } else if (style === 6) {
      part(0x2e5f78, 0, -0.18, 0.315, 0.342, 0.185, 0.34);
      part(cloth, 0, -0.288, 0.223, 0.264, 0.052, 0.15);
    } else if (style === 8) {
      part(0x6f4f42, 0, -0.2, 0.303, 0.346, 0.195, 0.361);
      part(cloth, 0.118, -0.302, 0.248, 0.105, 0.05, 0.19);
    }
    if (role === "station") {
      part(0xf3bd32, 0, 0.169, 0.31, 0.421, 0.019, 0.43);
      part(0xf5f1dc, 0, 0.181, 0.32, 0.334, 0.011, 0.026);
      part(0xf5f1dc, 0, 0.181, 0.302, 0.334, 0.011, 0.026);
    } else if (role === "crew") {
      part(cloth, 0, 0.177, 0.31, 0.09, 0.019, 0.041);
      part(0xf5f1dc, 0, 0.189, 0.31, 0.047, 0.012, 0.024);
    }

    const nod = 0.028 * idle - 0.045 * motion;
    pivot(
      0.007,
      chest + 0.791,
      0.17 * Math.sin(clock * 0.79 + id) * (1 - gait * 0.8) +
        0.024 * gait * stride,
      nod - 0.018 * gait * stride,
    );
    const face = 0.371 / 2;
    part(skin, 0, 0, 0, 0.391, face * 2, 0.392);
    part(hair, 0, -0.01, 0.188, 0.427, 0.415, 0.105);
    part(hair, 0, -0.17, 0.045, 0.419, 0.077, style === 1 ? 0.41 : 0.209);
    if (role === "crew") part(coat, 0, -0.012, 0.213, 0.438, 0.429, 0.088);
    else if (role === "station")
      part(0xf3bd32, 0, -0.012, 0.213, 0.438, 0.429, 0.088);
    for (const s of sides) {
      part(hair, s * 0.186, -0.017, 0.067, 0.05, 0.267, 0.147);
      part(skin, s * 0.198, 0.014, -0.019, 0.045, 0.068, 0.07);
    }
    if (style === 4) {
      part(coat, 0, 0, 0.19, 0.435, 0.44, 0.104);
      part(cloth, 0, 0.22, 0.159, 0.337, 0.105, 0.025);
      part(0xfff8da, 0, 0.222, 0.203, 0.074, 0.015, 0.047);
    } else {
      const side = id % 2 ? 1 : -1;
      part(hair, 0.08 * side, face - 0.012, 0.106, 0.157, 0.051, 0.073);
      part(hair, -0.03 * side, face - 0.002, 0.12, 0.078, 0.033, 0.055);
      if (style === 3 || style === 7) {
        part(hair, 0, -0.2, 0.113, 0.155, 0.132, 0.172);
        part(cloth, 0, -0.16, 0.132, 0.18, 0.033, 0.078);
      }
      if (style === 8) part(hair, 0, -0.198, 0.135, 0.19, 0.152, 0.19);
    }
    if (detail) {
      const blink = (clock + id * 0.817) % 4.7 < 0.112;
      for (const s of sides) {
        const ex = s * 0.086;
        part(hair, ex, face + 0.004, 0.052, 0.055, 0.013, 0.012);
        if (!blink)
          part(0xfff9e7, ex, face + 0.004, 0.008, 0.053, 0.014, 0.039);
        part(
          0x282634,
          ex - s * 0.004,
          face + 0.015,
          0.006,
          0.029,
          0.011,
          blink ? 0.008 : 0.042,
        );
        if (!blink)
          part(0xfff8ed, ex + 0.003, face + 0.023, 0.017, 0.009, 0.005, 0.01);
        if (style === 2 || style === 5) {
          for (const a of sides) {
            part(
              0x2c3339,
              ex + a * 0.045,
              face + 0.03,
              0.008,
              0.009,
              0.01,
              0.072,
            );
            part(
              0x2c3339,
              ex,
              face + 0.03,
              0.008 + a * 0.032,
              0.09,
              0.01,
              0.009,
            );
          }
        }
      }
      if (style === 2 || style === 5)
        part(0x2c3339, 0, face + 0.03, 0.019, 0.082, 0.01, 0.01);
      part(skin, 0, face + 0.011, -0.036, 0.034, 0.033, 0.036);
      part(0x83483b, 0, face + 0.004, -0.089, 0.066, 0.011, 0.012);
    }

    pivot(0, 0);
    for (const sign of sides) {
      // Two equal leg links meet at the knee. The planted foot stays level;
      // only the returning foot lifts during the swing half of each stride.
      const footY = sign * stride * 0.194;
      const ankle =
        0.115 + 0.105 * motion * Math.max(0, sign * Math.cos(cycle));
      const reach = Math.hypot(footY, hip - ankle);
      const axis = Math.atan2(footY, hip - ankle);
      const flex = Math.acos(clamp(reach / 0.695, 0, 1));
      const knee = hip - 0.3475 * Math.cos(axis + flex);
      const kneeY = 0.3475 * Math.sin(axis + flex);
      const leg = sign * 0.094;
      part(
        denim,
        leg,
        kneeY / 2,
        (hip + knee) / 2,
        0.17,
        0.197,
        0.37,
        axis + flex,
      );
      part(
        denim,
        leg,
        (kneeY + footY) / 2,
        (knee + ankle) / 2,
        0.157,
        0.168,
        0.364,
        axis - flex,
      );
      part(
        0x252f3b,
        leg,
        footY + 0.036,
        ankle - 0.041,
        0.167,
        0.262,
        0.103,
        0.055 * gait * sign * Math.sin(cycle),
      );
      if (detail)
        part(
          0xe3dece,
          leg,
          footY + 0.036,
          ankle - 0.098,
          0.173,
          0.268,
          0.029,
          0.055 * gait * sign * Math.sin(cycle),
        );
      const upper =
        0.046 -
        sign * stride * 0.38 +
        idle * 0.031 * (1 - gait) +
        (role === "station" ? 0.04 : 0);
      const lower =
        upper +
        0.126 +
        0.18 * gait +
        (role === "crew" ? -0.028 * (1 - gait) : 0);
      const shoulder = chest + 0.512,
        arm = sign * 0.259;
      const elbowY = 0.258 * Math.sin(upper),
        elbow = shoulder - 0.258 * Math.cos(upper);
      const wristY = elbowY + 0.211 * Math.sin(lower),
        wrist = elbow - 0.211 * Math.cos(lower);
      part(
        coat,
        arm,
        elbowY / 2,
        (shoulder + elbow) / 2,
        0.124,
        0.179,
        0.307,
        upper,
      );
      part(
        id % 3 === 0 ? skin : coat,
        arm,
        (elbowY + wristY) / 2,
        (elbow + wrist) / 2,
        0.112,
        0.143,
        0.24,
        lower,
      );
      if (detail && id % 3)
        part(cloth, arm, wristY, wrist, 0.118, 0.149, 0.041, lower);
      part(
        skin,
        arm,
        wristY + 0.061 * Math.sin(lower),
        wrist - 0.061 * Math.cos(lower),
        0.106,
        0.125,
        0.117,
        lower,
      );
    }
  }

  return (t, camera, location, view, delta, alignment) => {
    const saloon =
      view === "saloon" ||
      location === "salonA" ||
      location === "salonB" ||
      location === "link";
    people.visible =
      location !== "concourse" &&
      (saloon || location === "platform" || view === "outside");
    if (!people.visible) return;
    count = 0;
    const reduced = reducedMotion.matches;
    const time = reduced ? 0 : t.clock;
    const exchanging = !!t.service && t.service.phase !== "open";
    const alight = exchanging ? Math.min(1, t.exchangeProgress * 2) : 0;
    const terminal = t.service?.entry?.terminal || t.finished;
    const board =
      exchanging && !terminal ? Math.max(0, t.exchangeProgress * 2 - 1) : 0;
    const departed = t.exchangeProgress === 1 && !t.leg && !t.service;
    const exchanges = t.served + (t.originServed ? 1 : 0);
    const lane = exchanges % 2 ? 1 : -1;
    const onTrain = view !== "outside" && t.passengers > 0;
    const queueOffset = delta + alignment;
    function person(id, x, y, direction, progress = 0) {
      // Keep the waiting rows clear of the stairwell and lift enclosure.
      if (y < -2.45 && Math.abs(x - delta + 12.5) < 1.34) y = -2.31;
      const motion =
        !reduced && progress > 0 && progress < 1
          ? Math.min(1, progress * 8, (1 - progress) * 8)
          : 0;
      walker(id, x, y, direction, motion, time, camera, t.lowPower);
    }
    for (let i = 0; i < doors.length; i++) {
      const x = doors[i],
        id = i + exchanges * 4 + 140000;
      if (onTrain && !t.lowPower)
        person(i + 11, x + (i % 2 ? 0.65 : -0.65), 0.55, -1);
      // The next boarder becomes the next alighting passenger. The opposite
      // lane stays clear while the two streams cross the threshold in turn.
      if (onTrain || alight > 0)
        person(
          id,
          x + lane * (0.29 + alight * 0.22),
          -0.53 - alight * 2.91,
          departed ? 1 : -1,
          alight,
        );
      if (departed) person(id - 4, x + queueOffset - lane * 0.51, -3.44, -1);
      if (Math.abs(delta) < 75 && !terminal && !departed) {
        person(
          id + 4,
          x + queueOffset - lane * (0.55 - 0.26 * board),
          -3.04 + board * 2.51,
          1,
          board,
        );
        if (!t.lowPower) person(id + 12, x + queueOffset + 1.23, -3.32, 1);
      }
    }
    people.count = count;
    people.instanceMatrix.needsUpdate = true;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
  };
}

function buildTransit(scene, kit) {
  const platform = scene.userData.platform;
  const doors = saloonDoorCenters();
  const screens = buildPlatformScreens(platform, kit, doors);
  const crowd = buildTransitCrowd(scene, doors);

  // Shared platform / concourse furniture. The lift doors conceal the level
  // change; the escalator follows the existing open stairwell, not the slab.
  const house = kit.batch(platform, false),
    lifts = [],
    flaps = [],
    treads = [];
  for (const floor of [-2.24, 1.53]) {
    // Keep the cabin within the existing lift footprint. The landing at
    // Y=-5.87 must be open to walkers, not enclosed by a second box.
    house.put(0x72888c, -12.5, -3.5, floor + 0.016, 1.92, 1.56, 0.032);
    house.put(0x344f55, -12.5, -3.5, floor + 2.46, 1.92, 1.56, 0.24);
    house.put(0x2d454a, -12.5, -2.78, floor + 1.2, 1.92, 0.12, 2.4);
    house.put(0x94a5aa, -12.5, -2.89, floor + 1.08, 1.62, 0.07, 0.05);
    house.put(0x48656b, -12.5, -4.25, floor + 2.38, 1.92, 0.08, 0.4);
    for (const sign of [-1, 1]) {
      house.put(
        0x58767b,
        -12.5 + sign * 0.9,
        -3.5,
        floor + 1.2,
        0.12,
        1.56,
        2.4,
      );
      house.put(
        0x48656b,
        -12.5 + sign * 0.82,
        -4.25,
        floor + 1.1,
        0.28,
        0.08,
        2.2,
      );
    }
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
    const callPanel = kit.display(
      platform,
      -11.72,
      -4.37,
      floor + 1.46,
      0.24,
      0.52,
      0,
      64,
    );
    callPanel.mesh.rotation.z = 0;
    callPanel.ctx.fillStyle = "#26383d";
    callPanel.ctx.fillRect(0, 0, 64, 128);
    callPanel.ctx.fillStyle = "#ffc345";
    callPanel.ctx.font = "bold 14px sans-serif";
    callPanel.ctx.textAlign = "center";
    callPanel.ctx.fillText("呼叫", 32, 24);
    callPanel.ctx.fillStyle = "#e7f8d7";
    callPanel.ctx.fillRect(19, 59, 26, 26);
    callPanel.ctx.fillStyle = "#26383d";
    callPanel.ctx.font = "bold 18px sans-serif";
    callPanel.ctx.fillText(floor > 0 ? "↓" : "↑", 32, 78);
    const ridePanel = kit.display(
      platform,
      -12.23,
      -2.85,
      floor + 1.42,
      0.22,
      0.48,
      0,
      64,
    );
    ridePanel.mesh.rotation.z = 0;
    ridePanel.ctx.fillStyle = "#26383d";
    ridePanel.ctx.fillRect(0, 0, 64, 128);
    ridePanel.ctx.fillStyle = "#e7f8d7";
    ridePanel.ctx.font = "bold 14px sans-serif";
    ridePanel.ctx.textAlign = "center";
    ridePanel.ctx.fillText("上/下", 32, 22);
    for (const [n, label] of [
      [2, "↑"],
      [1, "↓"],
    ]) {
      ridePanel.ctx.fillStyle = n === 2 ? "#ffc345" : "#e7f8d7";
      ridePanel.ctx.fillRect(21, 41 + n * 22, 22, 22);
      ridePanel.ctx.fillStyle = "#26383d";
      ridePanel.ctx.fillText(label, 32, 57 + n * 22);
    }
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
    const delta = platformOffset(t.position);
    const alignment = screens(t, delta);
    const arrival = moveTransfer(t, camera, trip, delta);
    crowd(t, camera, location, view, delta, alignment);
    return arrival;
  };
  function moveTransfer(t, camera, trip, delta) {
    const id = trip?.id,
      down = trip?.from === "platform",
      lift = id === "elevator",
      stairs = id === "stairs",
      gate = id === "tapCard";
    const u = trip
      ? clamp(
          (t.clock - trip.start) /
            (reducedMotion.matches
              ? 0.65
              : gate
                ? 2
                : lift
                  ? 3.5
                  : stairs
                    ? 7
                    : 5),
          0,
          1,
        )
      : 0;
    const open = clamp(Math.min(u, 1 - u) * 5, 0, 1);
    for (const [sign, flap] of flaps)
      flap.position.y = -5.55 + sign * (0.3 + (gate ? 0.53 * open : 0));
    // Open before crossing the threshold, and close before changing levels.
    const phase = Math.min(u, 1 - u);
    const liftOpen = lift
      ? clamp(Math.min(phase, 0.42 - phase) / 0.1, 0, 1)
      : 0;
    for (const [sign, leaf] of lifts)
      leaf.position.x = -12.5 + sign * (0.35 + 0.55 * liftOpen);
    escalator.visible = t.onPlatform && id !== "stairs";
    if (t.onPlatform && id !== "stairs")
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
      const walk = clamp((phase - 0.1) / 0.22, 0, 1);
      const y = -5.87 + 2.16 * walk * walk * (3 - 2 * walk);
      camera.position.set(-12.5 + delta, y, z);
      camera.lookAt(vec(-12.5 + delta, -2.84, z - 0.13));
      if (u === 1)
        return {
          place: down ? "concourse" : "platform",
          pose: [-12.5, -5.87, Math.PI / 2],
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
  }
}
