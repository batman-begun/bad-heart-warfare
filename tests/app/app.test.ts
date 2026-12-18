import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import rawContent from '../../content/mvp.json';

const mocks = vi.hoisted(() => ({
  parseGameContent: vi.fn(),
  createArenaRenderer: vi.fn(),
  actualParse: null as
    | null
    | ((raw: unknown) => ReturnType<typeof import('../../src/content/loader').parseGameContent>),
}));

vi.mock('../../src/content/loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/content/loader')>();
  mocks.actualParse = actual.parseGameContent;
  return {
    ...actual,
    parseGameContent: mocks.parseGameContent,
  };
});

vi.mock('../../src/render/arena', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/render/arena')>();
  return {
    ...actual,
    createArenaRenderer: mocks.createArenaRenderer,
  };
});

import { boot } from '../../src/app/app';
import { WebGLUnavailableError } from '../../src/render/arena';

function makeRoot(): { canvas: HTMLCanvasElement; uiRoot: HTMLElement } {
  document.body.replaceChildren();
  const canvas = document.createElement('canvas');
  canvas.id = 'arena-canvas';
  const uiRoot = document.createElement('div');
  uiRoot.id = 'ui-root';
  document.body.append(canvas, uiRoot);
  return { canvas, uiRoot };
}

function validParsedContent(): ReturnType<NonNullable<typeof mocks.actualParse>> {
  if (!mocks.actualParse) throw new Error('content loader mock not initialized');
  const parsed = mocks.actualParse(rawContent);
  if (!parsed.ok) throw new Error('canonical content fixture should validate');
  return parsed;
}

describe('app boot fallbacks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.parseGameContent.mockReturnValue(validParsedContent());
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('shows a visible fatal error with Retry when content validation fails', () => {
    mocks.parseGameContent.mockReturnValue({
      ok: false,
      errors: [
        { path: 'gameVersion', message: 'must be a non-empty string' },
        { path: 'waves', message: 'must contain exactly 10 waves' },
      ],
    });
    const { canvas, uiRoot } = makeRoot();

    boot({ canvas, uiRoot });

    const fatal = uiRoot.querySelector<HTMLElement>('[data-testid="fatal-error"]');
    expect(fatal).not.toBeNull();
    expect(fatal?.textContent).toContain('Content validation failed');
    expect(fatal?.textContent).toContain('gameVersion: must be a non-empty string');
    expect(fatal?.textContent).toContain('waves: must contain exactly 10 waves');
    expect(fatal?.textContent).toContain('will not start with invalid content');
    expect(fatal?.querySelector('button')?.textContent).toBe('Retry');
    // #ui-root is pointer-events:none; the fatal panel must override it for touch/mouse Retry.
    expect(fatal?.style.pointerEvents).toBe('auto');
    expect(mocks.createArenaRenderer).not.toHaveBeenCalled();
    expect(uiRoot.childElementCount).toBe(1);
  });

  it('shows the WebGL2 fallback panel when the renderer reports no WebGL2', () => {
    mocks.createArenaRenderer.mockImplementation(() => {
      throw new WebGLUnavailableError('WebGL2 context could not be created.');
    });
    const { canvas, uiRoot } = makeRoot();

    boot({ canvas, uiRoot });

    const fatal = uiRoot.querySelector<HTMLElement>('[data-testid="fatal-error"]');
    expect(fatal).not.toBeNull();
    expect(fatal?.textContent).toContain('WebGL2 is required');
    expect(fatal?.textContent).toContain('WebGL2 context could not be created.');
    expect(fatal?.textContent).toContain('hardware acceleration');
    expect(fatal?.querySelector('button')?.textContent).toBe('Retry');
    expect(fatal?.style.pointerEvents).toBe('auto');
    // The HUD is removed rather than left mounted behind the fatal panel.
    expect(uiRoot.querySelector('[data-testid="phase-label"]')).toBeNull();
  });

  it('shows a renderer failure panel for unexpected constructor errors', () => {
    mocks.createArenaRenderer.mockImplementation(() => {
      throw new Error('shader compile exploded');
    });
    const { canvas, uiRoot } = makeRoot();

    boot({ canvas, uiRoot });

    const fatal = uiRoot.querySelector<HTMLElement>('[data-testid="fatal-error"]');
    expect(fatal).not.toBeNull();
    expect(fatal?.textContent).toContain('Renderer failed to start');
    expect(fatal?.textContent).toContain('shader compile exploded');
    expect(fatal?.querySelector('button')?.textContent).toBe('Retry');
  });
});
