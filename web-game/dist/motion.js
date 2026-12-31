const DEG = Math.PI / 180;
const FULL_SCALE = 23;
const DEAD_ZONE = 1.4;
const STALE_AFTER_MS = 1e3;
const CENTER = { x: 0.5, y: 0.5 };
function screenAngle() {
  const current = window.screen.orientation?.angle ?? window.orientation ?? 0;
  return Number.isFinite(current) ? (current % 360 + 360) % 360 : 0;
}
function toPointerAxis(degrees) {
  const distance = Math.max(0, Math.abs(degrees) - DEAD_ZONE);
  return 0.5 + 0.5 * Math.sign(degrees) * Math.min(1, distance / (FULL_SCALE - DEAD_ZONE));
}
function location(neutral, current, angle) {
  const heading = (current.heading - neutral.heading) * DEG;
  const pitch = current.pitch * DEG;
  const roll = current.roll * DEG;
  const nx = Math.sin(roll);
  const ny = -Math.sin(pitch) * Math.cos(roll);
  const nz = Math.cos(pitch) * Math.cos(roll);
  const hX = Math.cos(heading) * nx - Math.sin(heading) * ny;
  const hY = Math.sin(heading) * nx + Math.cos(heading) * ny;
  const pY = Math.cos(neutral.pitch * DEG) * hY + Math.sin(neutral.pitch * DEG) * nz;
  const pZ = -Math.sin(neutral.pitch * DEG) * hY + Math.cos(neutral.pitch * DEG) * nz;
  const rX = Math.cos(neutral.roll * DEG) * hX - Math.sin(neutral.roll * DEG) * pZ;
  const localY = -pY;
  const rotation = angle * DEG;
  const x = rX * Math.cos(rotation) + localY * Math.sin(rotation);
  const y = localY * Math.cos(rotation) - rX * Math.sin(rotation);
  const degrees = (v) => Math.asin(Math.max(-1, Math.min(1, v))) / DEG;
  return { x: toPointerAxis(degrees(x)), y: toPointerAxis(degrees(y)) };
}
function createMotion() {
  let active = false;
  let request;
  let generation = 0;
  let latest;
  let baseline;
  let current = CENTER;
  function reset() {
    latest = void 0;
    baseline = void 0;
    current = CENTER;
  }
  function onOrientation(event) {
    if (document.hidden || event.beta === null || event.gamma === null || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const at = performance.now();
    const angle = screenAngle();
    const heading = event.alpha !== null && Number.isFinite(event.alpha) ? event.alpha : 0;
    const frame = { tilt: { heading, pitch: event.beta, roll: event.gamma }, at, angle };
    if (!latest || latest.angle !== angle || at - latest.at > STALE_AFTER_MS || !baseline) {
      baseline = frame;
      current = CENTER;
    } else {
      const next = location(baseline.tilt, frame.tilt, angle);
      const mix = 1 - Math.exp(-Math.min(70, Math.max(1, at - latest.at)) / 55);
      const blend = (a, b) => Math.abs(b - a) < 1e-3 ? b : a + (b - a) * mix;
      current = { x: blend(current.x, next.x), y: blend(current.y, next.y) };
    }
    latest = frame;
  }
  function hasSignal() {
    return active && !document.hidden && !!latest && latest.angle === screenAngle() && performance.now() - latest.at <= STALE_AFTER_MS;
  }
  function enable() {
    if (active) return Promise.resolve(true);
    if (request) return request;
    const sensor = window.DeviceOrientationEvent;
    if (!sensor) return Promise.resolve(false);
    const epoch = generation;
    let permission;
    try {
      permission = sensor.requestPermission ? sensor.requestPermission() : Promise.resolve("granted");
    } catch {
      return Promise.resolve(false);
    }
    request = permission.then((state) => {
      if (epoch !== generation || state !== "granted") return false;
      active = true;
      window.addEventListener("deviceorientation", onOrientation, { passive: true });
      document.addEventListener("visibilitychange", reset);
      return true;
    }).catch(() => false).finally(() => {
      if (epoch === generation) request = void 0;
    });
    return request;
  }
  function stop() {
    generation += 1;
    request = void 0;
    active = false;
    window.removeEventListener("deviceorientation", onOrientation);
    document.removeEventListener("visibilitychange", reset);
    reset();
  }
  function calibrate() {
    if (!hasSignal()) return false;
    baseline = latest;
    current = CENTER;
    return true;
  }
  function sample() {
    return hasSignal() ? current : null;
  }
  return { enable, stop, sample, calibrate, hasSignal };
}
export {
  createMotion
};
