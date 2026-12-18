/**
 * P0 WP3 contract — abstract 360° Three.js arena renderer.
 * Replace this stub with the real implementation; keep exported names/signatures stable.
 */
export class WebGLUnavailableError extends Error {
  constructor(message = 'WebGL2 is not available in this browser.') {
    super(message);
    this.name = 'WebGLUnavailableError';
  }
}

export interface RenderView {
  yawDeg: number;
  pitchDeg: number;
  /** Visual animation time in seconds (frozen while paused/idle; app owns clock). */
  timeS: number;
}

export interface RenderStats {
  fps: number;
  frameMsP50: number;
  frameMsP95: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  width: number;
  height: number;
}

export interface ArenaRenderer {
  resize(): void;
  render(view: RenderView): void;
  getStats(): RenderStats;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

export function createArenaRenderer(_canvas: HTMLCanvasElement): ArenaRenderer {
  return {
    resize: () => {},
    render: () => {},
    getStats: () => ({
      fps: 0,
      frameMsP50: 0,
      frameMsP95: 0,
      drawCalls: 0,
      triangles: 0,
      pixelRatio: 1,
      width: 0,
      height: 0,
    }),
    setReducedMotion: () => {},
    dispose: () => {},
  };
}
