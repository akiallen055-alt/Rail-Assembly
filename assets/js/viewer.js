const $ = (id) => document.getElementById(id);
const number = (id) => String(id).padStart(2, "0");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const metalNames =
  "鋁色 深灰漆 橡膠摺套 深色玻璃 黃銅色 拉絲鈑金 不鏽鋼色 纜線 絕緣材料 綠色貼膜 輪面 氧化層 橡膠 輪體 深色鑄件 擠型材 石墨漆 黃綠線 灰白漆 綠色邊條 亮面鋼 黑色飾板 白色塗裝 氧化金屬 綠色線材 白色車殼 深色襯底 反光鏡面 霧面鋼 指示紅 隔熱玻璃 綠色座面 灰色鋼 飾條 警示黃 鍍鋅件".split(
    " ",
  );
const modes = {
  all: "全車組立",
  frame: "承載骨架與客室",
  body: "車體結構",
  base: "車下配置",
};
const integratedBodyGroups = new Set([23, 24, 25]);
const structureNotes = {
  1: "連結器面板、圓罩、銷軸與內側連桿依實際連結機構的裝配順序分解。",
  2: "箱體、前蓋、鎖件、閥件與護管依供電與氣動設備的支架、接頭及管路排列。",
  3: "高壓箱主體、接地端、插座與線束依設備箱內的固定座及電纜轉接順序排列。",
  4: "電池箱以箱體、前蓋、把手、扣件、固定座及線束分層呈現。",
  5: "兩車間半永久連結接合面由 A/B 兩側各半件在編組中相接，中央連桿筒、緩衝接頭、抱箍、導向托架及管接頭需保持接合面對稱。",
  6: "ODD 支架以彎形支座、墊座、側板、螺栓、彈簧及編織索呈現實際受力與固定關係。",
  7: "雷達外殼依支架、肋板、接合板、殼體及編織帶的外裝與固定層次排列。",
  8: "承載底架以上下底板、縱梁、橫梁、吊座及側邊補強的受力骨架呈現。",
  9: "中央管路依左右管束、接頭、緊固件及吊架呈現，保持管路與托架的相對位置。",
  10: "前轉向架依輪軸、車輪、軸箱、盤件、懸吊、構架側梁與中央支承的實車裝配順序排列。",
  11: "後轉向架依輪軸、車輪、軸箱、盤件、懸吊、構架側梁與中央支承的實車裝配順序排列。",
  12: "電池控制箱以主箱、蓋板、前蓋、底板、支座、接頭與操作標示分層。",
  13: "閘刀開關箱以主箱、蓋板、前蓋、底板、支座、接頭與操作標示分層。",
  14: "高壓設備通風區依箱體、蓋板、前蓋、底板及支座呈現設備箱的通風與固定構造。",
  15: "前後制動隔離閥依上、下閥組位置呈現管路端口與閥體的左右對稱配置。",
  16: "底架吊座與跨接管依左右吊架、接頭、緊固件及管件的實際支撐位置排列。",
  17: "前端橫梁依左右吊架、接頭及承座呈現橫向承載與管線支撐構造。",
  18: "車下拉簧、連桿與管路依筒身、端板、缸體、曲臂、銷軸、拉簧、軟管與跨接帶排列。",
  19: "客室地板依底板、面板及左右門檻、壓條的水平分層呈現。",
  20: "流線車頭外殼依主殼、左右側板、車頭下部噴漆分色、格柵及肩部蒙皮排列；綠色區屬塗裝／貼膜。",
  21: "前風擋依遮罩、玻璃、上下密封條、雨刷臂、膠條、軸座及飾件的外裝順序排列。",
  22: "左右頭燈依燈座、燈框、底罩、燈杯、燈環及燈面的同心裝配順序排列。",
  23: "車廂兩側下部為車身噴漆／貼膜分色，白銀色車身與綠色帶固定於車身，不是可拆卸下裙板；下部分色與側牆外板連續。",
  24: "A 側車廂外板與 A23 下部噴漆分色為同一側牆構造，爆炸時保持相連。",
  25: "B 側車廂外板與 B23 下部噴漆分色為同一側牆構造，爆炸時保持相連。",
  26: "A 側車窗玻璃、窗柱與外板依實際側牆開口及分段接續呈現。",
  27: "B 側車窗玻璃、窗柱與外板依實際側牆開口及分段接續呈現。",
  28: "A1 雙扇門依左右門框、玻璃、下蒙皮、飾條、壓條、膠條、扣件及上橫條排列。",
  29: "A2 雙扇門依左右門框、玻璃、下蒙皮、飾條、壓條、膠條、扣件及上橫條排列。",
  30: "A3 雙扇門依左右門框、玻璃、下蒙皮、飾條、壓條、膠條、扣件及上橫條排列。",
  31: "B1 雙扇門依左右門框、玻璃、下蒙皮、飾條、壓條、膠條、扣件及上橫條排列。",
  32: "B2 雙扇門依左右門框、玻璃、下蒙皮、飾條、壓條、膠條、扣件及上橫條排列。",
  33: "B3 雙扇門依左右門框、玻璃、下蒙皮、飾條、壓條、膠條、扣件及上橫條排列。",
  34: "A 側牆骨架依上下縱梁、側柱、連接片、斜撐及緊固件的受力節點排列。",
  35: "B 側牆骨架依上下縱梁、側柱、連接片、斜撐及緊固件的受力節點排列。",
  36: "低平連續車頂依縱向梁與各道弓梁的跨向支撐及接續位置排列；不使用高聳設備罩輪廓。",
  37: "A37 為連續低平車頂蒙皮與邊梁，空調設備內嵌其中，不突出形成獨立高罩。",
  38: "空調設備隨車頂移動，進入車頂細節可檢視機座、外殼與散熱口。",
  39: "車端牆、貫通道及車頂接合構造保留兩車端部的低平覆蓋、接缝、密封與連接介面。",
  40: "客室扶手依扶手、支柱、軸座、吊環及吊帶的懸掛與固定位置排列。",
  41: "客室座椅依底架、椅墊、椅背及底座的上下、前後裝配順序排列。",
};
const shots = {
  nose: [-8.093, -0.17, 2.302, -60, 7, 6.56, 4.87],
  coupler: [-9.53, -0.015, 0.66, -72, 6, 1.82, 1.06],
  wheel: [-7.06, -0.974, 0.51, -24, -9, 2.075, 1.36],
  valve: [3.13, 0.998, 0.654, 163, 1, 2.54, 1.27],
  battery: [-0.51, -1, 0.686, -13, 4, 3.91, 1.57],
  door: [-4.811, -1.48, 2.55, -13, 4, 3.04, 2.98],
  rail: [0.392, 0, 0.696, -8, -76, 7.5, 4.45],
  roof: [9.38, 0, 3.93, -22, 35, 5.1, 3.6],
  fans: [-4.36, 0, 4.29, -24, 36, 5.42, 3.8],
};

function undercarriageExplode(id) {
  const directions = {
    1: [0, 0, -1.15],
    2: [0, 1.15, -0.95],
    3: [0, -1.15, -0.95],
    4: [0, 0, -1.55],
    5: [0, 0, -1.35],
    6: [0, -0.95, -1.25],
    7: [0, 0.95, -1.25],
    8: [0, 0, -1.65],
    9: [0, 0, -1.45],
    10: [0, -0.35, -2.25],
    11: [0, 0.35, -2.25],
    12: [0, 0, -1.45],
    13: [0, 0, -1.45],
    14: [0, 0, -1.35],
    15: [0, 0, -1.25],
    16: [0, 0, -1.55],
    17: [0, 0, -1.45],
    18: [0, 0, -1.85],
  };
  return vec(...(directions[id] || [0, 0, -1.35]));
}

async function startViewer() {
  const canvas = $("cv"),
    stage = $("stage");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.01, 250);
  camera.up.set(0, 0, 1);
  const { blocks, atlas } = await loadRailModel();
  fitRoofEquipment(blocks);
  // Merged units stay on their parent during the whole-car explosion, but
  // their parts must remain selectable and have distinct local IDs inside it.
  const catalog = structuredClone(MODEL_INFO);
  const offsets = new Map();
  for (const [id, unit] of Object.entries(MODEL_INFO)) {
    if (!unit.merged) continue;
    const parent = catalog[unit.embeddedIn];
    const offset = Math.max(...parent.parts.map((p) => p.p));
    offsets.set(+id, offset);
    parent.parts.push(...unit.parts.map((p) => ({ ...p, p: p.p + offset })));
  }
  const uniforms = {
    atlas: { value: atlas },
    shine: { value: 1 },
    lum: { value: 1 },
    turn: { value: 0 },
    ambient: { value: 1 },
    textureOn: { value: 1 },
  };
  const cars = {};
  for (const id of ["A", "B"]) {
    cars[id] = placeCar(new THREE.Group(), id);
    scene.add(cars[id]);
  }
  const guide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([vec(), vec()]),
    new THREE.LineDashedMaterial({
      color: 0xe95828,
      depthTest: false,
      dashSize: 0.052,
      gapSize: 0.025,
    }),
  );
  guide.frustumCulled = false;
  guide.renderOrder = 999;
  scene.add(guide);
  let mode = "all",
    level = 0,
    group,
    part,
    activeCar = "A",
    tool = "pan",
    view = 0;
  let selected,
    isolated,
    progress = 0,
    locked = true,
    animation,
    queued = false;
  let az,
    el,
    width = 40,
    aspect = 1;
  const target = vec(),
    entries = [],
    history = [],
    ray = new THREE.Raycaster();
  const pointers = new Map();
  let drag,
    space = false;
  const parents = [];
  const inspection = assemblyInspection(entries, camera, draw);
  const searchIndex = assemblySearch(catalog, jumpTo);
  let exercise = null,
    preview = null,
    previousView = null;
  const ride = createRide({
    renderer,
    blocks,
    uniforms,
    returnToViewer: () => {
      stage.prepend(canvas);
      resize();
      $("board").focus();
    },
  });
  const worldPoint = (e) => e.mesh.localToWorld(e.center.clone());
  const message = (s, warn = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("warn", warn);
  };
  const carChoice = () =>
    selected?.car || ($("car").value === "both" ? activeCar : $("car").value);
  function include(g) {
    if (level) return g === group;
    if (mode === "base") return g <= 18;
    if (mode === "frame") return g <= 19 || [34, 35, 36, 40, 41].includes(g);
    return mode === "all" || g >= 19;
  }

  function rebuild() {
    animation = drag = selected = isolated = null;
    pointers.clear();
    history.length = 0;
    progress = 0;
    message("");
    $("search").value = "";
    for (const e of entries) {
      e.mesh.removeFromParent();
      e.mesh.material.dispose();
    }
    for (const geometry of new Set(entries.map((e) => e.mesh.geometry)))
      geometry.dispose();
    entries.length = 0;
    const parts = new Map(),
      bounds = new THREE.Box3();
    for (const b of blocks) {
      const sourceInfo = MODEL_INFO[b.g];
      const parentGroup = sourceInfo.merged ? sourceInfo.embeddedIn : b.g;
      const childId = b.p + (offsets.get(b.g) || 0);
      if (!include(parentGroup) || (level === 2 && childId !== part)) continue;
      const id = [parentGroup, childId, b.id][level];
      if (!parts.has(id)) parts.set(id, []);
      parts
        .get(id)
        .push(sourceInfo.merged ? { ...b, g: parentGroup, p: childId } : b);
      bounds.union(b.box);
    }
    const both = $("car").value === "both";
    const visibleCars = level
      ? [activeCar]
      : both
        ? ["A", "B"]
        : [$("car").value];
    const geometries = new Map();
    for (const car of visibleCars) {
      for (const [id, set] of [...parts].sort(([a], [b]) => a - b)) {
        const b = set[0],
          info = catalog[b.g],
          child = info.parts.find((p) => p.p === b.p);
        const name = [
          info.name,
          child?.name || "部件",
          metalNames[b.m] + " · " + String(id + 1).padStart(4, "0"),
        ][level];
        const code =
          car +
          " " +
          [
            number(id),
            number(group) + "." + number(id),
            String(id + 1).padStart(4, "0"),
          ][level];
        let delta = vec(
          ...(level
            ? child?.d || [0, 0, 0]
            : id < 19
              ? undercarriageExplode(id).toArray()
              : info.d),
        );
        if (level === 2) {
          const n = bounds.getSize(vec()).length();
          delta = b.box
            .getCenter(vec())
            .sub(bounds.getCenter(vec()))
            .normalize()
            .multiplyScalar(n * 0.32);
          delta.addScaledVector(
            vec(Math.sin(id * 2.39), Math.cos(id * 2.39), Math.sin(id * 0.87)),
            0.075 * n,
          );
        }
        // At assembly level the first mesh's child flags do not describe
        // the whole group. At component level the IDs start over at each group.
        const paintOnly = Boolean(
          info.paintOnly || (level && child?.paintOnly),
        );
        const integratedBody = !level && integratedBodyGroups.has(id);
        if (paintOnly || integratedBody) delta = vec();
        if (!geometries.has(id)) geometries.set(id, railGeometry(set));
        const geometry = geometries.get(id),
          mesh = new THREE.Mesh(geometry, railMaterial(uniforms));
        inspection.configure(mesh.material);
        cars[car].add(mesh);
        // 兩節車各帶一半；在編組接合面相接，不把它當成每節車的車頭連結器。
        if (!level && both && id === 5)
          mesh.scale.x = carOffset / geometry.boundingBox.max.x;
        const box = geometry.boundingBox
          .clone()
          .applyMatrix4(mesh.matrix.makeScale(...mesh.scale));
        const e = {
          car,
          mesh,
          box,
          center: geometry.boundingBox.getCenter(vec()),
          id,
          name,
          code,
          delta,
          set,
          hidden: false,
          structure: level ? structureNotes[group] : structureNotes[id],
          paintOnly,
          integratedBody,
          movable: !paintOnly && !integratedBody,
          coatings: [],
          embeddedIn: info.embeddedIn,
          merged: Boolean(info.merged),
          interCar: Boolean(info.interCar),
          interCarRoof: Boolean(info.interCarRoof),
        };
        mesh.userData.entry = e;
        entries.push(e);
      }
    }
    // Retain selectable, labelled paint regions but give them no independent
    // travel. A component view contains only one car, so local IDs are unique.
    if (level === 1) {
      const byPart = new Map(entries.map((e) => [e.id, e]));
      for (const { p, paintedOn } of catalog[group].parts) {
        if (paintedOn == null) continue;
        const panel = byPart.get(paintedOn),
          coating = byPart.get(p);
        if (!panel || !coating) continue;
        coating.delta = panel.delta;
        panel.coatings.push(coating);
      }
    }
    $("play").disabled = $("slider").disabled =
      !!previousView || !entries.some((e) => e.movable);
    $("tool").disabled = !!previousView;
    $("quick").value = level ? group : "";
    $("back").hidden = !level && !parents.length;
    document
      .querySelectorAll("[data-mode]")
      .forEach((b) => pressed(b, !level && mode === b.dataset.mode));
    $("label").textContent = level
      ? activeCar +
        " " +
        number(group) +
        " " +
        (level === 1
          ? MODEL_INFO[group].name
          : catalog[group].parts.find((p) => p.p === part)?.name || "部件")
      : (both ? "雙節編組" : carChoice() + " 車") + " · " + modes[mode];
    $("small").textContent =
      ["ASSEMBLY", "COMPONENTS", "MESH"][level] + "　/　" + entries.length;
    view = 0;
    preset();
    select(null);
    inspection.apply();
    update();
  }
  function orient() {
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = width / (2 * aspect);
    camera.bottom = -camera.top;
    camera.position
      .copy(target)
      .addScaledVector(
        vec(
          Math.sin(az) * Math.cos(el),
          -Math.cos(az) * Math.cos(el),
          Math.sin(el),
        ),
        85,
      );
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function preset() {
    const angle = level
      ? [2, 3, 14, 15, 31, 32, 33].includes(group)
        ? [2.72, 0.19]
        : [-0.65, 0.22]
      : mode === "base"
        ? [-0.31, -0.64]
        : [-0.77, 0.23];
    [az, el] = [
      angle,
      [0, 0],
      [-Math.PI / 2, 0],
      [0, 1.5707],
      [0, -1.5707],
      [Math.PI, 0],
    ][view];
    if ((level ? activeCar : $("car").value) === "B") az += Math.PI;
    fit();
  }
  function fit(only = false, extended = false) {
    orient();
    const inv = camera.quaternion.clone().invert(),
      box = new THREE.Box3();
    for (const e of entries) {
      if (!e.mesh.visible || (only && e !== selected)) continue;
      // A fit or resize while the doors are closed must still leave space for
      // both leaves to open. Their actual end positions come from the demo.
      const offsets =
        preview?.travel?.get(e) ??
        (extended ? [vec(), e.delta, e.mesh.position] : [e.mesh.position]);
      for (const b of e.set)
        for (let i = 0; i < 8; i++) {
          const p = vec(
            ...["x", "y", "z"].map(
              (a, j) => b.box[(i >> j) & 1 ? "max" : "min"][a],
            ),
          ).multiply(e.mesh.scale);
          for (const offset of offsets) {
            box.expandByPoint(
              cars[e.car]
                .localToWorld(p.clone().add(offset))
                .applyQuaternion(inv),
            );
          }
        }
    }
    if (box.isEmpty()) return;
    target.copy(box.getCenter(vec()).applyQuaternion(camera.quaternion));
    const size = box.getSize(vec());
    width = Math.max(0.016, size.x * 1.17, size.y * aspect * 1.32);
    draw();
  }
  function draw() {
    if (queued || $("ride").open) return;
    queued = true;
    requestAnimationFrame((now) => {
      queued = false;
      if ($("ride").open) return;
      if (preview?.playing) {
        const dt = preview.time == null ? 0 : Math.min(120, now - preview.time);
        preview.time = now;
        pose((preview.phase + dt / preview.period) % 1);
        draw();
      }
      if (animation) {
        const { from, to, start } = animation,
          t = clamp((now - start) / 1560, 0, 1);
        explode(from + (to - from) * t * t * (3 - 2 * t));
        if (t === 1) {
          animation = null;
          update();
          fit();
        }
      }
      orient();
      const pick = $("pick");
      pick.hidden = true;
      guide.visible = false;
      if (selected?.mesh.visible) {
        const p = worldPoint(selected);
        if (!preview && selected.mesh.position.lengthSq() > 1e-9) {
          guide.geometry.setFromPoints([
            cars[selected.car].localToWorld(
              selected.center.clone().multiply(selected.mesh.scale),
            ),
            p,
          ]);
          guide.computeLineDistances();
          guide.visible = true;
        }
        p.project(camera);
        if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1) {
          pick.hidden = false;
          pick.style.left = clamp((p.x + 1) * 50, 16, 84) + "%";
          pick.style.top = clamp((1 - p.y) * 50 - 5, 16, 96) + "%";
          pick.textContent = selected.code + " " + selected.name;
        }
      }
      for (const e of entries)
        e.mesh.material.uniforms.aoMix.value =
          (level === 2 || isolated ? 0.35 : level ? 0.64 : 1) *
          (1 -
            0.68 *
              Math.min(
                1,
                e.mesh.position.length() / (0.55 * e.delta.length() + 0.001),
              ));
      renderer.render(scene, camera);
    });
  }

  function resize() {
    if ($("ride").open) return;
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    const q = +$("quality").value;
    renderer.setPixelRatio(
      Math.min(
        [1, 2, 3][q],
        Math.max(devicePixelRatio, [0.88, 1.32, 2][q]),
        Math.sqrt(([1.4, 4.5, 9][q] * 1e6) / w / h),
      ),
    );
    renderer.setSize(w, h, false);
    if (aspect !== w / h) {
      aspect = w / h;
      fit();
    } else draw();
  }
  function pressed(button, on) {
    button.classList.toggle("on", on);
    button.setAttribute("aria-pressed", on);
  }
  function select(e) {
    if (selected) selected.mesh.material.uniforms.chosen.value = 0;
    selected = e;
    if (e) {
      activeCar = e.car;
      e.mesh.material.uniforms.chosen.value = 1;
    }
    $("number").textContent = e
      ? e.code + "　" + e.set.length + " 個網格"
      : "零件目錄";
    $("title").textContent = e ? e.name : "選取組件查看細節";
    $("structure").textContent = e
      ? e.interCarRoof
        ? "兩車車頂接合處： " + e.structure
        : e.interCar
          ? "兩車間接合面： " + e.structure
          : e.embeddedIn
            ? "內嵌於 " + number(e.embeddedIn) + " 結構內： " + e.structure
            : e.structure
      : "選取零件後顯示與實際機械構造、裝配順序及相鄰構件的關係";
    $("isolate").disabled = $("focus").disabled = !e;
    $("pull").disabled = $("home").disabled = !e?.movable;
    $("detail").disabled = !e || level === 2 || e.set.length < 2 || e.paintOnly;
    $("detail").textContent = level ? "檢視網格" : "拆看子件";
    $("isolate").textContent = isolated ? "結束單看" : "單獨檢視";
    list();
    draw();
  }
  function list() {
    const query = searchIndex.normalize($("search").value);
    let count = 0;
    // Keep the same DOM nodes and keyboard focus when selecting or hiding a row.
    if ($("list").firstChild !== entries[0]?.row) $("list").replaceChildren();
    for (const e of entries) {
      e.mesh.visible = (!isolated || isolated === e) && !e.hidden;
      if (!e.row) {
        const row = (e.row = document.createElement("div"));
        row.innerHTML =
          '<button><code></code><span></span></button><button class="see"></button>';
        row.querySelector("code").textContent = e.code;
        row.querySelector("span").textContent = e.name;
        row.firstChild.onclick = () => {
          isolated = null;
          e.hidden = false;
          select(e);
        };
        row.lastChild.onclick = () => {
          e.hidden = e.mesh.visible;
          isolated = null;
          select(selected === e ? null : selected);
        };
        $("list").append(row);
      }
      const row = e.row;
      row.hidden = !searchIndex
        .normalize(e.code + " " + e.name)
        .includes(query);
      if (!row.hidden) count++;
      row.className =
        "item" +
        (selected === e ? " chosen" : "") +
        (e.mesh.visible ? "" : " off");
      row.classList.toggle("paint-only", e.paintOnly);
      row.classList.toggle("integrated-body", e.integratedBody);
      row.firstChild.setAttribute("aria-pressed", selected === e);
      row.lastChild.textContent = e.mesh.visible ? "隱藏" : "顯示";
      row.lastChild.setAttribute(
        "aria-label",
        row.lastChild.textContent + " " + e.code + " " + e.name,
      );
    }
    const more = searchIndex.show(
      query,
      query ? new Set(entries.map((e) => e.code)) : null,
      count,
    );
    $("count").textContent = query
      ? count + more + " 筆"
      : count + " / " + entries.length;
  }
  function update() {
    $("read").textContent = Math.round(progress * 100) + "%";
    $("slider").value = Math.round(progress * 100);
    $("play").textContent = animation
      ? "暫停"
      : progress > 0.93
        ? "合攏"
        : "展開";
    $("undo").disabled = !history.length;
  }
  function cancel() {
    animation = null;
    update();
  }
  function save() {
    cancel();
    history.push({
      positions: entries.map((e) => e.mesh.position.clone()),
      progress,
    });
    if (history.length > 18) history.shift();
    update();
  }
  function explode(t) {
    progress = t;
    for (const e of entries) e.mesh.position.copy(e.delta).multiplyScalar(t);
    update();
    draw();
  }
  function check(e, prior) {
    const bounds = (a, home = false) => {
      const box = a.box.clone();
      if (!home) box.translate(a.mesh.position);
      return box.applyMatrix4(cars[a.car].matrixWorld);
    };
    const box = bounds(e);
    const hit = entries.find(
      (a) =>
        a !== e &&
        !e.coatings.includes(a) &&
        a.mesh.visible &&
        box.intersectsBox(bounds(a)) &&
        !bounds(e, true).intersectsBox(bounds(a, true)),
    );
    if (hit && locked && prior) e.mesh.position.copy(prior);
    for (const coating of e.coatings)
      coating.mesh.position.copy(e.mesh.position);
    message(
      hit
        ? (locked && prior ? "已阻擋" : "外框交疊") + " · " + hit.code
        : e.mesh.position.lengthSq()
          ? "已移動"
          : "已復位",
      !!hit,
    );
  }
  function allowMove(e) {
    if (e.movable) return true;
    message(
      e.paintOnly
        ? "塗裝固定於外板，無法單獨移動"
        : "側牆與下部分色相連，請拆看子件",
    );
    return false;
  }
  function setTool(id) {
    if (id === "tool" && previousView) return;
    tool = id;
    for (const name of ["pan", "spin", "tool"]) pressed($(name), id === name);
    canvas.className = id === "pan" ? "move" : id === "tool" ? "parts" : "";
    $("hint").textContent = {
      pan: "拖曳平移 · 滾輪縮放 · 點一下選件",
      spin: "拖曳旋轉 · 右鍵或雙指平移",
      tool: "拖動零件 · 空白處旋轉 · 雙指平移",
    }[id];
  }
  function hit(event) {
    orient();
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((event.clientX - rect.left) * 2) / rect.width - 1,
        y: 1 - ((event.clientY - rect.top) * 2) / rect.height,
      },
      camera,
    );
    return inspection.pick(
      ray.intersectObjects(
        entries.filter((e) => e.mesh.visible).map((e) => e.mesh),
        false,
      ),
    );
  }
  function offset(x, y, size = width) {
    return vec(x, -y, 0)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(size / canvas.clientWidth);
  }
  function pan(x, y) {
    cancel();
    target.sub(offset(x, y));
    draw();
  }
  function zoom(scale, x = 0, y = 0) {
    cancel();
    const next = clamp(width * scale, 0.016, 250);
    target.add(offset(x, y, width - next));
    width = next;
    draw();
  }
  function pair() {
    const [a, b] = pointers.values(),
      rect = canvas.getBoundingClientRect();
    return {
      x: (a.clientX + b.clientX - rect.left * 2 - rect.width) / 2,
      y: (a.clientY + b.clientY - rect.top * 2 - rect.height) / 2,
      size: Math.max(
        2,
        Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      ),
    };
  }

  stage.oncontextmenu = (e) => e.preventDefault();
  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect(),
        s = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1;
      if (e.shiftKey || (!e.ctrlKey && Math.abs(e.deltaX) > 0.4))
        pan(-(e.deltaX || e.deltaY) * s, e.shiftKey ? 0 : -e.deltaY * s);
      else
        zoom(
          Math.exp(
            clamp(e.deltaY * s * (e.ctrlKey ? 0.006 : 0.00145), -1.4, 1.4),
          ),
          e.clientX - rect.left - rect.width / 2,
          e.clientY - rect.top - rect.height / 2,
        );
    },
    { passive: false },
  );
  stage.onpointerdown = (e) => {
    if (e.target !== canvas || pointers.size >= 2) return;
    e.preventDefault();
    cancel();
    orient();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    if (pointers.size === 2) {
      if (drag?.piece?.movable && drag.moved) $("undo").click();
      drag = { pair: pair(), width, target: target.clone() };
      return;
    }
    const force = e.button !== 0 || e.shiftKey || space;
    const piece = !force && tool === "tool" && hit(e);
    drag = {
      x: e.clientX,
      y: e.clientY,
      az,
      el,
      target: target.clone(),
      force,
      piece,
      start: piece ? piece.mesh.position.clone() : null,
    };
  };
  stage.onpointermove = (e) => {
    if (!pointers.has(e.pointerId) || !drag) return;
    pointers.set(e.pointerId, e);
    if (drag.pair) {
      if (pointers.size !== 2) return;
      const a = drag.pair,
        b = pair();
      width = clamp((drag.width * a.size) / b.size, 0.016, 250);
      target
        .copy(drag.target)
        .add(offset(a.x, a.y, drag.width))
        .sub(offset(b.x, b.y));
      draw();
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < (e.pointerType === "touch" ? 7 : 3))
      return;
    if (drag.force || tool === "pan")
      target.copy(drag.target).sub(offset(dx, dy));
    else if (drag.piece) {
      const a = drag.piece;
      if (!drag.moved) {
        select(a);
        if (allowMove(a)) save();
        drag.moved = true;
      }
      if (!a.movable) return;
      const old = a.mesh.position.clone();
      a.mesh.position
        .copy(drag.start)
        .add(
          offset(dx, dy).applyQuaternion(
            cars[a.car].quaternion.clone().invert(),
          ),
        );
      if (a.mesh.position.length() < 0.009 * width)
        a.mesh.position.set(0, 0, 0);
      check(a, old);
    } else {
      az = drag.az - dx * 0.007;
      el = clamp(drag.el + dy * 0.007, -1.5707, 1.5707);
    }
    drag.moved = true;
    draw();
  };
  stage.onpointerup =
    stage.onlostpointercapture =
    stage.onpointercancel =
      (e) => {
        if (!pointers.delete(e.pointerId)) return;
        if (
          e.type === "pointerup" &&
          drag &&
          !drag.pair &&
          !drag.moved &&
          !drag.force
        ) {
          const item = hit(e);
          const exitSingleView = !item && isolated;
          if (exitSingleView) isolated = null;
          select(item);
          if (exitSingleView) fit();
          if (item && !item.row.hidden)
            item.row.scrollIntoView({ block: "nearest" });
        }
        if (!pointers.size) drag = null;
      };
  window.addEventListener("blur", () => {
    space = false;
    drag = null;
    pointers.clear();
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") space = false;
  });
  window.addEventListener("keydown", (e) => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
      document.querySelector("dialog[open]")
    )
      return;
    if (e.code === "Space" && e.target === canvas) {
      e.preventDefault();
      space = true;
      return;
    }
    const move = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (move) {
      e.preventDefault();
      const [x, y] = move,
        k = e.shiftKey ? 90 : 32;
      if (tool === "spin") {
        az -= x * k * 0.007;
        el = clamp(el + y * k * 0.007, -1.5707, 1.5707);
        draw();
      } else if (tool === "tool" && selected) {
        if (!allowMove(selected)) return;
        if (!e.repeat) save();
        const p = selected.mesh.position;
        const old = p.clone();
        p.add(
          offset(x * k * 0.25, y * k * 0.25).applyQuaternion(
            cars[selected.car].quaternion.clone().invert(),
          ),
        );
        check(selected, old);
        draw();
      } else pan(x * k, y * k);
      return;
    }
    if (e.key === "Escape" && document.body.classList.contains("big"))
      $("wide").click();
    const id = {
      p: "pan",
      d: "tool",
      r: "spin",
      f: "fit",
      "+": "plus",
      "=": "plus",
      "-": "minus",
    }[e.key.toLowerCase()];
    if (id) {
      e.preventDefault();
      $(id).click();
    }
  });
  for (const id of ["pan", "spin", "tool"]) $(id).onclick = () => setTool(id);
  $("panleft").onclick = () => pan(-stage.clientWidth * 0.145, 0);
  $("panright").onclick = () => pan(stage.clientWidth * 0.145, 0);
  $("plus").onclick = () => zoom(0.75);
  $("minus").onclick = () => zoom(1 / 0.75);
  $("fit").onclick = () => {
    cancel();
    fit();
  };
  $("wide").onclick = () => {
    const big = document.body.classList.toggle("big");
    pressed($("wide"), big);
    $("wide").textContent = big ? "↙" : "⛶";
  };
  $("view").onclick = () => {
    view = (view + 1) % 6;
    preset();
  };
  $("play").onclick = () => {
    if (animation) {
      cancel();
      return;
    }
    save();
    isolated = null;
    entries.forEach((e) => (e.hidden = false));
    select(null);
    message("");
    const to = progress > 0.93 ? 0 : 1;
    if (reducedMotion.matches) {
      explode(to);
      fit();
      return;
    }
    fit(false, true);
    animation = { from: progress, to, start: performance.now() };
    update();
    draw();
  };
  $("slider").onpointerdown = () => {
    save();
    fit(false, true);
  };
  $("slider").onkeydown = (e) => {
    if (!e.repeat && /Arrow|Home|End|Page/.test(e.key)) {
      save();
      fit(false, true);
    }
  };
  $("slider").oninput = () => {
    animation = null;
    message("");
    explode(+$("slider").value / 100);
  };
  $("lock").onclick = () => {
    locked = !locked;
    pressed($("lock"), locked);
    $("lock").textContent = locked ? "防重疊" : "自由移動";
  };
  pressed($("lock"), true);
  $("undo").onclick = () => {
    cancel();
    const last = history.pop();
    if (!last) return;
    const reframe = progress !== last.progress;
    entries.forEach((e, i) => e.mesh.position.copy(last.positions[i]));
    progress = last.progress;
    update();
    message("");
    if (reframe) fit();
    else draw();
  };
  $("home").onclick = () => {
    save();
    selected.mesh.position.set(0, 0, 0);
    check(selected);
    draw();
  };
  $("pull").onclick = () => {
    save();
    selected.mesh.position.copy(selected.delta);
    check(selected);
    fit();
  };
  $("focus").onclick = () => fit(true);
  $("isolate").onclick = () => {
    isolated = isolated ? null : selected;
    select(selected);
    fit();
  };
  $("show").onclick = () => {
    isolated = null;
    entries.forEach((e) => (e.hidden = false));
    select(null);
    fit();
  };
  $("search").oninput = list;

  // Navigation retains only transforms and IDs. The disposed GPU buffers from
  // a previous level are never kept alive by the back stack.
  function snapshot() {
    cancel();
    return {
      mode,
      level,
      group,
      part,
      activeCar,
      view,
      tool,
      az,
      el,
      width,
      aspect,
      progress,
      car: $("car").value,
      target: target.clone(),
      search: $("search").value,
      scroll: panel === "catalogTab" ? $("list").scrollTop : catalogScroll,
      selected: selected?.code,
      isolated: isolated?.code,
      entries: entries.map((e) => ({
        position: e.mesh.position.clone(),
        hidden: e.hidden,
      })),
      undo: history.slice(),
      inspection: inspection.snapshot(),
    };
  }
  function remember() {
    parents.push(snapshot());
    if (parents.length > 10) parents.shift();
  }
  function restore(state) {
    ({ mode, level, group, part, activeCar } = state);
    $("car").value = state.car;
    rebuild();
    entries.forEach((e, i) => {
      e.mesh.position.copy(state.entries[i].position);
      e.hidden = state.entries[i].hidden;
    });
    history.push(...state.undo);
    ({ view, az, el, progress } = state);
    width = state.width * Math.max(1, aspect / state.aspect);
    target.copy(state.target);
    setTool(state.tool);
    $("search").value = state.search;
    isolated = entries.find((e) => e.code === state.isolated);
    select(entries.find((e) => e.code === state.selected));
    inspection.restore(state.inspection);
    catalogScroll = state.scroll;
    $("list").scrollTop = catalogScroll;
    update();
  }
  function jumpTo(hit) {
    remember();
    activeCar = hit.car;
    level = hit.id == null ? 0 : 1;
    group = hit.group;
    if (!level) mode = "all";
    inspection.restore();
    rebuild();
    const match = entries.find((e) => e.code === hit.code);
    if (!match) return;
    select(match);
    fit(true);
    match.row.scrollIntoView({ block: "nearest" });
    match.row.firstChild.focus({ preventScroll: true });
  }

  const tabs = ["catalogTab", "inspectionTab", "maintenance"];
  const motionNotes = {
    wheels: "黃點標示輪緣轉動。觀察兩輪與輪軸同步旋轉，煞車卡鉗留在原位。",
    suspension: "輪軸位置固定。觀察構架下沉時，螺旋彈簧與空氣彈簧的壓縮。",
    doors: "門扇先向車外推出，再沿兩側滑開；關門時順序相反。",
  };
  let panel = "catalogTab",
    catalogScroll = 0;
  function showPanel(id) {
    if (id === "maintenance" && document.body?.classList.contains("big"))
      $("wide").click();
    if (id !== panel && previousView) stopActivity();
    const change = id !== panel;
    if (change && panel === "catalogTab") catalogScroll = $("list").scrollTop;
    panel = id;
    for (const key of tabs) $(key).setAttribute("aria-pressed", key === id);
    $("catalogTools").hidden = $("searchBar").hidden = id !== "catalogTab";
    $("inspectionPanel").hidden = id !== "inspectionTab";
    $("lessonPanel").hidden = id !== "maintenance";
    $("lessonIntro").hidden = !!exercise;
    $("lessonSession").hidden = !exercise;
    $("lessonGroup").disabled = $("lessonType").disabled = !!exercise;
    $("motionControls").hidden = !preview;
    $("list").hidden = id !== "catalogTab" && !exercise;
    if (change && id === "catalogTab") $("list").scrollTop = catalogScroll;
    for (const key of Object.keys(motionNotes))
      $(key).setAttribute("aria-pressed", key === preview?.kind);
    $("motionNote").textContent = preview
      ? motionNotes[preview.kind]
      : "選擇動作查看機構。結束後會回到原本的拆解位置。";
  }
  for (const id of tabs) $(id).onclick = () => showPanel(id);
  function beginActivity(unit) {
    previousView = snapshot();
    activeCar = carChoice();
    level = 1;
    group = unit;
    setTool("pan");
    inspection.restore();
    rebuild();
  }
  function stopActivity() {
    if (!previousView) return;
    const state = previousView;
    preview?.mechanism.reset();
    exercise = preview = previousView = null;
    restore(state);
    showPanel(panel);
  }
  $("startLesson").onclick = () => {
    beginActivity(+$("lessonGroup").value);
    exercise = assemblyLesson(
      group,
      $("lessonType").value,
      entries,
      select,
      fit,
      draw,
    );
    showPanel("maintenance");
  };
  $("answerLesson").onclick = () => exercise?.answer(selected);
  $("lessonHint").onclick = () => exercise?.hint();
  $("endLesson").onclick = stopActivity;
  function pose(phase) {
    preview.phase = phase;
    preview.mechanism.pose(phase);
    $("motionPhase").value = Math.round(phase * 100);
    $("motionPercent").textContent = $("motionPhase").value + "%";
  }
  function runPreview(playing) {
    preview.playing = playing;
    preview.time = null;
    $("toggleMotion").textContent = playing ? "暫停" : "播放";
    draw();
  }
  for (const kind of Object.keys(motionNotes))
    $(kind).onclick = () => {
      if (preview) stopActivity();
      const unit = level ? group : selected?.id;
      const demoGroup =
        kind === "doors"
          ? unit >= 28 && unit <= 33
            ? unit
            : 28
          : unit === 11
            ? 11
            : 10;
      beginActivity(demoGroup);
      preview = {
        kind,
        mechanism: createMechanism(entries, group, kind),
        period: { wheels: 3200, suspension: 2600, doors: 6000 }[kind],
      };
      // A shallow side view keeps the axle markings and the entire door stroke in frame.
      az =
        (activeCar === "B" ? Math.PI : 0) + (group >= 31 ? Math.PI : 0) - 0.28;
      el = 0.13;
      pose(0.5);
      if (kind === "doors")
        preview.travel = new Map(
          entries.map((e) => [e, [vec(), e.mesh.position.clone()]]),
        );
      fit();
      if (!reducedMotion.matches) pose(0);
      runPreview(!reducedMotion.matches);
      showPanel("inspectionTab");
    };
  $("toggleMotion").onclick = () => runPreview(!preview.playing);
  $("motionPhase").oninput = () => {
    runPreview(false);
    pose(+$("motionPhase").value / 100);
  };
  $("endMotion").onclick = stopActivity;

  for (const [id, info] of Object.entries(MODEL_INFO)) {
    if (!info.merged)
      $("quick").add(new Option(number(id) + " " + info.name, id));
  }
  $("quick").onchange = () => {
    const id = +$("quick").value;
    showPanel("catalogTab");
    if (!id && parents.length) {
      const root = parents[0];
      parents.length = 0;
      restore(root);
      return;
    }
    if (!level && id) remember();
    activeCar = carChoice();
    group = id;
    level = group ? 1 : 0;
    inspection.restore();
    rebuild();
  };
  $("car").onchange = () => {
    const choice = $("car").value;
    showPanel("catalogTab");
    $("car").value = choice;
    parents.length = 0;
    activeCar = choice === "B" ? "B" : "A";
    level = 0;
    rebuild();
  };
  $("detail").onclick = () => {
    remember();
    activeCar = selected.car;
    if (level) part = selected.id;
    else group = selected.id;
    level++;
    inspection.restore();
    rebuild();
    $("back").focus();
  };
  $("back").onclick = () => {
    const inActivity = !!previousView;
    showPanel("catalogTab");
    if (inActivity) return;
    if (parents.length) {
      restore(parents.pop());
      canvas.focus({ preventScroll: true });
      return;
    }
    level = Math.max(0, level - 1);
    rebuild();
    if (!level) canvas.focus();
  };
  document.querySelectorAll("[data-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        showPanel("catalogTab");
        parents.length = 0;
        mode = b.dataset.mode;
        level = 0;
        rebuild();
      }),
  );
  $("reset").onclick = () => {
    showPanel("catalogTab");
    parents.length = 0;
    inspection.restore();
    mode = "all";
    level = 0;
    $("car").value = "both";
    activeCar = "A";
    setTool("pan");
    rebuild();
  };
  $("take").onchange = () => {
    const shot = shots[$("take").value];
    showPanel("catalogTab");
    $("take").value = "";
    if (
      !shot ||
      (entries.some((e) => e.mesh.position.lengthSq() > 1e-6) &&
        !confirm("切換特寫會還原分解位置。繼續？"))
    )
      return;
    parents.length = 0;
    activeCar = carChoice();
    level = 0;
    mode = "all";
    setTool("pan");
    rebuild();
    const [x, y, z, a, b, w, h] = shot;
    target.copy(cars[activeCar].localToWorld(vec(x, y, z)));
    az = (a * Math.PI) / 180 + (activeCar === "B" ? Math.PI : 0);
    el = (b * Math.PI) / 180;
    width = Math.max(w, h * aspect);
    draw();
  };
  $("prefs").onclick = () => $("options").showModal();
  $("info").onclick = () => $("help").showModal();
  $("quality").onchange = resize;
  function settings() {
    for (const id of ["shine", "lum", "angle"])
      $(id + "r").textContent = $(id).value + (id === "angle" ? "°" : "%");
    uniforms.shine.value = +$("shine").value / 100;
    uniforms.lum.value = +$("lum").value / 100;
    uniforms.turn.value = (+$("angle").value * Math.PI) / 180;
    uniforms.textureOn.value = +$("grain").checked;
    uniforms.ambient.value = +$("ao").checked;
    stage.classList.toggle("dim", $("backdrop").value === "1");
    stage.classList.toggle("paper", $("backdrop").value === "2");
    draw();
  }
  $("options").oninput = settings;
  $("defaults").onclick = () => {
    $("options").querySelector("form").reset();
    settings();
    resize();
  };
  $("shot").onclick = $("shot2").onclick = () => {
    cancel();
    orient();
    const out = document.createElement("canvas");
    out.width = Math.round(3840 * Math.min(1, aspect));
    out.height = Math.round(3840 / Math.max(1, aspect));
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(out.width, out.height, false);
      if (selected) selected.mesh.material.uniforms.chosen.value = 0;
      guide.visible = false;
      renderer.render(scene, camera);
      const ctx = out.getContext("2d"),
        gradient = ctx.createRadialGradient(
          out.width * 0.47,
          out.height * 0.46,
          0,
          out.width * 0.5,
          out.height * 0.49,
          2842,
        );
      [
        ["#f9fbfd", "#d1dbdf"],
        ["#455965", "#101c25"],
        ["#fff", "#fff"],
      ][+$("backdrop").value].forEach((c, i) => gradient.addColorStop(i, c));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 0);
      out.toBlob((blob) => {
        if (!blob) return message("無法匯出圖片", true);
        const a = document.createElement("a");
        a.download =
          "Rail_" + mode + "_" + out.width + "x" + out.height + ".png";
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 20000);
      });
      $("options").close();
    } catch {
      message("無法匯出，請檢查裝置記憶體。", true);
    } finally {
      if (selected) selected.mesh.material.uniforms.chosen.value = 1;
      resize();
      draw();
    }
  };
  for (const id of ["board", "driveCab"]) {
    const button = $(id);
    button.onclick = () => {
      if ($("ride").open) return;
      if (preview) runPreview(false);
      cancel();
      ride.enter(id === "driveCab" ? carChoice() : "salonA");
    };
    // After a drag and an orientation change Chromium can deliver a complete
    // tap without a click. Handle only stationary, single-finger taps here.
    let start;
    button.ontouchstart = (event) => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    };
    button.ontouchcancel = () => (start = null);
    button.ontouchend = (event) => {
      const from = start,
        to = event.changedTouches[0];
      start = null;
      if (
        !from ||
        event.touches.length ||
        from.identifier !== to.identifier ||
        Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) > 10
      )
        return;
      event.preventDefault();
      button.click();
    };
  }
  new ResizeObserver(resize).observe(stage);
  inspection.restore();
  showPanel("catalogTab");
  resize();
  setTool("pan");
  rebuild();
  $("loading").hidden = true;
  $("board").disabled = false;
  $("driveCab").disabled = false;
}
startViewer().catch((error) => {
  $("loading").textContent = error instanceof ModelDownloadError
    ? error.message
    : "無法啟動 3D，請確認瀏覽器支援 WebGL 2 與 gzip 解壓縮。" + error.message;
  console.error(error);
});
