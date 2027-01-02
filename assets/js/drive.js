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
function newJourney() {
  const desk = () => ({
    unlocked: false,
    turn: 0,
    open: false,
    angle: 0,
    held: false,
  });
  const train = {
    A: desk(),
    B: desk(),
    end: null,
    speed: 0,
    position: 0,
    notch: 0,
    effort: 0,
    pressure: 0,
    acceleration: 0,
    pitch: 0,
    roll: 0,
    paused: false,
    clock: 0,
    doorProgress: 0,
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
      mode: "manual",
      direction: "forward",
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
      return !!this.cab?.open && !this.cab.held && this.cab.angle === 1;
    },
    get mode() {
      if (this.paused) return "已暫停";
      if (this.notch === -4) return "緊急制動";
      if (this.notch === 0) return this.speed ? "惰行" : "停車";
      return (this.notch > 0 ? "牽引 P" : "制動 B") + Math.abs(this.notch);
    },
    get direction() {
      // Leaving a desk changes the viewpoint, not the train's route.
      return this.controls.direction === "reverse" ? 1 : -1;
    },
    get doorsLocked() {
      return this.controls.door === "closed" && !this.doorProgress;
    },
    get tractionLock() {
      if (!this.controls.power) return "主電源關閉";
      if (!this.doorsLocked) return "車門未鎖閉";
      if (this.controls.alarm) return "警報未復位";
      return "";
    },
    get speedLimit() {
      // A lower speed board on the high-curvature middle of each interval.
      return Math.abs(Math.sin((this.position * Math.PI) / 500)) > 0.82
        ? 65
        : 80;
    },
    get targetSpeed() {
      if (this.tractionLock || this.notch === -4) return 0;
      const d = this.nextStopDistance;
      // Allow for cylinder fill before a comfortable 0.87 m/s² approach.
      const approach =
        3.6 * Math.sqrt(1.74 * Math.max(0, d - this.speed * 0.7));
      return Math.min(this.speedLimit, Math.round(approach));
    },
    get nextStopDistance() {
      const x = this.position * this.direction;
      return this.leg
        ? this.leg.stop - x
        : (Math.floor((x + 12) / 500) + 1) * 500 - x;
    },
    get station() {
      const x = this.position * this.direction;
      const nearest = Math.round(x / 500);
      const arrived = Math.abs(x - nearest * 500) <= 12 && !this.speed;
      const target = arrived
        ? nearest
        : this.leg
          ? this.leg.stop / 500
          : Math.floor(x / 500) + 1;
      return {
        name: stopName(target * this.direction),
        arrived,
        remaining: Math.ceil(target * 500 - x),
      };
    },
    changeEnd(end) {
      if (this.moving) return false;
      if (end) {
        this.controls.direction = end === "B" ? "reverse" : "forward";
        if (this.leg && this.leg.direction !== this.direction) this.leg = null;
      }
      this.end = end;
      this.paused = false;
      this.resetController();
      return true;
    },
    resetController() {
      this.autoStop = null;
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
    setLever(notch) {
      if (!this.ready || this.paused || (this.notch === -4 && this.speed > 0))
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
          this.leg = {
            stop: Math.round(stop / 500) * 500,
            direction: this.direction,
            penalty: 0,
          };
          this.result = null;
        }
        if (departing && this.controls.mode === "auto") {
          this.autoStop = this.leg.stop;
        }
      }
      if (this.leg && this.notch === -4)
        this.leg.penalty = Math.max(30, this.leg.penalty);
    },
    toggleDoors(side = "platform") {
      if (this.paused || this.moving || !this.station.arrived)
        return "請在站內停穩後再操作車門";
      if (!this.controls.power) return "請先開啟主電源";
      // Platforms are on world −Y. Facing cab B reverses the driver's left/right.
      const platform = this.end === "B" ? "right" : "left";
      if (side !== "platform" && side !== platform) return "非月台側，禁止開門";
      if (this.controls.door !== "closed") {
        this.controls.door = "closed";
        return "車門關閉中";
      }
      this.doorSide = this.controls.door = "left";
      return (platform === "left" ? "左" : "右") + "側月台開門";
    },
    setSupply(power, standby) {
      if (this.moving || !this.doorsLocked) return "請先停穩並關好車門";
      this.controls.power = power;
      this.controls.standby = !power && standby;
      this.resetController();
      return power ? "主電源接通" : standby ? "備用電源・牽引切斷" : "電源關閉";
    },
    updateService(dt) {
      const leg = this.leg;
      if (!leg) return;
      const d = this.nextStopDistance;
      leg.penalty +=
        Math.max(0, this.speed * 3.6 - this.speedLimit - 1) * dt * 0.42;
      if (d < -12 || (Math.abs(d) <= 12 && !this.moving)) {
        const missed = d < -12;
        const score = missed
          ? 0
          : Math.max(0, Math.round(100 - 4 * Math.abs(d) - leg.penalty));
        this.result = {
          name: stopName((leg.stop / 500) * this.direction),
          error: -d,
          score,
          missed,
          auto: this.autoStop !== null,
        };
        this.autoStop = null;
        if (missed) {
          leg.stop += 500;
          leg.penalty = 0;
          this.takeOver();
        } else {
          this.served++;
          this.leg = null;
        }
      }
    },
    tick(dt, reduced = false) {
      if (this.paused) return;
      this.clock += dt;
      const opening = this.controls.door !== "closed";
      const travel = reduced ? 1 : dt / 1.25;
      this.doorProgress = clamp(
        this.doorProgress + (opening ? travel : -travel),
        0,
        1,
      );
      if (this.doorsLocked) this.doorSide = "closed";
      for (const c of [this.A, this.B]) {
        const step = reduced ? 1 : dt;
        c.turn = clamp(c.turn + (c.unlocked ? 1 : -1) * step * 5, 0, 1);
        if (!c.held)
          c.angle = clamp(c.angle + (c.open ? 1 : -1) * step * 1.75, 0, 1);
      }
      if (!this.ready) return;
      // Fixed upper step for repeatable traction/brake transients at low FPS.
      for (let remaining = dt; remaining > 1e-9; remaining -= 0.02)
        this.integrate(Math.min(remaining, 0.02));
    },
    integrate(dt) {
      const v = this.speed;
      if (this.autoStop !== null) {
        // Drive the same physical notches as the player, including brake lag.
        const d = this.nextStopDistance;
        const target = Math.min(
          63 / 3.6,
          Math.sqrt(1.55 * Math.max(0, d - 0.42 * v)),
        );
        const gap = target - v;
        if (d < 0.65) this.notch = -3;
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
      const pull = this.effort * Math.min(1.19, 17 / Math.max(1, v));
      const drag = v > 0 ? 0.028 + 0.0015 * v + 0.00036 * v * v : 0;
      const retard = this.pressure * (emergency ? 2.05 : 1.69);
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
  return train;
}
