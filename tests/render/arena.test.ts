import { describe, expect, it } from 'vitest';
import { createArenaRenderer, WebGLUnavailableError } from '../../src/render/arena';

describe('createArenaRenderer', () => {
  it('throws a WebGLUnavailableError when WebGL2 is unavailable', () => {
    const canvas = document.createElement('canvas');
    expect(() => createArenaRenderer(canvas)).toThrow(WebGLUnavailableError);
  });

  it('exposes a user-safe error message', () => {
    const error = new WebGLUnavailableError();
    expect(error.name).toBe('WebGLUnavailableError');
    expect(error.message).toContain('WebGL2');
  });
});
