// Shared by the ceiling diffusers, their reflections and the cabin lining.
// Do not dim the sun or the station when the driver switches off the saloon.
const saloonLights = { value: 0 };

// Local strip-light and window reflections supplement the distant sky map.
// Evaluate at the reflected ray's intersection so highlights slide as you turn.
function cabinFinish(options) {
  const material = new THREE.MeshStandardMaterial(options);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.saloonLights = saloonLights;
    shader.fragmentShader =
      "uniform float saloonLights;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 r = reflect(-normalize(vViewPosition),normal) * mat3(viewMatrix);
      if(abs(wp.y)<1.5 && abs(wp.x)<18.5) {
        float blur = 0.015 + roughness * roughness * 0.85;
        float ty = wp.y + (3.69-wp.z) * r.y / max(0.001,r.z);
        float lamp = 1.0 - smoothstep(0.1,0.1+blur,abs(abs(ty)-0.83));
        float wall = (1.32-sign(r.y)*wp.y)/max(0.001,abs(r.y));
        float height = wp.z+wall*r.z;
        float glass = 1.0-smoothstep(0.48,0.48+blur,abs(height-2.7));
        glass *= 1.0-smoothstep(16.5,17.4,abs(wp.x+r.x*wall));
        float f = pow(max(0.0,1.0-abs(dot(normalize(vViewPosition),normal))),4.0);
        float strength = (0.16+0.47*f+0.32*metalness)*(1.0-roughness);
        if(abs(wp.x)>16.32){
          vec3 p=vec3(18.20-abs(wp.x),abs(wp.y),wp.z-1.534);
          float footwell=(1.-smoothstep(.54,.82,p.z))*(1.-smoothstep(.7,1.32,p.x));
          float hood=smoothstep(.70,1.06,p.z)*(1.-smoothstep(1.05,1.13,p.z))
                  *(1.-smoothstep(.20,.66,p.x))*(1.-smoothstep(.72,.79,p.y));
          float corner=1.-smoothstep(.0,.17,abs(p.y-.765));
          outgoingLight*=1.-.56*footwell-.46*hood-.23*corner;
          float windowT=p.x/max(.001,sign(wp.x)*r.x);
          vec3 spec=wp+windowT*r;
          float pane=(1.-smoothstep(.73,1.0,abs(spec.y)))*(1.-smoothstep(.43,.57,abs(spec.z-3.1)));
          float gloss=pow(1.-roughness,3.);
          outgoingLight+=vec3(.78,.95,.93)*pane*gloss*(.075+f*.6)*step(.0,sign(wp.x)*r.x);
          // Warm daylight, clipped by the windscreen and the lip of the desk.
          vec3 sunlight=normalize(vec3(sign(wp.x),.84,.72));
          vec3 wNormal=normal*mat3(viewMatrix);
          vec3 atGlass=wp+sunlight*max(0.,p.x+.02)/abs(sunlight.x);
          float lit=(1.-smoothstep(.82,.93,abs(atGlass.y)))*(1.-smoothstep(.44,.51,abs(atGlass.z-3.115)));
          float lip=smoothstep(.7,1.08,p.z)*(1.-smoothstep(1.08,1.13,p.z));
          lit*=1.-.89*lip*(1.-smoothstep(.69,.81,p.y));
          outgoingLight+=lit*max(0.,dot(wNormal,sunlight))*diffuseColor.rgb*vec3(.92,.81,.58);
          strength*=.56;
        }
        if(abs(wp.x)<16.1 && wp.z>1.52) {
          // Soft occlusion at the seat plinth, ceiling coves and gangway.
          float edge=smoothstep(.54,1.32,abs(wp.y));
          float lower=1.-smoothstep(1.54,1.94,wp.z);
          float upper=smoothstep(3.4,3.76,wp.z);
          float strip=exp(-6.*pow(abs(abs(wp.y)-.83),2.));
          outgoingLight*=.92-edge*(lower*.4+upper*.18);
          outgoingLight+=diffuseColor.rgb*saloonLights*(.19+.32*strip)*vec3(1.,.97,.89);
        }
        outgoingLight += strength * (vec3(1.0,0.97,0.87)*lamp*step(0.001,r.z)*(.14+.86*saloonLights)
          +vec3(0.59,0.83,1.0)*glass*0.6);
      }
      #include <opaque_fragment>
    `,
      );
  };
  return material;
}

function cabinGlass() {
  return new THREE.ShaderMaterial({
    uniforms: { saloonLights },
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
    varying vec3 point, axis;
    void main(){
      mat4 world=modelMatrix;
      #ifdef USE_INSTANCING
        world=world*instanceMatrix;
      #endif
      point=(world*vec4(position,1.)).xyz;
      axis=normalize(mat3(world)*normal);
      gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }`,
    fragmentShader: `
    uniform float saloonLights;
    varying vec3 point, axis;
    void main(){
      vec3 eye=normalize(point-cameraPosition);
      vec3 r=reflect(eye,normalize(axis));
      float fresnel=pow(max(0.,1.-abs(dot(eye,axis))),3.);
      float y=point.y+(3.685-point.z)*r.y/max(.001,r.z);
      float lamp=(1.-smoothstep(.12,.19,abs(abs(y)-.83)))*step(.01,r.z)*(.12+.88*saloonLights);
      float sheen=smoothstep(.1,.85,abs(r.y+r.z*.4));
      vec3 color=mix(vec3(.46,.67,.71),vec3(.98,1.,.96),sheen*.5+lamp*.5);
      float exterior=step(1.5,abs(cameraPosition.y))*step(.9,abs(axis.y));
      color=mix(color,vec3(.075,.16,.19),exterior*.8);
      gl_FragColor=vec4(color,.058+fresnel*.28+lamp*.19+sheen*.05+exterior*.33);
    }`,
  });
}

// Reserve the first two seat pitches for the cab. Shorten the long rails
// and bench bases, keeping their end mounts; never mutate the assembly model.
function rideFixtures(blocks) {
  const fixtures = [],
    posts = [];
  for (const b of blocks) {
    if (![19, 40, 41].includes(b.g)) continue;
    if (b.g === 40 && [3, 6].includes(b.p)) {
      // Leave headroom across doorways and keep straps clear of posts.
      const x = (b.box.min.x + b.box.max.x) / 2;
      if (
        saloonDoors.some((center) => Math.abs(x - center) < 0.64) ||
        [-6.51, -5.83, -3.76, -0.69, 1.47, 4.47, 6.59, 8.19].some(
          (p) => Math.abs(p - x) < 0.119,
        )
      )
        continue;
    }
    // Replace the shaft only, keeping the original floor and roof sockets.
    if (
      b.g === 40 &&
      [2, 5].includes(b.p) &&
      b.m === 20 &&
      b.box.min.x > -6 &&
      b.box.max.x < 7
    ) {
      posts.push(b.box.getCenter(vec()));
      continue;
    }
    if (b.g === 19 || b.box.min.x >= -6.76) {
      fixtures.push(b);
      continue;
    }
    const rail = b.g === 40;
    const long = rail ? [1, 4].includes(b.p) : [1, 5].includes(b.p);
    const mount = rail ? [2, 5].includes(b.p) : [4, 8].includes(b.p);
    if (!long && !mount) continue;
    const pos = b.pos.slice();
    const { min, max } = b.box;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] += 0.91 * (long ? (max.x - pos[i]) / (max.x - min.x) : 1);
    }
    fixtures.push({ ...b, pos });
  }
  for (let i = 0; i < fixtures.length; i++) {
    const b = fixtures[i];
    if (b.g !== 41 || b.m !== 31) continue;
    const center = b.box.getCenter(vec());
    const pos = b.pos.slice();
    for (let j = 0; j < pos.length; j += 3) {
      pos[j] = center.x + (pos[j] - center.x) * 0.94;
      pos[j + 1] = center.y + (pos[j + 1] - center.y) * 0.88;
    }
    fixtures[i] = { ...b, pos };
  }
  // Reupholster the existing individual cushions and backs. Using the seat
  // meshes preserves door openings and leaves the cab side doors unobstructed.
  const geometry = railGeometry(
    fixtures.map((b) =>
      b.g === 41 && b.m === 31
        ? {
            ...b,
            color:
              b.box.min.x > -3.8 && b.box.max.x < -2.7
                ? [51, 134, 158]
                : [2, 6].includes(b.p)
                  ? [112, 183, 99]
                  : [84, 163, 99],
          }
        : b,
    ),
  );
  return { geometry, posts };
}

// Instanced quads share a single route map and LED texture on each bank,
// regardless of the orientation of the coach.
function cabinPanel(width, height, resolution, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = resolution;
  canvas.height = Math.round((height / width) * resolution);
  const ctx = canvas.getContext("2d");
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const plane = new THREE.PlaneGeometry(width, height);
  const ink = new THREE.MeshBasicMaterial({ map });
  paint?.(ctx, canvas.width, canvas.height);
  return {
    put(batchPut, x, y, z, side) {
      // X then Y in local Euler order leaves the lettering upright on both sides.
      batchPut(
        0xffffff,
        x,
        y,
        z,
        1,
        1,
        1,
        [Math.PI / 2, side < 0 ? Math.PI : 0, 0],
        plane,
        ink,
      );
    },
    ctx,
    map,
  };
}

function drawCabinRoute(bank, station, direction, wraps) {
  const { ctx, map } = bank.strip;
  const { width: w, height: h } = ctx.canvas;
  const pad = 77,
    y = h / 2,
    step = (w - 2 * pad) / (routeStops.length - 1);
  // The two displays face each other: the lettering stays upright but the
  // track runs right-to-left on one side and left-to-right on the other.
  const sign = bank.side * direction;
  const point = (i) => (bank.side > 0 ? pad + i * step : w - pad - i * step);
  const focus = point(
    wraps ? (direction > 0 ? 0 : routeStops.length - 1) : station.index,
  );
  const accent = station.arrived ? "#097351" : "#c94417";
  ctx.fillStyle = "#f4f4e9";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#b5c4bb";
  ctx.fillRect(pad, y - 8, w - pad * 2, 16);
  ctx.fillStyle = "#137862";
  ctx.fillRect(focus, y - 8, sign > 0 ? w - pad - focus : pad - focus, 16);
  ctx.font = "bold 34px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  routeStops.forEach((name, i) => {
    const x = point(i);
    const labelY = y + (i % 2 ? 54 : -54);
    const selected = i === station.index,
      passed = !wraps && (i - station.index) * direction < 0;
    if (i !== routeStops.length - 1) {
      const mid = (x + point(i + 1)) / 2;
      ctx.fillStyle = "#f3f9ee";
      ctx.beginPath();
      ctx.moveTo(mid + sign * 9, y);
      ctx.lineTo(mid - sign * 6, y - 6);
      ctx.lineTo(mid - sign * 6, y + 6);
      ctx.fill();
    }
    if (selected) {
      ctx.fillStyle = accent;
      ctx.fillRect(x - 69, labelY - 22, 138, 44);
    }
    ctx.fillStyle = selected ? "#ffffff" : passed ? "#788984" : "#123737";
    ctx.fillText(name, x, labelY, 130);
    ctx.fillStyle = selected ? accent : passed ? "#98aba4" : "#123737";
    ctx.beginPath();
    ctx.arc(x, y, selected ? 24 : 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = selected ? "#fff39f" : "#faf8ec";
    ctx.beginPath();
    ctx.arc(x, y, selected ? 13 : 8, 0, Math.PI * 2);
    ctx.fill();
  });
  map.needsUpdate = true;
}

function clockText(hours) {
  const total = Math.max(0, Math.round(hours * 3600)) % 86400;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

function drawCabinPids(bank, train, station, title, info) {
  // Only the safety notice scrolls. Distance and door warnings must remain
  // legible immediately, even when the distance changes every few frames.
  const frame = Math.floor(train.clock * 15);
  const arrival = station.arrived
    ? train.service?.entry?.scheduled ??
      (train.result?.index === station.index ? train.result.scheduled : null)
    : train.scheduledArrival;
  const key = [
    frame,
    station.index,
    train.direction,
    train.scenario,
    title,
    info,
    train.startHour,
    train.firstDeparture,
    arrival,
  ].join("|");
  if (key === bank.pidsKey) return;
  bank.pidsKey = key;
  const { ctx, map } = bank.led,
    { width: w, height: h } = ctx.canvas;
  const neighbor = (i) =>
    train.scenario === "free" ? stopName(i) : (routeStops[i] ?? "—");
  ctx.fillStyle = "#061918";
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = "bold 23px monospace";
  ctx.fillStyle = "#8db6ad";
  ctx.fillText("前一站", w * 0.18, 14);
  ctx.fillText(title, w * 0.5, 14);
  ctx.fillText("後一站", w * 0.82, 14);
  ctx.font = "bold 31px monospace";
  ctx.fillStyle = "#ffcf68";
  ctx.fillText(neighbor(station.index - train.direction), w * 0.18, 42);
  ctx.fillStyle = station.arrived ? "#61e094" : "#ffcf68";
  ctx.fillText(station.name, w * 0.5, 42);
  ctx.fillStyle = "#ffcf68";
  ctx.fillText(neighbor(station.index + train.direction), w * 0.82, 42);

  const departure = train.firstDeparture ?? train.clock;
  const startHour = train.startHour ?? 16.5;
  const scheduled =
    arrival == null
      ? "模擬時刻 " + clockText(startHour + (train.clock - departure) / 3600)
      : "預定到站 " + clockText(startHour + (arrival - departure) / 3600);
  ctx.font = "bold 24px monospace";
  ctx.fillText(info, w * 0.13, h - 13, w * 0.24);
  ctx.fillText(scheduled, w * 0.87, h - 13, w * 0.24);

  // Use the same simulation time for both sides. Pausing the journey stops
  // the marquee and avoids uploading duplicate textures to the renderer.
  const marquee = "須知：請勿倚靠車門、上下車時注意月台間隙、請留意列車動態　｜　";
  const textWidth = ctx.measureText(marquee).width;
  const offset = ((frame / 15) * 55) % textWidth;
  ctx.save();
  ctx.beginPath();
  ctx.rect(w * 0.26, h - 27, w * 0.48, 27);
  ctx.clip();
  ctx.fillStyle = "#61e094";
  ctx.textAlign = "left";
  for (let x = w * 0.26 - offset; x < w * 0.74; x += textWidth)
    ctx.fillText(marquee, x, h - 13);
  ctx.restore();
  map.needsUpdate = true;
}

// A plug door first moves clear of the weather seals, then slides along the
// OUTSIDE of the saloon. All panels, seals, decals and glass travel together.
function passengerDoors(scene, kit, glass) {
  const panelPaint = cabinFinish({ roughness: 0.37, metalness: 0.16 });
  const window = new THREE.PlaneGeometry(0.601, 0.855);
  const warning = cabinPanel(0.51, 0.079, 512, (c, w, h) => {
    c.fillStyle = "#ffcf49";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#172523";
    c.beginPath();
    c.moveTo(13, h - 12);
    c.lineTo(44, 10);
    c.lineTo(75, h - 12);
    c.fill();
    c.fillStyle = "#ffcf49";
    c.font = "bold 38px sans-serif";
    c.fillText("!", 38, 62);
    c.fillStyle = "#172523";
    c.font = "bold 37px sans-serif";
    c.fillText("小心月台間隙", 93, 40);
    c.font = "bold 22px sans-serif";
    c.fillText("MIND THE PLATFORM GAP", 94, 66);
  });

  function outline(path, w, h, r, z = 0) {
    const x = w / 2,
      top = z + h / 2,
      bottom = z - h / 2;
    path.moveTo(-x + r, bottom);
    path.lineTo(x - r, bottom);
    path.quadraticCurveTo(x, bottom, x, bottom + r);
    path.lineTo(x, top - r);
    path.quadraticCurveTo(x, top, x - r, top);
    path.lineTo(-x + r, top);
    path.quadraticCurveTo(-x, top, -x, top - r);
    path.lineTo(-x, bottom + r);
    path.quadraticCurveTo(-x, bottom, -x + r, bottom);
    path.closePath();
  }
  function leafShape(gasket) {
    const path = new THREE.Shape(),
      hole = new THREE.Path();
    if (gasket) outline(path, 0.637, 0.899, 0.102, 0.176);
    else outline(path, 0.765, 1.932, 0.026);
    outline(
      hole,
      gasket ? 0.565 : 0.626,
      gasket ? 0.827 : 0.888,
      gasket ? 0.073 : 0.097,
      0.176,
    );
    path.holes.push(hole);
    const depth = gasket ? 0.087 : 0.074;
    const shape = new THREE.ExtrudeGeometry(path, {
      depth,
      bevelSegments: 2,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      curveSegments: 5,
    });
    shape.rotateX(Math.PI / 2);
    shape.translate(0, depth / 2, 0);
    return shape;
  }
  const leaf = leafShape(false),
    seal = leafShape(true);
  const banks = [];
  for (const side of [-1, 1]) {
    const bank = {
      side,
      leaves: [],
      strip: cabinPanel(1.426, 0.176, 1536),
      led: cabinPanel(1.38, 0.116, 1024),
      indicator: new THREE.MeshBasicMaterial(),
      pidsKey: "",
    };
    banks.push(bank);
    // One bank of instances per travel direction, common to both cars.
    for (const direction of [-1, 1]) {
      const group = new THREE.Group();
      const { put, finish } = kit.batch(group, true, panelPaint);
      const glazing = kit.batch(group, false, glass);
      group.name =
        "Passenger doors " + (side < 0 ? "left" : "right") + " " + direction;
      scene.add(group);
      bank.leaves.push({ group, direction });
      for (const car of ["A", "B"])
        for (const center of saloonDoors) {
          const x = (center - carOffset) * carSign(car) + direction * 0.392;
          const y = side * 1.32,
            z = 2.535,
            inside = y - side * 0.047;
          put(0xdce0da, x, y, z, 1, 1, 1, 0, leaf);
          put(0x1c2d30, x, y, z, 1, 1, 1, 0, seal);
          glazing.put(
            0xffffff,
            x,
            y,
            z + 0.176,
            1,
            1,
            1,
            [Math.PI / 2, 0, 0],
            window,
          );
          // Soft meeting edges, scuff plates and the exterior black window mask.
          put(0x1e292b, x - direction * 0.385, y, z, 0.016, 0.093, 1.934);
          put(
            0x97a4a4,
            x,
            inside,
            1.706,
            0.724,
            0.016,
            0.243,
            0,
            undefined,
            kit.steel,
          );
          put(0x6c7d7e, x, inside, 1.849, 0.724, 0.013, 0.013);
          put(0x17262a, x, y + side * 0.047, 2.177, 0.765, 0.016, 0.2);
          put(0x17262a, x, y + side * 0.047, 3.327, 0.765, 0.016, 0.371);
          for (const dx of [-0.349, 0.349])
            put(0x17262a, x + dx, y + side * 0.046, 2.709, 0.069, 0.016, 0.87);
          put(0x97c934, x, y + side * 0.048, 2.04, 0.765, 0.018, 0.052);
          put(0x28383b, x, y + side * 0.047, 1.603, 0.765, 0.018, 0.077);
          warning.put(put, x, inside, 2.152, side);
        }
      finish();
      glazing.finish();
    }
  }
  function update(train) {
    const side = train.doorSide ?? train.controls.door;
    const station = train.station;
    const wraps = train.scenario === "free" && station.index === train.terminal;
    const routeKey = [
      station.index,
      station.arrived,
      train.direction,
      wraps,
    ].join();
    for (const bank of banks) {
      if (bank.lastRoute !== routeKey) {
        drawCabinRoute(bank, station, train.direction, wraps);
        bank.lastRoute = routeKey;
      }
      const active =
        side === "both" || side === (bank.side < 0 ? "left" : "right");
      const t = active ? clamp(train.doorProgress ?? 1, 0, 1) : 0;
      const plug = clamp(t / 0.18, 0, 1),
        slide = clamp((t - 0.13) / 0.87, 0, 1);
      for (const { group, direction } of bank.leaves) {
        group.position.y = bank.side * 0.176 * plug * plug * (3 - 2 * plug);
        group.position.x = direction * 0.823 * slide * slide * (3 - 2 * slide);
      }
      const moving = t > 0 && t < 1;
      const jammed = train.fault?.id === "door" && active;
      const terminal =
        train.scenario !== "free" && station.index === train.terminal;
      const title = station.arrived
        ? terminal
          ? "終點站"
          : "本站"
        : station.remaining <= 80
          ? "即將抵達"
          : "下一站";
      let info = bank.side < 0 ? "本側開門" : "對側開門";
      if (jammed) info = "車門檢查中";
      else if (active && train.doorWarning > 0) info = "即將關門・請勿靠近";
      else if (moving)
        info = train.controls.door === "closed" ? "關門中・請勿靠近" : "開門中";
      else if (t === 1) info = "本側開門・小心間隙";
      else if (!station.arrived && station.remaining > 80)
        info = Math.ceil(station.remaining / 10) * 10 + " m   " + info;
      else if (station.arrived && !train.service && train.doorsLocked)
        info = train.finished ? "行程結束" : "車門已鎖";
      bank.indicator.color.set(
        jammed || (active && train.doorWarning > 0)
          ? 0xff3018
          : moving
            ? 0xff732d
            : t === 1
              ? 0x66f89c
              : 0x846341,
      );
      drawCabinPids(bank, train, station, title, info);
    }
  }
  return { update, bank: (side) => banks[side < 0 ? 0 : 1] };
}

function buildCabins(scene, kit, blocks, uniforms) {
  const { batch, cylinder, steel } = kit;
  // Reuse the actual seats, straps, stanchions and floor. The exterior model uses
  // opaque window masks and closed end walls; give the ride an open interior lining.
  const { geometry: fixtures, posts } = rideFixtures(blocks);
  const loop = new THREE.TorusGeometry(0.14, 0.021, 10, 32);
  const fixturePaint = railMaterial({ ...uniforms, lum: { value: 1 } });
  // Fine chevron jacquard on the passenger cushions, filtered down to a
  // flat weave past the closest bench to keep distant seats from shimmering.
  fixturePaint.fragmentShader = fixturePaint.fragmentShader.replace(
    "vec3 c=color*color;",
    `if(mid==31 && pt.z<2.5){
      float across=fract(pt.x*35.);
      float stripe=abs(fract((pt.z+pt.y)*64.+abs(across-.5))-.5);
      color*=1.+(smoothstep(.21,.32,stripe)-.45)*.128*(1.-smoothstep(.002,.01,pixel));
    }
    vec3 c=color*color;`,
  );
  const glass = cabinGlass();
  const doors = passengerDoors(scene, kit, glass);
  const lamps = new THREE.MeshBasicMaterial();
  const safety = cabinPanel(0.096, 0.245, 192, (c, w, h) => {
    c.fillStyle = "#233d40";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#ce3f30";
    c.fillRect(8, 8, w - 16, 117);
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.font = "bold 40px sans-serif";
    c.fillText("緊急", w / 2, 61);
    c.fillText("通話", w / 2, 105);
    c.font = "bold 22px sans-serif";
    c.fillText("EMERGENCY", w / 2, 160);
    c.fillStyle = "#97aeaa";
    for (let i = 0; i < 6; i++) c.fillRect(38, 196 + i * 16, w - 76, 6);
    c.fillStyle = "#f1e8ce";
    c.font = "bold 26px sans-serif";
    c.fillText("按鈕通話", w / 2, h - 28);
  });
  const priority = cabinPanel(0.46, 0.102, 512, (c, w, h) => {
    c.fillStyle = "#164a61";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#eef8fb";
    c.font = "bold 45px sans-serif";
    c.fillText("優先席", 114, 56);
    c.font = "bold 27px sans-serif";
    c.fillText("PRIORITY SEATS", 115, 92);
    c.beginPath();
    c.arc(49, 27, 12, 0, 2 * Math.PI);
    c.fill();
    c.strokeStyle = "#eef8fb";
    c.lineWidth = 9;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(34, 48);
    c.lineTo(34, 82);
    c.lineTo(73, 82);
    c.moveTo(53, 47);
    c.lineTo(54, 62);
    c.lineTo(79, 62);
    c.lineTo(89, 94);
    c.stroke();
  });
  const saloonPaint = cabinFinish({ roughness: 0.45, metalness: 0.065 });
  const glassScreen = new THREE.RoundedBoxGeometry(
    0.016,
    0.444,
    0.889,
    3,
    0.008,
  );
  const vertical = [Math.PI / 2, 0, 0];
  const upperGrille = new THREE.RoundedBoxGeometry(
    0.383,
    0.372,
    0.023,
    3,
    0.009,
  );
  const hatch = new THREE.RoundedBoxGeometry(0.764, 0.697, 0.027, 2, 0.012);
  const windowShape = new THREE.PlaneGeometry(1, 1);

  const vinyl = grainMap(7, 48, 8900);
  const flooring = cabinFinish({
    map: vinyl,
    color: 0x6c888d,
    roughnessMap: vinyl,
    roughness: 0.42,
    metalness: 0.05,
  });
  const aisle = cabinFinish({
    map: vinyl,
    roughnessMap: vinyl,
    roughness: 0.63,
  });
  const floorShape = new THREE.PlaneGeometry(17.35, 2.48);
  const desks = {};
  for (const car of ["A", "B"]) {
    const shell = placeCar(new THREE.Group(), car);
    scene.add(shell);
    const furniture = new THREE.Mesh(fixtures, fixturePaint);
    furniture.castShadow = true;
    shell.add(furniture);
    const floor = new THREE.Mesh(floorShape, flooring);
    floor.position.z = 1.534;
    floor.receiveShadow = true;
    shell.add(floor);
    buildWindscreen(shell, kit, glass, car);
    const { put, finish } = batch(shell, true, saloonPaint);
    const glazing = batch(shell, false, glass);
    const ivory = 0xe6e5d9,
      trim = 0x253538,
      edge = 0x98a5a1;
    put(0x4d9c99, 0.96, 0, 1.542, 15.28, 0.92, 0.012, 0, undefined, aisle);
    put(0xf4d54f, 0.96, -0.64, 1.548, 15.28, 0.075, 0.014);
    put(0xf4d54f, 0.96, 0.64, 1.548, 15.28, 0.075, 0.014);
    put(0x76b4af, 0.96, 0, 1.55, 15.28, 0.28, 0.012, 0, undefined, aisle);
    put(0x417e7c, 0.96, 0, 1.554, 15.28, 0.025, 0.008, 0, undefined, aisle);
    put(0x343638, -7.39, 0, 1.545, 1.42, 2.33, 0.018);
    put(0x868c88, -6.68, 0, 1.55, 0.028, 2.33, 0.015, 0, undefined, steel);
    // Align the loop stanchions with the overhead rails, outside the
    // walkable aisle and both portrait and landscape cab sight lines.
    for (const { x, y } of posts) {
      put(0x65ad42, x, y, 2.045, 0.044, 0.99, 0.044, vertical, cylinder);
      put(0x65ad42, x, y, 3.29, 0.044, 0.94, 0.044, vertical, cylinder);
      for (const z of [2.54, 2.82])
        put(0xced2ce, x, y, z, 0.065, 0.044, 0.065, vertical, cylinder, steel);
      put(0x65ad42, x, y, 2.68, 1, 1, 1, vertical, loop);
    }
    // Recessed air-return covers, access hatches and paired downlights.
    for (let i = 0; i < 7; i++) {
      const x = -6.4 + i * 2.4;
      put(0xbdc6c2, x, 0, 3.733, 1, 1, 1, 0, hatch);
      put(0xdde0d8, x, 0, 3.724, 0.957, 0.954, 0.72, 0, hatch);
      put(0x839190, x, 0, 3.71, 1, 1, 1, 0, upperGrille);
      for (let j = -6; j <= 6; j++)
        put(0x405051, x + j * 0.026, 0, 3.696, 0.011, 0.308, 0.01);
      for (const s of [-1, 1]) {
        put(
          0x566368,
          x,
          s * 0.264,
          3.7,
          0.077,
          0.027,
          0.077,
          vertical,
          cylinder,
          steel,
        );
        put(
          0xfffaf4,
          x,
          s * 0.264,
          3.681,
          0.058,
          0.016,
          0.058,
          vertical,
          cylinder,
          lamps,
        );
      }
    }
    put(0xefeee2, 0, 0, 3.83, 17.8, 2.92, 0.13);
    put(0xebe9df, 0, 0, 3.757, 17.8, 0.77, 0.025);
    for (let x = -8; x < 9; x += 1.6)
      put(edge, x, 0, 3.742, 0.012, 0.77, 0.012);
    put(0x4d595c, -8.58, 0, 1.49, 0.76, 2.85, 0.08);
    put(0x414d50, 9, 0, 1.48, 0.8, 1.66, 0.105);
    put(0x353e42, 9, 0, 3.69, 0.8, 1.66, 0.13);
    for (const side of [-1, 1]) {
      const y = side * 1.363;
      // Coaming, louvres, recessed lighting channels and pelmet trim.
      put(0xc9cecb, 0, side * 1.18, 3.63, 17.67, 0.39, 0.14, [
        -side * 0.57,
        0,
        0,
      ]);
      put(0x85908f, 0, side * 0.54, 3.744, 17.7, 0.18, 0.038);
      for (let n = 0; n < 4; n++)
        put(0x3d5053, 0, side * (0.487 + 0.035 * n), 3.723, 17.7, 0.016, 0.015);
      for (let x = -8.1; x < 8.6; x += 0.8)
        put(0xcdcfca, x, side * 0.54, 3.71, 0.046, 0.187, 0.017);
      const bank = doors.bank(side * carSign(car));
      // The saloon walls and glazing end at every door jamb. No continuous
      // invisible pane, sill or seat rail should cross the passenger opening.
      const bays = [
        [-8.75, -5.61],
        [-4.01, -0.44],
        [1.16, 4.73],
        [6.33, 8.75],
      ];
      for (const [start, end] of bays) {
        const x = (start + end) / 2,
          width = end - start;
        glazing.put(
          0xffffff,
          x,
          side * 1.333,
          2.71,
          width,
          1.17,
          1,
          vertical,
          windowShape,
        );
        put(ivory, x, y, 1.82, width, 0.12, 0.6);
        put(trim, x, side * 1.282, 2.112, width, 0.07, 0.059);
        put(
          edge,
          x,
          side * 1.267,
          2.127,
          width,
          0.071,
          0.023,
          0,
          undefined,
          steel,
        );
        put(0x475157, x, side * 1.263, 1.636, width, 0.08, 0.18);
        for (const z of [2.13, 3.28]) put(trim, x, y, z, width, 0.09, 0.06);
        put(ivory, x, y, 3.51, width, 0.12, 0.415);
        put(0x8ca09d, x, side * 1.304, 3.32, width, 0.03, 0.053);
        put(0xd6e7db, x, side * 1.285, 3.407, width, 0.04, 0.12);
        // Glossy black window reveals and the two lime exterior belt lines.
        put(0x132327, x, side * 1.421, 2.112, width, 0.023, 0.102);
        put(0x17262a, x, side * 1.422, 3.398, width, 0.025, 0.25);
        put(0x94c531, x, side * 1.433, 2.037, width, 0.018, 0.046);
        put(0x94c531, x, side * 1.431, 3.629, width, 0.022, 0.207);
        put(0x415055, x, side * 1.424, 1.6, width, 0.016, 0.128);
        for (const dx of [-1, 1]) {
          put(
            0x202e32,
            x + dx * (width / 2 - 0.058),
            side * 1.411,
            2.706,
            0.117,
            0.052,
            1.19,
          );
        }
      }
      put(ivory, 0, y, 3.657, 17.5, 0.12, 0.285);
      put(0x96c834, 0, side * 1.428, 3.627, 17.5, 0.016, 0.189);
      put(0x879898, 0, side * 1.416, 3.761, 17.5, 0.034, 0.058);
      put(edge, 0, side * 0.83, 3.74, 17.76, 0.38, 0.085);
      put(
        0xfffef2,
        0,
        side * 0.83,
        3.687,
        17.76,
        0.28,
        0.023,
        0,
        undefined,
        lamps,
      );
      for (let x = -8; x <= 8; x += 2)
        put(edge, x, side * 0.83, 3.67, 0.04, 0.33, 0.02);

      for (const x of [
        -7.73, -5.62, -4.01, -2.21, -0.44, 1.16, 2.92, 4.73, 6.33, 8.48,
      ]) {
        put(trim, x, y, 2.71, 0.165, 0.11, 1.23);
        put(ivory, x, y * 0.974, 2.71, 0.085, 0.14, 1.26);
      }
      for (const x of saloonDoors) {
        // Stainless threshold with machined grooves, warning paint and a
        // recessed runner above the weather seals.
        put(0x263234, x, side * 1.335, 3.527, 1.62, 0.206, 0.051);
        put(
          0x566468,
          x,
          side * 1.394,
          1.526,
          1.61,
          0.304,
          0.051,
          0,
          undefined,
          steel,
        );
        put(0xffda4d, x, side * 1.18, 1.554, 1.59, 0.092, 0.012);
        for (let i = 0; i < 5; i++)
          put(
            0xbdc6c2,
            x,
            side * (1.269 + i * 0.048),
            1.556,
            1.605,
            0.022,
            0.009,
            0,
            undefined,
            steel,
          );
        for (const dir of [-1, 1]) {
          const jamb = x + dir * 0.824;
          put(
            edge,
            jamb,
            side * 1.294,
            2.565,
            0.094,
            0.17,
            2.04,
            0,
            undefined,
            steel,
          );
          put(
            0x273237,
            jamb - dir * 0.046,
            side * 1.309,
            2.53,
            0.018,
            0.123,
            1.946,
          );
          put(0xf5bb3c, jamb, side * 1.198, 2.65, 0.048, 0.029, 0.89);
          // Glazed seat-end windbreaks, handrail and foot brackets.
          const screen = x + dir * 0.971;
          glazing.put(
            0xffffff,
            screen,
            side * 0.999,
            2.348,
            1,
            1,
            1,
            0,
            glassScreen,
          );
          put(
            0x8fa8a5,
            screen,
            side * 0.999,
            1.908,
            0.029,
            0.486,
            0.045,
            0,
            undefined,
            steel,
          );
          put(
            0xafc7c6,
            screen,
            side * 0.999,
            2.8,
            0.023,
            0.479,
            0.023,
            0,
            undefined,
            steel,
          );
          put(
            0xa9b6b4,
            screen,
            side * 0.761,
            2.283,
            0.04,
            1.056,
            0.04,
            vertical,
            cylinder,
            steel,
          );
          for (const z of [1.918, 2.794])
            put(
              0x2d4a49,
              screen,
              side * 0.762,
              z,
              0.057,
              0.049,
              0.057,
              vertical,
              cylinder,
            );
          for (let j = 0; j < 3; j++) {
            put(
              0x6fb397,
              screen,
              side * 0.998,
              2.392 + j * 0.023,
              0.019,
              0.44,
              0.01,
            );
          }
          // Directional arrows on the platform side are deliberately unlit
          // until the door has been released.
          put(trim, x + dir * 0.759, side * 1.201, 3.58, 0.092, 0.03, 0.07);
          put(
            0xffffff,
            x + dir * 0.759,
            side * 1.182,
            3.58,
            0.061,
            0.012,
            0.041,
            0,
            undefined,
            bank.indicator,
          );
        }
        const sosX = x + side * 0.894;
        put(0x95a5a1, sosX, side * 1.227, 2.571, 0.129, 0.089, 0.362);
        safety.put(put, sosX, side * 1.177, 2.608, side);
        put(
          0xbe3722,
          sosX,
          side * 1.165,
          2.532,
          0.036,
          0.021,
          0.036,
          0,
          cylinder,
        );
        put(0x126359, x, side * 1.268, 3.58, 1.68, 0.116, 0.135);
        put(0x263638, x, side * 1.262, 3.398, 1.61, 0.117, 0.201);
        bank.led.put(put, x, side * 1.201, 3.58, side);
        bank.strip.put(put, x, side * 1.199, 3.396, side);
        put(trim, x, side * 1.443, 3.583, 0.285, 0.029, 0.078);
        put(
          0xffffff,
          x,
          side * 1.46,
          3.583,
          0.252,
          0.016,
          0.042,
          0,
          undefined,
          bank.indicator,
        );
      }
      for (const x of [-3.18, 2.95, 7.46]) {
        // Mark the seat pair closest to the accessible doorway.
        if (x === -3.18) priority.put(put, x, side * 1.235, 3.426, side);
        put(0x9aa9a8, x, side * 1.303, 3.219, 0.118, 0.044, 0.024);
      }
      put(ivory, -8.31, y, 2.76, 1.19, 0.16, 2.47);
      // Side door, glazing bead and lower service hatch.
      const doorY = side * 1.22;
      put(ivory, -7.22, doorY, 1.933, 1.01, 0.107, 0.795);
      put(ivory, -7.22, doorY, 3.436, 1.01, 0.107, 0.461);
      for (const z of [2.327, 3.207])
        put(trim, -7.22, doorY, z, 0.78, 0.11, 0.042);
      for (const direction of [-1, 1]) {
        put(ivory, -7.22 + direction * 0.43, doorY, 2.765, 0.143, 0.107, 0.926);
        put(trim, -7.22 + direction * 0.352, doorY, 2.765, 0.036, 0.109, 0.917);
        put(trim, -7.22 + direction * 0.518, doorY, 2.59, 0.03, 0.14, 2.12);
        put(
          edge,
          -7.22 + direction * 0.545,
          doorY,
          2.59,
          0.026,
          0.132,
          2.12,
          0,
          undefined,
          steel,
        );
      }
      put(0x41494a, -7.22, doorY, 1.612, 1.018, 0.122, 0.145);
      put(0x475252, -7.552, side * 1.154, 2.167, 0.181, 0.034, 0.082);
      put(
        edge,
        -7.552,
        side * 1.129,
        2.17,
        0.121,
        0.031,
        0.044,
        0,
        undefined,
        steel,
      );
      put(
        edge,
        -7.77,
        side * 1.27,
        2.62,
        0.055,
        0.052,
        2.12,
        0,
        undefined,
        steel,
      );
      for (const z of [1.72, 2.32, 3.48])
        put(
          0x75878a,
          -7.86,
          side * 1.265,
          z,
          0.15,
          0.063,
          0.054,
          0,
          undefined,
          steel,
        );
      put(0xa5ada8, -8.33, side * 1.275, 2.61, 1.04, 0.027, 0.017);
      put(0xb8c2be, -8.5, side * 1.264, 2.992, 0.023, 0.022, 0.743);
      for (let i = 0; i < 12; i++)
        put(
          0x515d60,
          -8.22,
          side * 1.267,
          2.95 + i * 0.016,
          0.294,
          0.026,
          0.009,
        );
      put(ivory, 8.61, side * 1.06, 2.64, 0.16, 0.61, 2.25);
      put(trim, 8.55, side * 0.77, 2.61, 0.08, 0.065, 2.14);
      put(trim, 9, side * 0.83, 2.58, 0.84, 0.1, 2.18);
      for (let x = 8.7; x < 9.39; x += 0.1)
        put(0x657072, x, side * 0.773, 2.58, 0.044, 0.046, 2.13);
      put(0x608755, 0, side * 0.735, 1.535, 17.2, 0.04, 0.008);
    }
    finish();
    glazing.finish();
    desks[car] = buildDesk(shell, kit, car);
  }
  desks.update = (train) => {
    doors.update(train);
    const lit = train.controls.lights;
    saloonLights.value = lit ? 1 : 0;
    lamps.color.set(lit ? 0xfffef2 : 0xbac5c5);
    fixturePaint.uniforms.lum.value = uniforms.lum.value * (lit ? 1.14 : 0.88);
  };
  return desks;
}
