/** Optional tilt input for the abstract arcade pointer. No sensor data is stored. */
export type MotionPoint = Readonly<{ x: number; y: number }>;

type Tilt = { heading: number; pitch: number; roll: number };
type Frame = { tilt: Tilt; at: number; angle: number };
type PermissionMethod = () => Promise<'granted' | 'denied'>;
type TiltSensor = typeof DeviceOrientationEvent & { requestPermission?: PermissionMethod };

const DEG = Math.PI / 180;
const FULL_SCALE = 23;
const DEAD_ZONE = 1.4;
const STALE_AFTER_MS = 1000;
const CENTER: MotionPoint = { x: 0.5, y: 0.5 };

function screenAngle(): number {
  const current = window.screen.orientation?.angle ??
    (window as Window & { orientation?: number }).orientation ?? 0;
  return Number.isFinite(current) ? ((current % 360) + 360) % 360 : 0;
}

function toPointerAxis(degrees: number): number {
  const distance = Math.max(0, Math.abs(degrees) - DEAD_ZONE);
  return 0.5 + 0.5 * Math.sign(degrees) * Math.min(1, distance / (FULL_SCALE - DEAD_ZONE));
}

/** Express the current screen normal in the neutral device frame, then rotate into viewport axes. */
function location(neutral: Tilt, current: Tilt, angle: number): MotionPoint {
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
  const degrees = (v: number) => Math.asin(Math.max(-1, Math.min(1, v))) / DEG;
  return { x: toPointerAxis(degrees(x)), y: toPointerAxis(degrees(y)) };
}

export function createMotion() {
  let active = false;
  let request: Promise<boolean> | undefined;
  let generation = 0;
  let latest: Frame | undefined;
  let baseline: Frame | undefined;
  let current = CENTER;

  function reset() {
    latest = undefined;
    baseline = undefined;
    current = CENTER;
  }

  function onOrientation(event: DeviceOrientationEvent) {
    if (document.hidden || event.beta === null || event.gamma === null ||
      !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const at = performance.now();
    const angle = screenAngle();
    const heading = event.alpha !== null && Number.isFinite(event.alpha) ? event.alpha : 0;
    const frame: Frame = { tilt: { heading, pitch: event.beta, roll: event.gamma }, at, angle };
    if (!latest || latest.angle !== angle || at - latest.at > STALE_AFTER_MS || !baseline) {
      baseline = frame;
      current = CENTER;
    } else {
      const next = location(baseline.tilt, frame.tilt, angle);
      const mix = 1 - Math.exp(-Math.min(70, Math.max(1, at - latest.at)) / 55);
      const blend = (a: number, b: number) => Math.abs(b - a) < 0.001 ? b : a + (b - a) * mix;
      current = { x: blend(current.x, next.x), y: blend(current.y, next.y) };
    }
    latest = frame;
  }

  function hasSignal() {
    return active && !document.hidden && !!latest && latest.angle === screenAngle() &&
      performance.now() - latest.at <= STALE_AFTER_MS;
  }

  function enable(): Promise<boolean> {
    if (active) return Promise.resolve(true);
    if (request) return request;
    const sensor: TiltSensor | undefined = window.DeviceOrientationEvent;
    if (!sensor) return Promise.resolve(false);
    const epoch = generation;
    // Call requestPermission synchronously under the UI's transient user activation.
    let permission: Promise<'granted' | 'denied'>;
    try {
      permission = sensor.requestPermission ? sensor.requestPermission() : Promise.resolve('granted');
    } catch {
      return Promise.resolve(false);
    }
    request = permission.then(state => {
      if (epoch !== generation || state !== 'granted') return false;
      active = true;
      window.addEventListener('deviceorientation', onOrientation, { passive: true });
      document.addEventListener('visibilitychange', reset);
      return true;
    }).catch(() => false).finally(() => {
      if (epoch === generation) request = undefined;
    });
    return request;
  }

  function stop() {
    generation += 1;
    request = undefined;
    active = false;
    window.removeEventListener('deviceorientation', onOrientation);
    document.removeEventListener('visibilitychange', reset);
    reset();
  }

  function calibrate() {
    if (!hasSignal()) return false;
    baseline = latest;
    current = CENTER;
    return true;
  }

  function sample(): MotionPoint | null {
    return hasSignal() ? current : null;
  }

  return { enable, stop, sample, calibrate, hasSignal };
}
