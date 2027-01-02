// Index the same logical component numbers as the viewer, including the
// recessed air conditioners that were renumbered under roof assembly 37.
function assemblySearch(catalog, jump) {
  const fold = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  const index = [];
  for (const car of ["A", "B"]) {
    for (const [key, unit] of Object.entries(catalog)) {
      if (unit.merged) continue;
      const group = +key;
      function add(id, name) {
        const code =
          car + " " + number(group) + (id == null ? "" : "." + number(id));
        index.push({
          car,
          group,
          id,
          code,
          name,
          parent: unit.name,
          key: fold(code + name),
        });
      }
      add(null, unit.name);
      for (const p of unit.parts) add(p.p, p.name);
    }
  }
  const results = document.createElement("div");
  results.className = "crossResults";
  let last = "";
  const normalize = (text) =>
    fold(text)
      .replace(/^([ab])車?(\d{1,2})$/, (_, car, g) => car + number(g))
      .replace(
        /^([ab]?)車?(\d{1,2})[.-](\d{1,2})$/,
        (_, car, g, p) => car + number(g) + "." + number(p),
      );
  function show(query, local, matches) {
    const car = $("car").value;
    const hits = query
      ? index.filter(
          (item) =>
            (car === "both" || car === item.car) &&
            !local.has(item.code) &&
            item.key.includes(query),
        )
      : [];
    if (!query) {
      results.hidden = true;
      last = "";
      return 0;
    }
    const key = [query, car, matches, local.values().next().value].join("|");
    if (last !== key) {
      last = key;
      results.replaceChildren();
      const heading = document.createElement("div");
      heading.className = "crossHeading";
      heading.textContent = hits.length
        ? "其他層級 · " + hits.length + " 筆"
        : "查無零件，試試「軸箱」或「10.03」。";
      results.append(heading);
      for (const hit of hits) {
        const button = document.createElement("button");
        button.className = "crossHit";
        const path = document.createElement("small"),
          title = document.createElement("span");
        path.textContent =
          hit.code + " · " + (hit.id == null ? "總成" : hit.parent);
        title.textContent = hit.name;
        button.append(path, title);
        button.onclick = () => jump(hit);
        results.append(button);
      }
      $("list").append(results);
      $("list").scrollTop = 0;
    }
    results.hidden = matches > 0 && !hits.length;
    return hits.length;
  }
  return { normalize, show };
}

// The signed world-space distance is shared between the shader and picking;
// neither a discarded triangle nor the transparent skin should block a click.
function assemblyInspection(entries, camera, draw) {
  const cutNormal = { value: vec() },
    cutLimit = { value: 1 };
  let sign = -1;
  function configure(material) {
    material.defines.INSPECT_ASSEMBLY = 1;
    Object.assign(material.uniforms, {
      cutNormal,
      cutLimit,
      shellAlpha: { value: 1 },
    });
    material.forceSinglePass = true;
  }
  function apply() {
    const axis = $("cutAxis").value,
      fraction = +$("cutPosition").value / 100;
    const ghost = $("ghostBody").checked,
      alpha = +$("ghostOpacity").value / 100;
    $("cutRow").hidden = $("reverseCut").disabled = !axis;
    $("ghostRow").hidden = !ghost;
    $("cutPercent").textContent = $("cutPosition").value + "%";
    $("ghostPercent").textContent = $("ghostOpacity").value + "%";
    const bounds = new THREE.Box3();
    for (const entry of entries) {
      const { mesh, set } = entry,
        g = set[0].g;
      if (axis && mesh.visible) {
        mesh.updateWorldMatrix(true, false);
        bounds.union(
          mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld),
        );
      }
      const glass = !!ghost && ((g >= 20 && g <= 33) || g === 37 || g === 39);
      const mat = mesh.material;
      if (mat.transparent !== glass) {
        mat.transparent = glass;
        mat.depthWrite = !glass;
        mat.needsUpdate = true;
      }
      mat.uniforms.shellAlpha.value = glass ? alpha : 1;
    }
    cutNormal.value.set(0, 0, 0);
    cutLimit.value = 1;
    if (axis && !bounds.isEmpty()) {
      cutNormal.value[axis] = sign;
      cutLimit.value =
        sign *
        (bounds.min[axis] + (bounds.max[axis] - bounds.min[axis]) * fraction);
    }
    draw();
  }
  function snapshot() {
    return {
      axis: $("cutAxis").value,
      sign,
      position: $("cutPosition").value,
      ghost: $("ghostBody").checked,
      alpha: $("ghostOpacity").value,
    };
  }
  function restore(state = {}) {
    sign = state.sign ?? -1;
    $("cutAxis").value = state.axis ?? "";
    $("cutPosition").value = state.position ?? 50;
    $("ghostBody").checked = state.ghost ?? false;
    $("ghostOpacity").value = state.alpha ?? 20;
    apply();
  }
  $("cutAxis").onchange = () => {
    const axis = $("cutAxis").value;
    sign = vec(0, 0, 1).applyQuaternion(camera.quaternion)[axis] > 0 ? 1 : -1;
    apply();
  };
  $("reverseCut").onclick = () => {
    sign = -sign;
    apply();
  };
  $("cutPosition").oninput =
    $("ghostOpacity").oninput =
    $("ghostBody").onchange =
      apply;
  $("clearInspection").onclick = () => restore();
  function pick(hits) {
    let ghost;
    for (const { point, object } of hits) {
      if (point.dot(cutNormal.value) > cutLimit.value) continue;
      if (!object.material.transparent) return object.userData.entry;
      ghost ??= object.userData.entry;
    }
    return ghost || null;
  }
  return { configure, apply, snapshot, restore, pick };
}

// Short model-based exercises, not field maintenance procedures. Install
// reverses the same sequence and starts with only those parts extracted.
const assemblyLessons = {
  4: [
    [5, "位在箱蓋下緣，外形像圓形鎖芯。"],
    [4, "在蓋板上方扣住箱體的固定件。"],
    [3, "左右成對，供手握住前蓋。"],
    [2, "帶有銘牌，遮住箱體正面。"],
  ],
  10: [
    [3, "位於前軸 A 側最外端，包覆軸承。"],
    [4, "貼近前軸 A 側車輪的圓盤形構件。"],
    [2, "前軸 A 側直接接觸鋼軌的滾動件。"],
    [8, "前軸 B 側與 A 側軸箱相對的端部組件。"],
    [9, "前軸 B 側的圓盤形構件。"],
    [7, "前軸 B 側承受輪軌接觸力的滾動件。"],
    [1, "橫跨車寬，串聯前方左右兩個車輪。"],
  ],
  21: [
    [6, "直接接觸玻璃、刮除雨水的柔性件。"],
    [5, "連接膠條與轉軸的兩支細長構件。"],
    [7, "支撐雨刷旋轉的底部固定點。"],
    [4, "沿著玻璃頂邊防止雨水滲入。"],
    [3, "沿著玻璃底邊形成密封。"],
    [2, "提供前方視野的大片透明構件。"],
  ],
  28: [
    [8, "左扇門下部的圓形固定件。"],
    [7, "兩扇門閉合時，位於左扇內緣的軟質密封件。"],
    [6, "沿左扇頂部橫向延伸的壓條。"],
    [5, "位在左扇最低處的橫向壓條。"],
    [2, "左扇讓乘客向外看的透明構件。"],
    [3, "左扇下方固定綠色飾條的面板。"],
  ],
};

function assemblyLesson(group, type, entries, select, fit, draw) {
  const steps = assemblyLessons[group].map(([id, hint]) => ({
    entry: entries.find((e) => e.id === id),
    hint,
  }));
  const install = type === "install",
    quiz = type === "identify";
  if (install) steps.reverse();
  if (quiz) {
    // Ask in a different order than the guided exercise.
    for (let i = steps.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [steps[i], steps[j]] = [steps[j], steps[i]];
    }
  }
  let step = 0,
    score = 0,
    assisted = false;
  const action = quiz ? "辨識" : install ? "裝回" : "抽出";
  function position(entry, out) {
    entry.mesh.position.copy(entry.delta).multiplyScalar(out ? 1 : 0);
    for (const coating of entry.coatings)
      coating.mesh.position.copy(entry.mesh.position);
  }
  function feedback(text, warning = false) {
    $("lessonFeedback").textContent = text;
    $("lessonFeedback").classList.toggle("warn", warning);
  }
  function prompt() {
    const current = steps[step];
    $("lessonProgress").max = steps.length;
    $("lessonProgress").value = step;
    $("stepCount").textContent = step + " / " + steps.length;
    $("lessonHint").disabled = !current;
    $("lessonPrompt").textContent = current
      ? quiz
        ? "請找出：" + current.hint
        : "請" + action + "「" + current.entry.name + "」"
      : "完成練習 · 首次答對 " + score + " / " + steps.length;
    $("answerLesson").textContent = !current
      ? "再練一次"
      : quiz
        ? "確認答案"
        : action + "選件";
  }
  function start() {
    step = score = 0;
    assisted = false;
    for (const { entry } of steps) position(entry, install);
    select(null);
    fit(false, true);
    prompt();
    feedback(
      "在模型或目錄中選件，再按「" + $("answerLesson").textContent + "」。",
    );
  }
  function answer(selected) {
    const current = steps[step];
    if (!current) return start();
    if (!selected) return feedback("請先在模型或下方目錄選取一個零件。", true);
    if (selected !== current.entry) {
      assisted = true;
      feedback(
        "你選了「" +
          selected.name +
          "」。" +
          (quiz ? "再看一次功能線索。" : current.hint),
        true,
      );
      return;
    }
    if (!assisted) score++;
    if (!quiz) position(selected, !install);
    step++;
    assisted = false;
    prompt();
    feedback(
      "正確 · " +
        selected.name +
        "。" +
        (quiz ? current.hint : "已" + action + "。"),
    );
    select(null);
    draw();
  }
  function hint() {
    const current = steps[step];
    if (!current) return;
    assisted = true;
    select(current.entry);
    current.entry.row.scrollIntoView({ block: "nearest" });
    feedback(
      current.entry.code + " · " + (quiz ? current.entry.name : current.hint),
    );
  }
  start();
  return { answer, hint };
}
