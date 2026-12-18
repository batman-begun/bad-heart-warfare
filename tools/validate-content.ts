/**
 * Schema v1 content validator CLI.
 * Usage: tsx tools/validate-content.ts [content/mvp.json] [--json]
 * Exits 0 only when the file is readable, valid JSON, and passes parseGameContent.
 */
import { readFileSync } from 'node:fs';
import { parseGameContent } from '../src/content/loader';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function main(): void {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes('--json');
  const unknownOptions = args.filter((arg) => arg.startsWith('--') && arg !== '--json');
  if (unknownOptions.length > 0) {
    for (const option of unknownOptions) {
      console.error(`content error: unknown option "${option}" (supported: --json)`);
    }
    process.exitCode = 1;
    return;
  }
  const target = args.find((arg) => !arg.startsWith('--')) ?? 'content/mvp.json';

  let text: string;
  try {
    text = readFileSync(target, 'utf8');
  } catch (error) {
    console.error(`content error: cannot read ${target}: ${errorMessage(error)}`);
    process.exitCode = 1;
    return;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    console.error(`content error: ${target} is not valid JSON: ${errorMessage(error)}`);
    process.exitCode = 1;
    return;
  }

  const result = parseGameContent(raw);
  if (result.ok) {
    const value = result.value;
    const counts = {
      enemies: value.enemies.length,
      weapons: value.weapons.length,
      supports: value.supports.length,
      waves: value.waves.length,
    };
    if (jsonOutput) {
      console.log(
        JSON.stringify(
          {
            ok: true,
            file: target,
            schemaVersion: value.schemaVersion,
            gameVersion: value.gameVersion,
            ...counts,
          },
          null,
          2,
        ),
      );
    } else {
      console.log(
        `content OK: ${target} (schema v${value.schemaVersion}, ${counts.enemies} enemies, ${counts.weapons} weapons, ${counts.supports} supports, ${counts.waves} waves; gameVersion ${value.gameVersion})`,
      );
    }
    return;
  }

  process.exitCode = 1;
  if (jsonOutput) {
    console.log(
      JSON.stringify(
        {
          ok: false,
          file: target,
          errors: result.errors,
        },
        null,
        2,
      ),
    );
    return;
  }
  console.error(`content INVALID: ${target} (${result.errors.length} error(s))`);
  for (const error of result.errors) {
    console.error(`${error.path}: ${error.message}`);
  }
}

main();
