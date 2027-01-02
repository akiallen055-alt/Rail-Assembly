// Continuous mechanical sound model: resonant rolling noise, motor harmonics,
// compressed air and an impulse at each controller detent. No audio downloads.
function drivingSound() {
  let ctx,
    master,
    road,
    motor,
    inverter,
    hiss,
    buffer,
    lastPressure = 0;
  function source(node, gain = 0) {
    const level = ctx.createGain();
    level.gain.value = gain;
    node.connect(level).connect(master);
    return level.gain;
  }
  function noise(freq, q) {
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = q;
    node.connect(filter);
    const gain = source(filter);
    node.start();
    return { gain, freq: filter.frequency };
  }
  function tone() {
    const node = ctx.createOscillator();
    const gain = source(node);
    node.start();
    return { gain, freq: node.frequency };
  }
  function enable() {
    if (!$("effects").checked || !window.AudioContext) return silence();
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.39;
      master.connect(ctx.destination);
      buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      motor = tone();
      inverter = tone();
      road = noise(180, 0.76);
      hiss = noise(2200, 1.4);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  function silence() {
    if (ctx)
      for (const n of [motor, inverter, road, hiss])
        n.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
  }
  function click(volume) {
    if (!ctx || !$("effects").checked) return;
    const node = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    node.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = 1400 * volume;
    node.connect(filter);
    const g = source(filter, volume * 0.85);
    g.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.085);
    node.onended = () => filter.disconnect();
    node.start(0, 0, 0.09);
  }
  function signal(kind, level) {
    if (!ctx || !$("effects").checked) return;
    const horn = kind === "horn";
    // Independent air-horn reeds or a short electronic interlock buzzer.
    for (const hz of horn ? [311, 387, 622] : [kind === "alarm" ? 980 : 740]) {
      const osc = ctx.createOscillator(),
        env = ctx.createGain();
      const now = ctx.currentTime,
        duration = horn ? 0.52 : 0.16;
      osc.type = horn ? "triangle" : "sine";
      osc.frequency.setValueAtTime(hz * (horn ? 0.95 : 1), now);
      osc.frequency.linearRampToValueAtTime(hz, now + 0.045);
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(
        level * (horn ? 0.22 : 0.12),
        now + 0.025,
      );
      env.gain.setTargetAtTime(0, now + duration, 0.04);
      osc.connect(env).connect(master);
      osc.start(now);
      osc.stop(now + duration + 0.2);
    }
  }
  function update(t) {
    if (!ctx || !$("effects").checked) return;
    if (t.paused || !t.ready || !t.moving) {
      lastPressure = t.pressure;
      return silence();
    }
    const v = t.speed,
      ratio = v / 22.23;
    const level =
      Math.min(1, v * 0.7) * (0.05 * t.effort + 0.017 * t.pressure + 0.005);
    const set = (param, value) =>
      param.setTargetAtTime(value, ctx.currentTime, 0.073);
    set(motor.freq, 43 + 7.6 * v);
    set(inverter.freq, 155 + 24 * v);
    set(motor.gain, level);
    set(inverter.gain, level * 0.32);
    set(road.freq, 90 + 9 * v);
    set(road.gain, 0.58 * ratio * (1 + 0.17 * Math.cos(t.position * 0.91)));
    set(
      hiss.gain,
      Math.min(
        0.11,
        0.064 * t.pressure * ratio + Math.abs(lastPressure - t.pressure),
      ),
    );
    lastPressure = t.pressure;
  }
  return { enable, silence, update, click, signal };
}

function createRide({ renderer, blocks, uniforms, returnToViewer }) {
  const canvas = renderer.domElement,
    dialog = $("ride"),
    viewport = $("viewport");
  const camera = new THREE.PerspectiveCamera(63, 1, 0.12, 450);
  camera.up.set(0, 0, 1);
  const ray = new THREE.Raycaster(),
    scene = new THREE.Scene();
  let train,
    desks,
    positionTrack,
    foot,
    lateral,
    yaw,
    pitch,
    drag,
    held = 0,
    frame = 0,
    previous = 0;
  let lastHint = "",
    lastTrip = "",
    lastRoute = "",
    lastControls = "",
    lastAnnouncement = "";
  const deskX = carOffset + 6.78;
  const positions = {
    A: -deskX,
    B: deskX,
    salonA: -5.15,
    salonB: 5.15,
    link: 0,
  };
  const stationPositions = {
    platform: [-7.22, -3.02, 3.1],
    concourse: [-12.2, -5.55, -0.64],
  };
  const keys = new Set();
  let view = "seat";
  let exterior, cabinObjects, transit, transfer;
  let location = "salonA";
  let usedLever = false;
  const sound = drivingSound();
  let lastShadow = "";
  let slowFrames = 0;
  let movingScale = 1;
  const gl = renderer.getContext();
  const glInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const software =
    glInfo &&
    /swiftshader|llvmpipe|software|basic render/i.test(
      gl.getParameter(glInfo.UNMASKED_RENDERER_WEBGL),
    );
  const ops = journeyControls({
    software,
    start: (options) =>
      enter(options.mode === "passenger" ? "salonA" : options.end, options),
    leave,
    active: () => train,
    request,
    pause() {
      train.paused = true;
      suspend();
      refresh();
    },
    resume() {
      train.paused = false;
      previous = 0;
      refresh();
      request();
      canvas.focus({ preventScroll: true });
    },
    lever(n) {
      if (!train.ready || train.paused) return;
      cancelGesture();
      sound.enable();
      commandLever(n);
      request();
    },
    action(id) {
      if (!train.paused) {
        sound.enable();
        activateControl(id);
      }
    },
    arm() {
      if (train.paused || !train.cab) return;
      sound.enable();
      if (!train.cab.unlocked) train.turnKey();
      else train.setCover(true);
      sound.click(0.7);
      request();
    },
    transfer(id) {
      if (!train.onPlatform || transfer || train.paused) return;
      clearInput();
      transfer = {
        id,
        start: train.clock,
        from: location,
        sign: foot < -5.2 ? 1 : -1,
      };
      sound.enable();
      sound.signal("door", 0.7);
      feedback(
        id === "tapCard"
          ? "驗票通過"
          : id === "elevator"
            ? "電梯運行中"
            : "搭乘電扶梯",
      );
      request();
    },
    look(dx, dy) {
      yaw += dx;
      pitch = clamp(pitch + dy, -1.4, 1.4);
    },
    qualityChanged(low) {
      movingScale = low ? (software ? 0.55 : 0.72) : 1;
      renderer.shadowMap.enabled = !low;
      lastShadow = "";
      resize();
    },
  });
  function enter(start = "salonA", options) {
    clearInput();
    transfer = null;
    train = newJourney(
      options || { weather: $("weather").value, atp: $("protect").checked },
    );
    lastControls = lastAnnouncement = "";
    lastResult = null;
    $("feedback").hidden = true;
    usedLever = false;
    sound.enable();
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    lastShadow = "";
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    ops.begin(train, options);
    if (!desks) {
      const kit = sceneryKit(request);
      positionTrack = buildRoute(scene, kit, blocks, uniforms);
      transit = buildTransit(scene, kit);
      const startIndex = scene.children.length;
      desks = buildCabins(scene, kit, blocks, uniforms);
      cabinObjects = scene.children.slice(startIndex);
    }
    if (!dialog.open) dialog.showModal();
    viewport.prepend(canvas);
    canvas.setAttribute(
      "aria-label",
      "車內視角，客室內用 W 和 S 移動。駕駛時直接轉動鑰匙，上掀蓋板並拖動主控桿。",
    );
    location = "salonA";
    go(start);
    resize();
    canvas.focus();
  }
  function leave(force = false) {
    if (force !== true && train.moving) {
      suspend();
      if (!confirm("列車行駛中，確定結束模擬並回到組立台？")) return;
    }
    sound.silence();
    ops.record(train);
    ops.quiet();
    clearTimeout(feedbackTimer);
    dialog.close();
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.autoUpdate = true;
    cancelAnimationFrame(frame);
    frame = 0;
    clearInput();
    canvas.title = "";
    canvas.setAttribute(
      "aria-label",
      "3D 軌道車輛，方向鍵平移，按 R 後用方向鍵旋轉，零件可從目錄選取",
    );
    returnToViewer();
  }
  function cancelGesture() {
    if (!drag) return;
    const { pointer } = drag;
    drag = null;
    if (train.cab?.held) train.setCover(train.cab.open);
    canvas.style.cursor = "";
    if (canvas.hasPointerCapture(pointer))
      canvas.releasePointerCapture(pointer);
  }
  function clearInput() {
    cancelGesture();
    keys.clear();
    held = 0;
    previous = 0;
  }
  function center(preset = "seat") {
    canvas.title = "";
    view = train.end ? preset : "seat";
    $("cabView").value = view;
    yaw = train.end === "B" || (!train.end && foot > 0) ? Math.PI : 0;
    pitch = train.end ? -0.274 : -0.13;
    if (location === "platform") yaw = 0.32;
    if (location === "concourse") {
      yaw = Math.PI;
      pitch = -0.055;
    }
    if (view === "angle") {
      yaw -= 0.748;
      pitch = -0.34;
    }
    if (view === "close") {
      yaw += 0.16;
      pitch = -0.61;
    }
    if (view === "front") pitch = -0.1;
    if (view === "outside") {
      // Look from above the adjacent line, clear of the platform canopy.
      yaw = train.direction === -1 ? -Math.PI + 0.4 : -0.4;
      pitch = -0.27;
    }
    request();
  }
  function go(id) {
    if (transfer) return false;
    const guest = train.scenario === "passenger";
    if (guest && (id === "A" || id === "B")) return false;
    if (
      id === "platform" &&
      location !== "concourse" &&
      (!train.station.arrived ||
        train.controls.door === "closed" ||
        train.doorProgress < 1)
    )
      return false;
    if (id === "concourse" && location !== "platform") return false;
    if (train.moving && !guest) return false;
    clearInput();
    if (!train.changeEnd(id === "A" || id === "B" ? id : null)) {
      feedback("本次行程固定由 " + train.assignedEnd + " 端駕駛");
      return false;
    }
    location = id;
    train.onPlatform = !!stationPositions[id];
    if (stationPositions[id]) {
      [foot, lateral] = stationPositions[id];
    } else {
      foot = positions[id];
      lateral = 0;
    }
    $("target").hidden = true;
    canvas.style.cursor = "";
    dialog.classList.toggle("inCab", !!train.end);
    $("station").value = id;
    center();
    refresh();
    return true;
  }
  function facing() {
    return Math.cos(yaw) >= 0 ? "A" : "B";
  }
  function walk(forward, right = 0) {
    if (transfer || train.paused) return;
    if (stationPositions[location]) {
      const nextX = foot - forward * Math.cos(yaw) + right * Math.sin(yaw);
      const nextY = lateral + forward * Math.sin(yaw) + right * Math.cos(yaw);
      if (nextX > -13.66 && nextX < -11.32 && nextY > -4.59 && nextY < -2.55)
        return;
      if (location === "platform") {
        [foot, lateral] = walkPlatform(foot, lateral, nextX, nextY);
        return;
      }
      const x = clamp(nextX, -24, 24);
      const y = clamp(nextY, -8.9, -2.85);
      // Keep the walking camera on the landing rather than above the stairwell.
      const blocked =
        (x > -5.95 && x < -4.45) || (x > -0.15 && x < 3.27 && y < -8.14);
      if (!blocked && !(x > -21.2 && x < -13.8 && y > -6.32 && y < -3.59)) {
        foot = x;
        lateral = y;
      }
    } else {
      [foot, lateral] = walkAisle(foot, lateral, yaw, forward, right, deskX);
      if (Math.abs(foot) === deskX) go(foot < 0 ? "A" : "B");
    }
  }
  function resize() {
    if (!dialog.open || !viewport.clientHeight) return;
    const w = viewport.clientWidth,
      h = viewport.clientHeight;
    camera.aspect = w / h;
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.55, Math.sqrt(2100000 / (w * h))) *
        movingScale,
    );
    renderer.setSize(w, h, false);
    request();
  }
  let feedbackTimer, lastResult;
  function feedback(text, duration = 2200) {
    const box = $("feedback");
    clearTimeout(feedbackTimer);
    box.textContent = $("report").textContent = text;
    box.hidden = false;
    feedbackTimer = setTimeout(() => (box.hidden = true), duration);
  }
  function operateDoors(side) {
    const old = train.controls.door;
    const message = train.toggleDoors(side);
    if (old !== train.controls.door) sound.signal("door", 0.85);
    return message;
  }
  function commandLever(n) {
    if (n > 0 && train.tractionLock) {
      feedback(train.tractionLock + "・無法牽引");
      return;
    }
    const old = train.notch;
    train.setLever(n);
    if (old !== train.notch) {
      usedLever = true;
      sound.click(0.75);
    }
  }
  function activateControl(id) {
    const state = train.controls;
    const messages = {
      comm: () => {
        state.comm = state.comm === 3 ? 1 : state.comm + 1;
        return "通訊頻道 " + state.comm;
      },
      volume: () => {
        state.volume = (state.volume + 1) % 10;
        return "通訊音量 " + state.volume;
      },
      alarm: () => {
        state.alarm = !state.alarm;
        if (state.alarm) {
          if (train.moving) train.setLever(-3);
          sound.signal("alarm", 1);
        }
        return "警報 " + (state.alarm ? "開啟" : "關閉");
      },
      lights: () => {
        state.lights = !state.lights;
        return "照明 " + (state.lights ? "開啟" : "關閉");
      },
      wiper: () => {
        state.wiper = !state.wiper;
        return "雨刷 " + (state.wiper ? "開啟" : "關閉");
      },
      demister: () => {
        state.demister = !state.demister;
        return "除霧 " + (state.demister ? "開啟" : "關閉");
      },
      door: () => operateDoors(),
      doorLeft: () => operateDoors("left"),
      doorRight: () => operateDoors("right"),
      mode: () => train.toggleMode(),
      direction: () => {
        if (train.assignedEnd) return "營運任務不能中途換端";
        if (train.moving) return "列車行駛中，不能切換方向";
        go(train.end === "A" ? "B" : "A");
        return "行駛方向 " + (state.direction === "forward" ? "前進" : "後退");
      },
      reset: () => {
        if (train.fault) return train.resetFault();
        state.reset = true;
        state.alarm = false;
        state.confirm = false;
        return "警報已復位";
      },
      confirm: () => {
        state.confirm = true;
        state.reset = false;
        return "操作已確認";
      },
      horn: () => {
        state.horn = true;
        sound.signal("horn", 1);
        setTimeout(() => {
          state.horn = false;
          request();
        }, 520);
        return "警笛鳴響";
      },
      power: () => train.setSupply(!state.power, state.power),
      standby: () => train.setSupply(false, !state.standby),
    };
    const message = messages[id]?.();
    if (!message) return;
    feedback(message);
    request();
  }
  function drivingGuide(speed) {
    const n = train.notch,
      distance = train.nextStopDistance;
    const limit = train.speedLimit,
      target = train.targetSpeed;
    const over = speed > limit;
    const approach = target < limit && distance < 300;
    const grade = train.result;
    const assigned =
      n === -4 ? "EB" : n === 0 ? "N" : (n > 0 ? "P" : "B") + Math.abs(n);
    const text = (id, value) => {
      if ($(id).textContent !== value) $(id).textContent = value;
    };
    text("limit", String(limit));
    text(
      "notch",
      (train.controls.mode === "auto" ? "ATO" : "手動") + "  " + assigned,
    );
    const hint =
      train.tractionLock ||
      (over
        ? "超速・請減速"
        : train.station.arrived && grade && !grade.missed
          ? "停車 " + grade.score + " 分"
          : approach
            ? (speed > target + 3 ? "制動 " : "進站 ") + target + " km/h"
            : train.autoStop !== null
              ? "自動行車"
              : train.station.arrived
                ? "月台停靠"
                : "建議 " + target + " km/h");
    text("advice", hint);
    $("guidance").classList.toggle(
      "caution",
      !!train.tractionLock || over || (approach && speed > target + 3),
    );
    $("hud").classList.toggle("over", over);
    $("lineProgress").firstElementChild.style.transform =
      "scaleX(" +
      (train.station.arrived
        ? grade
          ? 1
          : 0
        : clamp(1 - distance / 500, 0, 1)) +
      ")";
    if (grade && grade !== lastResult) {
      lastResult = grade;
      const accuracy =
        (grade.error < 0 ? "停早 " : "停過 ") +
        Math.abs(grade.error).toFixed(2) +
        " m";
      feedback(
        grade.name +
          (grade.missed
            ? "　通過未停・0 分"
            : "　" +
              (grade.auto ? "自動停靠" : "停車") +
              " " +
              grade.score +
              " 分　" +
              accuracy +
              " · 超速 " +
              grade.overspeedSeconds.toFixed(1) +
              " s"),
        5500,
      );
      sound.signal(
        grade.missed ? "alarm" : "door",
        0.3 + train.controls.volume / 16,
      );
    }
  }
  function refresh() {
    if (ops.refresh(train, view, location, !!transfer))
      sound.signal("alarm", 1);
    const speed = Math.round(train.speed * 3.6);
    if (train.end) drivingGuide(speed);
    if ($("speed").textContent !== String(speed))
      $("speed").textContent = speed;
    const trip =
      (train.end || "A+B") +
      "　" +
      Math.abs(train.position / 1000).toFixed(2) +
      " km";
    if (trip !== lastTrip) $("trip").textContent = lastTrip = trip;
    const station = train.station;
    const route = station.arrived
      ? "本站　" + station.name
      : station.name +
        "　" +
        (station.remaining < 0 ? "超過 " : "") +
        Math.abs(station.remaining) +
        " m";
    if (route !== lastRoute) $("route").textContent = lastRoute = route;
    // Announce milestones, not every frame of the speedometer.
    const announcement = [
      station.name,
      station.arrived,
      Math.floor(station.remaining / 100),
      Math.floor(speed / 10),
      train.mode,
    ].join();
    if (train.end && announcement !== lastAnnouncement) {
      lastAnnouncement = announcement;
      $("report").textContent = "時速 " + speed + " 公里，" + route;
    }
    const c = train.cab,
      ready = train.ready;
    const state = [
      !!transfer,
      train.paused,
      train.scenario,
      train.service?.phase,
      train.end,
      train.moving,
      train.mode,
      c?.unlocked,
      c?.open,
      c?.angle === 0,
      c?.held,
      view,
      usedLever,
      ready,
      foot <= 0,
      facing(),
      Math.abs(foot) < 0.8,
      location,
      train.station.arrived,
      train.controls.door,
      train.doorsLocked,
      train.tractionLock,
      train.controls.mode,
      train.doorProgress === 1,
    ].join();
    if (lastControls === state) return;
    lastControls = state;
    $("cabView").hidden = !c;
    $("look").hidden = !!c;
    const guest = train.scenario === "passenger";
    $("station").disabled = !!transfer || (train.moving && !guest);
    for (const option of $("station").options)
      option.disabled =
        ["A", "B"].includes(option.value) &&
        (guest || (!!train.assignedEnd && option.value !== train.assignedEnd));
    $("desk").hidden = guest && !train.onPlatform;
    $("walk").hidden = !!c || !!transfer;
    const stationReady = !!train.station.arrived && !train.moving;
    const passenger = !train.end;
    $("stationDoor").hidden =
      !passenger || guest || !stationReady || !!stationPositions[location];
    $("stationDoor").textContent =
      train.controls.door === "closed" ? "開車門" : "關車門";
    $("exitStation").hidden =
      !passenger ||
      !stationReady ||
      train.controls.door === "closed" ||
      train.doorProgress < 1 ||
      !!stationPositions[location];
    $("downConcourse").hidden =
      !passenger || !stationReady || !stationPositions[location];
    $("downConcourse").textContent =
      location === "concourse" ? "回月台" : "下穿堂層";
    let hint;
    if (c) {
      if (train.paused) hint = "已暫停　·　輕點畫面繼續";
      else if (train.fault)
        hint = train.fault.title + " · " + train.fault.action;
      else if (train.service)
        hint = "停站作業　·　開門 → 上下客 → 關門鎖閉，完成後才能發車";
      else if (view === "outside")
        hint = train.mode + "　·　拖曳環繞列車，輕點回駕駛座";
      else if (view === "front") hint = train.mode + "　·　輕點前窗回駕駛座";
      else if (!c.unlocked) hint = "將左側鑰匙向右轉動解鎖";
      else if (c.held) hint = c.open ? "往下拉合蓋" : "向上掀開綠蓋";
      else if (!c.open)
        hint = c.angle === 0 ? "已解鎖　·　往上掀綠色蓋板" : "蓋板關閉中";
      else if (!ready) hint = "蓋板開啟中";
      else if (train.notch === -4)
        hint = train.speed ? "EB　緊急制動中" : "已停穩　·　主控桿推回 N 復位";
      else if (train.tractionLock)
        hint =
          train.tractionLock +
          "　·　" +
          (!train.doorsLocked
            ? "關妥車門後再推桿"
            : train.controls.alarm
              ? "請按復位"
              : "請開啟主電源");
      else if (train.autoStop !== null)
        hint = "自動駛向下一站　·　推桿回 N 或制動可接手";
      else hint = train.mode + "　·　推桿或 ↑ ↓ 換段，N 惰行，空白鍵急停";
    } else {
      const car = foot <= 0 ? "A" : "B";
      const label =
        location === "platform"
          ? "月台"
          : location === "concourse"
            ? "穿堂層"
            : Math.abs(foot) < 0.8
              ? "中央貫通道"
              : car + " 車客室";
      $("station").value =
        location === "platform" || location === "concourse"
          ? location
          : Math.abs(foot) < 0.8
            ? "link"
            : "salon" + car;
      $("desk").textContent = stationPositions[location]
        ? "回車廂"
        : (train.assignedEnd || facing()) === "A"
          ? "到車頭駕駛台"
          : "到車尾駕駛台";
      hint =
        location === "platform"
          ? "月台　·　可前往樓梯下穿堂層"
          : location === "concourse"
            ? "穿堂層　·　拖曳環顧，W / S 前後移動"
            : label + "　·　拖曳環顧，長按前進跟隨視角";
    }
    if (transfer) hint = "站內通行中";
    if (train.paused) hint = "已暫停　·　輕點畫面繼續";
    if (lastHint !== hint) {
      $("notice").textContent = lastHint = hint;
    }
  }
  function request() {
    if (!frame && dialog.open) frame = requestAnimationFrame(render);
  }

  function render(now) {
    frame = 0;
    if (
      !dialog.open ||
      document.hidden ||
      $("instructions").open ||
      $("journeys").open
    )
      return;
    const elapsed = previous ? Math.min((now - previous) / 1000, 0.4) : 0;
    const dt = Math.min(elapsed, 0.1);
    previous = now;
    const gamepad = ops.poll(train, dt);
    yaw +=
      dt *
      1.5 *
      (Number(keys.has("arrowright")) - Number(keys.has("arrowleft")));
    pitch = clamp(
      pitch +
        dt * (Number(keys.has("arrowup")) - Number(keys.has("arrowdown"))),
      -1.4,
      1.4,
    );
    if (!train.end) {
      const forward = held || Number(keys.has("w")) - Number(keys.has("s"));
      const right = Number(keys.has("d")) - Number(keys.has("a"));
      const stride = (dt * 3) / Math.max(1, Math.hypot(forward, right));
      if (forward || right) walk(forward * stride, right * stride);
    }
    train.tick(elapsed, reducedMotion.matches);
    ops.frame(train, now);
    // Idle traffic and weather can be expensive even before the first run.
    // Adapt the 3D buffer without scaling controls or instrument text.
    if (!train.lowPower && !train.paused) {
      if (elapsed > 0.065) slowFrames++;
      else slowFrames = 0;
      if (slowFrames === 5) ops.slow(train);
    } else slowFrames = 0;
    refresh();
    const portrait = clamp(1.2 - camera.aspect, 0, 0.85);
    const pose = {
      seat: [7.28, -0.043, 2.962, 65],
      angle: [7.42, 1.015, 3.105, 64],
      close: [7.62, -0.15, 2.93, 62],
      front: [8.02, 0, 3.12, 52],
      outside: [0, 0, 0, 47],
    }[view];
    const [along, across, height, baseFov] = pose;
    camera.fov = train.end
      ? Math.min(114, baseFov + portrait * (view === "front" ? 34 : 58))
      : clamp(68 + portrait * 36, 68, 104);
    camera.updateProjectionMatrix();
    camera.position.set(
      foot +
        (stationPositions[location]
          ? Math.round(train.position / 500) * 500 - train.position
          : 0),
      lateral,
      location === "platform"
        ? stationPositions.platform[2]
        : location === "concourse"
          ? stationPositions.concourse[2]
          : 3.1,
    );
    let roll = 0;
    if (train.end) {
      const sign = carSign(train.end);
      // Keep the outboard key reachable at all viewport aspect ratios.
      const halfWidth = camera.aspect * Math.tan((camera.fov * Math.PI) / 360);
      const offset =
        view === "seat"
          ? clamp(1.17 / halfWidth - 0.97, 0, 1.13)
          : view === "front"
            ? 0
            : portrait * 0.43;
      camera.position.set(
        -sign * (carOffset + along - offset),
        across * sign,
        height,
      );
      if (!reducedMotion.matches) {
        const speed = clamp(train.speed / 18, 0, 1),
          x = train.position;
        const joint = ((x % 25) + 25) % 25;
        const bump = Math.exp(-Math.pow(Math.min(joint, 25 - joint) / 0.82, 2));
        const sway = 0.008 * speed * Math.sin(x * 0.29);
        camera.position.x += sign * train.pitch * 1.55;
        camera.position.y += sign * (sway + train.roll * 0.92);
        camera.position.z +=
          speed * (0.0035 * Math.sin(x * 0.89) + 0.0045 * bump);
        roll = train.roll * 0.42 + sway * 0.35;
      }
    }
    const lookPitch = pitch + (reducedMotion.matches ? 0 : train.pitch);
    camera.lookAt(
      camera.position
        .clone()
        .add(
          vec(
            -Math.cos(yaw) * Math.cos(lookPitch),
            Math.sin(yaw) * Math.cos(lookPitch),
            Math.sin(lookPitch),
          ),
        ),
    );
    camera.rotateZ(roll);
    const chasing = view === "outside";
    if (chasing) {
      pitch = clamp(pitch, -1.23, -0.09);
      const range = 26 + portrait * 12;
      const focus = vec(train.direction * 5, 0, 2.1);
      // Lift broadside orbits above the trees instead of entering a building.
      const rise = Math.max(
        -pitch,
        Math.acos(
          Math.min(1, 11 / Math.max(1, range * Math.abs(Math.sin(yaw)))),
        ),
      );
      camera.position
        .set(
          Math.cos(yaw) * Math.cos(rise),
          -Math.sin(yaw) * Math.cos(rise),
          Math.sin(rise),
        )
        .multiplyScalar(range)
        .add(focus);
      const deep = Math.max(
        routeTunnelDepth(train.position - 32),
        routeTunnelDepth(train.position + 32),
      );
      if (deep > 0)
        camera.position.lerp(vec(-train.direction * 23, 4.9, 4.6), deep);
      camera.lookAt(focus);
    }
    const outside = chasing || location === "platform";
    if (outside) exterior ??= outsideTrain(scene, blocks, uniforms);
    exterior?.(train, outside);
    for (const object of cabinObjects) object.visible = !chasing;
    const trafficMoving = positionTrack(train, elapsed);
    const arrival = transit(train, camera, location, view, transfer);
    if (arrival) {
      transfer = null;
      go(arrival.place);
      [foot, lateral, yaw] = arrival.pose;
      sound.signal("door", 0.75);
      request();
    }
    sound.update(train);
    desks.update?.(train);
    for (const id of ["A", "B"])
      desks[id].update(train, id === train.end ? drag : null);
    const shadow = [
      train.position,
      Math.floor(train.hour * 12),
      train.A.turn,
      train.B.turn,
      train.A.angle,
      train.B.angle,
      train.end,
      train.notch,
      train.doorProgress,
      train.doorSide,
      view,
      drag?.turn,
      drag?.lever,
    ].join();
    renderer.shadowMap.needsUpdate = shadow !== lastShadow;
    lastShadow = shadow;
    renderer.render(scene, camera);
    showTarget();
    if (
      keys.size ||
      held ||
      gamepad ||
      ops.continuous(train) ||
      (!train.paused &&
        (train.moving ||
          transfer ||
          trafficMoving ||
          (train.controls.power && train.controls.wiper) ||
          (train.fault?.id !== "door" &&
            train.doorProgress !== Number(train.controls.door !== "closed")) ||
          Math.abs(train.pitch) + Math.abs(train.roll) > 0.0001 ||
          (train.ready &&
            Math.abs(train.pressure - Math.max(0, -train.notch / 4)) > 0.001) ||
          [train.A, train.B].some(
            (c) =>
              c.turn !== Number(c.unlocked) ||
              (!c.held && c.angle !== Number(c.open)),
          )))
    )
      request();
    else previous = 0;
  }

  // CSS pixels, relative to the canvas. Both ends use the same world-space picks.
  function project(v) {
    const p = v.project(camera);
    return {
      x: ((1 + p.x) * canvas.clientWidth) / 2,
      y: ((1 - p.y) * canvas.clientHeight) / 2,
      visible: Math.abs(p.z) <= 1,
    };
  }
  function focusPoint(id) {
    const desk = desks[train.end];
    if (id === "lever") return project(desk.handlePoint(train.notch));
    if (id === "key") return project(desk.key.localToWorld(vec(0, 0, 0.09)));
    return project(desk.lip.localToWorld(vec(0.066, 0, 0)));
  }
  function showTarget() {
    const c = train.cab,
      target = $("target");
    const id =
      !c || train.paused || drag || view === "front" || view === "outside"
        ? null
        : !c.unlocked
          ? "key"
          : !c.open && c.angle === 0
            ? "lid"
            : train.ready && !usedLever
              ? "lever"
              : null;
    const p = id && focusPoint(id);
    target.hidden =
      !p ||
      !p.visible ||
      p.x < 12 ||
      p.x > canvas.clientWidth - 12 ||
      p.y < 12 ||
      p.y > canvas.clientHeight - 12;
    if (target.hidden) return;
    target.style.left = p.x + "px";
    target.style.top = p.y + "px";
  }
  function pick(e) {
    if (!train.end || view === "front" || view === "outside" || train.paused)
      return null;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left,
      y = e.clientY - r.top;
    ray.setFromCamera(
      { x: (x * 2) / r.width - 1, y: 1 - (y * 2) / r.height },
      camera,
    );
    const c = train.cab;
    const usable = (id) =>
      id === "key"
        ? !c.open && c.angle === 0
        : id === "lid"
          ? c.unlocked && !train.moving
          : train.ready;
    // Preserve finger-sized grab areas without making the whole panel a button.
    for (const id of ["key", "lever", "lid"]) {
      if (!usable(id)) continue;
      const p = focusPoint(id);
      if (
        p.visible &&
        Math.hypot(p.x - x, p.y - y) < (e.pointerType === "touch" ? 27 : 15)
      )
        return id;
    }
    const hit = ray.intersectObjects(desks[train.end].picks, false)[0];
    return hit && usable(hit.object.userData.action)
      ? hit.object.userData.action
      : null;
  }
  function leverAxis() {
    const desk = desks[train.end];
    const a = project(desk.handlePoint(-2)),
      b = project(desk.handlePoint(2));
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    const step = Math.max(
      13,
      Math.min(32, canvas.clientHeight * 0.038),
      len / 4,
    );
    return len < 1
      ? { x: 0, y: -1 / step }
      : { x: dx / len / step, y: dy / len / step };
  }
  viewport.onpointerdown = (e) => {
    if (drag || e.target !== canvas || e.button !== 0) return;
    sound.enable();
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    const id = train.paused ? "resume" : pick(e);
    drag = {
      pointer: e.pointerId,
      id,
      x: e.clientX,
      y: e.clientY,
      yaw,
      pitch,
      notch: train.notch,
      angle: train.cab?.angle,
      axis: id === "lever" ? leverAxis() : null,
    };
    if (id === "lever") canvas.style.cursor = "grabbing";
    $("target").hidden = true;
  };
  const controlTips = {
    key: "駕駛鑰匙｜點按或向右轉動",
    lid: "主控台蓋板｜點按或向上掀開",
    lever: "主控桿｜前推牽引，後拉制動",
    comm: "通訊頻道",
    volume: "通訊音量",
    alarm: "警報開關",
    lights: "車廂照明",
    wiper: "雨刷",
    demister: "前窗除霧",
    door: "月台側車門（O）",
    doorLeft: "左側車門",
    doorRight: "右側車門",
    mode: "手動／自動行車（M）",
    direction: "換端駕駛",
    reset: "警報復位",
    confirm: "確認",
    horn: "鳴笛（H）",
    power: "主電源",
    standby: "備用電源",
  };
  function move(e) {
    if (!drag) {
      if (e.target === canvas && train.end && e.pointerType === "mouse") {
        const id = pick(e);
        const tip = controlTips[id] || "";
        if (canvas.title !== tip) canvas.title = tip;
        canvas.style.cursor =
          id === "lever" ? "grab" : id || train.paused ? "pointer" : "";
      }
      return;
    }
    if (e.pointerId !== drag.pointer) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (!drag.moved) return;
    if (drag.id === "key") {
      drag.turn = clamp(Number(train.cab.unlocked) + dx / 46, 0, 1);
    } else if (drag.id === "lever") {
      const n = drag.notch + dx * drag.axis.x + dy * drag.axis.y;
      // One continuous push from the latched EB stop can only reset to N.
      commandLever(drag.notch === -4 ? Math.min(0, n) : n);
      // Travel between detents is visible, but the command stays latched.
      drag.lever =
        train.notch === -4 ? -4 : clamp(n, -4, drag.notch === -4 ? 0 : 4);
    } else if (drag.id === "lid") {
      train.cab.held = true;
      train.cab.angle = clamp(
        drag.angle - dy / Math.max(54, canvas.clientHeight * 0.22),
        0,
        1,
      );
    } else if (!drag.id) {
      yaw = drag.yaw - dx * 0.005;
      pitch = clamp(drag.pitch + dy * 0.005, -1.4, 1.4);
    }
    request();
  }
  viewport.onpointermove = move;
  viewport.onpointerup = (e) => {
    if (e.pointerId !== drag?.pointer) return;
    move(e);
    const { id, moved, turn } = drag;
    drag = null;
    canvas.style.cursor = "";
    if (id === "resume" && !moved) {
      train.paused = false;
      previous = 0;
    } else if (id === "key") {
      const c = train.cab;
      if (moved) c.turn = turn;
      if (!moved || turn >= 0.5 !== c.unlocked) {
        train.turnKey();
        sound.click(0.6);
      }
    } else if (id === "lid") {
      const c = train.cab;
      train.setCover(
        moved ? (c.open ? c.angle > 0.73 : c.angle > 0.27) : !c.open,
      );
      sound.click(1);
    } else if (id && !moved) {
      activateControl(id);
    } else if (!id && !moved && (view === "front" || view === "outside"))
      center();
    refresh();
    request();
  };
  viewport.onlostpointercapture = viewport.onpointercancel = (e) => {
    if (e.pointerId !== drag?.pointer) return;
    cancelGesture();
    request();
  };
  for (const [id, dir] of [
    ["goA", 1],
    ["goB", -1],
  ]) {
    const b = $(id);
    let start;
    b.onpointerdown = (e) => {
      start = [foot, lateral];
      b.setPointerCapture(e.pointerId);
      held = dir;
      request();
    };
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        () => {
          held = 0;
        };
    b.onclick = (e) => {
      if (train.end) return;
      const moved =
        e.detail && start ? Math.hypot(foot - start[0], lateral - start[1]) : 0;
      if (moved < 0.85) {
        walk(dir * (0.85 - moved));
        request();
      }
    };
  }
  $("station").onchange = (e) => {
    const destination = e.target.value;
    if (!go(destination)) {
      $("station").value = location;
      feedback(
        destination === "platform"
          ? "到站並等車門全開後才能出月台"
          : "請先到月台再下穿堂層",
      );
    }
    canvas.focus();
  };
  $("stationDoor").onclick = () => {
    if (!train.station.arrived || train.moving) return;
    feedback(operateDoors());
    refresh();
    request();
  };
  $("exitStation").onclick = () => {
    if (!go("platform")) $("report").textContent = "列車到站並開門後才能出月台";
    request();
  };
  $("downConcourse").onclick = () => {
    if (!go(location === "concourse" ? "platform" : "concourse"))
      $("report").textContent = "請先到月台再下穿堂層";
    request();
  };
  $("turn").onclick = () => {
    yaw += Math.PI;
    request();
  };
  $("desk").onclick = () => {
    go(stationPositions[location] ? "salonA" : train.assignedEnd || facing());
    canvas.focus();
  };
  $("look").onclick = () => center();
  $("cabView").onchange = (e) => {
    center(e.target.value);
    canvas.focus();
  };
  $("effects").onchange = () => sound.enable();
  $("leave").onclick = leave;
  $("street").onclick = () => {
    const name = train.station.name;
    const query = encodeURIComponent(name + " 捷運");
    window.open(
      "https://www.google.com/maps/search/?api=1&query=" + query,
      "_blank",
      "noopener,noreferrer",
    );
  };
  dialog.oncancel = (e) => {
    e.preventDefault();
    leave();
  };
  function suspend() {
    sound.silence();
    if (!dialog.open) return;
    ops.quiet();
    clearInput();
    request();
    if (
      train.moving ||
      train.service ||
      transfer ||
      train.scheduledArrival != null
    ) {
      train.paused = true;
      refresh();
      request();
    }
  }
  $("guide").onclick = () => {
    suspend();
    $("instructions").showModal();
  };
  $("instructions").addEventListener("close", request);
  window.addEventListener("blur", suspend);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
    else request();
  });
  dialog.addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      /SELECT|INPUT/.test(e.target.tagName)
    )
      return;
    const k = e.key.toLowerCase();
    if (train.end && !train.paused) {
      // EB takes priority over camera and controller gestures. A later
      // pointerup must not replay a lever command, even once stopped.
      if (k === " " && train.ready && e.target.tagName !== "BUTTON") {
        e.preventDefault();
        if (e.repeat) return;
        cancelGesture();
        commandLever(-4);
        request();
        return;
      }
      if (drag) return;
      if (k === "v") {
        center(view === "front" ? "seat" : "front");
        return;
      }
      if (!train.ready) return;
      const action = { h: "horn", o: "door", m: "mode", r: "reset" }[k];
      const step = { arrowup: 1, arrowdown: -1 }[k];
      if (!action && !step && k !== "n") return;
      e.preventDefault();
      if (e.repeat) return;
      sound.enable();
      if (action) activateControl(action);
      else
        commandLever(
          k === "n" || (train.notch === -4 && step > 0)
            ? 0
            : train.notch + step,
        );
      request();
      return;
    }
    if (
      !train.end &&
      (k.startsWith("arrow") || ["w", "s", "a", "d"].includes(k))
    ) {
      e.preventDefault();
      keys.add(k);
      request();
      return;
    }
    if (!train.end && k === "v") {
      center();
      return;
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  new ResizeObserver(resize).observe(viewport);
  return { enter };
}
