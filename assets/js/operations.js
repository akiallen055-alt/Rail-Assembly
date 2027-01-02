// Settings are deliberately separate from the live simulation. Opening this
// dialog never starts a new run, and changing the weather cannot reset a score.
function journeyControls({
  software,
  start,
  leave,
  active,
  pause,
  resume,
  lever,
  action,
  arm,
  switchView,
  transfer,
  setPlatformLayout,
  request,
  look,
  qualityChanged,
}) {
  const menu = $("journeys"),
    ride = $("ride");
  const games = [...menu.querySelectorAll("[data-game]")];
  const last = routeStops.length - 1;
  const settings = [
    "departure",
    "direction",
    "startTime",
    "weather",
    "dayCycle",
    "protect",
    "voice",
    "tutorial",
    "showFps",
    "performance",
    "effects",
    "platformLayout",
  ];
  let mode = "free",
    savedCount = 0,
    lastCall = "",
    lastFault,
    coach,
    lastHour,
    previousClock = 0;
  let lastFrame = 0,
    frames = 0,
    powerSave = false,
    pendingInstall;
  let padButtons = [],
    padConnected = false,
    captionTimer;
  const key = "railLab.v5.";
  function read(field, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key + field)) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function write(field, value) {
    try {
      localStorage.setItem(key + field, JSON.stringify(value));
    } catch {
      $("appNote").textContent = "無法寫入本機儲存空間，成績僅保留於本次使用。";
    }
  }
  const text = (id, value) => {
    if ($(id).textContent !== value) $(id).textContent = value;
  };
  const button = (id, on) => $(id).setAttribute("aria-pressed", String(on));
  const prefs = read("settings", {});
  const history = read("history", []);
  const records = Array.isArray(history)
    ? history
        .filter(
          (r) =>
            r &&
            typeof r.score === "number" &&
            typeof r.error === "number" &&
            typeof r.delay === "number" &&
            typeof r.overspeedSeconds === "number",
        )
        .slice(-200)
    : [];
  const savedValue = (id) =>
    $(id).type === "checkbox" ? $(id).checked : $(id).value;
  const save = () =>
    write(
      "settings",
      Object.fromEntries([
        ...settings.map((id) => [id, savedValue(id)]),
        ["mode", mode],
      ]),
    );
  routeStops.forEach((name, i) =>
    $("departure").add(new Option(name, String(i))),
  );
  for (const id of settings) {
    const el = $(id);
    if (prefs[id] != null) {
      if (el.type === "checkbox") el.checked = !!prefs[id];
      else if (
        el.tagName !== "SELECT" ||
        [...el.options].some((o) => o.value === prefs[id])
      )
        el.value = prefs[id];
    }
    el.addEventListener("change", () => {
      if (id === "direction" || id === "departure") configure(mode, id);
      if (id === "voice" && !el.checked) quiet();
      if (id === "tutorial" && ride.open) coach = el.checked;
      save();
    });
  }
  function configure(id, source = "") {
    mode = id;
    games.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.game === id)),
    );
    const service = id === "service",
      guest = id === "passenger";
    $("tripOptions").hidden = id === "maintenance";
    $("departure").disabled = service;
    $("protect").disabled = guest;
    $("tutorial").disabled = guest;
    let origin = +$("departure").value;
    let reverse = $("direction").value === "A";
    if (service) $("departure").value = reverse ? last : 0;
    else if (id !== "free" && origin === (reverse ? 0 : last)) {
      if (source === "direction") $("departure").value = reverse ? last : 0;
      else $("direction").value = reverse ? "B" : "A";
    }
    origin = +$("departure").value;
    reverse = $("direction").value === "A";
    const end = reverse ? 0 : last;
    const n = id === "free" ? last + 1 : Math.abs(origin - end);
    text(
      "itinerary",
      stopName(origin) +
        "  →  " +
        (id === "free"
          ? stopName(origin + (reverse ? -1 : 1)) + "  ·  循環"
          : stopName(end) + "  ·  " + n + " 站") +
        "  /  " +
        (n * 0.5).toFixed(1) +
        " km" +
        (guest ? "　自動開門，下車後等候您返回" : ""),
    );
    text(
      "startTrip",
      id === "maintenance"
        ? "前往維修教學 →"
        : ride.open
          ? "重新發車 →"
          : "開始行程 →",
    );
  }
  games.forEach((b) => (b.onclick = () => configure(b.dataset.game)));
  configure(
    games.some((b) => b.dataset.game === prefs.mode) ? prefs.mode : "free",
  );
  function options() {
    const [h, m] = ($("startTime").value || "16:30").split(":").map(Number);
    return {
      mode,
      station: +$("departure").value,
      end: $("direction").value,
      weather: $("weather").value,
      atp: mode === "passenger" || $("protect").checked,
      hour: h + m / 60,
      cycle: $("dayCycle").checked,
      tutorial: $("tutorial").checked,
    };
  }
  function offset(m) {
    return Math.abs(m) < 0.005
      ? "對標"
      : (m > 0 ? "停過 " : "停早 ") + Math.abs(m).toFixed(2) + " m";
  }
  function delay(s) {
    return Math.abs(s) < 0.5
      ? "準點"
      : (s > 0 ? "晚 " : "早 ") + Math.abs(s).toFixed(1) + " s";
  }
  function timetable(t) {
    // The timetable always uses operating seconds. Accelerated sunlight
    // only affects the scenery, never the score or published running time.
    $("schedule").hidden = !t || t.scenario === "free";
    if ($("schedule").hidden) return;
    const body = $("timeRows");
    body.replaceChildren();
    const departure = t.firstDeparture ?? t.clock;
    const time = (seconds) =>
      new Date(Math.round(t.startHour * 3600 + seconds - departure) * 1000)
        .toISOString()
        .slice(11, 19);
    const stopCount = Math.abs(t.terminal - t.origin);
    for (let n = 0; n <= stopCount; n++) {
      const index = t.origin + n * t.direction;
      const arrival =
        departure + n * (t.runSeconds + t.dwellSeconds) - t.dwellSeconds;
      const entry =
        t.history[n - 1] ??
        (t.service?.entry?.index === index ? t.service.entry : null);
      const row = body.insertRow();
      if (entry?.missed) row.className = "failed";
      for (const value of [
        stopName(index),
        n ? time(arrival) : "起點",
        n === stopCount ? "終點" : time(arrival + t.dwellSeconds),
        entry?.missed ? "通過" : entry ? time(entry.arrival) : "—",
        entry?.boarding != null
          ? entry.alighting + " / " + entry.boarding
          : "—",
      ])
        row.insertCell().textContent = value;
    }
  }
  function table() {
    const local = $("recordScope").value === "all";
    const rows = local ? records : active()?.history || [];
    timetable(local ? null : active());
    const count = rows.length;
    const avg = rows.reduce((sum, r) => sum + r.score, 0) / count;
    const punctual = rows.filter((r) => !r.missed && r.onTime).length / count;
    const perfect = rows.filter((r) => !r.missed && r.precision).length;
    text(
      "summary",
      count
        ? count +
            " 站　平均 " +
            avg.toFixed(1) +
            " 分　準點率 " +
            Math.round(punctual * 100) +
            "%　精準 " +
            perfect +
            " 站"
        : "還沒有停站紀錄",
    );
    $("clearHistory").hidden = !local || records.length === 0;
    const body = $("scoreRows");
    body.replaceChildren();
    for (const r of [...rows].reverse()) {
      const tr = body.insertRow();
      for (const value of [
        r.name + (r.auto ? " · ATO" : ""),
        r.score,
        r.missed ? "通過未停" : offset(r.error),
        r.overspeedSeconds.toFixed(1) + " s",
        delay(r.delay),
      ])
        tr.insertCell().textContent = value;
      if (r.missed || !r.score) tr.className = "failed";
      const detail = document.createElement("small");
      detail.textContent = [r.modeLabel, r.date].filter(Boolean).join(" · ");
      tr.cells[0].append(detail);
    }
  }
  function record(t) {
    if (savedCount === t.history.length) return;
    for (const entry of t.history.slice(savedCount)) {
      records.push({
        ...entry,
        date: new Date().toLocaleDateString("zh-TW"),
        modeLabel: games
          .find((b) => b.dataset.game === t.scenario)
          ?.querySelector("b").textContent,
      });
    }
    savedCount = t.history.length;
    records.splice(0, Math.max(0, records.length - 200));
    write("history", records);
  }
  function pane(scores) {
    button("setupTab", !scores);
    button("recordsTab", scores);
    $("recordsPane").hidden = !scores;
    $("setupPane").hidden = scores;
    $("startTrip").hidden = scores;
    $("resumeTrip").hidden = !ride.open && !scores;
    text("resumeTrip", ride.open ? "繼續行程" : "回組立台");
    if (scores) table();
    menu.scrollTop = 0;
  }
  function show(scores = false) {
    if (ride.open) {
      pause();
      record(active());
    }
    $("street").hidden = !ride.open;
    $("recordScope").value = ride.open ? "run" : "all";
    $("recordScope").options[0].disabled = !ride.open;
    configure(mode);
    detectPad();
    pane(scores);
    menu.showModal();
  }
  function applyQuality(t) {
    const setting = $("performance").value;
    t.lowPower =
      setting === "low" ||
      (setting === "auto" &&
        (software ||
          powerSave ||
          navigator.deviceMemory <= 4 ||
          navigator.hardwareConcurrency <= 4));
    qualityChanged(t.lowPower);
  }
  function close() {
    menu.close();
    if (ride.open) {
      const t = active();
      t.weather = $("weather").value;
      t.cycle = $("dayCycle").checked;
      t.atp = t.scenario === "passenger" || $("protect").checked;
      if (!$("tutorial").checked) coach = false;
      applyQuality(t);
      resume();
    }
  }
  $("gameMenu").disabled = false;
  $("gameMenu").onclick = $("journeyMenu").onclick = () => show();
  $("setupTab").onclick = () => pane(false);
  $("recordsTab").onclick = () => pane(true);
  $("results").onclick = () => show(true);
  $("recordScope").onchange = table;
  $("clearHistory").onclick = () => {
    if (!confirm("清除這台裝置上的所有歷史成績？本次行程不受影響。")) return;
    records.length = 0;
    write("history", records);
    table();
  };
  $("closeJourneys").onclick = $("resumeTrip").onclick = close;
  menu.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  $("startTrip").onclick = () => {
    if (
      ride.open &&
      !active().finished &&
      (active().leg || active().service) &&
      !confirm("結束目前行程？未完成的停站不會計分。")
    )
      return;
    save();
    menu.close();
    if (mode === "maintenance") {
      if (ride.open) leave(true);
      $("maintenance").click();
      $("maintenance").scrollIntoView({ block: "nearest" });
    } else start(options());
  };
  $("fullscreen").hidden = !document.fullscreenEnabled;
  $("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      text("appNote", "這個瀏覽器目前無法切換全螢幕。");
    }
  };
  document.addEventListener("fullscreenchange", () =>
    text("fullscreen", document.fullscreenElement ? "退出全螢幕" : "全螢幕"),
  );
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    pendingInstall = e;
    $("install").hidden = false;
  });
  $("install").onclick = async () => {
    if (!pendingInstall) return;
    await pendingInstall.prompt();
    pendingInstall = null;
    $("install").hidden = true;
  };
  if (location.protocol === "https:")
    text(
      "appNote",
      "安裝：使用瀏覽器選單或分享 → 加入主畫面。廣播依裝置語音提供。",
    );
  // Announce once per approach and actual arrival. Captions also work on
  // devices without a speech engine or with a missing local voice.
  function quiet() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    clearTimeout(captionTimer);
    $("caption").hidden = true;
  }
  function callStop(t) {
    const station = t.station;
    const arrival = !!t.service && station.arrived;
    if (
      !arrival &&
      !(t.leg && t.nextStopDistance > 0 && t.nextStopDistance < 175)
    )
      return;
    const event = [station.index, t.history.length, arrival].join();
    if (lastCall === event) return;
    lastCall = event;
    quiet();
    const side = t.platformSide === "left";
    const name = station.name;
    const zh = arrival
      ? "抵達 " + name + "，" + (side ? "左" : "右") + "側開門"
      : "下一站，" + name;
    const en = arrival
      ? "Arriving at " +
        name +
        ". Doors on the " +
        (side ? "left" : "right") +
        "."
      : "Next stop, " + name;
    text("caption", zh + " · " + en);
    $("caption").hidden = false;
    captionTimer = setTimeout(() => ($("caption").hidden = true), 5400);
    if (
      !$("voice").checked ||
      !window.speechSynthesis ||
      !window.SpeechSynthesisUtterance
    )
      return;
    for (const [lang, line] of [
      ["zh-TW", zh],
      ["en-US", en],
    ]) {
      const voice = new SpeechSynthesisUtterance(
        line.replace(name, name.replace("/", " · ").split("").join(" ")),
      );
      voice.lang = lang;
      voice.volume = t.controls.volume / 10;
      const local = window.speechSynthesis
        .getVoices()
        .find((v) => v.localService && v.lang === lang);
      if (local) voice.voice = local;
      window.speechSynthesis.speak(voice);
    }
  }
  function expand(value) {
    $("toggleLever").setAttribute("aria-expanded", String(value));
    $("touchPanel").hidden = !value;
    text("toggleLever", value ? "收起" : "主控桿");
  }
  $("toggleLever").onclick = () => expand($("touchPanel").hidden);
  $("touchLever").oninput = (e) => lever(+e.target.value);
  $("emergency").onclick = () => lever(-4);
  $("coast").onclick = () => lever(0);
  $("arm").onclick = arm;
  $("skipCoach").onclick = () => {
    coach = false;
    $("coaching").hidden = true;
  };
  for (const [id, command] of Object.entries({
    doorAction: "door",
    ato: "mode",
    wipe: "wiper",
    repair: "reset",
  }))
    $(id).onclick = () => action(command);
  for (const id of [
    "stairs",
    "elevatorCall",
    "elevatorRide",
    "escalator",
    "tapCard",
  ])
    $(id).onclick = () => transfer(id);
  const platformLayout = $("platformLayout");
  const requestedLayout = new URLSearchParams(location.search).get("platform");
  if ([...platformLayout.options].some((o) => o.value === requestedLayout))
    platformLayout.value = requestedLayout;
  platformLayout.onchange = () => {
    setPlatformLayout(platformLayout.value);
    $("cv").focus({ preventScroll: true });
  };
  function begin(t, o) {
    quiet();
    savedCount = frames = lastFrame = previousClock = 0;
    padButtons = [];
    lastCall = "";
    lastFault = null;
    coach = !!o?.tutorial && t.scenario !== "passenger";
    t.startHour = t.hour = lastHour = o?.hour ?? options().hour;
    t.cycle = o?.cycle ?? $("dayCycle").checked;
    expand(false);
    applyQuality(t);
    detectPad();
  }
  function progress(t) {
    if (t.fault) return t.fault.action;
    if (t.atpActive) return "ATP 已介入，待速度降至限制內再牽引";
    if (!t.cab.unlocked) return "1 / 6　轉動左側鑰匙，或展開前窗主控桿";
    if (!t.ready) return "2 / 6　向上掀開綠色蓋板，解鎖主控桿";
    if (t.service) {
      if (t.service.phase === "open")
        return "5 / 6　按 O 或「開門」讓乘客上下車";
      return "6 / 6　待乘降完成，按 O 關門並確認鎖閉";
    }
    if (t.leg) return "4 / 6　紅圈為限速，照 B3 預測減速，在 0 m 停車";
    if (t.controls.mode === "auto")
      return "3 / 6　自動行車已就緒，推至任一 P 段發車";
    return "3 / 6　推到 P1 發車；先按 M 可讓 ATO 自動停車";
  }

  function serviceStatus(t, opening, closing) {
    if (t.fault) return t.fault.title + " · " + t.fault.action;
    if (t.doorWarning > 0)
      return "即將關門 · " + t.doorWarning.toFixed(1) + " s";
    if (closing)
      return "關門中 · " + Math.round((1 - t.doorProgress) * 100) + "%";
    if (opening) return "開門中 · " + Math.round(t.doorProgress * 100) + "%";
    if (t.finished) {
      if (t.result?.missed)
        return t.moving ? "越過終點 · 緊急制動中" : "終點未停 · 行程結束";
      return "抵達終點 · " + t.served + " 站完成";
    }
    switch (t.service?.phase) {
      case "exchange":
        return (
          "上下客 " +
          Math.ceil((1 - t.exchangeProgress) * t.exchangeSeconds) +
          " s"
        );
      case "close":
        if (t.inDoorway) return "列車等候中，請離開門口";
        if (t.onPlatform) return "列車等候中，請回車廂";
        return "乘降完成 · 請關門";
      case "locking":
        return "確認鎖閉中";
      case "open":
        return (
          offset(t.service.entry.error) +
          " · " +
          (t.platformSide === "left" ? "左" : "右") +
          "側"
        );
      default:
        return t.doorsLocked ? "車門鎖閉" : "車門開啟";
    }
  }

  function refresh(t, view, place, busy) {
    record(t);
    const walk = view === "saloon";
    const remote = !!t.end && (view === "front" || view === "outside");
    const monitor = walk && !!t.end && (t.moving || t.notch === -4);
    $("controller").hidden = (!remote && !monitor) || t.paused;
    $("controller").classList.toggle("monitor", monitor);
    $("stationTools").hidden = !t.onPlatform || busy || t.paused;
    $("ticketMachine").hidden = place !== "concourse";
    $("tapCard").hidden = place !== "concourse";
    const phase = t.service?.phase;
    if (t.served) coach = false;
    $("coaching").hidden = walk || !t.end || !coach || t.paused || !!t.fault;
    if (!$("coaching").hidden) text("stepHelp", progress(t));
    if (t.end) {
      $("arm").hidden = t.ready;
      text("arm", t.cab.unlocked ? "掀蓋" : "轉鑰匙");
      for (const id of ["handleTrack", "coast", "ato", "wipe"])
        $(id).hidden = !t.ready;
      $("emergency").disabled = !t.ready;
      $("touchLever").disabled = t.notch === -4 || t.atpActive;
      $("touchLever").value = Math.max(-3, t.notch);
      $("touchLever").setAttribute("aria-valuetext", t.mode);
      button("ato", t.controls.mode === "auto");
      button("wipe", t.controls.wiper);
      const diff = t.brakingDistance - t.nextStopDistance;
      $("stopPrediction").hidden = !t.leg;
      if (t.leg) {
        text(
          "stopPrediction",
          "B3 煞距 " + t.brakingDistance.toFixed(1) + " m · " + offset(diff),
        );
        $("stopPrediction").classList.toggle("overshoot", diff > 0.5);
      }
      const d = t.scheduleDelta;
      const due =
        t.scheduledArrival == null
          ? "待發車"
          : phase || t.finished
            ? delay(d)
            : d <= 0
              ? "距表定 " + Math.ceil(-d) + " s"
              : "誤點 " + Math.ceil(d) + " s";
      text(
        "telemetry",
        (t.atpActive ? "ATP 制動" : t.atp ? "ATP" : "手控") +
          " · " +
          t.grade.toFixed(1) +
          "‰ · " +
          t.passengers +
          " 人 · " +
          due,
      );
    }
    const door = t.controls.door !== "closed";
    const opening = door && t.doorProgress < 1;
    const closing = !door && !t.doorsLocked && !t.fault;
    const lock = phase === "locking",
      exchange = phase === "exchange";
    const canDoor =
      t.end &&
      !walk &&
      t.station.arrived &&
      !t.moving &&
      !t.finished &&
      !t.paused;
    $("doorAction").hidden = !canDoor;
    $("doorAction").disabled =
      opening || closing || exchange || (!t.fault && lock);
    text(
      "doorAction",
      t.doorWarning
        ? "警示中"
        : closing
          ? "關門中"
          : opening
            ? "開門中"
            : door
              ? "關門"
              : "開門",
    );
    $("results").hidden = !t.finished;
    $("repair").hidden = !t.fault || !t.end;
    $("serviceLine").hidden =
      t.paused ||
      busy ||
      !(canDoor || t.finished || t.fault || phase || opening || closing);
    $("serviceLine").classList.toggle("incident", !!t.fault || closing);
    text("dispatch", serviceStatus(t, opening, closing));
    if (!t.paused) callStop(t);
    const warning = t.fault || t.atpActive;
    const alarm = warning && lastFault !== warning;
    lastFault = warning;
    return alarm;
  }
  function frame(t, now) {
    lastHour =
      (lastHour + ((t.clock - previousClock) * (t.cycle ? 60 : 1)) / 3600) % 24;
    t.hour = lastHour;
    previousClock = t.clock;
    $("fps").hidden = !$("showFps").checked;
    if (!lastFrame || t.paused) {
      frames = 0;
      lastFrame = now;
    }
    if (now - lastFrame >= 1000) {
      text(
        "fps",
        Math.round((1000 * frames) / (now - lastFrame)) +
          " FPS · " +
          (t.lowPower ? "省電" : "標準"),
      );
      frames = 0;
      lastFrame = now;
    }
    frames++;
  }
  function gamepad() {
    try {
      return [...(navigator.getGamepads?.() || [])].find(
        (g) => g?.connected && g.mapping === "standard",
      );
    } catch {
      return null;
    }
  }
  function detectPad() {
    padConnected = !!gamepad();
    text(
      "gamepad",
      padConnected
        ? "手把已連接 · A 鑰匙／門，LB／RB 換段，B 急停，Y 自動"
        : "支援標準手把 · 連接後按任一鍵，操作方式見乘車說明。",
    );
  }
  for (const event of ["gamepadconnected", "gamepaddisconnected"])
    window.addEventListener(event, () => {
      detectPad();
      padButtons = [];
      request();
    });
  function poll(t, dt) {
    if (!padConnected) return false;
    const p = gamepad();
    if (!p) {
      detectPad();
      return false;
    }
    const down = p.buttons.map((b) => b.pressed);
    const pressed = down.map((value, i) => value && !padButtons[i]);
    padButtons = down;
    if (pressed[9]) t.paused ? resume() : pause();
    if (t.paused) return true;
    if (pressed[12]) switchView();
    const axis = (i) => (Math.abs(p.axes[i]) > 0.16 ? p.axes[i] : 0);
    look(-axis(2) * dt * 2.4, axis(3) * dt * 1.65);
    if (t.end) {
      if (pressed[1]) lever(-4);
      else if (pressed[0]) t.ready ? action("door") : arm();
      else if (pressed[13]) lever(0);
      else if (pressed[5]) lever(t.notch === -4 ? 0 : t.notch + 1);
      else if (pressed[4]) lever(t.notch - 1);
      else if (pressed[2]) action("horn");
      else if (pressed[3]) action("mode");
      else if (pressed[8]) action("reset");
    }
    return true;
  }
  return {
    begin,
    quiet,
    refresh,
    frame,
    poll,
    record,
    slow(t) {
      if ($("performance").value === "auto" && !t.lowPower) {
        powerSave = true;
        applyQuality(t);
      }
    },
    continuous(t) {
      return (
        !t.paused &&
        (t.cycle ||
          t.weather === "rain" ||
          !!t.service ||
          (t.scheduledArrival != null && !t.finished) ||
          $("showFps").checked)
      );
    },
  };
}

if (/^https?:$/.test(location.protocol)) {
  for (const link of document.querySelectorAll("link[data-href]"))
    link.href = link.dataset.href;
}
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    $("appNote").textContent = "目前無法離線快取，仍可連線使用。";
  });
}
