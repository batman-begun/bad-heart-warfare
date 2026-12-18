/**
 * P0 WP4 contract — content schema validator/loader.
 * Replace this stub with the real schema + GameContent types; keep these exported names and
 * the required fields of GameContent/defaults stable for src/app/app.ts.
 */
export interface ContentValidationError {
  path: string;
  message: string;
}

export interface ContentDefaults {
  controlMode: 'touch' | 'motion' | 'hybrid';
  fireMode: 'auto' | 'manual';
  touchSensitivity: number;
  motionSensitivity: number;
  hybridSensitivity: number;
  reducedMotion: boolean;
  [key: string]: unknown;
}

export interface GameContent {
  schemaVersion: number;
  gameVersion: string;
  status: string;
  defaults: ContentDefaults;
  enemies: unknown[];
  weapons: unknown[];
  supports: unknown[];
  waves: unknown[];
  arena: Record<string, unknown>;
  [key: string]: unknown;
}

export type ContentParseResult =
  | { ok: true; value: GameContent }
  | { ok: false; errors: ContentValidationError[] };

export function parseGameContent(raw: unknown): ContentParseResult {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, errors: [{ path: '$', message: 'content must be an object' }] };
  }
  return { ok: true, value: raw as GameContent };
}
