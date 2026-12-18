/**
 * P0 WP4 contract — CLI content validator.
 * `npm run validate:content` runs: tsx tools/validate-content.ts content/mvp.json
 * Replace this stub: validate the file, print clear errors, exit 0 only when valid.
 */
import { readFileSync } from 'node:fs';

const target = process.argv[2] ?? 'content/mvp.json';
readFileSync(target, 'utf8');
console.log(`content validator stub: ${target}`);
