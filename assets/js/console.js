// Cab coordinates in metres: +X towards the operator, +Y to the right, +Z up.
// These are proportions inferred from the reference, not factory dimensions.
const cabSize = {
  floor: 1.534,
  consoleWidth: 1.53,
  wing: 0.485,
  deckHeight: 0.754,
  deckDepth: 0.424,
  deckSlope: 0.07,
  rake: 0.49,
  hingeX: 0.12,
  hingeZ: 1.124,
  coverLength: 0.734,
  closed: 0.309,
  raised: -0.244,
  handleRadius: 0.264,
  pivotDepth: 0.132,
  detent: 0.14,
};

function cabGroup(parent, x = 0, y = 0, z = 0, tilt = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = tilt;
  parent.add(g);
  return g;
}

// A single instanced layer on the inclined glass. The wiper clears beads in
// spindle coordinates, so its swept area stays registered from every seat.
function windscreenRain(plane, windshield) {
  const count = 1750;
  const uniforms = {
    seconds: { value: 0 },
    flow: { value: 0 },
    light: { value: 1 },
    phase: { value: -1 },
    refill: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform float seconds, flow, phase, refill;
      varying vec2 bead;
      varying float opacity;
      void main(){
        // Stable, independent droplet seeds; no CPU geometry uploads.
        vec4 seed=fract(sin((float(gl_InstanceID)+1.)*vec4(10.1,21.7,12.7,5.9))*4375.25);
        float cycle=seconds*(.18+.7*seed.z)+seed.w*7.;
        float age=fract(cycle);
        vec2 p=(fract(seed.xy+floor(cycle)*vec2(.618,.414))-.5)*vec2(2.1,1.04);
        float run=smoothstep(.72,.98,seed.z)*age*age;
        p.y-=run*(.16+.07*flow);
        p.x+=.004*run*sin(13.*age);
        opacity=smoothstep(0.,.08,age)*(1.-smoothstep(.83,1.,age));
        vec2 rel=p-vec2(.602,-.47);
        float radius=length(rel);
        float angle=atan(-rel.x,rel.y);
        if(phase>=0. && radius<.827 && radius>.03 && angle>-.03 && angle<1.35){
          // Most recent crossing on either the forward or the return stroke.
          float crossing=acos(clamp(1.-(angle+.03)/.655,-1.,1.));
          if(phase>=crossing){
            float since=min(mod(phase-crossing,6.2831853),mod(phase+crossing,6.2831853));
            opacity*=smoothstep(.48,4.8,since+refill);
          }
        }
        bead=vec2(position.x*2.,(position.y+.5)*(2.+run*15.)-1.);
        vec2 pos=p+bead*(.0018+.0051*seed.w*seed.w);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,0.,1.);
      }`,
    fragmentShader: `
      uniform float light;
      varying vec2 bead;
      varying float opacity;
      void main(){
        float d=length(bead);
        float edge=smoothstep(.38,.82,d);
        float glare=1.-smoothstep(.04,.46,length(bead-vec2(-.32,.43)));
        float trace=(1.-smoothstep(.02,.36,abs(bead.x)))*smoothstep(.5,1.,bead.y)
          *(1.-smoothstep(1.,13.,bead.y));
        float alpha=(.13+.34*edge+.43*glare)*(1.-smoothstep(.74,1.,d))+.19*trace;
        vec3 rgb=mix(vec3(.025,.07,.095),vec3(.79,.93,1.)*light,
          clamp(.45-.85*bead.y+glare,0.,1.));
        gl_FragColor=vec4(rgb,alpha*opacity);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    material,
    count,
  );
  mesh.name = "Windscreen rain";
  mesh.rotation.copy(windshield.rotation);
  mesh.position.x = 0.003;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  plane.add(mesh);
  let lastSweep = -Infinity;
  return (train, phase) => {
    mesh.visible =
      train.weather === "rain" && routeTunnelDepth(train.position) <= 0.5;
    if (!mesh.visible) return;
    mesh.count = train.lowPower ? 600 : count;
    const hour = train.hour ?? 12;
    uniforms.light.value = clamp(
      0.48 + 0.68 * Math.sin(((hour - 6) * Math.PI) / 12),
      0.25,
      1,
    );
    uniforms.seconds.value = train.clock;
    uniforms.flow.value = train.speed / 22;
    if (lastSweep > train.clock) lastSweep = -Infinity;
    if (phase != null) {
      lastSweep = train.clock;
      uniforms.phase.value = phase;
    }
    uniforms.refill.value = Math.min(5, (train.clock - lastSweep) * 4.35);
  };
}

function buildWindscreen(shell, kit, glass, car) {
  const plane = cabGroup(shell, -8.84, 0, 3.116, 0.244);
  const { put, finish } = kit.batch(shell);
  const ivory = 0xe7e7d9,
    seal = 0x131d20;
  // A radiused trapezoidal aperture with separate rubber, reveal and shell.
  function aperture(path, margin) {
    const top = 1.008 + margin,
      bottom = 0.806 + margin,
      h = 0.49 + margin,
      r = 0.064 + margin;
    path.moveTo(-bottom + r, -h);
    path.lineTo(bottom - r, -h);
    path.quadraticCurveTo(bottom, -h, bottom + 0.013, -h + r);
    path.lineTo(top - 0.013, h - r);
    path.quadraticCurveTo(top, h, top - r, h);
    path.lineTo(-top + r, h);
    path.quadraticCurveTo(-top, h, -top + 0.013, h - r);
    path.lineTo(-bottom - 0.013, -h + r);
    path.quadraticCurveTo(-bottom, -h, -bottom + r, -h);
    path.closePath();
  }
  function rim(outer, inner, x, depth, color) {
    const shape = new THREE.Shape();
    if (outer === null) {
      shape.moveTo(-1.344, -0.757);
      shape.lineTo(1.344, -0.757);
      shape.lineTo(1.344, 0.76);
      shape.lineTo(-1.344, 0.76);
      shape.closePath();
    } else aperture(shape, outer);
    const hole = new THREE.Path();
    aperture(hole, inner);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelSegments: 3,
      bevelSize: 0.004,
      bevelThickness: 0.004,
    });
    const mesh = new THREE.Mesh(geo, cabinFinish({ color, roughness: 0.32 }));
    mesh.rotation.set(Math.PI / 2, 0, Math.PI / 2, "ZXY");
    mesh.position.x = x;
    mesh.receiveShadow = mesh.castShadow = true;
    plane.add(mesh);
  }
  rim(null, 0.039, -0.065, 0.116, ivory);
  rim(0.039, 0.029, -0.012, 0.067, 0x667172);
  rim(0.029, 0, -0.032, 0.081, seal);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.04), glass);
  windshield.rotation.set(Math.PI / 2, 0, Math.PI / 2, "ZXY");
  plane.add(windshield);
  const rain = windscreenRain(plane, windshield);
  // Very light condensation at the seals. Keep the line of sight clear and
  // use a separate transparent surface so the demister affects only this cab.
  const mist = kit.display(plane, 0.002, 0, 0, 2.1, 1.04, 0, 512);
  const fog = mist.ctx;
  fog.scale(1, fog.canvas.height / 512);
  const edges = fog.createRadialGradient(256, 256, 145, 256, 256, 314);
  edges.addColorStop(0, "#d1e8eb00");
  edges.addColorStop(0.6, "#d1e8eb0c");
  edges.addColorStop(1, "#ebf7fa66");
  fog.fillStyle = edges;
  fog.fillRect(0, 0, 512, 512);
  mist.mesh.material.transparent = true;
  mist.mesh.material.depthWrite = false;
  mist.mesh.renderOrder = 1;
  // Parallel drive arms terminate at the blade clamp below the sight line.
  // The motor housing stays on the sill, while both links and the blade
  // sweep about one fixed spindle in the inclined plane of the glass.
  const spindle = cabGroup(plane, 0, 0.602, -0.47);
  const mount = kit.batch(spindle);
  mount.put(0x131b20, -0.054, 0, 0, 0.077, 0.106, 0.086);
  mount.finish();
  const pivot = cabGroup(spindle);
  const frame = kit.batch(cabGroup(pivot, 0, -0.602, 0.47), false);
  frame.put(seal, -0.055, 0.57, -0.312, 0.023, 0.018, 0.36, [0.173, 0, 0]);
  frame.put(0x384043, -0.047, 0.606, -0.31, 0.018, 0.012, 0.36, [0.173, 0, 0]);
  frame.put(seal, -0.019, 0.579, -0.051, 0.018, 0.025, 0.804, [-0.113, 0, 0]);
  frame.put(0x121719, -0.035, 0.566, -0.14, 0.044, 0.065, 0.028);
  frame.put(
    0x263538,
    -0.039,
    0.565,
    -0.134,
    0.028,
    0.024,
    0.118,
    [-0.113, 0, 0],
  );
  frame.put(
    0x737c7e,
    -0.017,
    0.565,
    -0.136,
    0.013,
    0.013,
    0.013,
    0,
    kit.ball,
    kit.steel,
  );
  frame.finish();
  let started;
  shell.userData.updateWindscreen = (train) => {
    const controls = train.controls;
    const powered = drivingEnd(train) === car && controls.power;
    const sweep = powered && controls.wiper;
    if (sweep) started ??= train.clock;
    else started = undefined;
    const phase = sweep ? (train.clock - started) * 4.35 : null;
    pivot.rotation.x = sweep ? 0.655 * (1 - Math.cos(phase)) : 0;
    rain(train, phase);
    mist.mesh.visible = !(powered && controls.demister);
  };
  const number = kit.display(plane, 0.754, 0, 0, 0.304, 0.162, 0, 384);
  number.mesh.position.set(0.007, 0.765, 0.354);
  number.mesh.material.transparent = true;
  number.mesh.material.depthWrite = false;
  number.ctx.translate(384, 0);
  number.ctx.scale(-1, 1);
  number.ctx.font = "900 195px Arial";
  number.ctx.fillStyle = "rgba(240,240,221,0.69)";
  number.ctx.fillText(car === "A" ? "03" : "04", 50, 176);
  const card = kit.display(plane, 0.008, -0.782, 0.293, 0.195, 0.132, 0, 256);
  card.ctx.fillStyle = "#e5e7ce";
  card.ctx.fillRect(0, 0, 256, 176);
  card.ctx.fillStyle = "#4a5452";
  card.ctx.font = "bold 29px sans-serif";
  card.ctx.fillText("雙節編組   " + car, 34, 62);
  card.ctx.fillText("80 km/h", 52, 126);
  put(ivory, -8.89, 0, 2.064, 0.265, 2.64, 1.093);
  put(ivory, -8.64, 0, 3.744, 0.24, 2.68, 0.156);
  for (const s of [-1, 1]) {
    put(ivory, -8.85, s * 1.25, 2.78, 0.39, 0.165, 2.53);
    put(0xb8bdb0, -8.01, s * 1.239, 2.052, 0.021, 0.025, 0.98);
    put(0x525955, -7.95, s * 1.232, 2.11, 0.062, 0.027, 0.108);
    put(
      0xaeb3aa,
      -7.945,
      s * 1.214,
      2.116,
      0.028,
      0.016,
      0.089,
      0,
      undefined,
      kit.steel,
    );
  }
  finish();
}

// Each plate has a printed perimeter, countersunk screws and local contact shadows.
function plateTexture(panel, labels, gate = false) {
  const { ctx, map } = panel;
  const { width: w, height: h } = ctx.canvas;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#1b2021");
  grad.addColorStop(0.65, "#353b3a");
  grad.addColorStop(1, "#232729");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#93948a";
  ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  const scale = w / panel.mesh.geometry.parameters.width;
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.font = "bold 0.018px 'Microsoft JhengHei', sans-serif";
  ctx.textAlign = "center";
  for (const [x, y, title, r] of labels) {
    const shadow = ctx.createRadialGradient(y, x, 0.005, y, x, r * 1.7);
    shadow.addColorStop(0, "#020405");
    shadow.addColorStop(1, "#07080700");
    ctx.fillStyle = shadow;
    ctx.fillRect(y - 2 * r, x - 2 * r, 4 * r, 4 * r);
    ctx.strokeStyle = "#bad0c5";
    ctx.lineWidth = 0.0009;
    ctx.beginPath();
    ctx.arc(y, x, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fffce7";
    ctx.fillText(title, y, x + r + 0.016, 0.088);
  }
  if (gate) {
    for (let i = -4; i <= 4; i++) {
      ctx.fillStyle =
        i === -4
          ? "#ff6855"
          : i === 0
            ? "#fffde5"
            : i < 0
              ? "#ffc57b"
              : "#92ead6";
      ctx.fillText(
        ["EB", "B3", "B2", "B1", "N", "P1", "P2", "P3", "P4"][i + 4],
        -0.106,
        0.006 - i * 0.039,
      );
      ctx.fillRect(-0.084, -i * 0.039, 0.026, 0.003);
      ctx.fillRect(-0.141, -i * 0.039 - 0.013, 0.007, 0.026);
    }
  }
  ctx.resetTransform();
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = i % 2 ? "#ffffff06" : "#0000000c";
    ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 42, 1);
  }
  map.needsUpdate = true;
  panel.mesh.material = cabinFinish({ map, roughness: 0.37, metalness: 0.21 });
  panel.mesh.receiveShadow = true;
}

// The doors use a world-space side. At the opposite end the right-hand
// control and telltale correspond to the same physical platform.
function cabDoorSide(car, side) {
  if (car !== "B") return side;
  return side === "left" ? "right" : side === "right" ? "left" : side;
}

function buildDesk(shell, kit, car) {
  const { single, display, cylinder, ball, steel } = kit;
  const enamel = cabinFinish({ roughness: 0.21, metalness: 0.12 });
  const batch = (parent) => kit.batch(parent, true, enamel);
  const D = cabSize,
    half = D.consoleWidth / 2;
  const root = cabGroup(shell, -8.82, 0, D.floor);
  const body = batch(root);
  const cream = 0xe9e6d8,
    bright = 0xf8f7ef,
    green = 0x78c64b,
    dark = 0x15191b,
    black = 0x111417,
    alloy = 0xb9bdb9,
    metal = { metalness: 0.77, roughness: 0.23 };
  const picks = [];
  function pick(mesh, id) {
    mesh.userData.action = id;
    picks.push(mesh);
    return mesh;
  }
  function bevel(parent, color, x, y, z, w, d, h, r, material = {}) {
    return single(
      parent,
      color,
      x,
      y,
      z,
      1,
      1,
      1,
      new THREE.RoundedBoxGeometry(w, d, h, 2, r),
      material,
    );
  }
  function dial(parts, color, x, y, z, diameter, height, finish) {
    parts.put(
      color,
      x,
      y,
      z,
      diameter,
      height,
      diameter,
      [Math.PI / 2, 0, 0],
      cylinder,
      finish,
    );
  }
  function pin(parts, x, y, z, r = 0.008) {
    dial(parts, alloy, x, y, z, r, 0.003, steel);
    parts.put(
      0x343938,
      x,
      y,
      z + 0.0016,
      r * 0.69,
      r * 0.14,
      0.001,
      [0, 0, 0.43],
    );
  }
  // Knee recess, cabinet fronts, rubber seals, footplate and anti-slip treads.
  body.put(cream, 0.083, 0, 0.553, 0.164, 2.5, 1.106);
  body.put(0x4e5451, 0.258, 0, 0.28, 0.088, 1.09, 0.59);
  body.put(cream, 0.485, 0, 0.62, 0.595, D.consoleWidth, 0.19);
  bevel(root, bright, 0.778, 0, 0.7, 0.077, 1.568, 0.086, 0.018);
  body.put(0xb1ae9b, 0.817, 0, 0.685, 0.004, 1.53, 0.005);
  body.put(
    0x717775,
    0.531,
    0,
    0.043,
    0.474,
    1.09,
    0.046,
    0.086,
    undefined,
    steel,
  );
  for (let i = 0; i < 26; i++)
    body.put(
      0xabb3ad,
      0.315 + i * 0.017,
      0,
      0.086 - i * 0.00148,
      0.006,
      1.04,
      0.005,
      0.086,
      undefined,
      steel,
    );
  for (const side of [-1, 1]) {
    body.put(cream, 0.493, side * 0.88, 0.335, 0.585, 0.721, 0.669);
    body.put(0x50544e, 0.79, side * 0.891, 0.316, 0.015, 0.561, 0.553);
    bevel(root, cream, 0.798, side * 0.891, 0.316, 0.021, 0.553, 0.545, 0.008);
    for (let n = 0; n < 11; n++)
      body.put(
        0x67716b,
        0.81,
        side * 0.953,
        0.196 + n * 0.012,
        0.005,
        0.236,
        0.006,
      );
    body.put(0x434a48, 0.811, side * 0.694, 0.479, 0.009, 0.059, 0.083);
    body.put(
      alloy,
      0.823,
      side * 0.694,
      0.486,
      0.024,
      0.024,
      0.069,
      0,
      undefined,
      steel,
    );
    // End cheeks follow the slope of the closed cover.
    body.put(
      cream,
      0.47,
      side * (half + D.wing / 2),
      0.476,
      0.71,
      D.wing,
      0.54,
    );
    body.put(
      cream,
      0.445,
      side * (half + D.wing / 2),
      0.826,
      0.753,
      D.wing,
      0.335,
      D.closed,
    );
    body.put(
      0x394434,
      0.455,
      side * (half + D.wing / 2),
      0.973,
      0.75,
      D.wing - 0.012,
      0.052,
      D.closed,
    );
    const wing = cabGroup(
      root,
      0.47,
      side * (half + D.wing / 2),
      1.005,
      D.closed,
    );
    bevel(wing, green, 0, 0, 0, 0.759, D.wing - 0.01, 0.055, 0.021, {
      metalness: 0.19,
      roughness: 0.145,
    });
    bevel(
      wing,
      bright,
      0,
      side * (-D.wing / 2 + 0.016),
      -0.02,
      0.77,
      0.032,
      0.093,
      0.014,
    );
    // Thin top deck and shield plate covering the hinge pin.
    body.put(bright, 0.132, side * 0.706, 1.067, 0.102, 0.108, 0.086);
    body.put(
      0x465048,
      0.121,
      side * 0.69,
      1.124,
      0.044,
      0.126,
      0.044,
      0,
      cylinder,
      steel,
    );
    body.put(0xd6b135, 0.17, side * 0.75, 1.014, 0.039, 0.022, 0.096, -0.25);
    body.put(
      alloy,
      0.191,
      side * 0.725,
      1.041,
      0.021,
      0.032,
      0.072,
      -0.25,
      undefined,
      steel,
    );
    for (const z of [1.023, 1.056])
      body.put(0x3f4743, 0.204, side * 0.725, z, 0.009, 0.011, 0.011, 0, ball);
  }
  // The radio and the lock are both on the left, outboard of the lid.
  const left = cabGroup(root, 0.47, -(half + D.wing / 2), 1.005, D.closed);
  const radio = cabGroup(left, -0.025, -0.004, 0.032);
  bevel(radio, 0x242a2b, 0, 0, 0.038, 0.239, 0.231, 0.078, 0.014);
  const radioParts = batch(radio);
  const radioFace = display(
    radio,
    -0.035,
    0,
    0.079,
    0.186,
    0.117,
    Math.PI / 2,
    256,
  );
  function radioDisplay({ comm, volume, power, standby }) {
    const rc = radioFace.ctx;
    rc.fillStyle = power || standby ? "#b7c699" : "#657063";
    rc.fillRect(0, 0, 256, rc.canvas.height);
    if (power || standby) {
      rc.fillStyle = "#283126";
      rc.font = "bold 22px monospace";
      rc.fillText("TETRA    VOL " + volume, 12, 30);
      rc.font = "bold 49px monospace";
      rc.fillText("CH 0" + comm, 48, 92);
      rc.font = "bold 22px sans-serif";
      rc.fillText(["場站調度", "列車通訊", "行控中心"][comm - 1], 12, 140);
      for (let i = 0; i < volume; i++) rc.fillRect(117 + i * 14, 117, 10, 25);
    }
    radioFace.map.needsUpdate = true;
  }
  for (const s of [-1, 1]) {
    dial(radioParts, dark, 0.075, s * 0.082, 0.096, 0.042, 0.046);
    dial(radioParts, alloy, 0.075, s * 0.082, 0.119, 0.034, 0.002, steel);
  }
  for (let j = -2; j <= 2; j++)
    radioParts.put(
      j === -2 ? 0x975b45 : 0x616663,
      0.073,
      j * 0.021,
      0.082,
      0.038,
      0.016,
      0.014,
    );
  radioParts.finish();
  const keyMount = cabGroup(left, 0.262, 0.036, 0.028);
  function keyPart(color, z, d, h, style) {
    const part = single(keyMount, color, 0, 0, z, d, h, d, cylinder, style);
    part.rotation.x = Math.PI / 2;
    return pick(part, "key");
  }
  keyPart(0x202a25, 0.006, 0.115, 0.014);
  keyPart(0xc4c4ae, 0.016, 0.081, 0.016, metal);
  keyPart(0xb59b5d, 0.027, 0.054, 0.007, metal);
  const key = cabGroup(keyMount);
  pick(
    single(key, alloy, 0, 0, 0.055, 0.008, 0.019, 0.061, undefined, metal),
    "key",
  );
  pick(bevel(key, black, 0, 0, 0.092, 0.026, 0.092, 0.057, 0.009), "key");
  pick(
    bevel(key, 0xd8c06d, 0.014, 0, 0.092, 0.003, 0.064, 0.012, 0.001),
    "key",
  );
  const keyTag = display(
    keyMount,
    0.077,
    0,
    0.002,
    0.125,
    0.032,
    Math.PI / 2,
    256,
  );
  keyTag.ctx.fillStyle = "#22382d";
  keyTag.ctx.fillRect(0, 0, 256, 72);
  keyTag.ctx.fillStyle = "#f8edd1";
  keyTag.ctx.font = "bold 37px sans-serif";
  keyTag.ctx.fillText("鎖  ↷  開", 43, 47);

  // Cover rolls a short return flange under its leading edge as it rises.
  const lid = cabGroup(root, D.hingeX, 0, D.hingeZ, D.closed);
  const length = D.coverLength;
  pick(
    bevel(
      lid,
      green,
      length / 2,
      0,
      0,
      length,
      D.consoleWidth - 0.018,
      0.024,
      0.009,
      { metalness: 0.21, roughness: 0.14 },
    ),
    "lid",
  );
  pick(
    bevel(
      lid,
      0x2b3931,
      length / 2,
      0,
      -0.014,
      length - 0.008,
      D.consoleWidth - 0.026,
      0.009,
      0.004,
    ),
    "lid",
  );
  const lip = cabGroup(lid, length - 0.007, 0, -0.006);
  pick(
    bevel(lip, green, 0.075, 0, 0, 0.154, 1.506, 0.013, 0.006, {
      roughness: 0.19,
    }),
    "lid",
  );
  pick(bevel(lip, 0x283731, 0.148, 0, 0, 0.01, 1.507, 0.016, 0.004), "lid");
  pick(
    bevel(
      lid,
      alloy,
      length - 0.031,
      0,
      0.019,
      0.028,
      0.235,
      0.022,
      0.009,
      metal,
    ),
    "lid",
  );
  for (const side of [-1, 1]) {
    single(
      lid,
      alloy,
      0.056,
      side * 0.689,
      -0.021,
      0.109,
      0.068,
      0.012,
      undefined,
      metal,
    );
    single(lid, 0x39443b, 0.191, side * 0.736, -0.023, 0.355, 0.011, 0.015);
  }

  // Slanted instrument fascia. From the top hinge down to the back edge
  // of the working surface, the three monitors share one mounting plane.
  const fascia = cabGroup(root, 0.247, 0, 0.928, -D.rake);
  const instruments = batch(fascia);
  instruments.put(cream, -0.044, 0, 0, 0.088, D.consoleWidth, 0.396);
  instruments.put(bright, -0.005, 0, 0.174, 0.028, 1.44, 0.023);
  instruments.put(bright, 0.002, 0, -0.175, 0.025, 1.48, 0.019);
  const screens = [];
  for (const [y, w, h] of [
    [-0.399, 0.332, 0.277],
    [-0.018, 0.383, 0.296],
    [0.395, 0.392, 0.256],
  ]) {
    bevel(fascia, 0x151819, 0.006, y, 0, 0.023, w, h, 0.009, {
      metalness: 0.38,
      roughness: 0.31,
    });
    instruments.put(0x252a2a, 0.018, y, 0, 0.005, w - 0.044, h - 0.042);
    const screen = display(fascia, 0.021, y, 0, w - 0.063, h - 0.062, 0, 512);
    screens.push(screen);
    for (const dy of [-1, 1]) {
      for (const dz of [-1, 1])
        instruments.put(
          alloy,
          0.019,
          y + dy * (w / 2 - 0.013),
          dz * (h / 2 - 0.013),
          0.006,
          0.009,
          0.009,
          0,
          ball,
          steel,
        );
      // Membrane keys printed down each bezel, like the original service display.
      for (let n = -3; n <= 3; n++)
        instruments.put(
          0x414846,
          0.021,
          y + dy * (w / 2 - 0.018),
          n * 0.022,
          0.004,
          0.018,
          0.016,
        );
    }
  }
  bevel(fascia, 0x988f79, 0.006, 0.676, -0.042, 0.027, 0.104, 0.17, 0.012);
  for (let i = 0; i < 10; i++)
    instruments.put(
      0x47453e,
      0.022,
      0.676,
      -0.109 + i * 0.014,
      0.012,
      0.078,
      0.005,
    );
  // Handset, hook cradle and coiled cord.
  bevel(fascia, 0x232526, 0.009, -0.657, -0.023, 0.032, 0.122, 0.229, 0.02);
  bevel(fascia, black, 0.045, -0.657, -0.024, 0.028, 0.065, 0.193, 0.019);
  for (const s of [-1, 1])
    bevel(
      fascia,
      dark,
      0.039,
      -0.657,
      s * 0.091 - 0.024,
      0.056,
      0.093,
      0.067,
      0.028,
    );
  for (let n = 0; n < 28; n++) {
    const u = n / 27;
    instruments.put(
      black,
      0.055 * (1 - u) + 0.115 * Math.sin(u * Math.PI),
      -0.657 - 0.053 * u,
      -0.124 + 0.079 * u - 0.048 * Math.sin(u * Math.PI),
      0.014,
      0.022,
      0.024,
      0,
      ball,
    );
  }
  instruments.put(
    alloy,
    0.01,
    -0.71,
    -0.045,
    0.023,
    0.023,
    0.023,
    0,
    ball,
    steel,
  );
  instruments.finish();

  const deck = cabGroup(root, 0.562, 0, D.deckHeight, D.deckSlope);
  const parts = batch(deck);
  parts.put(bright, 0, 0, -0.028, D.deckDepth + 0.044, D.consoleWidth, 0.055);
  const plate = (x, y, d, w, labels, gate = false) => {
    parts.put(dark, x, y, 0.001, d, w, 0.006);
    const panel = display(deck, x, y, 0.0042, w, d, Math.PI / 2, 512);
    plateTexture(panel, labels, gate);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        pin(
          parts,
          x + a * (d / 2 - 0.012),
          y + b * (w / 2 - 0.012),
          0.006,
          0.01,
        );
  };
  const selectors = [];
  function knob(x, y, r, setting) {
    dial(parts, alloy, x, y, 0.009, r * 2 + 0.009, 0.008, steel);
    dial(parts, dark, x, y, 0.018, r * 2, 0.014);
    dial(parts, 0x25292a, x, y, 0.033, r * 1.63, 0.024);
    selectors.push({ x, y, r, setting });
    for (let n = -2; n <= 2; n++) {
      const a = n * 0.72;
      parts.put(
        0xe2dfd1,
        x - (r + 0.009) * Math.cos(a),
        y - (r + 0.009) * Math.sin(a),
        0.0056,
        0.006,
        0.0015,
        0.001,
        [0, 0, a],
      );
    }
  }
  const indicators = [];
  function lamp(x, y, color, light, r = 0.018) {
    dial(parts, alloy, x, y, 0.009, 2 * r + 0.011, 0.009, steel);
    dial(parts, black, x, y, 0.014, 2 * r + 0.003, 0.005);
    dial(parts, color, x, y, 0.017, 2 * r, 0.008);
    parts.put(color, x, y, 0.021, 2 * r, 2 * r, 0.009, 0, ball, kit.lacquer);
    indicators.push({ x, y, light, r });
  }
  plate(-0.061, -0.631, 0.283, 0.196, [
    [-0.052, 0, "通訊", 0.037],
    [0.058, 0, "音量", 0.038],
  ]);
  knob(-0.113, -0.631, 0.028, "comm");
  knob(-0.003, -0.631, 0.028, "volume");
  plate(0.149, -0.631, 0.121, 0.196, [[0, 0, "警報", 0.032]]);
  dial(parts, alloy, 0.141, -0.631, 0.013, 0.056, 0.014, steel);
  parts.put(0xb3261f, 0.135, -0.631, 0.038, 0.069, 0.023, 0.041, [0, 0, -0.28]);
  for (const side of [-1, 1])
    parts.put(
      alloy,
      0.141,
      -0.631 + side * 0.037,
      0.029,
      0.079,
      0.004,
      0.049,
      0,
      undefined,
      steel,
    );
  const leftBank = [
    [-0.035, -0.087, "照明"],
    [-0.035, 0.045, "雨刷"],
    [0.055, 0.138, "除霧"],
  ];
  plate(
    -0.092,
    -0.341,
    0.221,
    0.361,
    leftBank.map(([x, y, t]) => [x, y, t, 0.037]),
  );
  leftBank.forEach(([x, y], i) =>
    knob(x - 0.092, y - 0.341, 0.027, ["lights", "wiper", "demister"][i]),
  );
  plate(0.117, -0.341, 0.183, 0.361, [
    [0, -0.103, "車門", 0.037],
    [0, 0, "左門", 0.028],
    [0, 0.099, "右門", 0.028],
  ]);
  knob(0.117, -0.444, 0.031, "door");
  for (const y of [-0.341, -0.242]) lamp(0.117, y, 0x243d34, 0x67ffbd, 0.023);
  const lamps = [-0.104, -0.034, 0.036, 0.106];
  plate(0.003, 0.01, 0.412, 0.317, [
    ...lamps.map((y, i) => [
      -0.148,
      y,
      ["故障", "警示", "就緒", "電源"][i],
      0.026,
    ]),
    [0.004, -0.073, "模式", 0.042],
    [0.004, 0.065, "方向", 0.04],
    [0.122, -0.093, "復歸", 0.025],
    [0.122, 0, "確認", 0.025],
    [0.122, 0.093, "警笛", 0.025],
  ]);
  lamps.forEach((y, i) =>
    lamp(
      -0.145,
      y + 0.01,
      [0x681b18, 0x633920, 0x224b36, 0x758a8f][i],
      [0xff4237, 0xffb537, 0x68ffc1, 0xafecff][i],
    ),
  );
  knob(0.007, -0.063, 0.034, "mode");
  knob(0.007, 0.075, 0.033, "direction");
  [0xebead9, 0xdddfd4, 0xe4ad2e].forEach((color, i) =>
    lamp(0.125, -0.083 + i * 0.093, color, [0xf1fdff, 0x86ffb6, 0xffdf59][i]),
  );
  // Recessed arched gate and a single mechanically pivoting T grip.
  const gateY = 0.354;
  plate(0.003, gateY, 0.412, 0.352, [], true);
  parts.put(0x111516, 0.004, gateY, 0.008, 0.351, 0.092, 0.007);
  for (const s of [-1, 1]) {
    for (let i = -8; i <= 8; i++) {
      parts.put(
        0x666c6b,
        i * 0.0195,
        gateY + s * 0.046,
        0.019 + 0.019 * Math.cos(i * 0.19),
        0.021,
        0.014,
        0.032,
        0.18 * Math.sin(i * 0.19),
        undefined,
        steel,
      );
    }
    for (let i = -4; i <= 4; i++)
      parts.put(
        i === 0 ? 0xf2e1a3 : 0xbbc1b7,
        i * 0.039,
        gateY + s * 0.046,
        0.036 + 0.019 * Math.cos(i * 0.38),
        0.004,
        0.012,
        0.002,
      );
  }
  const lever = cabGroup(deck, 0.003, gateY, -D.pivotDepth);
  pick(
    bevel(lever, 0x656965, 0, 0, 0.172, 0.031, 0.025, 0.169, 0.004, metal),
    "lever",
  );
  pick(
    bevel(
      lever,
      black,
      0,
      0,
      D.handleRadius - 0.047,
      0.048,
      0.043,
      0.058,
      0.008,
    ),
    "lever",
  );
  pick(
    bevel(lever, dark, 0, 0, D.handleRadius, 0.068, 0.183, 0.062, 0.025, {
      roughness: 0.31,
    }),
    "lever",
  );
  pick(
    bevel(
      lever,
      0x343835,
      0,
      0,
      D.handleRadius + 0.029,
      0.037,
      0.127,
      0.01,
      0.004,
    ),
    "lever",
  );
  const gripParts = batch(lever);
  for (let j = -4; j <= 4; j++)
    gripParts.put(
      black,
      0,
      j * 0.012,
      D.handleRadius + 0.034,
      0.027,
      0.003,
      0.002,
    );
  for (const s of [-1, 1])
    gripParts.put(
      alloy,
      0,
      s * 0.092,
      D.handleRadius,
      0.038,
      0.004,
      0.038,
      0,
      cylinder,
      steel,
    );
  gripParts.finish();
  plate(0.003, 0.638, 0.412, 0.192, [
    [-0.134, 0, "電源", 0.041],
    [0.134, 0, "備用", 0.033],
  ]);
  knob(-0.131, 0.638, 0.029, "power");
  knob(0.137, 0.638, 0.024, "standby");
  dial(parts, alloy, 0, 0.638, 0.012, 0.123, 0.015, steel);
  dial(parts, black, 0, 0.638, 0.022, 0.114, 0.008);
  const gauge = display(deck, 0, 0.638, 0.027, 0.1, 0.1, Math.PI / 2, 256);
  parts.finish();
  // A single batch for all moving selector grips and witness marks. Keep
  // the chrome bases fixed and update matrices only when the switch changes.
  const caps = new THREE.InstancedMesh(
    new THREE.RoundedBoxGeometry(1, 1, 1, 1, 0.13),
    enamel,
    selectors.length * 2,
  );
  const leds = new THREE.InstancedMesh(ball, kit.glow, indicators.length);
  const pointer = new THREE.Object3D();
  const activeMark = single(
    deck,
    0xffffff,
    0,
    gateY - 0.067,
    0.007,
    0.009,
    0.031,
    0.003,
    undefined,
    { emissive: 0x48ce96 },
  );
  activeMark.castShadow = activeMark.receiveShadow = false;
  for (let i = 0; i < selectors.length; i++) {
    caps.setColorAt(2 * i, new THREE.Color(0x13191d));
    caps.setColorAt(2 * i + 1, new THREE.Color(0xfff1d2));
  }
  indicators.forEach(({ light }, i) =>
    leds.setColorAt(i, new THREE.Color(light)),
  );
  caps.castShadow = caps.receiveShadow = true;
  // The first frame may have all indicator instances off.
  leds.frustumCulled = false;
  deck.add(caps, leds);
  function updateControls(train, active) {
    const controls = train.controls;
    const settings = {
      ...controls,
      comm: (controls.comm - 2) * 0.72,
      volume: (controls.volume - 4.5) * 0.32,
      mode: controls.mode === "auto",
      direction: controls.direction === "reverse",
      door: controls.door !== "closed",
    };
    selectors.forEach(({ x, y, r, setting }, i) => {
      const value = settings[setting];
      const angle = typeof value === "number" ? value : value ? 0.72 : -0.72;
      pointer.rotation.z = angle;
      pointer.position.set(x, y, 0.052);
      pointer.scale.set(r * 2.08, r * 0.71, 0.031);
      pointer.updateMatrix();
      caps.setMatrixAt(2 * i, pointer.matrix);
      pointer.position.set(
        x - r * 0.49 * Math.cos(angle),
        y - r * 0.49 * Math.sin(angle),
        0.068,
      );
      pointer.scale.set(r * 0.94, 0.004, 0.001);
      pointer.updateMatrix();
      caps.setMatrixAt(2 * i + 1, pointer.matrix);
    });
    caps.instanceMatrix.needsUpdate = true;
    const side = cabDoorSide(car, train.doorSide);
    const open = train.doorProgress > 0 || controls.door !== "closed";
    const lit = [
      open && (side === "both" || side === "left"),
      open && (side === "both" || side === "right"),
      controls.alarm || train.notch === -4 || train.fault || train.atpActive,
      open ||
        train.speed * 3.6 > train.speedLimit ||
        !controls.power ||
        train.tractionLock,
      !train.tractionLock && train.ready && train.notch !== -4,
      controls.power,
      controls.reset || train.fault,
      controls.confirm,
      controls.horn,
    ];
    indicators.forEach(({ x, y, r }, i) => {
      const on = active && lit[i] && (controls.power || controls.standby);
      pointer.rotation.z = 0;
      pointer.position.set(x, y, 0.024);
      const diameter = on ? r * 1.87 : 0;
      pointer.scale.set(diameter, diameter, on ? 0.009 : 0);
      pointer.updateMatrix();
      leds.setMatrixAt(i, pointer.matrix);
    });
    leds.instanceMatrix.needsUpdate = true;
    radioDisplay(controls);
  }
  // Size the picking volumes to the actual controls. A floating generic
  // target would intercept the row behind it at low viewing angles.
  const control = (id, x, y, h = 0.068) =>
    pick(
      single(deck, 0xffffff, x, y, 0.004 + h / 2, 0.075, 0.075, h, undefined, {
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
      id,
    );
  control("comm", -0.113, -0.631);
  control("volume", -0.003, -0.631);
  control("alarm", 0.141, -0.631, 0.055);
  control("lights", -0.127, -0.428);
  control("wiper", -0.127, -0.296);
  control("demister", -0.037, -0.203);
  control("door", 0.117, -0.444);
  control("doorLeft", 0.117, -0.341, 0.026);
  control("doorRight", 0.117, -0.242, 0.026);
  control("mode", 0.007, -0.063);
  control("direction", 0.007, 0.075);
  control("reset", 0.125, -0.083, 0.026);
  control("confirm", 0.125, 0.01, 0.026);
  control("horn", 0.125, 0.103, 0.026);
  control("power", -0.131, 0.638);
  control("standby", 0.137, 0.638);
  for (const target of picks) {
    if (target.material.opacity !== 0) continue;
    // Raycaster still sees these invisible hit boxes. They must never cast
    // square shadows on the very labels they are meant to make clickable.
    target.visible = target.castShadow = target.receiveShadow = false;
  }
  body.finish();
  let lastControls = "";
  function update(train, hand) {
    const c = train[car],
      active = drivingEnd(train) === car,
      notch = active ? train.notch : 0;
    key.rotation.z = ((hand?.turn ?? c.turn) * Math.PI) / 2;
    lid.rotation.y = D.closed - (D.closed - D.raised) * c.angle;
    lip.rotation.y =
      Math.PI / 2 - D.closed + (Math.PI / 2 + D.closed - 0.011) * c.angle;
    lever.rotation.y = -(hand?.lever ?? notch) * D.detent;
    shell.userData.updateWindscreen(train);
    const controls = train.controls;
    const powered = active && c.open && (controls.power || controls.standby);
    activeMark.visible = powered && controls.power;
    activeMark.position.x = 0.003 - 0.039 * notch;
    activeMark.material.emissive.setHex(
      notch === -4 ? 0xff2414 : notch < 0 ? 0xf98825 : 0x48ce96,
    );
    const controlState = [
      active,
      train.ready,
      train.notch === -4,
      train.speed * 3.6 > train.speedLimit,
      train.doorProgress > 0,
      train.doorSide,
      train.fault?.id,
      train.atpActive,
      train.tractionLock,
      ...Object.values(controls),
    ].join();
    if (controlState !== lastControls) {
      updateControls(train, active);
      lastControls = controlState;
    }
    if (!powered && screens[0].last === "off") return;
    paintInstruments(screens, gauge, train, powered, car);
  }
  // Project the actual circular handle path to the current viewport. This
  // keeps the drag axis correct from the oblique view and from the other end.
  function handlePoint(notch) {
    const a = notch * D.detent;
    return deck.localToWorld(
      vec(
        0.003 - D.handleRadius * Math.sin(a),
        gateY,
        D.handleRadius * Math.cos(a) - D.pivotDepth,
      ),
    );
  }
  return { update, picks, handlePoint, key, lip };
}

function paintInstruments(screens, gauge, train, on, car) {
  const speed = Math.round(train.speed * 3.6),
    station = train.station,
    controls = train.controls,
    limit = train.speedLimit,
    target = Math.round(train.targetSpeed),
    overspeed = train.speed * 3.6 > limit,
    braking = speed > target + 2;
  const open = controls.door !== "closed" || train.doorProgress > 0;
  const warning = train.fault?.title ?? (train.atpActive ? "ATP 超速制動" : "");
  const service = train.service?.phase;
  const exchange = Math.round(train.exchangeProgress * 100);
  const platform = train.platformSide === "left" ? "左側" : "右側";
  const doorState =
    train.fault?.id === "door"
      ? "門鎖異常"
      : train.doorWarning > 0
        ? "即將關門"
        : controls.door !== "closed" && train.doorProgress < 1
          ? "開門中"
          : controls.door === "closed"
            ? open
              ? "關門中"
              : "門已鎖"
            : { left: "左門開", right: "右門開", both: "車門開" }[
                cabDoorSide(car, controls.door)
              ];
  // A one-metre change on the PIS should not reupload the two other LCD
  // textures or the pressure gauge. Match precision to each readout.
  const keys = [
    [
      controls.mode,
      controls.power,
      controls.alarm,
      doorState,
      train.mode,
      warning,
      Math.round(train.effort * 100),
      Math.round(train.pressure * 100),
    ],
    [speed, limit, target, overspeed, train.atp, train.atpActive],
    [
      station.name,
      station.arrived,
      station.remaining,
      braking,
      service,
      exchange,
      platform,
      train.finished,
      train.fault?.id,
    ],
  ];
  screens.forEach((screen, i) => {
    const key = on ? keys[i].join() : "off";
    if (key === screen.last) return;
    screen.last = key;
    const { ctx, map } = screen;
    const h = ctx.canvas.height;
    ctx.save();
    ctx.scale(1, h / 360);
    ctx.fillStyle = "#0b1316";
    ctx.fillRect(0, 0, 512, 360);
    if (on) {
      ctx.fillStyle =
        (i === 0 && warning) || (i === 1 && train.atpActive)
          ? "#91321e"
          : "#14353e";
      ctx.fillRect(0, 0, 512, 48);
      ctx.fillStyle = "#bce9e7";
      ctx.font = "bold 29px sans-serif";
      ctx.fillText(
        [
          "TCMS   /   " + car,
          train.atp ? "ATP   開啟" : "ATP   關閉",
          "PIS    /    路線",
        ][i],
        19,
        34,
      );
      ctx.textAlign = "right";
      ctx.fillStyle = i === 1 && overspeed ? "#ff967e" : "#e5f1dd";
      ctx.fillText(
        [
          controls.mode === "auto" ? "自動 ATO" : "手動 MAN",
          "限速   " + limit,
          station.arrived ? "本站" : "下一站",
        ][i],
        490,
        34,
      );
      ctx.textAlign = "left";
      if (i === 0) {
        ctx.font = warning ? "bold 53px sans-serif" : "bold 68px sans-serif";
        ctx.fillStyle =
          warning || controls.alarm || train.notch === -4
            ? "#ff7860"
            : train.notch < 0
              ? "#ffbd76"
              : "#e3f5e4";
        ctx.fillText(
          warning ||
            (!controls.power
              ? "備用供電"
              : controls.alarm
                ? "警報"
                : train.mode),
          21,
          warning ? 108 : 130,
          460,
        );
        if (warning) {
          ctx.fillStyle = "#ffdf99";
          ctx.font = "bold 30px sans-serif";
          ctx.fillText(
            train.fault?.action ?? "降至限速以下，自動解除",
            22,
            152,
            465,
          );
        }
        for (const [j, label, level] of [
          [0, "牽引", train.effort],
          [1, "制動", train.pressure],
        ]) {
          ctx.font = "bold 31px sans-serif";
          ctx.fillStyle = "#dae3dc";
          ctx.fillText(label, 22, 205 + j * 55);
          for (let k = 0; k < 22; k++) {
            ctx.fillStyle =
              k < Math.round(level * 22)
                ? j
                  ? "#ffb073"
                  : "#8fd5ac"
                : "#293f45";
            ctx.fillRect(100 + k * 13.6, 181 + j * 55, 10.6, 26);
          }
          ctx.fillStyle = j ? "#ffc085" : "#a0ebce";
          ctx.font = "bold 31px monospace";
          ctx.fillText(Math.round(level * 100) + "%", 410, 205 + j * 55);
        }
        ctx.fillStyle = "#183031";
        ctx.fillRect(0, 287, 512, 73);
        ctx.font = "bold 36px sans-serif";
        ctx.fillStyle = controls.power ? "#8ddfbe" : "#ffb977";
        ctx.fillText(controls.power ? "主電源" : "備用電源", 22, 336);
        ctx.fillStyle = open ? "#ffbb60" : "#8ddfbe";
        ctx.fillText(doorState, 333, 336, 158);
      } else if (i === 1) {
        ctx.save();
        ctx.translate(256, 263);
        for (let n = 0; n <= 80; n += 2) {
          const a = Math.PI * (1.04 + (n * 0.92) / 80);
          const r = n % 10 ? 151 : 137;
          ctx.lineWidth = 7;
          ctx.strokeStyle =
            n > limit
              ? "#d85745"
              : n <= speed
                ? braking
                  ? "#ffb046"
                  : "#87d7ad"
                : "#50676b";
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.lineTo(Math.cos(a) * 167, Math.sin(a) * 167);
          ctx.stroke();
          if (n % 20 === 0) {
            ctx.textAlign = "center";
            ctx.font = "bold 22px monospace";
            ctx.fillStyle = "#bdcdc6";
            ctx.fillText(n, Math.cos(a) * 196, Math.sin(a) * 188 + 8);
          }
        }
        // Cyan chevron tracks the stopping curve rather than current speed.
        const angle = Math.PI * (1.04 + (clamp(target, 0, 80) * 0.92) / 80);
        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = "#60ebfc";
        ctx.beginPath();
        ctx.moveTo(153, 0);
        ctx.lineTo(176, -11);
        ctx.lineTo(176, 11);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.font = "bold 124px monospace";
        ctx.fillStyle =
          overspeed || train.atpActive
            ? "#ff7255"
            : braking
              ? "#ffbe7a"
              : "#eef4e5";
        ctx.fillText(speed, 0, -3);
        ctx.font = "bold 32px sans-serif";
        ctx.fillStyle = braking ? "#ffbe7a" : "#75e2ed";
        ctx.fillText(
          train.atpActive ? "ATP   自動制動中" : "目標  " + target + "  km/h",
          0,
          68,
        );
        ctx.restore();
      } else {
        ctx.fillStyle = "#eff2e6";
        ctx.font = "bold 92px sans-serif";
        ctx.fillText(station.name, 23, 158, 462);
        ctx.fillStyle = "#243941";
        ctx.fillRect(26, 196, 454, 13);
        ctx.fillStyle =
          braking || service === "locking" ? "#ffbd76" : "#85dbb5";
        ctx.fillRect(
          26,
          196,
          454 *
            (service === "exchange"
              ? train.exchangeProgress
              : station.arrived
                ? 1
                : clamp(1 - station.remaining / 500, 0, 1)),
          13,
        );
        const instruction = {
          open: platform + "開門",
          exchange: "上下車 " + exchange + "%",
          close: "請關門",
          locking: train.fault?.id === "door" ? "檢查門鎖" : "車門鎖閉中",
        }[service];
        ctx.font = "bold 67px monospace";
        ctx.fillText(
          station.arrived
            ? (instruction ?? (train.finished ? "行程結束" : "已到站"))
            : station.remaining + " m",
          23,
          306,
          460,
        );
        if (braking && !station.arrived) {
          ctx.font = "bold 43px sans-serif";
          ctx.fillText("減速", 387, 302);
        }
      }
    }
    const glare = ctx.createLinearGradient(0, 0, 130, 360);
    glare.addColorStop(0, "#cfe6e528");
    glare.addColorStop(0.44, "#e2e5df0d");
    glare.addColorStop(0.45, "#daa7a400");
    glare.addColorStop(1, "#c87b6512");
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, 512, 360);
    ctx.restore();
    map.needsUpdate = true;
  });
  const pressure = on ? Math.round(train.pressure * 100) : 0;
  if (gauge.last === pressure) return;
  gauge.last = pressure;
  const ctx = gauge.ctx;
  ctx.save();
  ctx.fillStyle = "#151a1b";
  ctx.fillRect(0, 0, 256, 256);
  ctx.translate(128, 128);
  for (let j = 0; j <= 40; j++) {
    ctx.save();
    ctx.rotate((j / 40 - 0.5) * 4.66);
    ctx.fillStyle = j > 33 ? "#d88463" : "#efe9d9";
    ctx.fillRect(-2, -112, 4, j % 5 ? 10 : 20);
    ctx.restore();
  }
  ctx.fillStyle = "#d8dcda";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("制動", 0, 66);
  ctx.rotate(((on ? train.pressure : 0) - 0.5) * 4.66);
  ctx.fillStyle = "#f5b266";
  ctx.fillRect(-3, -95, 6, 116);
  ctx.restore();
  gauge.map.needsUpdate = true;
}
