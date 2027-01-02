// Batch repeated fittings and track furniture; keep switches and screens separate for picking.
function sceneryKit(request) {
  function texture(name, onLoad) {
    const map = new THREE.TextureLoader().load(ROUTE_TEXTURES[name], (t) => {
      onLoad?.(t);
      request();
    });
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  const box = new THREE.BoxGeometry(),
    cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
    ball = new THREE.SphereGeometry(0.5, 9, 7);
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.64 });
  const steel = new THREE.MeshStandardMaterial({
    metalness: 0.74,
    roughness: 0.22,
  });
  const lacquer = cabinFinish({ metalness: 0.24, roughness: 0.17 });
  const glow = new THREE.MeshBasicMaterial();
  const scratch = new THREE.Object3D();
  function batch(parent, shadows = true, surface = paint) {
    const groups = new Map();
    function put(
      color,
      x,
      y,
      z,
      w,
      d,
      h,
      angle = 0,
      shape = box,
      material = surface,
    ) {
      const id = shape.id + ":" + material.id;
      if (!groups.has(id)) groups.set(id, { shape, material, items: [] });
      scratch.position.set(x, y, z);
      scratch.scale.set(w, d, h);
      if (typeof angle === "number") scratch.rotation.set(0, angle, 0);
      else scratch.rotation.set(...angle);
      scratch.updateMatrix();
      groups.get(id).items.push({
        matrix: scratch.matrix.clone(),
        color: new THREE.Color(color),
      });
    }
    function finish() {
      for (const { items, material, shape } of groups.values()) {
        const mesh = new THREE.InstancedMesh(shape, material, items.length);
        mesh.receiveShadow = !material.isMeshBasicMaterial;
        mesh.castShadow = shadows && mesh.receiveShadow;
        items.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, color);
        });
        parent.add(mesh);
      }
      groups.clear();
    }
    return { put, finish };
  }
  function single(parent, color, x, y, z, w, d, h, shape = box, style = {}) {
    const obj = new THREE.Mesh(
      shape,
      cabinFinish({ color, roughness: 0.34, ...style }),
    );
    obj.position.set(x, y, z);
    obj.scale.set(w, d, h);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function display(parent, x, y, z, w, h, tilt = 0, res = 512) {
    const canvas = document.createElement("canvas");
    canvas.width = res;
    canvas.height = Math.round((res * h) / w);
    const map = new THREE.CanvasTexture(canvas);
    map.anisotropy = 4;
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map }),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.set(Math.PI / 2 - tilt, 0, Math.PI / 2, "ZXY");
    parent.add(mesh);
    return { mesh, ctx: canvas.getContext("2d"), map };
  }
  return {
    single,
    display,
    batch,
    cylinder,
    ball,
    steel,
    lacquer,
    glow,
    texture,
  };
}

// Aggregate in the track bed and fine flecks in the non-slip flooring.
function grainMap(repeats, contrast, flecks) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 512;
  const ctx = tile.getContext("2d");
  const pixels = ctx.createImageData(512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = 200 + (Math.random() - 0.5) * contrast;
    pixels.data.set([v, v, v, 255], i);
  }
  ctx.putImageData(pixels, 0, 0);
  for (let i = 0; i < flecks; i++) {
    ctx.fillStyle = i % 3 ? "#191c2188" : "#ffffffcf";
    ctx.fillRect(
      Math.random() * 512,
      Math.random() * 512,
      1 + Math.random() * 3,
      1 + Math.random() * 2,
    );
  }
  const map = new THREE.CanvasTexture(tile);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeats, 1);
  map.anisotropy = 4;
  return map;
}

// Station-local metres. Rendering and walking must use the same footprints,
// particularly the two canopy columns that move behind the stair opening.
const platformColumns = Array.from({ length: 13 }, (_, i) => {
  const x = 5 * i - 30;
  return { x, y: x === -20 || x === -15 ? -6.37 : -5, width: 0.24, depth: 0.3 };
});
const platformSigns = [-25, -10, 10, 25].map((x) => ({
  x,
  y: -4.8,
  z: 3.45,
  width: 3.3,
  height: 0.79,
}));
const platformStairs = { left: -21, right: -14, back: -6.15, front: -3.75 };
const platformBenches = [-7.5, 7.5, 17.5];
const platformObstacles = [
  platformStairs,
  { left: -13.46, right: -11.54, back: -4.39, front: -2.75 }, // lift lobby
  ...[
    ...platformColumns,
    ...platformSigns,
    ...platformBenches.map((x) => ({ x, y: -4.53, width: 2.8, depth: 0.64 })),
  ].map(({ x, y, width, depth = 0 }) => ({
    left: x - width / 2,
    right: x + width / 2,
    back: y - depth / 2,
    front: y + depth / 2,
  })),
].map(({ left, right, back, front }) => ({
  left: left - 0.2,
  right: right + 0.2,
  back: back - 0.2,
  front: front + 0.2,
}));

// The walkable boarding edge never moves. Extra decks must clear the two
// track centres (Y = 0 and 4.2) and the far tunnel wall (Y = 7.8).
function buildPlatformLayouts(scene, platform, batch) {
  function addDeck(name, y, width, island) {
    const group = new THREE.Group();
    group.name = name;
    platform.add(group);
    const { put, finish } = batch(group);
    put(0x959d9b, 0, y, 1.355, 62, width, 0.32);
    put(0xb5bcb9, 0, y, 1.522, 62, width, 0.016);
    put(0xf0bc35, 0, y - width / 2 + 0.1, 1.535, 62, 0.12, 0.012);
    if (island) {
      put(0xf0bc35, 0, y + width / 2 - 0.1, 1.535, 62, 0.12, 0.012);
    } else {
      const rail = y + width / 2 - 0.1;
      for (const z of [1.84, 2.46, 2.53])
        put(0x94a5aa, 0, rail, z, 62, 0.063, 0.057);
      for (let x = -30; x <= 30; x += 1.5)
        put(0x899b9d, x, rail, 2.03, 0.047, 0.085, 1.03);
    }
    finish();
    return group;
  }
  const opposite = addDeck("Opposite platform", 6.8, 1.6, false);
  const median = addDeck("Island platform", 2.1, 0.7, true);
  scene.userData.setPlatformLayout = (layout) => {
    opposite.visible = layout === "double" || layout === "mixed";
    median.visible = layout === "island" || layout === "mixed";
    scene.userData.platformLayout =
      opposite.visible || median.visible ? layout : "single";
  };
  scene.userData.setPlatformLayout("single");
}

// Sweep the whole step, not just its endpoint: one tap travels 0.85 m, farther
// than the depth of a sign or column. After contact, slide along the free axis.
const platformEdge = -2.08;
function walkPlatform(x, y, nextX, nextY) {
  nextX = clamp(nextX, -28, 28);
  nextY = clamp(nextY, -6.25, platformEdge);
  for (let pass = 0; pass < 2; pass++) {
    const dx = nextX - x,
      dy = nextY - y;
    let hit = 1,
      blockX,
      boundary;
    for (const { left, right, back, front } of platformObstacles) {
      if (!dx && (x <= left || x >= right)) continue;
      if (!dy && (y <= back || y >= front)) continue;
      const nearX = dx > 0 ? left : right;
      const nearY = dy > 0 ? back : front;
      const tx = dx ? (nearX - x) / dx : -Infinity;
      const ty = dy ? (nearY - y) / dy : -Infinity;
      const enter = Math.max(tx, ty);
      if (enter < 0 || enter >= hit) continue;
      const exitX = dx ? ((dx > 0 ? right : left) - x) / dx : Infinity;
      const exitY = dy ? ((dy > 0 ? front : back) - y) / dy : Infinity;
      if (enter >= Math.min(exitX, exitY)) continue;
      hit = enter;
      blockX = tx > ty;
      boundary = blockX ? nearX : nearY;
    }
    if (hit === 1) return [nextX, nextY];
    if (blockX) {
      x = nextX = boundary;
      y += dy * hit;
    } else {
      y = nextY = boundary;
      x += dx * hit;
    }
  }
  return [x, y];
}

// X stays train-relative through the door. Convert only the platform
// collision checks to station coordinates (the train may be ±12 m off).
// A tap moves 85 cm, so subdivide diagonals to avoid cutting past jambs.
function walkBetweenCarAndPlatform(train, x, y, dx, dy, limit) {
  const delta = platformOffset(train.position);
  const open = doorsPassable(train);
  const halfWidth = 0.5,
    aisle = -0.42,
    innerSill = -1.04;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.075));
  dx /= steps;
  dy /= steps;
  for (let i = 0; i < steps; i++) {
    const nextY = y + dy;
    if (y <= platformEdge) {
      const [px, py] = walkPlatform(x - delta, y, x - delta + dx, nextY);
      x = px + delta;
      y = py;
      if (
        open &&
        nextY > platformEdge &&
        saloonDoorCenters().some((cx) => Math.abs(x - cx) <= halfWidth)
      )
        y = nextY;
      continue;
    }
    if (y >= aisle) {
      x = clamp(x + dx, -limit, limit);
      y = clamp(nextY, aisle, 0.42);
      if (
        nextY < aisle &&
        saloonDoorCenters().some((cx) => Math.abs(x - cx) <= halfWidth)
      )
        y = nextY;
      continue;
    }
    // Keep a shoulder clearance through the vehicle and platform doors.
    // Travellers are intentionally not collision objects.
    const centre = saloonDoorCenters().find(
      (cx) => Math.abs(x - cx) <= halfWidth + 0.001,
    );
    if (centre == null) {
      y = aisle;
      continue;
    }
    x = clamp(x + dx, centre - halfWidth, centre + halfWidth);
    y = open ? nextY : Math.max(innerSill, nextY);
  }
  return {
    x,
    y,
    platform: y <= platformEdge,
    inDoorway: y < innerSill && y > platformEdge,
  };
}

function buildRoute(scene, kit, blocks, uniforms) {
  const { batch, steel, glow, display, texture } = kit;
  scene.fog = new THREE.Fog(0xc5d7dc, 45, 210);
  scene.background = new THREE.Color(0xc3dce5);
  const sky = texture("sky", (map) => {
    map.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = map;
    // The model uses Z up; the equirectangular loader expects Y up.
    scene.environmentRotation.x = Math.PI / 2;
  });
  // Use the same view ray for the sky and for distant fog. A solid fog colour
  // leaves pale silhouettes when a tile disappears against the hills.
  const skyAngle = { value: 0 };
  const sampleSky = routeSkyShader;
  const skyUniforms = { routeSky: { value: sky }, skyAngle };
  const panorama = new THREE.Mesh(
    new THREE.SphereGeometry(360, 32, 24),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 direction;
        void main(){
          direction=position;
          vec3 view=mat3(modelViewMatrix)*position;
          gl_Position=projectionMatrix*vec4(view,1.);
        }`,
      fragmentShader:
        sampleSky +
        `varying vec3 direction;
        void main(){
          gl_FragColor=vec4(horizon(direction),1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  panorama.renderOrder = 2;
  scene.add(panorama);
  const fill = new THREE.HemisphereLight(0xecf6ff, 0xece4d7, 1.46);
  fill.position.set(0, 0, 1);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xfff3d9, 2.24);
  sun.position.set(-13, 24, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -21,
    right: 21,
    bottom: -13,
    top: 13,
    near: 1,
    far: 62,
  });
  sun.shadow.camera.up.set(0, 0, 1);
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.012;
  scene.add(sun);
  // Keep the train at the origin. Move the entire world by the inverse of
  // its track pose, so every object (including sleepers) follows the same curve.
  const heading = new THREE.Group();
  const corridor = new THREE.Group();
  scene.add(heading);
  heading.add(corridor);
  const ballast = new THREE.MeshStandardMaterial({
    map: grainMap(2, 158, 32000),
    roughness: 0.95,
  });
  const grass = new THREE.MeshBasicMaterial({ map: grainMap(1, 177, 43000) });
  grass.map.repeat.set(1, 36);
  const shadeTile = document.createElement("canvas");
  shadeTile.width = shadeTile.height = 128;
  const ctx = shadeTile.getContext("2d");
  const shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  shade.addColorStop(0, "#0a191bcb");
  shade.addColorStop(0.6, "#15252384");
  shade.addColorStop(1, "#15252300");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 128, 128);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadeTile),
    color: 0x303722,
    fog: false,
    transparent: true,
    depthWrite: false,
  });
  const shadowShape = new THREE.PlaneGeometry();
  const leaves = new THREE.MeshBasicMaterial({
    map: texture("tree"),
    alphaTest: 0.54,
    side: THREE.DoubleSide,
  });
  const trees = [0, 1].map((i) => {
    const shape = new THREE.PlaneGeometry().rotateX(Math.PI / 2);
    const uv = shape.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + i) * 0.5);
    return shape;
  });
  // Rotate the foliage around each trunk, not the train, so the two trees
  // in the atlas never present a paper-thin edge as the camera passes.
  leaves.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `
      vec3 trunk=(modelMatrix*instanceMatrix[3]).xyz;
      float clearance=smoothstep(3.,8.,distance(cameraPosition.xy,trunk.xy));
      vec2 offset=normalize(cameraPosition.xy-trunk.xy);
      trunk.xy+=vec2(-offset.y,offset.x)*transformed.x*length(instanceMatrix[0].xyz);
      trunk.z+=transformed.z*instanceMatrix[2].z;
      trunk.z-=17.*(1.-clearance);
      vec4 mvPosition=viewMatrix*vec4(trunk,1.);
      gl_Position=projectionMatrix*mvPosition;
    `,
    );
  };
  const facade = new THREE.MeshStandardMaterial({
    map: texture("wall"),
    roughness: 0.83,
  });
  const building = new THREE.BoxGeometry().rotateX(Math.PI / 2);
  // A broad, shallow river cuts across one bend of the viaduct. Long strips of
  // reflected sky and ripples are painted once, rather than animated per vertex.
  const waterTile = document.createElement("canvas");
  waterTile.width = waterTile.height = 512;
  const waterCtx = waterTile.getContext("2d");
  const riverColor = waterCtx.createLinearGradient(0, 0, 512, 0);
  riverColor.addColorStop(0, "#658d88");
  riverColor.addColorStop(0.45, "#8ab9c5");
  riverColor.addColorStop(1, "#658d88");
  waterCtx.fillStyle = riverColor;
  waterCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    waterCtx.fillStyle = i % 3 ? "#e7fafb38" : "#24586330";
    waterCtx.fillRect(
      Math.random() * 512,
      Math.random() * 512,
      2 + Math.random() * 22,
      1.3,
    );
  }
  const waterMap = new THREE.CanvasTexture(waterTile);
  waterMap.colorSpace = THREE.SRGBColorSpace;
  waterMap.wrapT = THREE.RepeatWrapping;
  waterMap.repeat.y = 12;
  const water = new THREE.MeshBasicMaterial({ map: waterMap });
  const lighting = buildRouteLighting(
    scene,
    skyUniforms,
    sun,
    fill,
    grass,
    leaves,
    water,
    ballast,
  );
  const nightWindows = new THREE.MeshBasicMaterial();
  const tiles = [];
  for (let i = -5; i < 5; i++) {
    const river = i === -2;
    const downtown = i === 1 || i === 2 || i === -4;
    const station = i % 5 === 0;
    const tile = new THREE.Group();
    corridor.add(tile);
    tiles.push(tile);
    let { put: piece, finish } = batch(tile, false);
    function put(color, x, y, z, w, d, h, angle = 0, ...rest) {
      const p = trackFrame(i * 100 + x, y);
      const [rx, ry, rz] = typeof angle === "number" ? [0, angle, 0] : angle;
      piece(color, p.x, p.y, z, w, d, h, [rx, ry, rz + p.yaw, "ZXY"], ...rest);
    }
    // Join rail chords end-to-end rather than stretching a single flat mesh.
    function span(color, x, y, z, width, height, material) {
      const a = trackFrame(i * 100 + x - 2.5, y),
        b = trackFrame(i * 100 + x + 2.5, y);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      piece(
        color,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2,
        z,
        len + 0.002 + width * 0.005,
        width,
        height,
        [0, 0, Math.atan2(b.y - a.y, b.x - a.x)],
        undefined,
        material,
      );
    }
    for (let x = -47.5; x < 50; x += 5) {
      const crossing = river && Math.abs(x) < 35;
      if (!crossing)
        span(downtown ? 0x777b69 : 0x516c3c, x, 0, -7, 230, 1, grass);
      for (const side of [-1, 1]) {
        if (crossing && side === -1) continue;
        const y = 2.1 + side * 8.1;
        if (station && side === -1) {
          // A pedestrian forecourt keeps the stairs and columns off the road.
          span(0xa6aca6, x, y, -6.43, 9.4, 0.16, ballast);
          put(0x868d88, x, y, -6.34, 0.04, 9.4, 0.016);
          continue;
        }
        span(0x495056, x, y, -6.43, 5.75, 0.14, ballast);
        span(0xc7c6ac, x, y + side * 2.65, -6.32, 0.136, 0.018);
        span(0xb3b4a7, x, y + side * 2.96, -6.28, 0.19, 0.23);
        put(0xe0d09c, x, y, -6.32, 2.38, 0.117, 0.014);
        span(0xa3a9a5, x, y + 3.86 * side, -6.37, 1.72, 0.19);
        if (crossing) span(0x75898e, x, y, -6.68, 6.15, 0.43);
      }
      span(0x8e9799, x, 2.1, -0.65, 8.45, 0.95);
      span(0x66787c, x, 2.1, -1.25, 6.05, 0.4);
      // Cable troughs and the segmented maintenance path between the tracks.
      span(0x6d7473, x, 2.1, -0.08, 0.76, 0.19);
      for (const dx of [-1.25, 1.25])
        put(0xb9b9ac, x + dx, 2.1, 0.04, 2.47, 0.68, 0.06);
      for (const y of [0, 4.2]) {
        span(0x64605f, x, y, -0.19, 3.35, 0.12, ballast);
        for (const side of [-1, 1]) {
          const r = y + side * 0.74;
          span(0x654638, x, r, -0.068, 0.102, 0.135);
          span(0xced2d1, x, r, 0.008, 0.082, 0.032, steel);
        }
        for (const z of [5.25, 5.7]) span(0x453c30, x, y, z, 0.019, 0.019);
        if (x % 10 === 2.5 || x % 10 === -7.5)
          put(0x4d514f, x, y, 5.47, 0.014, 0.014, 0.46);
      }
      for (const y of [-2.02, 6.22]) {
        span(0xc1c6bf, x, y, 0.04, 0.24, 0.65);
        for (const z of [0.61, 1.05]) span(0x62777a, x, y, z, 0.045, 0.048);
        for (const dx of [-1.25, 1.25])
          put(0x66777a, x + dx, y, 0.64, 0.05, 0.05, 0.91);
        if (downtown) {
          // Off-white acoustic panels, deep teal joint caps and a short sight gap.
          const side = y < 0 ? -1 : 1;
          const edge = y + 0.16 * side;
          put(0x879b9c, x, edge, 0.9, 4.99, 0.08, 1.24);
          put(0xc3cbc2, x, edge, 1.67, 4.99, 0.08, 0.27);
          put(0x3e6264, x, edge, 1.84, 5.02, 0.13, 0.064);
          for (const dx of [-2.5, 0])
            put(0x536f73, x + dx, edge, 1.04, 0.094, 0.18, 1.69);
        }
      }
    }
    if (river) {
      put(0xffffff, 0, 0, -7.46, 82, 230, 0.05, 0, undefined, water);
      for (const side of [-1, 1]) {
        // The banks run across the curve, not along the bridge.
        put(0x948f7d, side * 36, 0, -6.87, 2.8, 230, 1.4);
        put(0xb8b7a4, side * 37.5, 0, -6.14, 4.2, 230, 0.22);
        put(0xd0b685, side * 38, 0, -6.02, 0.11, 230, 0.035);
      }
    }
    for (const x of [-37.5, -12.5, 12.5, 37.5]) {
      put(0x808983, x, 2.1, -1.71, 2.2, 6.5, 0.6);
      put(
        0xa3aba6,
        x,
        2.1,
        -4.94,
        1.84,
        6,
        1.84,
        [Math.PI / 2, 0, 0],
        kit.cylinder,
      );
    }
    for (let j = 0; j < 154; j++) {
      const x = ((j + 0.5) * 100) / 154 - 50;
      for (const y of [0, 4.2]) {
        put(0xa8a49b, x, y, -0.126, 0.22, 2.36, 0.087);
        for (const side of [-1, 1])
          put(0x473b37, x, y + 0.74 * side, -0.078, 0.16, 0.34, 0.046);
      }
    }
    let seed = i + 7;
    const rand = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    for (const x of [-25, 25]) {
      put(0x42575e, x, 6, 3, 0.19, 0.21, 6.72);
      put(0x42575e, x, 2.4, 6.12, 0.18, 8.1, 0.14);
      put(0x42575e, x, 5.1, 5.47, 0.12, 2.18, 0.12, [0.63, 0, 0]);
      for (const y of [0, 4.2]) {
        put(0x3e4b49, x, y, 5.69, 0.094, 0.094, 0.85);
        for (let n = 0; n < 4; n++)
          put(0x293d39, x, y, 5.8 + n * 0.075, 0.19, 0.19, 0.04);
      }
    }
    if (!station) {
      // Bidirectional signal with sun hoods, a service box and a striped foot.
      const y = -2.19;
      put(
        0x899795,
        0,
        y,
        1.39,
        0.14,
        2.69,
        0.14,
        [Math.PI / 2, 0, 0],
        kit.cylinder,
      );
      put(0x34484e, 0, y, 0.49, 0.32, 0.32, 0.56);
      for (let k = 0; k < 4; k++)
        put(
          k % 2 ? 0x222829 : 0xffbb23,
          0,
          y,
          0.82 + k * 0.14,
          0.16,
          0.14,
          0.16,
          [Math.PI / 2, 0, 0],
          kit.cylinder,
        );
      put(0x172327, 0, y, 2.9, 0.27, 0.46, 0.98);
      for (const dir of [-1, 1]) {
        for (const level of [-1, 0, 1]) {
          const z = 2.9 + level * 0.285;
          put(0x101519, dir * 0.24, y, z + 0.126, 0.24, 0.31, 0.032);
          put(
            0x405052,
            dir * 0.15,
            y,
            z,
            0.237,
            0.063,
            0.237,
            [0, 0, Math.PI / 2],
            kit.cylinder,
          );
          put(
            0x122127,
            dir * 0.178,
            y,
            z,
            0.195,
            0.018,
            0.195,
            [0, 0, Math.PI / 2],
            kit.cylinder,
            glow,
          );
        }
      }
    }
    finish();
    // Hide expensive outdoor vegetation and facades behind the tunnel walls.
    const neighborhood = new THREE.Group();
    tile.add(neighborhood);
    tile.userData.neighborhood = neighborhood;
    ({ put: piece, finish } = batch(neighborhood, false));
    // Cantilevered street lights along the boulevard. The footings sit on the
    // far curb rather than in the scooter or pedestrian lanes.
    for (const x of [-34, 0, 34]) {
      put(0x626d73, x, 13.17, -2.62, 0.122, 0.122, 7.38);
      put(0x8c9799, x, 12.44, 1.17, 0.12, 1.58, 0.12, [-0.17, 0, 0]);
      put(0x404d54, x, 11.66, 1.26, 0.49, 1.02, 0.18);
      put(0xffe4ad, x, 11.66, 1.16, 0.38, 0.83, 0.037, 0, undefined, glow);
    }
    if (river) {
      // Along the river bank: low flood walls, cycle path lights and a section
      // of red truss road bridge off to one side.
      for (let y = -90; y <= 90; y += 15) {
        for (const bank of [-1, 1]) {
          put(0x677e7e, 39 * bank, y, -3.66, 0.12, 0.12, 4.8);
          put(0xe6e5db, 39 * bank, y, -1.24, 0.56, 0.32, 0.11);
        }
      }
      for (const y of [33, 40]) {
        for (const z of [-2.65, 1.65]) put(0x9c473a, 0, y, z, 88, 0.38, 0.32);
        for (let k = 0; k < 16; k++) {
          const x = -41.25 + k * 5.5;
          put(0xb95a47, x, y, -0.5, 7, 0.26, 0.25, (k % 2 ? 1 : -1) * 0.663);
          if (k % 4 === 0) put(0x8d9491, x, y, -5.2, 1.5, 1.5, 5.2);
        }
      }
      put(0x6a7474, 0, 36.5, -2.8, 88, 7.4, 0.42);
      for (const side of [-1, 1]) {
        put(0x7e8888, 43 * side, 36.5, -4.83, 2.5, 7.4, 4);
        put(0x6a7474, 58 * side, 36.5, -4.57, 29.5, 7.4, 0.42, 0.12 * side);
      }
    }
    for (const s of [-1, 1]) {
      if (river) continue;
      const treeCount = downtown ? 8 : station ? 14 : 22;
      for (let k = 0; k < treeCount; k++) {
        const x = rand() * 100 - 50,
          y = s * (12 + rand() * (downtown ? 5 : 16)) + 2,
          h = 6 + rand() * (downtown ? 6 : 11);
        const angle = rand() * Math.PI;
        put(
          0xffffff,
          x + 0.12 * h,
          y - 0.12 * h,
          -6.46,
          h * 0.83,
          h * 0.75,
          1,
          0,
          shadowShape,
          shadowMat,
        );
        put(
          [0xdbe3dd, 0xfaffef, 0xe7eacd, 0xc4d6dc][k % 4],
          x,
          y,
          -7.1 + h / 2,
          h,
          1,
          h,
          0,
          trees[k % 2],
          leaves,
        );
        const bush = 3.6 + angle;
        put(
          0xc5ceaa,
          x + 2.5,
          2 + s * (12 + angle),
          -8.2 + bush / 2,
          bush * 1.32,
          1,
          bush,
          0,
          trees[1 - (k % 2)],
          leaves,
        );
      }
      if (downtown) {
        // Narrow shop houses, projecting awnings and parapets along the boulevard.
        for (let j = 0; j < 9; j++) {
          const x = -40 + j * 10,
            y = 2 + s * (23 + rand() * 1.8);
          const h = 9.5 + rand() * 5;
          const tint = [0xcdb09c, 0xe7ded6, 0xbdcbcd, 0xd4cdb3][j % 4];
          put(tint, x, y, h / 2 - 6.5, 9.9, 10, h, 0, building, facade);
          put(0x8f958f, x, y, h - 6.45, 9.99, 10.3, 0.24);
          put(0xd4d0c7, x + 1, y, h - 5.6, 4.5, 3.8, 1.74);
          const awning = [0x247773, 0xb13b35, 0x436485, 0xc7873f][(j + 1) % 4];
          put(awning, x, y - s * 5.58, -3.3, 9.76, 1.46, 0.29, [
            s * 0.15,
            0,
            0,
          ]);
          put(0xe8dfca, x + 3.42, y - s * 5.55, -0.4, 0.26, 1.1, 4.76);
          for (let k = 0; k < 4; k++)
            put(awning, x + 3.42, y - s * 5.56, 1.07 - k, 0.275, 0.76, 0.74);
        }
      }
      for (let j = 0; j < 5; j++) {
        const x = -32 + 16 * j,
          y = (downtown ? 39 + rand() * 21 : 45 + rand() * 36) * s,
          levels = 1 + Math.floor(rand() * (downtown ? 4 : 3));
        if (rand() < (downtown ? 0.08 : station ? 0.31 : 0.58)) continue;
        const tint = [0xe7dccb, 0xdbe6eb, 0xead2c0, 0xf8f7e8][j % 4];
        for (let l = 0; l < levels; l++)
          put(tint, x, y, 12 * l - 0.5, 13, 13, 12, 0, building, facade);
        for (let floor = 0; floor < levels * 4; floor++)
          for (let pane = -2; pane <= 2; pane++)
            if ((floor * 7 + 2 * pane + j * 3 + i + 10) % 9 < 3)
              put(
                0xffde99,
                x + pane * 2.48,
                y - s * 6.515,
                -4.68 + floor * 3,
                1.42,
                0.03,
                1.17,
                0,
                undefined,
                nightWindows,
              );
        const top = levels * 12 - 6.5;
        put(0x7b8587, x, y, top, 13.3, 13.3, 0.38);
        put(0xc5c6bd, x, y, top + 1.1, 6.2, 5.8, 2.2);
        put(0x778383, x, y, top + 2.24, 6.6, 6.1, 0.22);
        if (levels >= 3) {
          put(0x677879, x, y, top + 4.04, 0.11, 0.11, 3.78);
          put(0xff6955, x, y, top + 6, 0.24, 0.24, 0.24, 0, undefined, glow);
          for (let level = 1; level <= levels; level++) {
            // Projecting balcony floors break up the repeated facade texture.
            for (const floor of [3, 6, 9, 12])
              put(
                0xc3c1b0,
                x + 3,
                y - s * 6.84,
                (level - 1) * 12 + floor - 6.6,
                5.7,
                0.88,
                0.19,
              );
          }
        }
        put(
          0xa9b4b7,
          x + 4,
          y + 3,
          top + 1.2,
          1.9,
          2.4,
          1.9,
          [Math.PI / 2, 0, 0],
          kit.cylinder,
          steel,
        );
      }
    }
    finish();
  }

  const platform = new THREE.Group();
  scene.userData.platform = platform;
  platform.name = "stationPlatform";
  corridor.add(platform);
  buildPlatformLayouts(scene, platform, batch);
  const deck = batch(platform);
  // Thin structural slab and tile finish, in four spans around a clear stairwell.
  const stairs = platformStairs;
  for (const [left, right, back, front] of [
    [-31, stairs.left, -6.7, -1.7],
    [stairs.left, stairs.right, -6.7, stairs.back],
    [stairs.left, stairs.right, stairs.front, -1.7],
    [stairs.right, 31, -6.7, -1.7],
  ]) {
    const y = (back + front) / 2;
    deck.put(
      0x959d9b,
      (left + right) / 2,
      y,
      1.355,
      right - left,
      front - back,
      0.32,
    );
    for (let x = left; x < right; x++)
      deck.put(0xb5bcb9, x + 0.5, y, 1.522, 0.992, front - back - 0.006, 0.016);
  }
  deck.put(0xf0bc35, 0, -1.86, 1.525, 62, 0.18, 0.03);
  deck.put(0x244651, 0, -4.4, 5.77, 62, 5.26, 0.23);
  deck.put(0xcbd7db, 0, -4.4, 5.62, 62, 5.26, 0.11);
  for (const z of [1.84, 2.46, 2.53])
    deck.put(0x94a5aa, 0, -6.46, z, 62, 0.063, 0.057, 0, undefined, steel);
  for (let x = -30; x <= 30; x += 1.5) {
    deck.put(0x899b9d, x, -6.46, 2.03, 0.047, 0.085, 1.03);
    deck.put(0xd3a340, x, -2.34, 1.54, 1.48, 0.27, 0.017);
    for (const offset of [-0.08, 0, 0.08])
      deck.put(0xf6d14f, x, -2.34 + offset, 1.552, 1.42, 0.026, 0.012);
  }
  for (const x of platformBenches) {
    for (const dx of [-1, 1])
      deck.put(0x364b53, x + dx, -4.48, 1.76, 0.09, 0.3, 0.48);
    for (let j = -2; j <= 2; j++) {
      deck.put(0x34796f, x + j * 0.56, -4.48, 1.97, 0.54, 0.54, 0.08);
      deck.put(
        0x488577,
        x + j * 0.56,
        -4.77,
        2.22,
        0.54,
        0.08,
        0.54,
        [0.13, 0, 0],
      );
    }
  }
  for (const { x, y, width, depth } of platformColumns) {
    deck.put(0x48676c, x, y, 3.5, width, depth, 4.1);
    deck.put(0x48676c, x, -4, 5.45, 0.2, 4, 0.23);
    deck.put(0x465a64, x, y + 0.73, 4.86, 0.115, 2.1, 0.127, [0.7, 0, 0]);
    deck.put(0x334755, x, y, 1.69, 0.38, 0.42, 0.32);
    deck.put(0x74bc99, x, y, 2.25, 0.29, 0.34, 1.5);
    deck.put(0xfdf6df, x, -3, 5.28, 3.9, 0.14, 0.06, 0, undefined, glow);
  }
  const concourse = buildConcourse(platform, deck, kit);
  deck.finish();
  const signs = [];
  for (const { x, y, z, width, height } of platformSigns) {
    const sign = display(platform, x, y, z, width, height);
    sign.mesh.rotation.z = Math.PI;
    signs.push(sign);
  }
  const traffic = buildTraffic(
    corridor,
    blocks,
    uniforms,
    kit,
    skyUniforms,
    sampleSky,
  );
  const updateSignals = buildRouteSignals(corridor, kit);
  const updateCity = buildRouteCity(corridor, platform, kit);
  const surfaces = new Set();
  corridor.traverse(({ material }) => {
    if (material?.fog && !material.transparent) surfaces.add(material);
  });
  for (const material of surfaces) {
    const setup = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + "-horizon";
    material.onBeforeCompile = (shader, renderer) => {
      setup.call(material, shader, renderer);
      Object.assign(shader.uniforms, skyUniforms);
      const varying = "varying vec3 skyRay;\n";
      shader.vertexShader =
        varying +
        shader.vertexShader.replace(
          "#include <fog_vertex>",
          `
        #include <fog_vertex>
        skyRay=mvPosition.xyz*mat3(viewMatrix);
      `,
        );
      shader.fragmentShader =
        varying +
        sampleSky +
        shader.fragmentShader.replace(
          "#include <fog_fragment>",
          `
        #include <fog_fragment>
        if(vFogDepth>routeVisibility*.5){
          vec3 farColor=linearToOutputTexel(vec4(horizon(skyRay),1.)).rgb;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,farColor,smoothstep(routeVisibility*.5,routeVisibility*.91,vFogDepth));
        }
      `,
        );
    };
  }
  const period = trackFrame(1000).x;
  let last;
  return function positionTrack(train, dt) {
    const x = train.position;
    const trafficMoving = traffic(train, dt);
    updateSignals(train);
    const nearest = Math.round(x / 500);
    const cameraFrame = trackFrame(x),
      stop = trackFrame(nearest * 500);
    heading.rotation.z = -cameraFrame.yaw;
    corridor.position.set(-cameraFrame.x, -cameraFrame.y, 0);
    skyAngle.value = scene.environmentRotation.z =
      Math.PI / 2 - cameraFrame.yaw;
    const weather = lighting(train, cameraFrame.yaw);
    nightWindows.visible = weather.day < 0.76;
    nightWindows.color.setScalar(0.1 + (1 - weather.day) * 0.78);
    const cityMoving = updateCity(train, nearest, weather);
    platform.position.set(stop.x, stop.y, 0);
    platform.rotation.z = stop.yaw;
    concourse.visible = Math.abs(x - nearest * 500) < 80;
    if (last !== nearest) {
      last = nearest;
      for (const { ctx, map } of signs) {
        const { width, height } = ctx.canvas;
        ctx.fillStyle = "#112f3b";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = "#9cd443";
        ctx.fillRect(0, height - 14, width, 14);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 54px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(stopName(nearest), width / 2, 61, width * 0.88);
        ctx.font = "bold 23px sans-serif";
        ctx.fillStyle = "#c0e492";
        // The sign faces +Y, so increasing track distance points left on screen.
        ctx.fillText(
          "← " + stopName(nearest + 1),
          width * 0.21,
          95,
          width * 0.38,
        );
        ctx.fillText(
          stopName(nearest - 1) + " →",
          width * 0.79,
          95,
          width * 0.38,
        );
        map.needsUpdate = true;
      }
    }
    tiles.forEach((tile, i) => {
      const gap = (i - 5) * 100 - x;
      const cycle = Math.round(gap / 1000);
      tile.position.x = -cycle * period;
      tile.visible = Math.abs(gap - cycle * 1000) < 300;
      tile.userData.neighborhood.visible =
        routeTunnelDepth(x + gap - cycle * 1000) < 0.5 &&
        Math.abs(gap - cycle * 1000) < weather.fogFar + 95;
    });
    return trafficMoving || cityMoving;
  };
}

// Keep the building shell visible from the line. The smaller fittings below the
// slab share an instanced batch and are culled as a room beyond the platform.
function buildConcourse(
  platform,
  deck,
  { batch, display, glow, steel, cylinder },
) {
  const room = new THREE.Group();
  platform.add(room);
  const { put, finish } = batch(room, false);
  const floor = -2.24,
    ceiling = 1.195;
  const teal = 0x215958,
    cladding = 0xe2e6de,
    edge = 0x394d53,
    yellow = 0xf4be32;
  const vertical = [Math.PI / 2, 0, 0];
  const metal = (...args) => put(...args, 0, undefined, steel);
  const light = (...args) => put(...args, 0, undefined, glow);

  // The outer half of the hall projects beyond the platform. Its roof butts
  // against the deck without bridging the opening above the steps.
  deck.put(0x708084, 0, -5.9, floor - 0.2, 50.4, 7.24, 0.36);
  deck.put(0x8d9c9d, 0, -8.11, 1.31, 50.4, 2.82, 0.23);
  deck.put(0xaab5b5, 0, -2.34, -0.52, 50.4, 0.14, 3.44);
  deck.put(0x598583, 0, -9.4, -1.79, 50.4, 0.18, 0.96);
  deck.put(0x33716f, 0, -9.4, 0.91, 50.4, 0.18, 0.58);
  deck.put(0xbac3bf, -25, -5.9, -0.52, 0.22, 7.1, 3.44);
  // Two open exit portals lead to covered exterior landings at the east end.
  deck.put(0xbac3bf, 25, -5.9, 0.69, 0.26, 7.1, 1.01);
  for (const [y, width] of [
    [-9.08, 0.76],
    [-5.9, 1.2],
    [-2.72, 0.76],
  ])
    deck.put(cladding, 25, y, -1.03, 0.26, width, 2.42);
  for (const y of [-4.2, -7.6]) {
    deck.put(0x9ca8a3, 26.92, y, floor - 0.12, 3.68, 2.54, 0.24);
    deck.put(teal, 26.92, y, 0.32, 3.68, 2.54, 0.24);
    for (const side of [-1, 1]) {
      metal(0x9bb4b1, 24.86, y + side * 1.11, -1.03, 0.18, 0.13, 2.43);
      put(edge, 28.57, y + side * 1.14, -1.03, 0.115, 0.115, 2.43);
      for (const z of [-1.9, -1.55, -1.2])
        metal(0xb4c0bb, 26.9, y + side * 1.14, z, 3.45, 0.06, 0.06);
    }
    for (let i = 0; i < 24; i++)
      put(
        0xa5ada4,
        28.9 + i * 0.3,
        y,
        floor - 0.24 - i * 0.178,
        0.306,
        2.3,
        0.21,
      );
    for (const side of [-1, 1])
      put(edge, 32.4, y + side * 1.12, floor - 1.18, 8.4, 0.08, 0.08, 0.536);
    light(0xf4fffa, 26.83, y, 0.17, 2.23, 0.12, 0.04);
    wayfinding(
      24.79,
      y,
      0.51,
      2.13,
      -Math.PI / 2,
      y > -6 ? "出口 1" : "出口 2",
      "EXIT   ↓",
      "#ffe565",
    );
  }
  for (let x = -24; x <= 24; x += 6) {
    deck.put(0x8c9998, x, -5.8, -2.68, 1.05, 6.9, 0.48);
    deck.put(0x889390, x, -5.8, -4.75, 1.15, 3.98, 1.15, vertical, cylinder);
    for (const y of [-2.63, -9.09]) {
      deck.put(cladding, x, y, -0.52, 0.46, 0.46, 3.44);
      put(teal, x, y, -0.25, 0.47, 0.47, 0.46);
      put(0x8dc43b, x, y, 0.04, 0.47, 0.47, 0.08);
      metal(0x879291, x, y, -2.02, 0.51, 0.51, 0.44);
    }
    if (x !== -18) put(0x9eaaa8, x, -5.85, 1.045, 0.42, 6.95, 0.29);
  }
  // Window mullions, kick plates, acoustic ceiling strips and recessed lamps.
  for (let x = -24; x <= 24; x += 1.5)
    deck.put(0x2d525a, x, -9.39, -0.36, 0.072, 0.13, 1.94);
  for (const z of [-1.3, -1.08, 0.32, 0.62])
    put(edge, 0, -9.36, z, 50, 0.15, 0.075);
  for (const [z, h, color] of [
    [-2.09, 0.29, edge],
    [-0.41, 0.45, teal],
    [-0.12, 0.08, 0x9ac846],
  ])
    put(color, 0, -2.43, z, 50, 0.074, h);
  for (let x = -23.75; x < 25; x += 1.5)
    put(0x637b78, x, -2.418, -0.52, 0.02, 0.022, 3.39);
  for (const y of [-8.3, -7.52, -6.68, -5.9, -5.1, -4.32, -3.5, -2.96]) {
    for (const [left, right] of y < -6.15 || y > -3.75
      ? [[-25, 25]]
      : [
          [-25, -21],
          [-14, 25],
        ])
      put(
        0xd2d7d1,
        (left + right) / 2,
        y,
        ceiling - 0.018,
        right - left,
        0.055,
        0.035,
      );
  }
  for (let x = -21; x < 25; x += 6) {
    for (const y of [-7.63, -3.35]) {
      put(edge, x, y, 1.095, 4.84, 0.31, 0.16);
      light(0xfff9e9, x, y, 1, 4.63, 0.238, 0.034);
    }
  }

  // Large format terrazzo joints and tactile guidance through the wide gate.
  put(0xc7c9be, 0, -5.9, floor - 0.01, 50, 7.12, 0.02);
  for (let x = -25; x <= 25; x++)
    put(0x959d96, x, -5.9, floor + 0.001, 0.011, 7, 0.002);
  for (let y = -9.05; y < -2.4; y += 0.875)
    put(0x959d96, 0, y, floor + 0.001, 50, 0.011, 0.002);
  put(0xc5962c, 5, -5.55, floor + 0.005, 38, 0.35, 0.009);
  for (const y of [-5.66, -5.55, -5.44])
    put(yellow, 5, y, floor + 0.013, 38, 0.044, 0.01);
  for (const x of [-13.65, -6.45, -3.94, 22.9]) {
    put(yellow, x, -5.55, floor + 0.018, 0.51, 0.52, 0.008);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        put(
          0xd69c1f,
          x + i * 0.095,
          -5.55 + j * 0.095,
          floor + 0.028,
          0.044,
          0.012,
          0.044,
          vertical,
          cylinder,
        );
  }

  // Twenty-two equal risers run down in +X. The high landing has a guard on
  // three sides, leaving the top (-21) and bottom (-14) unobstructed.
  const rise = (1.53 - floor) / 22,
    run = 7 / 22;
  for (let i = 0; i < 22; i++) {
    const x = -21 + (i + 0.5) * run,
      top = 1.53 - (i + 1) * rise;
    put(0xb3b8af, x, -4.95, top - rise / 2, run + 0.002, 2.4, rise);
    put(
      i === 0 || i === 21 ? yellow : edge,
      x + run / 2 - 0.034,
      -4.95,
      top + 0.004,
      0.053,
      2.38,
      0.008,
    );
  }
  for (const y of [-6.15, -3.75]) {
    for (const z of [1.73, 2.17, 2.59])
      metal(0xb8c8c7, -17.5, y, z, 7.04, 0.055, 0.055);
    for (let x = -21; x <= -14; x++) put(edge, x, y, 2.05, 0.06, 0.06, 1.08);
    const railY = y < -5 ? y + 0.12 : y - 0.12;
    for (let i = 0; i <= 7; i++)
      put(
        0x527373,
        -21 + i,
        railY,
        1.88 - (i * rise) / run,
        0.054,
        0.054,
        1.17,
      );
    const slope = Math.atan2(rise, run),
      length = Math.hypot(7, rise * 22);
    put(edge, -17.5, railY, -0.62, length, 0.14, 0.31, slope);
    put(
      0xe0e9e9,
      -17.5,
      railY,
      0.535,
      length,
      0.066,
      0.066,
      slope,
      undefined,
      steel,
    );
  }
  for (const z of [1.73, 2.17, 2.59])
    metal(0xb8c8c7, -14, -4.95, z, 0.055, 2.4, 0.055);

  // Fare gates. Leave a wide, barrier-free passage at the tactile path.
  for (const y of [-8.22, -7.27, -6.32, -4.78, -3.83, -2.88]) {
    put(edge, -5.2, y, -2.16, 1.48, 0.36, 0.16);
    metal(0xd0ddda, -5.2, y, -1.74, 1.44, 0.31, 0.78);
    put(teal, -5.2, y, -1.34, 1.5, 0.33, 0.1);
    put(0x192b32, -5.69, y, -1.26, 0.49, 0.31, 0.1, 0.13);
    put(0x8dc646, -5.77, y, -1.209, 0.174, 0.19, 0.013, 0.13);
    put(0x162f38, -5.926, y, -1.6, 0.036, 0.275, 0.39);
    for (const side of [-1, 1])
      put(
        0x39ffc1,
        -5.948,
        y + side * 0.044,
        -1.6,
        0.015,
        0.045,
        0.154,
        [-side * 0.62, 0, 0],
        undefined,
        glow,
      );
    if (y !== -6.32 && y !== -2.88)
      put(0x97beb9, -5.2, y + 0.47, -1.73, 0.05, 0.64, 0.53);
  }
  // Window-side ticket machines with inset screens, smart-card readers and trays.
  const pickShape = new THREE.BoxGeometry(1.1, 1.13, 2.14);
  const pickMaterial = new THREE.MeshBasicMaterial();
  platform.userData.ticketMachines = [];
  for (const x of [0.4, 1.56, 2.72]) {
    // Explicit raycasts still hit invisible meshes. Match the cabinet and
    // protruding tray, leaving the overhead sign and neighbouring gaps clear.
    const pick = new THREE.Mesh(pickShape, pickMaterial);
    pick.visible = false;
    pick.position.set(x, -8.755, -1.17);
    pick.userData.ticketMachine = true;
    room.add(pick);
    platform.userData.ticketMachines.push(pick);
    put(edge, x, -8.94, -1.17, 1.1, 0.76, 2.14);
    metal(0xbac3c4, x, -8.535, -1.22, 1.03, 0.06, 1.95);
    put(teal, x, -8.475, -0.22, 1.05, 0.15, 0.22);
    put(0x1a2f39, x - 0.065, -8.49, -0.75, 0.78, 0.087, 0.65);
    light(0x80cfe1, x - 0.065, -8.44, -0.75, 0.71, 0.026, 0.57);
    for (let i = 0; i < 3; i++)
      light(0xebfbf9, x - 0.065, -8.42, -0.62 - i * 0.125, 0.55, 0.017, 0.077);
    put(edge, x - 0.18, -8.38, -1.28, 0.56, 0.38, 0.11);
    put(yellow, x - 0.26, -8.3, -1.219, 0.18, 0.13, 0.018);
    put(edge, x + 0.33, -8.483, -1.2, 0.18, 0.066, 0.55);
    put(0x203136, x, -8.5, -1.69, 0.76, 0.092, 0.21);
  }
  function wayfinding(x, y, z, width, rotation, main, sub, color = "#c1ef75") {
    const across = rotation === Math.PI;
    const h = width * 0.186;
    const dx = Math.sin(rotation),
      dy = -Math.cos(rotation);
    const board = display(
      room,
      x + dx * 0.068,
      y + dy * 0.068,
      z,
      width,
      h,
      0,
      768,
    );
    board.mesh.rotation.z = rotation;
    const { ctx, map } = board;
    ctx.fillStyle = "#102f38";
    ctx.fillRect(0, 0, 768, 144);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 14, 144);
    ctx.font = "bold 64px 'Microsoft JhengHei',sans-serif";
    ctx.fillText(main, 42, 76, 695);
    ctx.font = "bold 30px sans-serif";
    ctx.fillStyle = "#f0f6f3";
    ctx.fillText(sub, 48, 122, 680);
    map.needsUpdate = true;
    put(
      edge,
      x,
      y,
      z,
      across ? width + 0.05 : 0.12,
      across ? 0.12 : width + 0.05,
      h + 0.05,
    );
    const top = z > 1.53 ? 5.58 : ceiling;
    for (const offset of [-0.37, 0.37])
      put(
        edge,
        x + (across ? offset * width : 0),
        y + (across ? 0 : offset * width),
        (z + top) / 2,
        0.045,
        0.045,
        top - z,
      );
  }
  wayfinding(
    -5.2,
    -5.55,
    0.36,
    4.52,
    -Math.PI / 2,
    "↑  出口  1・2     售票處  ↗",
    "EXIT                         TICKETS",
    "#ffe565",
  );
  wayfinding(-13.92, -4.95, 0.48, 2.33, Math.PI / 2, "↑  月台", "PLATFORM");
  wayfinding(-21.1, -4.95, 4.24, 2.46, -Math.PI / 2, "↘  穿堂層", "CONCOURSE");
  wayfinding(
    -13.92,
    -4.95,
    3.95,
    2.46,
    Math.PI / 2,
    "←  出口・穿堂層",
    "EXIT   /   CONCOURSE",
    "#ffe565",
  );
  wayfinding(
    1.55,
    -8.65,
    0.4,
    3.38,
    Math.PI,
    "自動售票機",
    "TICKET VENDING MACHINES",
  );
  wayfinding(
    14,
    -5.55,
    0.36,
    3.67,
    -Math.PI / 2,
    "↖  出口 1    出口 2 ↗",
    "EXIT 1               EXIT 2",
    "#ffe565",
  );
  finish();
  return room;
}

// One set of four illuminated heads follows the repeating 500 m blocks. Only
// recycle behind the fog, with a yellow approach aspect at 100 m and red behind.
function buildRouteSignals(parent, { cylinder, glow, display }) {
  const lamps = new THREE.InstancedMesh(cylinder, glow, 8);
  lamps.frustumCulled = false;
  parent.add(lamps);
  const scratch = new THREE.Object3D();
  const heads = [100, 200, 300, 400].map((distance) => {
    const board = display(parent, 0, 0, 1.95, 0.66, 0.46, 0, 256);
    return { distance, board };
  });
  return ({ position, direction }) => {
    let changed = false;
    heads.forEach((head, i) => {
      const { distance, board } = head;
      const s = distance + Math.round((position - distance) / 500) * 500;
      const passed = (s - position) * direction < 0;
      if (
        head.s === s &&
        head.direction === direction &&
        head.passed === passed
      )
        return;
      changed = true;
      head.s = s;
      head.direction = direction;
      head.passed = passed;
      const toStop = direction === 1 ? 500 - distance : distance;
      const caution = toStop === 100;
      for (const side of [-1, 1]) {
        const red = side === direction || passed;
        const aspect = red ? -1 : caution ? 0 : 1;
        const p = trackFrame(s + 0.19 * side, -2.19);
        scratch.position.set(p.x, p.y, 2.9 + aspect * 0.285);
        scratch.rotation.z = p.yaw + Math.PI / 2;
        scratch.scale.set(0.194, 0.014, 0.194);
        scratch.updateMatrix();
        const index = i * 2 + (side > 0 ? 1 : 0);
        lamps.setMatrixAt(index, scratch.matrix);
        lamps.setColorAt(
          index,
          new THREE.Color(red ? 0xff3527 : caution ? 0xffc21d : 0x38ffc5),
        );
      }
      const p = trackFrame(s - direction * 0.104, -2.19);
      board.mesh.position.set(p.x, p.y, 1.95);
      board.mesh.rotation.z = p.yaw - (direction * Math.PI) / 2;
      const { ctx, map } = board;
      ctx.fillStyle = caution ? "#ffcd40" : "#f3f3e8";
      ctx.fillRect(0, 0, 256, 180);
      ctx.strokeStyle = ctx.fillStyle = "#142127";
      ctx.lineWidth = 7;
      ctx.strokeRect(7, 7, 242, 164);
      ctx.font = "bold 70px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(toStop + " m", 128, 90, 218);
      ctx.font = "bold 39px sans-serif";
      ctx.fillText("距 站", 128, 146);
      map.needsUpdate = true;
    });
    if (changed) {
      lamps.instanceMatrix.needsUpdate = true;
      lamps.instanceColor.needsUpdate = true;
    }
  };
}

function exteriorBlocks(blocks) {
  // The opaque body hides the interior and frame. Keep the actual curved nose,
  // doors, glass, roof and large running gear without drawing every fastener.
  const size = vec();
  return blocks.filter((b) => {
    if ((b.g >= 19 && b.g <= 33) || b.g === 37 || b.g === 39) return true;
    if (b.g === 38 || b.g < 19) {
      b.box.getSize(size);
      return size.length() > (b.g === 10 || b.g === 11 ? 1.1 : 0.52);
    }
    return false;
  });
}

// Only upload a second body when the camera actually leaves the train.
// The running train and the station use the same doors and curved track.
function outsideTrain(scene, blocks, uniforms) {
  const exterior = exteriorBlocks(blocks);
  const door = (b) => b.g >= 28 && b.g <= 33 && b.p <= 16;
  const body = railGeometry(exterior.filter((b) => !door(b)));
  const material = railMaterial(uniforms);
  const leaves = [];
  for (const side of [-1, 1]) {
    for (const direction of [-1, 1]) {
      const leaf = exterior.filter(
        (b) =>
          door(b) &&
          (b.g <= 30 ? -1 : 1) === side &&
          (b.p <= 8 ? -1 : 1) === direction,
      );
      leaves.push({ side, direction, geometry: railGeometry(leaf) });
    }
  }
  const cars = ["A", "B"].map((id) => {
    const group = placeCar(new THREE.Group(), id);
    const shell = new THREE.Mesh(body, material);
    group.add(shell);
    scene.add(group);
    const panels = leaves.map(({ side, direction, geometry }) => {
      const panel = new THREE.Mesh(geometry, material);
      group.add(panel);
      return { panel, side, direction };
    });
    return { group, panels, sign: carSign(id) };
  });
  return (train, visible) => {
    const origin = trackFrame(train.position);
    for (const { group, panels, sign } of cars) {
      group.visible = visible;
      if (!visible) continue;
      const p = trackFrame(train.position - sign * carOffset);
      group.position
        .set(p.x - origin.x, p.y - origin.y, 0.058)
        .applyAxisAngle(vec(0, 0, 1), -origin.yaw);
      group.rotation.z = p.yaw - origin.yaw + (sign < 0 ? Math.PI : 0);
      for (const { panel, side, direction } of panels) {
        const t = side * sign < 0 ? train.doorProgress : 0;
        const slide = clamp((t - 0.13) / 0.87, 0, 1);
        panel.position.set(
          direction * 0.823 * slide * slide * (3 - 2 * slide),
          side * 0.083 * Math.min(1, t / 0.18),
          0,
        );
      }
    }
  };
}

// The other train travels in world space. Recycle it beyond the fog, never
// mirror it while visible when the driver switches ends at a stop.
function buildTraffic(scene, blocks, uniforms, kit, skyUniforms, sampleSky) {
  const train = new THREE.Group();
  scene.add(train);
  const exterior = exteriorBlocks(blocks);
  // Draw the wheel and suspension detail only when close. Both cars share
  // this index buffer and change the draw range without allocating a new mesh.
  const isBogie = (b) => b.g === 10 || b.g === 11;
  const body = exterior.filter((b) => !isBogie(b));
  const geometry = railGeometry([...body, ...exterior.filter(isBogie)]);
  const bodyCount = body.reduce((count, b) => count + b.ix.length, 0);
  const cars = [];
  for (const end of [-1, 1]) {
    const shell = new THREE.Group();
    const material = railMaterial(uniforms);
    // The assembly shader shades in model space; blend its final colour into
    // the same panorama as the guideway, and switch the trailing lights to red.
    Object.assign(material.uniforms, skyUniforms, {
      trailing: { value: false },
    });
    material.vertexShader =
      "varying vec3 skyRay;\n" +
      material.vertexShader.replace(
        "gl_Position=",
        "skyRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=",
      );
    material.fragmentShader =
      sampleSky +
      "\nvarying vec3 skyRay; uniform bool trailing;\n" +
      material.fragmentShader.replace(
        "gl_FragColor=vec4(res,1.);",
        `
        if(lens) res=trailing ? vec3(1.,.08,.025) : vec3(1.,.99,.87);
        vec3 farColor=linearToOutputTexel(vec4(horizon(skyRay),1.)).rgb;
        if(!lens) res*=mix(.44,1.,daylight*(1.-bore)+bore*.36);
        gl_FragColor=vec4(mix(res,farColor,smoothstep(routeVisibility*.34,routeVisibility*.90,length(skyRay))),1.);
      `,
      );
    const mesh = new THREE.Mesh(geometry, material);
    shell.add(mesh);
    const board = kit.display(shell, -8.811, 0, 3.81, 1.21, 0.284, 0.33, 384);
    board.mesh.rotation.z = -Math.PI / 2;
    cars.push({ end, shell, material, board });
    train.add(shell);
  }
  let worldX, direction, journey;
  return (driver, dt) => {
    if (journey !== driver) {
      journey = driver;
      direction = 0;
      worldX = 0;
    }
    if (!driver.paused) {
      if (
        driver.speed &&
        (!direction || Math.abs(worldX - driver.position) > 245)
      ) {
        direction = -driver.direction;
        worldX = driver.position - direction * 245;
      }
      worldX += direction * dt * 16;
    }
    train.visible = !!direction && Math.abs(worldX - driver.position) < 226;
    if (!train.visible) {
      // Don't spawn another pass while parked, even if a wiper or door still
      // requests frames. The next departure starts a fresh pass beyond the fog.
      if (!driver.paused && !driver.speed) direction = 0;
      return false;
    }
    geometry.setDrawRange(
      0,
      Math.abs(worldX - driver.position) < 74 ? Infinity : bodyCount,
    );
    for (const car of cars) {
      const { shell, end, material, board } = car;
      // Each car spans its own bogie centres instead of swinging the entire
      // consist rigidly around its centre coupler on the S bends.
      const centre = worldX + end * carOffset;
      const a = trackFrame(centre - 6, 4.2);
      const b = trackFrame(centre + 6, 4.2);
      shell.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0.058);
      shell.rotation.z =
        Math.atan2(b.y - a.y, b.x - a.x) + (end > 0 ? Math.PI : 0);
      material.uniforms.trailing.value = end !== direction;
      board.mesh.visible = end === direction;
      const next = (Math.floor((worldX * direction) / 500) + 1) * direction;
      if (end !== direction || car.next === next) continue;
      car.next = next;
      const { ctx, map } = board;
      ctx.fillStyle = "#111e20";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = "#ffbd45";
      ctx.font = "bold 54px monospace";
      ctx.textAlign = "center";
      ctx.fillText("往 " + stopName(next), 192, 64, 364);
      map.needsUpdate = true;
    }
    return !driver.paused;
  };
}
