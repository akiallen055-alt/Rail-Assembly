// Project the horizontal camera axes onto the clear space between the poles.
function walkAisle(x, y, yaw, forward, right, limit) {
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  return [
    clamp(x - forward * cos + right * sin, -limit, limit),
    clamp(y + forward * sin + right * cos, -0.42, 0.42),
  ];
}

// A kilometre of reverse curves, with minimum curvature at the stations.
// Integrate dx/ds ≈ 1 - (dy/ds)^2/2 to keep speed uniform to within 0.1%.
function trackFrame(s, lateral = 0) {
  const k = Math.PI / 500,
    slope = 0.27;
  const dy = slope * Math.cos(k * s);
  const yaw = Math.atan2(dy, 1 - (dy * dy) / 2);
  return {
    x:
      s -
      ((slope * slope) / 4) * (s + Math.sin(2 * k * s) / (2 * k)) -
      lateral * Math.sin(yaw),
    y: (slope / k) * Math.sin(k * s) + lateral * Math.cos(yaw),
    yaw,
  };
}

// Use one route order for the platform, saloon map and cab displays.
const routeStops = [
  "G19/A15",
  "G18",
  "G17",
  "G16",
  "G15a",
  "G15",
  "G14",
  "G13",
  "G12",
  "G11",
  "G10",
  "G09",
  "G08",
  "G07",
  "G06",
  "G05",
  "G04",
  "G03",
  "G02",
  "G01",
];
function stopName(index) {
  const n = routeStops.length;
  return routeStops[((index % n) + n) % n];
}

// One combined master controller. Positive notches are traction, zero
// coasts, negative notches build brake pressure, and the last detent is EB.
function newJourney(options = {}) {
  const scenario = options.mode ?? "free";
  const finite = scenario !== "free";
  const passenger = scenario === "passenger";
  const last = routeStops.length - 1;
  const origin = clamp(
    Math.round(options.station ?? (finite && options.end === "A" ? last : 0)),
    0,
    last,
  );
  const initialEnd =
    finite && (origin === 0 || origin === last)
      ? origin === 0
        ? "B"
        : "A"
      : (options.end ?? (finite ? "B" : "A"));
  const weather = options.weather ?? "clear";
  const grip = { rain: 0.84, fog: 0.93, cloudy: 0.98, clear: 1 };
  const runSeconds = Math.round(52 + 22 * (1 - (grip[weather] ?? 1)));
  const openSeconds = 2.5,
    warningSeconds = 1.5,
    closeSeconds = 3;
  const timeLeft = (dt, duration) => (dt - duration > 1e-9 ? dt - duration : 0);
  const exchangeSeconds = passenger ? 13 : scenario === "service" ? 11 : 5;
  // A driver gets a little time to operate the controls. The passenger
  // programme dispatches automatically as soon as the doors are locked.
  const dwellSeconds =
    openSeconds +
    exchangeSeconds +
    warningSeconds +
    closeSeconds +
    (passenger ? 0 : 2);
  const desk = () => ({
    unlocked: false,
    turn: 0,
    open: false,
    angle: 0,
    held: false,
  });
  const train = {
    scenario,
    origin,
    assignedEnd: finite ? initialEnd : null,
    runSeconds,
    dwellSeconds,
    firstDeparture: null,
    weather,
    atp: options.atp ?? finite,
    atpActive: false,
    passengers: clamp(Math.round(options.passengers ?? 54), 0, 280),
    exchangeSeconds,
    exchangeProgress: 0,
    originServed: false,
    onPlatform: false,
    inDoorway: false,
    service: null,
    history: [],
    finished: false,
    fault: null,
    departureTime: null,
    scheduledArrival: null,
    A: desk(),
    B: desk(),
    end: null,
    speed: 0,
    position: origin * 500,
    notch: 0,
    effort: 0,
    pressure: 0,
    acceleration: 0,
    pitch: 0,
    roll: 0,
    paused: false,
    clock: 0,
    doorProgress: 0,
    doorWarning: 0,
    doorSide: "closed",
    autoStop: null,
    leg: null,
    result: null,
    served: 0,
    controls: {
      comm: 3,
      volume: 5,
      alarm: false,
      lights: false,
      wiper: false,
      demister: false,
      door: "closed",
      mode: passenger ? "auto" : "manual",
      direction: initialEnd === "B" ? "reverse" : "forward",
      reset: false,
      confirm: false,
      horn: false,
      power: true,
      standby: false,
    },
    get cab() {
      return this[this.end];
    },
    get moving() {
      return this.speed > 0 || this.notch > 0;
    },
    get ready() {
      return (
        passenger ||
        (!!this.cab?.open && !this.cab.held && this.cab.angle === 1)
      );
    },
    get mode() {
      if (this.paused) return "已暫停";
      if (this.notch === -4) return "緊急制動";
      if (this.atpActive) return "ATP 制動";
      if (this.notch === 0) return this.speed ? "惰行" : "停車";
      return (this.notch > 0 ? "牽引 P" : "制動 B") + Math.abs(this.notch);
    },
    get direction() {
      // Leaving a desk changes the viewpoint, not the train's route.
      return this.controls.direction === "reverse" ? 1 : -1;
    },
    get doorsLocked() {
      return (
        this.controls.door === "closed" &&
        !this.doorWarning &&
        !this.doorProgress &&
        this.fault?.id !== "door"
      );
    },
    get doorwayBlocked() {
      return this.inDoorway || this.onPlatform;
    },
    get platformSide() {
      return this.direction === 1 ? "right" : "left";
    },
    get terminal() {
      return this.direction === 1 ? last : 0;
    },
    get tractionLock() {
      if (this.finished) return "本次行程已結束";
      if (this.fault) return this.fault.title;
      if (this.atpActive) return "ATP 自動制動";
      if (!this.controls.power) return "主電源關閉";
      if (this.inDoorway) return "請先離開車門通道";
      if (this.onPlatform) return "請先回到車廂";
      if (this.service?.phase === "open") return "到站・請開啟月台側車門";
      if (this.service?.phase === "exchange") return "乘客上下車中";
      if (this.service?.phase === "close") return "請關閉車門";
      if (!this.doorsLocked) return "車門未鎖閉";
      if (this.controls.alarm) return "警報未復位";
      if (
        finite &&
        !this.leg &&
        Math.abs(this.position - this.terminal * 500) <= 12
      )
        return "已在端站・請換端";
      return "";
    },
    // Simulated grades alternate between stations. Positive means uphill
    // relative to the active cab, not to the route's world coordinate.
    get grade() {
      return this.direction * 8 * Math.sin((Math.PI * this.position) / 500);
    },
    get performanceFactor() {
      // Two-car reference mass (tonnes) with 75 kg per passenger.
      return ((grip[this.weather] ?? 1) * 72) / (68 + this.passengers * 0.075);
    },
    get brakingDistance() {
      // Approximate B3 run-out, including cylinder fill and mean drag.
      const v = this.speed;
      const fill = Math.max(0, 0.75 - this.pressure) / 0.68;
      const decel =
        1.69 * 0.75 * this.performanceFactor +
        this.grade * 0.00981 +
        0.028 +
        0.001 * v +
        0.00018 * v * v;
      return (v * fill * fill * 0.68) / 1.5 + (v * v) / (2 * decel);
    },
    get scheduleDelta() {
      if (this.service?.entry) return this.service.entry.delay;
      if (this.finished) return this.result?.delay ?? 0;
      return this.scheduledArrival == null
        ? 0
        : this.clock - this.scheduledArrival;
    },
    get speedLimit() {
      // A lower speed board on the high-curvature middle of each interval.
      return Math.abs(Math.sin((this.position * Math.PI) / 500)) > 0.82
        ? 65
        : 80;
    },
    get targetSpeed() {
      if ((this.tractionLock && !this.atpActive) || this.notch === -4) return 0;
      const d = this.nextStopDistance;
      // Warn before the speed board rather than on the first overspeed frame.
      const offset = (((this.position * this.direction) % 500) + 500) % 500;
      const curve = (Math.asin(0.82) * 500) / Math.PI;
      const decel = 0.87 * this.performanceFactor + this.grade * 0.00981;
      const allowed = (remaining, final) =>
        3.6 *
        Math.sqrt(
          (final / 3.6) ** 2 +
            2 * decel * Math.max(0, remaining - this.speed * 0.7),
        );
      return Math.min(
        this.speedLimit,
        Math.round(allowed(d, 0)),
        offset < curve ? Math.round(allowed(curve - offset, 65)) : 80,
      );
    },
    get nextStopDistance() {
      if (this.service?.entry) return -this.service.entry.error;
      if (this.finished) return 0;
      const x = this.position * this.direction;
      return this.leg
        ? this.leg.stop - x
        : (Math.floor((x + 12) / 500) + 1) * 500 - x;
    },
    get station() {
      const x = this.position * this.direction;
      const nearest = Math.round(x / 500);
      const arrived = Math.abs(x - nearest * 500) <= 12 && !this.speed;
      const target = this.finished
        ? this.result.index * this.direction
        : arrived
          ? nearest
          : this.leg
            ? this.leg.stop / 500
            : Math.floor(x / 500) + 1;
      return {
        index:
          (((target * this.direction) % routeStops.length) +
            routeStops.length) %
          routeStops.length,
        name: stopName(target * this.direction),
        arrived,
        remaining: Math.ceil(target * 500 - x),
      };
    },
    changeEnd(end) {
      if (passenger) return end == null;
      if (finite && end && end !== initialEnd) return false;
      if (this.moving) return false;
      if (end) {
        this.controls.direction = end === "B" ? "reverse" : "forward";
        if (this.leg && this.leg.direction !== this.direction) {
          this.leg = null;
          this.scheduledArrival = null;
        }
      }
      this.end = end;
      this.paused = false;
      this.resetController();
      return true;
    },
    resetController() {
      this.autoStop = null;
      this.atpActive = false;
      this.notch =
        this.pressure =
        this.effort =
        this.acceleration =
        this.pitch =
        this.roll =
          0;
    },
    turnKey() {
      const c = this.cab;
      if (!c || c.held || c.open || c.angle > 0 || this.moving) return;
      c.unlocked = !c.unlocked;
    },
    setCover(open) {
      const c = this.cab;
      if (!c || !c.unlocked || this.moving) return;
      c.open = open;
      c.held = false;
      this.resetController();
    },
    takeOver() {
      this.controls.mode = "manual";
      this.autoStop = null;
    },
    toggleMode() {
      if (this.controls.mode === "auto") {
        this.takeOver();
        return "手動駕駛";
      }
      if (this.moving) return "請先停穩再啟用自動行車";
      this.controls.mode = "auto";
      return "自動行車・推至 P 段發車";
    },
    beginLeg(stop) {
      this.firstDeparture ??= this.clock;
      this.departureTime = this.clock;
      this.scheduledArrival ??= this.clock + runSeconds;
      this.leg = {
        stop,
        direction: this.direction,
        overspeedSeconds: 0,
        speedPenalty: 0,
        emergency: false,
        interventions: 0,
        tripTest: scenario === "fault" && this.history.length % 2 === 0,
      };
      this.exchangeProgress = 0;
    },
    setLever(notch) {
      if (!this.ready || this.paused || (this.notch === -4 && this.speed > 0))
        return;
      if (
        (this.atpActive || (this.fault?.id === "traction" && this.speed > 0)) &&
        notch > -3
      )
        return;
      if (notch > 0 && (this.tractionLock || this.notch === -4)) return;
      const departing = !this.moving;
      this.notch = clamp(Math.round(notch), -4, 4);
      // An armed desk can pass through B/N on the way to P after a stop.
      // Only commands interrupting an active run are manual takeovers.
      if (this.autoStop !== null && this.notch <= 0) this.takeOver();
      if (this.notch > 0) {
        if (!this.leg) {
          const stop = this.position * this.direction + this.nextStopDistance;
          this.beginLeg(Math.round(stop / 500) * 500);
          this.result = null;
        }
        if (departing && this.controls.mode === "auto") {
          this.autoStop = this.leg.stop;
        }
      }
      if (this.leg && this.notch === -4) this.leg.emergency = true;
    },
    toggleDoors(side = "platform") {
      if (this.paused || this.moving || !this.station.arrived)
        return "請在站內停穩後再操作車門";
      if (!this.controls.power) return "請先開啟主電源";
      // Platforms are on world −Y. Facing cab B reverses the driver's left/right.
      const platform = this.platformSide;
      if (side !== "platform" && side !== platform) return "非月台側，禁止開門";
      if (this.controls.door !== "closed") {
        if (this.fault?.id === "door") return this.fault.action;
        if (this.doorProgress < 1) return "車門開啟中，請稍候";
        if (this.service?.phase === "exchange") return "乘客上下車中，請稍候";
        if (this.inDoorway) return "請先離開車門通道";
        if (this.onPlatform) return "請先回到車廂";
        this.controls.door = "closed";
        this.doorWarning = warningSeconds;
        if (this.service) this.service.phase = "locking";
        return "即將關門，請勿靠近車門";
      }
      if (this.doorWarning) return "即將關門，請勿靠近車門";
      if (this.doorProgress && this.fault?.id !== "door") return "車門關閉中";
      this.openDoors();
      return (platform === "left" ? "左" : "右") + "側月台開門";
    },
    openDoors() {
      this.doorWarning = 0;
      this.doorSide = this.controls.door = "left";
      // A player can open the doors before the first run. Animate this
      // exchange once without awarding a stop or starting the timetable.
      if (!this.service && this.firstDeparture == null && !this.originServed)
        this.service = { phase: "exchange", entry: null };
      if (this.service)
        this.service.phase = this.exchangeProgress === 1 ? "close" : "exchange";
    },
    resetFault() {
      if (!this.fault) return "目前無故障";
      if (this.fault.id === "traction" && (this.moving || this.notch !== 0))
        return this.fault.action;
      if (
        this.fault.id === "door" &&
        (this.doorProgress < 1 || this.controls.door === "closed")
      )
        return this.fault.action;
      const repaired = this.fault.id;
      this.fault = null;
      return repaired === "door"
        ? "門鎖已復位，請再次關門"
        : "牽引已復位，可重新發車";
    },
    setSupply(power, standby) {
      if (this.moving || !this.doorsLocked) return "請先停穩並關好車門";
      this.controls.power = power;
      this.controls.standby = !power && standby;
      this.resetController();
      return power ? "主電源接通" : standby ? "備用電源・牽引切斷" : "電源關閉";
    },
    recordStop(entry) {
      const precision = Math.abs(entry.error) <= 0.5;
      const onTime = Math.abs(entry.delay) <= 5;
      const deductions = {
        position: Math.round(Math.abs(entry.error) * 4),
        overspeed: Math.round(entry.speedPenalty),
        emergency: entry.emergency ? 30 : 0,
        schedule:
          scenario === "service"
            ? Math.ceil(Math.max(0, Math.abs(entry.delay) - 5))
            : 0,
      };
      const score =
        entry.missed || (scenario === "precision" && !precision)
          ? 0
          : Math.max(
              0,
              100 - Object.values(deductions).reduce((a, b) => a + b, 0),
            );
      this.result = { ...entry, score, precision, onTime, deductions };
      this.history.push(this.result);
      if (!entry.missed) this.served++;
      this.finished = entry.terminal;
      this.scheduledArrival += runSeconds + dwellSeconds;
    },
    updateService(dt) {
      const leg = this.leg;
      if (!leg) return;
      const d = this.nextStopDistance;
      const excess = this.speed * 3.6 - this.speedLimit;
      if (excess > 0) leg.overspeedSeconds += dt;
      leg.speedPenalty += Math.max(0, excess - 1) * dt * 0.42;
      if (d < -12 || (Math.abs(d) <= 12 && !this.moving)) {
        const missed = d < -12;
        const index = (leg.stop / 500) * this.direction;
        const entry = {
          index:
            ((index % routeStops.length) + routeStops.length) %
            routeStops.length,
          name: stopName(index),
          terminal: finite && index === this.terminal,
          error: -d,
          missed,
          auto: this.autoStop !== null,
          overspeedSeconds: leg.overspeedSeconds,
          speedPenalty: leg.speedPenalty,
          emergency: leg.emergency,
          interventions: leg.interventions,
          elapsed: this.clock - this.departureTime,
          arrival: this.clock,
          scheduled: this.scheduledArrival,
          delay: this.scheduleDelta,
        };
        this.autoStop = null;
        this.leg = null;
        if (missed) {
          this.recordStop(entry);
          this.takeOver();
          if (this.finished) this.notch = -4;
          else this.beginLeg(leg.stop + 500);
        } else {
          // A stop alone is not service. Keep its signed arrival error and
          // timetable snapshot until the doors have physically locked again.
          this.service = {
            phase: "open",
            entry,
            sensorTest: scenario === "fault" && this.history.length % 2 === 1,
          };
          if (passenger) this.toggleDoors();
        }
      }
    },
    serviceDoors(dt) {
      const s = this.service;
      // An obstruction cancels dispatch, even if the warning has ended.
      // Do not count another passenger exchange when reopening the doors.
      if (this.controls.door === "closed") {
        if (!this.doorProgress || this.fault?.id === "door") return;
        if (this.doorwayBlocked) this.openDoors();
      }
      // Each phase consumes its own part of this time step. Carry any
      // remainder forward; a slow frame must not skip a warning or add dwell.
      if (this.controls.door !== "closed") {
        const untilOpen = (1 - this.doorProgress) * openSeconds;
        if (dt + 1e-9 < untilOpen) {
          this.doorProgress += dt / openSeconds;
          return;
        }
        this.doorProgress = 1;
        dt = timeLeft(dt, untilOpen);
        if (s?.phase === "exchange") {
          const untilComplete =
            (1 - this.exchangeProgress) * this.exchangeSeconds;
          if (dt + 1e-9 < untilComplete) {
            this.exchangeProgress += dt / this.exchangeSeconds;
            return;
          }
          dt = timeLeft(dt, untilComplete);
          this.exchangeProgress = 1;
          s.phase = "close";
          const n = this.station.index;
          s.alighting = s.entry?.terminal
            ? this.passengers
            : Math.min(this.passengers, 5 + ((n * 7) % 16));
          s.boarding = s.entry?.terminal
            ? 0
            : Math.min(
                280 - this.passengers + s.alighting,
                8 + ((n * 11) % 19),
              );
          this.passengers += s.boarding - s.alighting;
        }
        if (!passenger || s?.phase !== "close" || this.doorwayBlocked) return;
        this.toggleDoors();
      }
      if (dt + 1e-9 < this.doorWarning) {
        this.doorWarning -= dt;
        return;
      }
      dt = timeLeft(dt, this.doorWarning);
      this.doorWarning = 0;
      this.doorProgress = Math.max(0, this.doorProgress - dt / closeSeconds);
      if (s?.sensorTest && this.doorProgress <= 0.3 + 1e-9) {
        s.sensorTest = false;
        this.fault = {
          id: "door",
          title: "門鎖訊號異常",
          action: "重新開門，等門全開後按復位",
        };
        this.doorProgress = 0.3;
        return;
      }
      if (this.doorProgress > 1e-9) return;
      this.doorProgress = 0;
      this.doorSide = "closed";
      if (s?.phase === "locking") {
        if (s.entry)
          this.recordStop({
            ...s.entry,
            boarding: s.boarding,
            alighting: s.alighting,
            passengers: this.passengers,
          });
        else this.originServed = true;
        this.service = null;
        if (passenger && !this.doorwayBlocked) {
          if (this.finished) this.toggleDoors();
          else this.setLever(1);
        }
      }
    },
    tick(dt, reduced = false) {
      if (this.paused) return;
      for (const c of [this.A, this.B]) {
        const step = reduced ? 1 : dt;
        c.turn = clamp(c.turn + (c.unlocked ? 1 : -1) * step * 5, 0, 1);
        if (!c.held)
          c.angle = clamp(c.angle + (c.open ? 1 : -1) * step * 1.75, 0, 1);
      }
      // Advance the platform and timetable with the same substeps as the
      // train, including when no cab is occupied or the frame rate drops.
      for (let remaining = dt; remaining > 1e-9;) {
        // End the step exactly at lock before the automatic train can
        // depart. Reduced motion only affects the key and cover animations.
        const toLock =
          this.controls.door === "closed" && this.doorProgress
            ? this.doorWarning + this.doorProgress * closeSeconds
            : Infinity;
        const step = Math.min(remaining, 0.02, toLock);
        remaining -= step;
        this.clock += step;
        const service = this.service;
        if (this.ready) this.integrate(step);
        // A service opened by this step's arrival starts at the step's end.
        if (this.service === service) this.serviceDoors(step);
      }
    },
    integrate(dt) {
      const v = this.speed;
      const factor = this.performanceFactor;
      const slope = this.grade * 0.00981;
      if (this.leg?.tripTest && this.nextStopDistance <= 340) {
        this.leg.tripTest = false;
        this.fault = {
          id: "traction",
          title: "牽引保護跳脫",
          action: "制動停穩，回 N 後按復位",
        };
        this.setLever(-3);
      }
      if (this.atp && !this.atpActive && v * 3.6 > this.speedLimit + 2) {
        this.atpActive = true;
        if (this.leg) this.leg.interventions++;
        this.takeOver();
      }
      if (this.atpActive && v * 3.6 <= this.speedLimit - 2) {
        this.atpActive = false;
        if (this.notch === -3) this.notch = 0;
      }
      if (
        (this.atpActive || (this.fault?.id === "traction" && v > 0)) &&
        this.notch !== -4
      )
        this.notch = -3;
      if (this.autoStop !== null) {
        // Drive the same physical notches as the player, including brake lag.
        const d = this.nextStopDistance;
        const target = Math.min(
          63 / 3.6,
          Math.sqrt(2 * (0.775 * factor + slope) * Math.max(0, d - 0.42 * v)),
        );
        const gap = target - v;
        if (d < 0.33) this.notch = -3;
        else if (gap < -0.4) this.notch = -3;
        else if (gap < 0.18 && target < 17.5) this.notch = -2;
        else if (gap < 0.45) this.notch = 0;
        else this.notch = gap > 2.4 ? 4 : 1;
      }
      const emergency = this.notch === -4;
      const brake = Math.max(0, -this.notch / 4);
      const power = this.tractionLock ? 0 : Math.max(0, this.notch / 4);
      // Traction is cut on braking and cannot reapply until the cylinder vents.
      this.pressure += clamp(
        brake - this.pressure,
        -0.92 * dt,
        (emergency ? 2.45 : 0.68) * dt,
      );
      const available = this.pressure > 0.035 ? 0 : power;
      this.effort += clamp(
        available - this.effort,
        -(brake ? 3.5 : 1.8) * dt,
        0.82 * dt,
      );
      const pull = this.effort * factor * Math.min(1.19, 17 / Math.max(1, v));
      // A holding brake prevents an unattended roll on downhill platforms.
      const drag = v > 0 ? slope + 0.028 + 0.0015 * v + 0.00036 * v * v : 0;
      const retard = factor * this.pressure * (emergency ? 2.05 : 1.69);
      this.speed = clamp(v + dt * (pull - drag - retard), 0, 80 / 3.6);
      this.position += (this.direction * dt * (v + this.speed)) / 2;
      this.updateService(dt);
      this.acceleration = (this.speed - v) / dt;
      // The leading cab, rather than the centre of the train, enters a bend first.
      const s = this.position + this.direction * 17;
      const curvature = (trackFrame(s + 1).yaw - trackFrame(s - 1).yaw) / 2;
      const lateral = this.direction * this.speed * this.speed * curvature;
      this.roll += (lateral * 0.026 - this.roll) * (1 - Math.exp(-dt * 3.6));
      this.pitch +=
        (this.acceleration * 0.012 - this.pitch) * (1 - Math.exp(-dt * 5));
    },
  };
  if (passenger) train.toggleDoors();
  return train;
}
