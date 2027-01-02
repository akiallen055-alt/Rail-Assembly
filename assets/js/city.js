// Track locations are signed metres. Positive and negative journeys share the
// same portals; the S-curve and the 2.5 km urban district repeat together at 5 km.
function routeDistrict(index) {
  return ((index % 5) + 5) % 5;
}

function isUndergroundStation(index) {
  const district = routeDistrict(index);
  return district === 2 || district === 3;
}

function routeFade(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function routeTunnelDepth(position) {
  const distance = Math.abs(position - 2500 * Math.round(position / 2500));
  return routeFade((distance - 731) / 38);
}

function routeConditions(train) {
  const hour = train.hour ?? 12;
  const phase = ((hour - 6) * Math.PI) / 12;
  const altitude = Math.sin(phase);
  const day = routeFade((altitude + 0.15) / 0.46);
  const dusk = 1 - routeFade(Math.abs(altitude + 0.01) / 0.36);
  const tunnel = routeTunnelDepth(train.position);
  const rain = train.weather === "rain";
  const fog = train.weather === "fog";
  const storm = rain
    ? 0.86
    : fog
      ? 0.92
      : train.weather === "cloudy"
        ? 0.62
        : 0;
  const distance = fog ? 67 : rain ? 132 : storm ? 172 : 210;
  return {
    day,
    dusk,
    storm,
    tunnel,
    rain,
    fog,
    phase,
    altitude,
    fogFar: distance + (125 - distance) * tunnel,
  };
}

// Used by both the panorama and far surfaces. Work in linear colour until the
// final output transform; terrain keeps its silhouette after sunset.
const routeSkyShader = `
  uniform sampler2D routeSky;
  uniform float skyAngle, daylight, twilight, cloudCover, bore, routeVisibility;
  uniform vec3 sunlightDir, routeMist;
  vec3 horizon(vec3 ray){
    vec3 d=normalize(ray);
    float u=fract(.5-(atan(d.y,d.x)-skyAngle)/6.2831853);
    float v=.479+asin(clamp(d.z,-1.,1.))/3.14159265;
    float seam=.5*(1.-smoothstep(.0,.024,min(u,1.-u)));
    vec3 c=texture2D(routeSky,vec2(u,v)).rgb;
    if(seam>0.) c=mix(c,texture2D(routeSky,vec2(1.-u,v)).rgb,seam);
    float luma=dot(c,vec3(.213,.715,.072));
    float rim=1.-smoothstep(.02,.53,abs(d.z));
    float alignment=max(0.,dot(d,sunlightDir));
    vec3 blueHour=c*vec3(.025,.038,.095)+vec3(.002,.006,.017);
    c=mix(blueHour,c,daylight);
    c=mix(c,c*vec3(.94,.49,.39)+vec3(.62,.157,.04)*rim*(.24+.76*alignment),twilight);
    c=mix(c,(.074+.63*luma)*vec3(.72,.81,.87)*(.095+.905*daylight),cloudCover);
    c+=(1.-cloudCover)*vec3(1.,.62,.255)*(.5*pow(alignment,32.)+1.7*smoothstep(.99955,.99979,alignment))
        *smoothstep(-.03,.04,d.z);
    c=mix(c,routeMist,cloudCover*rim*.82);
    return mix(c,routeMist,bore);
  }
`;

function buildRouteLighting(
  scene,
  skyUniforms,
  sun,
  fill,
  ground,
  foliage,
  water,
  ballast,
) {
  Object.assign(skyUniforms, {
    daylight: { value: 1 },
    twilight: { value: 0 },
    cloudCover: { value: 0 },
    bore: { value: 0 },
    routeVisibility: { value: 210 },
    routeMist: { value: scene.fog.color },
    sunlightDir: { value: vec(0, 0, 1) },
  });
  const dayFog = new THREE.Color(0xc5d7dc),
    wetFog = new THREE.Color(0x9cafb6);
  const sunset = new THREE.Color(0xf2aa79),
    blue = new THREE.Color(0x738dbb);
  const nightFog = new THREE.Color(0x172942),
    tunnelFog = new THREE.Color(0x232d36);
  const white = new THREE.Color(0xffffff);
  const spots = buildRain(scene);
  return (train, yaw) => {
    const c = routeConditions(train);
    const { day, dusk, storm, tunnel, fogFar } = c;
    const open = 1 - tunnel;
    skyUniforms.daylight.value = day;
    skyUniforms.twilight.value = dusk;
    skyUniforms.cloudCover.value = storm;
    skyUniforms.bore.value = tunnel;
    skyUniforms.routeVisibility.value = fogFar;
    const dir = skyUniforms.sunlightDir.value;
    dir
      .set(-Math.cos(c.phase) - 0.36, 0.52, c.altitude * 0.85)
      .normalize()
      .applyAxisAngle(sun.shadow.camera.up, -yaw);
    sun.position.copy(dir);
    sun.position.z = Math.max(0.17, Math.abs(dir.z));
    sun.position.setLength(33);
    sun.color
      .set(0xfff3d9)
      .lerp(sunset, dusk)
      .lerp(blue, (1 - day) * (1 - dusk));
    sun.intensity =
      (0.09 + day * 2.15 + dusk * 0.38) * (1 - storm * 0.98) * open;
    fill.color
      .set(0xc1d2fa)
      .lerp(white, day * 0.81)
      .lerp(sunset, dusk * (1 - storm) * 0.34);
    fill.groundColor
      .set(0x8e9baf)
      .lerp(dayFog, day)
      .lerp(white, tunnel * 0.65);
    fill.intensity = (0.67 + day * 0.79) * open + tunnel * 1.03;
    scene.environmentIntensity =
      (0.095 + day * 0.55) * (1 - storm * 0.53) * open + tunnel * 0.15;
    scene.fog.near = fogFar * (c.fog ? 0.082 : 0.21);
    scene.fog.far = fogFar;
    scene.fog.color
      .copy(nightFog)
      .lerp(dayFog, day)
      .lerp(sunset, dusk * 0.71)
      .lerp(wetFog, storm * (0.18 + day * 0.82))
      .lerp(tunnelFog, tunnel);
    const tint = foliage.color
      .copy(blue)
      .lerp(white, day)
      .lerp(sunset, dusk * 0.52)
      .multiplyScalar((0.12 + day * 0.88) * (1 - storm * 0.42));
    ground.color.copy(tint);
    water.color.copy(tint);
    ballast.roughness = c.rain ? 0.34 : 0.95;
    ballast.color.set(c.rain ? 0xb1bdc1 : 0xffffff);
    spots(train, c);
    return c;
  };
}

// Camera-facing rain streaks, evaluated in the train frame with signed track
// displacement. The train interior, platform roof and tunnels shelter the eye.
function buildRain(scene) {
  const count = 3100;
  const geometry = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 12),
    uv = new Float32Array(count * 8);
  const indices = new Uint16Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 90,
      y = (Math.random() - 0.5) * 44,
      z = Math.random() * 18;
    for (let j = 0; j < 4; j++) pos.set([x, y, z], 12 * i + 3 * j);
    uv.set([-1, 0, 1, 0, 1, 1, -1, 1], i * 8);
    const a = i * 4;
    indices.set([a, a + 1, a + 2, a, a + 2, a + 3], i * 6);
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  const time = { value: 0 },
    travel = { value: 0 },
    station = { value: 0 };
  const drops = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { time, travel, station },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
      uniform float time,travel,station;
      varying float alpha;
      void main(){
        vec3 p=position;
        p.x=mod(p.x-travel+time*1.7,90.)-45.;
        p.z=mod(p.z-time*17.,18.)-6.4;
        bool car=abs(p.x)<19.6 && abs(p.y)<1.67 && p.z<4.65;
        bool roof=abs(p.x-station)<31.5 && p.y< -1.56 && p.y> -9.6 && p.z<5.92;
        alpha=car||roof ? 0. : .39*(1.-smoothstep(15.,42.,distance(cameraPosition,p)));
        p.z+=uv.y*.49;
        p.x-=uv.y*.047;
        vec4 view=modelViewMatrix*vec4(p,1.);
        view.x+=uv.x*.012;
        gl_Position=projectionMatrix*view;
      }`,
      fragmentShader: `
      varying float alpha;
      void main(){gl_FragColor=vec4(.77,.87,.98,alpha);}
    `,
    }),
  );
  drops.frustumCulled = false;
  drops.visible = false;
  scene.add(drops);
  return (train, conditions) => {
    drops.visible = conditions.rain && conditions.tunnel < 0.5;
    if (!drops.visible) return;
    time.value = (train.clock ?? 0) % 900;
    travel.value = train.position % 90;
    station.value = Math.round(train.position / 500) * 500 - train.position;
    geometry.setDrawRange(0, (train.lowPower ? 950 : count) * 6);
  };
}

// A double-track bore follows the same tangent as the sleepers. The two
// possible curve phases are instanced in 100 m sections, then recycled in fog.
function buildTunnels(corridor, { batch, glow }) {
  const tiles = [];
  const period = trackFrame(5000).x;
  for (const start of [750, 3250]) {
    for (let offset = 0; offset < 1000; offset += 100) {
      const tile = new THREE.Group();
      corridor.add(tile);
      tiles.push({ tile, centre: start + offset + 50 });
      const { put, finish } = batch(tile, false);
      function piece(
        s,
        y,
        z,
        length,
        depth,
        height,
        color,
        roll = 0,
        material,
      ) {
        const p = trackFrame(s, y);
        put(
          color,
          p.x,
          p.y,
          z,
          length,
          depth,
          height,
          [roll, 0, p.yaw, "ZXY"],
          undefined,
          material,
        );
      }
      function arch(s, width, thickness, color) {
        const radius = 5.85,
          count = 14;
        const edge = 2 * radius * Math.tan(Math.PI / (count * 2)) + 0.09;
        for (let i = 0; i < count; i++) {
          const a = (Math.PI * (i + 0.5)) / count;
          piece(
            s,
            2.1 + radius * Math.cos(a),
            3.25 + radius * Math.sin(a),
            width,
            edge,
            thickness,
            color,
            a - Math.PI / 2,
          );
        }
      }
      for (let j = 0; j < 100; j += 10) {
        const s = start + offset + j + 5;
        if (Math.abs(s - Math.round(s / 500) * 500) < 40) continue;
        arch(s, 10.26, 0.35, 0x646668);
        arch(s - 5, 0.29, 0.6, 0x343c40);
        for (const side of [-1, 1]) {
          const edge = 2.1 + side * 5.85;
          piece(s, edge, 1.39, 10.27, 0.37, 3.9, 0x676e6f);
          piece(s - 5, edge, 1.39, 0.29, 0.62, 3.95, 0x343c40);
          piece(s, 2.1 + side * 4.95, -0.25, 10.24, 2, 0.43, 0x575e61);
          piece(s, edge - side * 1.33, -0.018, 10.22, 0.085, 0.025, 0xe5c174);
          for (const z of [0.54, 0.72, 1.31])
            piece(s, edge - side * 0.34, z, 10.27, 0.13, 0.078, 0x252f37);
          piece(s, edge - side * 0.36, 1.91, 10.27, 0.055, 0.16, 0x0c8c87);
          piece(s, edge - side * 0.38, 2.79, 4.1, 0.15, 0.29, 0x273137);
          piece(
            s,
            edge - side * 0.47,
            2.79,
            3.82,
            0.07,
            0.14,
            0xd3f5ff,
            0,
            glow,
          );
          if (j % 30 === 0) {
            piece(s, edge - side * 0.44, 1.36, 0.85, 0.24, 1.25, 0x9c463a);
            piece(
              s,
              edge - side * 0.57,
              1.73,
              0.46,
              0.04,
              0.075,
              0xffedcd,
              0,
              glow,
            );
          }
        }
      }
      if (offset === 0 || offset === 900) {
        const s = start + (offset ? 1000 : 0),
          outward = offset ? 1 : -1;
        arch(s, 1.56, 0.82, 0xa0a39e);
        arch(s - 1.3 * outward, 0.41, 0.51, 0x155958);
        for (const side of [-1, 1]) {
          piece(s, 2.1 + side * 9.85, 1.82, 2.1, 8.5, 12.1, 0x89928f);
          piece(s, 2.1 + side * 11.4, 8.36, 2.1, 12.4, 2.4, 0x889392);
          for (let n = 0; n < 9; n++) {
            const station = s + outward * (n * 5 + 2.5);
            const height = 7.45 - n * 0.8;
            piece(
              station,
              2.1 + side * (6.28 + n * 0.21),
              height / 2 - 0.4,
              5.2,
              0.55,
              height,
              0x798584,
            );
            piece(
              station,
              2.1 + side * (6.28 + n * 0.21),
              height - 0.36,
              5.25,
              0.67,
              0.15,
              0xb6bfaf,
            );
          }
        }
        piece(s, 2.1, 10.22, 2.16, 35.2, 2.77, 0x788986);
        piece(s, 2.1, 11.66, 2.52, 35.33, 0.34, 0x305c58);
        piece(s + outward * 1.12, 2.1, 10.04, 0.12, 7.3, 0.52, 0x31464a);
        for (const y of [-1, 5.2])
          piece(
            s + outward * 1.2,
            y,
            10.04,
            0.11,
            0.37,
            0.22,
            0xb6f577,
            0,
            glow,
          );
      }
      finish();
    }
  }
  return ({ position }, { fogFar }) => {
    for (const { tile, centre } of tiles) {
      const tileIndex = Math.round((position - centre) / 5000);
      tile.position.x = tileIndex * period;
      tile.visible =
        Math.abs(position - centre - tileIndex * 5000) < fogFar + 85;
    }
  };
}

// Station architecture sits outside the walkable floor and rolling-stock
// envelope. The station code remains the one drawn by the platform controller.
function buildDistricts(platform, { batch, glow, cylinder, ball }) {
  const palette = [0x168271, 0x2e618b, 0x1d8298, 0xb06039, 0x9d4937];
  const districts = [];
  const rim = new THREE.TorusGeometry(1, 0.019, 6, 50);
  for (let district = 0; district < 5; district++) {
    const group = new THREE.Group(),
      accent = palette[district];
    platform.add(group);
    districts.push(group);
    const { put, finish } = batch(group, false);
    const lit = (...args) => put(...args, 0, undefined, glow);
    if (isUndergroundStation(district)) {
      // Recessed lights, tiled walls and a sequence of coloured portal frames.
      put(0x393f41, 0, -1.2, 8.24, 81, 19.3, 0.53);
      put(0x637476, 0, -9.84, -1.21, 81, 0.39, 5.5);
      put(0x42454a, 0, -0.6, -6, 81, 20, 0.43);
      for (const y of [-7.02, 8.03]) {
        const face = y < 0 ? 1 : -1;
        put(0x9aa5a7, 0, y, y < 0 ? 4.94 : 4.29, 81, 0.32, y < 0 ? 6.95 : 8.27);
        for (const z of [1.94, 3.4, 5.9])
          put(
            accent,
            0,
            y + face * 0.186,
            z,
            80,
            0.092,
            z === 3.4 ? 0.91 : 0.24,
          );
        for (let x = -38; x < 40; x += 2) {
          put(0x859396, x, y + face * 0.175, 3.93, 0.033, 0.044, 4.79);
          if (district === 3)
            put(
              0xe6d5ab,
              x,
              y + face * 0.24,
              3.4,
              0.53,
              0.053,
              0.53,
              Math.PI / 4,
            );
          else put(0x8dd9d1, x, y + face * 0.24, 3.4, 0.16, 0.055, 0.94, 0.47);
        }
      }
      for (const y of [-4.7, 2.1, 7.06]) {
        put(0x535f63, 0, y, 7.66, 80, 0.46, 0.66);
        for (let x = -36; x <= 36; x += 6)
          lit(0xe0f5ff, x, y, 7.315, 5.48, 0.2, 0.08);
      }
      for (const x of [-40, 40]) {
        put(0x677577, x, -6.66, 3.6, 0.8, 5.98, 9.32);
        put(0x475b5f, x, 2.1, 8.19, 0.98, 12.1, 0.64);
        for (const side of [-1, 1])
          put(0x566064, x, 2.1 + side * 8.6, -1.8, 0.92, 5, 4);
      }
      put(0x939a9c, 0, 7.1, 0.62, 80.8, 1.67, 1.14);
      put(0x676d72, 0, -1.93, 0.48, 80.8, 0.34, 1.29);
    } else {
      // Split steel canopy, open daylight slots and a coloured curtain wall.
      const terminal = district === 0,
        harbor = district === 4;
      put(accent, 0, -6.9, 5.92, 62, 0.31, 0.82);
      put(accent, 0, -1.94, 5.95, 62, 0.19, 0.48);
      lit(0xf3edcc, 0, -1.832, 5.79, 61.9, 0.036, 0.063);
      for (let x = -30; x <= 30; x += 5) {
        const crest = terminal
          ? 6.56 + 0.66 * Math.cos((x * Math.PI) / 15)
          : 6.33;
        put(accent, x, -6.86, 4.18, 0.19, 0.19, 5.54);
        put(0xe0dfcd, x, -5.52, crest, 0.156, 3.61, 0.13, [
          harbor ? -0.33 : 0.25,
          0,
          0,
        ]);
        put(0xcfd5cf, x, -3.07, crest, 0.156, 2.99, 0.13, [
          harbor ? 0.33 : -0.31,
          0,
          0,
        ]);
        put(terminal ? 0xb0ccc1 : 0xd9ded4, x, -6.83, 2.02, 4.95, 0.14, 1.02);
        if (!harbor && x < 30)
          for (let j = 1; j <= 3; j++)
            put(0x9cb7b3, x + j * 1.25, -6.81, 4.02, 0.068, 0.12, 2.97);
      }
      if (terminal) {
        // Arched transfer station over both tracks with deep cantilever ribs.
        for (const x of [-29, -18, -6, 6, 18, 29]) {
          put(accent, x, 7.51, 3.04, 0.32, 0.32, 7.63);
          for (let j = 0; j < 8; j++) {
            const y = -6.5 + j * 1.875 + 0.9375,
              u = y - 1;
            put(0xcee0d8, x, y, 8.6 - 0.033 * u * u, 0.38, 2.02, 0.27, [
              -Math.atan(0.066 * u),
              0,
              0,
            ]);
          }
        }
        put(0x52847d, 0, 7.51, 6.91, 59, 0.38, 0.74);
        lit(0xe0fff5, 0, 7.3, 6.73, 58.7, 0.036, 0.11);
      } else if (!harbor) {
        // An elevated link to a pair of glass office towers.
        put(0xc2ced1, -22, 4.2, 7.14, 5.6, 39, 0.52);
        put(0x3c616f, -22, 4.2, 8.67, 5.18, 38.7, 2.56);
        put(0xd2d9db, -22, 4.2, 10.07, 5.63, 39, 0.31);
        for (let y = -15; y < 24; y += 1.3)
          for (const x of [-24.62, -19.38])
            put(0x9eaeb3, x, y, 8.66, 0.074, 0.082, 2.62);
        for (const side of [-1, 1]) {
          const h = side === 1 ? 41 : 31;
          const y = side * 27;
          put(0x365b70, -22, y, h / 2 - 6.5, 15, 15, h);
          for (let z = -3; z < h - 6; z += 3.34)
            put(0x94acb9, -22, y, z, 15.21, 15.21, 0.21);
          for (let x = -29; x <= -15; x += 2)
            put(0x6c939e, x, y - 7.61 * side, h / 2 - 6.5, 0.12, 0.15, h);
          put(0xe5e3d6, -22, y, h - 6.29, 15.4, 15.4, 0.47);
        }
      }
    }
    finish();
  }
  // The waterfront observation wheel is built once in its own coordinate
  // system; only its rim and circular cabins turn, not its stationary legs.
  const wheel = new THREE.Group(),
    hub = new THREE.Group();
  wheel.position.set(46, 30, 15.5);
  wheel.add(hub);
  districts[4].add(wheel);
  const base = batch(wheel, false);
  for (const s of [-1, 1]) {
    base.put(0xa75340, 0, s * 5, -10.6, 0.87, 0.89, 24.1, [s * 0.434, 0, 0]);
    base.put(0xa4afa6, 0, s * 10, -21.5, 3.4, 3.1, 2.2);
  }
  base.finish();
  const rotating = batch(hub, false);
  rotating.put(0xe0d8c4, 0, 0, 0, 18, 18, 18, Math.PI / 2, rim);
  rotating.put(
    0xb14a32,
    0,
    0,
    0,
    2.45,
    1.8,
    2.45,
    [0, 0, Math.PI / 2],
    cylinder,
  );
  for (let i = 0; i < 22; i++) {
    const a = (i * Math.PI) / 11;
    rotating.put(
      0xb9c3be,
      0,
      9 * Math.cos(a),
      9 * Math.sin(a),
      0.095,
      18,
      0.095,
      [a, 0, 0],
    );
    rotating.put(
      [0xd95b49, 0x307f88, 0xe8aa3c][i % 3],
      0,
      18 * Math.cos(a),
      18 * Math.sin(a),
      2.45,
      2.37,
      2.37,
      0,
      ball,
    );
    rotating.put(
      0xffe8a7,
      -1.19,
      18 * Math.cos(a),
      18 * Math.sin(a),
      0.13,
      0.55,
      0.55,
      0,
      ball,
      glow,
    );
  }
  rotating.finish();
  return (index, clock) => {
    const id = routeDistrict(index);
    for (let i = 0; i < districts.length; i++) districts[i].visible = id === i;
    hub.rotation.x = clock * 0.045;
  };
}

// A wooded cut rises around each portal. Cross-sections are sampled along
// the track rather than a world axis, leaving both carriageways unobstructed.
function buildPortalHills(corridor) {
  const slopes = [];
  const period = trackFrame(5000).x;
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.98,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const deep = new THREE.Color(0x395948),
    fern = new THREE.Color(0x869756);
  for (const start of [750, 3250])
    for (const direction of [1, -1]) {
      const mouth = direction === 1 ? start : start + 1000;
      const positions = [],
        colors = [],
        indices = [];
      function strip(rows, columns, point) {
        const offset = positions.length / 3;
        for (let i = 0; i <= rows; i++)
          for (let j = 0; j <= columns; j++) {
            const [s, y, z] = point(i, j);
            const p = trackFrame(mouth + direction * s, 2.1 + y);
            positions.push(p.x, p.y, z);
            const tint =
              0.45 +
              0.26 * Math.sin(s * 0.093 + y * 0.24) +
              0.21 * Math.cos(y * 0.31 - s * 0.16);
            const c = deep.clone().lerp(fern, tint);
            colors.push(c.r, c.g, c.b);
            if (i && j) {
              const a = offset + (i - 1) * (columns + 1) + j - 1,
                b = a + columns + 1;
              if (direction > 0) indices.push(a, b, b + 1, a, b + 1, a + 1);
              else indices.push(a, b + 1, b, a, a + 1, b + 1);
            }
          }
      }
      for (const side of [-1, 1]) {
        strip(48, 14, (i, j) => {
          const s = i * 9 - 198,
            v = side > 0 ? j : 14 - j;
          const ramp = routeFade((s + 180) / 190);
          const y = side * (17.1 + 46 * (1 - ramp) + v * 6);
          const z =
            (29 +
              9 * Math.sin(s / 29 + side) +
              6 * Math.cos(s / 13 + y / 21) +
              2 * Math.sin(s * 0.48 + y * 0.47)) *
            routeFade(v / 5);
          return [s, y, -6.55 + z * ramp];
        });
      }
      // The ground starts just behind the concrete headwall, above the crown.
      strip(28, 14, (i, j) => {
        const s = 0.8 + i * 8,
          y = (j - 7) * 2.46;
        const hill =
          routeFade(i / 5) *
          (13 + 4 * Math.cos(s / 15) + 2 * Math.sin(y * 0.42 + s / 27));
        return [s, y, 11.59 + hill - 18 * routeFade((Math.abs(y) - 13.2) / 4)];
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(positions), 3),
      );
      geometry.setAttribute(
        "color",
        new THREE.BufferAttribute(new Float32Array(colors), 3),
      );
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      corridor.add(mesh);
      slopes.push({ mesh, mouth });
    }
  return ({ position }, { fogFar, tunnel }) => {
    for (const { mesh, mouth } of slopes) {
      const cycle = Math.round((position - mouth) / 5000);
      mesh.position.x = cycle * period;
      mesh.visible =
        tunnel < 1 && Math.abs(position - mouth - cycle * 5000) < fogFar + 205;
    }
  };
}

// One draw per shared shape, not one per actor. All poses are in track space;
// the same curve and origin shift as the viaduct are applied to the street.
function buildStreetTraffic(corridor, { cylinder, ball, glow }) {
  const street = new THREE.Group();
  street.name = "streetTraffic";
  corridor.add(street);
  const paint = new THREE.MeshStandardMaterial({
    roughness: 0.48,
    metalness: 0.22,
  });
  const shell = new THREE.RoundedBoxGeometry(1, 1, 1, 1, 0.18);
  const box = new THREE.BoxGeometry();
  const profile = new THREE.Shape();
  profile.moveTo(-0.5, 0);
  profile.lineTo(-0.31, 0.8);
  profile.lineTo(-0.21, 1);
  profile.lineTo(0.21, 1);
  profile.lineTo(0.29, 0.89);
  profile.lineTo(0.5, 0);
  const windows = new THREE.ExtrudeGeometry(profile, {
    depth: 1,
    bevelEnabled: false,
  })
    .rotateX(Math.PI / 2)
    .translate(0, 0.5, 0);
  const fleets = new Map(),
    actors = [];
  const colors = [
    0xf4bb36, 0xa9c8d2, 0x28678e, 0xe3e2de, 0x973f38, 0x52606a, 0xd3ccc0,
  ];
  const coats = [0x1b8b87, 0x41689d, 0xd39554, 0xe9d0ae, 0xb43a49, 0x33465a];

  function actor(offset, speed, lane, height, length) {
    const traveler = {
      offset,
      speed,
      lane,
      height,
      length,
      optional: actors.length % 2 === 1,
      pose: new THREE.Object3D(),
    };
    actors.push(traveler);
    return (shape, color, x, y, z, w, d, h, angle = 0, swing = 0) => {
      const geometry = shape === glow ? box : shape;
      if (!fleets.has(shape))
        fleets.set(shape, {
          geometry,
          material: shape === glow ? glow : paint,
          items: [],
        });
      const part = new THREE.Object3D();
      part.position.set(x, y, z);
      part.rotation.y = angle;
      part.scale.set(w, d, h);
      part.updateMatrix();
      fleets.get(shape).items.push({
        traveler,
        part,
        color: new THREE.Color(color),
        swing,
        z,
      });
    };
  }

  for (const sign of [-1, 1]) {
    // Equally spaced vehicles use one speed per lane, so traffic never
    // overtakes through a neighbour. The two directions are independent.
    for (let i = 0; i < 9; i++) {
      const add = actor(
        i * 48 + sign * 8,
        sign > 0 ? 10.7 : -12.3,
        10.2 - sign * 1.12,
        -6.36,
        432,
      );
      const color = colors[(i + sign + 1) % colors.length];
      const taxi = color === colors[0];
      add(shell, color, 0, 0, 0.62, 4.3, 1.74, 0.77);
      add(windows, 0x203941, -0.14, 0, 0.91, 2.85, 1.53, 0.58);
      add(shell, color, -0.14, 0, 1.5, 1.42, 1.55, 0.095);
      add(box, 0x252e32, 2.15, 0, 0.52, 0.046, 0.93, 0.21);
      add(box, 0xe6e4ce, -2.151, 0, 0.52, 0.048, 0.46, 0.14);
      if (taxi) add(glow, 0xffcf66, -0.16, 0, 1.61, 0.23, 0.58, 0.13);
      for (const side of [-1, 1]) {
        add(box, color, -0.24, 0.773 * side, 1.21, 0.094, 0.038, 0.55);
        add(box, color, 0.91, side * 0.876, 1.01, 0.23, 0.22, 0.1);
        for (const x of [-1.36, 1.36]) {
          add(cylinder, 0x161b22, x, side * 0.78, 0.32, 0.64, 0.26, 0.64);
          add(cylinder, 0x9fa6aa, x, side * 0.914, 0.32, 0.32, 0.016, 0.32);
        }
        add(glow, 0xfff4d5, 2.133, side * 0.61, 0.75, 0.073, 0.39, 0.155);
        add(glow, 0xff4834, -2.133, side * 0.61, 0.75, 0.073, 0.39, 0.155);
      }
    }
    for (let i = 0; i < 7; i++) {
      const add = actor(
        i * 62 + sign * 17,
        sign > 0 ? 8.4 : -9.1,
        10.2 - sign * 2.42,
        -6.36,
        434,
      );
      const color = colors[(i * 3 + 1) % colors.length];
      const coat = coats[i % coats.length];
      for (const x of [-0.58, 0.58]) {
        add(cylinder, 0x242930, x, 0, 0.24, 0.48, 0.15, 0.48);
        add(cylinder, 0x878a87, x, 0, 0.24, 0.24, 0.16, 0.24);
      }
      add(shell, color, -0.28, 0, 0.51, 1, 0.56, 0.41);
      add(shell, 0x272b2c, -0.29, 0, 0.75, 0.87, 0.49, 0.12);
      add(box, 0x333f43, 0.15, 0, 0.29, 0.87, 0.45, 0.096);
      add(shell, color, 0.52, 0, 0.73, 0.21, 0.45, 0.85, -0.18);
      add(box, 0x272d31, 0.42, 0, 1.08, 0.08, 0.79, 0.065);
      add(glow, 0xfff3cf, 0.572, 0, 1.01, 0.1, 0.28, 0.15);
      add(glow, 0xff4c35, -0.811, 0, 0.58, 0.09, 0.32, 0.096);
      add(shell, coat, -0.065, 0, 1.12, 0.32, 0.42, 0.61, 0.18);
      add(ball, 0x2f4154, 0, 0, 1.56, 0.34, 0.32, 0.36);
      add(ball, 0xeee5d3, 0, 0, 1.63, 0.36, 0.33, 0.27);
      for (const side of [-1, 1]) {
        add(shell, coat, 0.22, side * 0.24, 1.205, 0.55, 0.13, 0.14, 0.42);
        add(shell, 0x354358, 0.066, side * 0.23, 0.77, 0.52, 0.17, 0.16, 0.33);
        add(shell, 0x354358, 0.21, side * 0.23, 0.52, 0.15, 0.15, 0.39, 0.22);
      }
    }
    for (let i = 0; i < 15; i++) {
      const add = actor(
        i * 28 + 1.9 * sign + Math.sin(i * 1.7) * 5,
        sign > 0 ? 1.3 : -1.06,
        14.05 + sign * 0.32,
        -6.275,
        420,
      );
      const coat = coats[(i + sign + 1) % coats.length],
        trousers = i % 3 ? 0x314255 : 0x665854;
      add(shell, coat, 0, 0, 1.13, 0.31, 0.42, 0.66);
      add(ball, 0xc18b66, 0.02, 0, 1.592, 0.25, 0.26, 0.32);
      add(ball, 0x343439, -0.016, 0, 1.682, 0.27, 0.27, 0.19);
      if (i % 3 === 0) add(shell, 0x95513b, -0.188, 0, 1.16, 0.15, 0.34, 0.43);
      for (const side of [-1, 1]) {
        add(shell, trousers, 0, side * 0.112, 0.435, 0.16, 0.16, 0.87, 0, side);
        add(shell, coat, 0, side * 0.259, 1.098, 0.121, 0.125, 0.58, 0, -side);
      }
    }
  }
  for (const fleet of fleets.values()) {
    const { geometry, material, items } = fleet;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    // Each actor is culled below; aggregate bounds would be stale as it moves.
    mesh.frustumCulled = false;
    street.add(mesh);
    fleet.mesh = mesh;
  }
  const combined = new THREE.Matrix4();
  return (train, conditions) => {
    street.visible = conditions.tunnel < 0.96;
    if (!street.visible) return;
    const clock = train.clock ?? 0;
    let membershipChanged = false;
    for (const a of actors) {
      const base = a.offset + a.speed * clock;
      const s =
        base + Math.round((train.position - base) / a.length) * a.length;
      const visible =
        !(train.lowPower && a.optional) &&
        Math.abs(s - train.position) <= conditions.fogFar &&
        routeTunnelDepth(s) <= 0.4;
      if (visible !== a.visible) membershipChanged = true;
      a.visible = visible;
      if (!visible) continue;
      const p = trackFrame(s, a.lane);
      a.pose.position.set(p.x, p.y, a.height);
      a.pose.rotation.z = p.yaw + (a.speed < 0 ? Math.PI : 0);
      a.pose.updateMatrix();
      a.step = Math.sin(clock * 5.65 + a.offset) * 0.42;
    }
    for (const { mesh, items } of fleets.values()) {
      let count = 0;
      for (const { traveler, part, swing, z, color } of items) {
        if (!traveler.visible) continue;
        if (swing) {
          const angle = swing * traveler.step;
          const half = part.scale.z / 2;
          part.rotation.y = angle;
          part.position.x = -half * Math.sin(angle);
          part.position.z = z + half * (1 - Math.cos(angle));
          part.updateMatrix();
        }
        if (membershipChanged) mesh.setColorAt(count, color);
        mesh.setMatrixAt(
          count++,
          combined.multiplyMatrices(traveler.pose.matrix, part.matrix),
        );
      }
      mesh.count = count;
      if (membershipChanged && count) mesh.instanceColor.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

function buildRouteCity(corridor, platform, kit) {
  const tunnels = buildTunnels(corridor, kit);
  const hills = buildPortalHills(corridor);
  const districts = buildDistricts(platform, kit);
  const street = buildStreetTraffic(corridor, kit);
  return (train, index, conditions) => {
    tunnels(train, conditions);
    hills(train, conditions);
    districts(index, train.clock ?? 0);
    street(train, conditions);
    return (
      !train.paused &&
      !train.lowPower &&
      conditions.tunnel < 0.5 &&
      (conditions.rain || Math.abs(train.position - index * 500) < 90)
    );
  };
}
