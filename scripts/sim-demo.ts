/**
 * `npm run sim:demo`: solves every reference circuit and prints expected vs engine values
 * (REQ-SIM-017). Runs through vite-node so part folders are discovered by import.meta.glob.
 */
import { catalog } from '../src/catalog/index.ts';
import { runDemo } from '../src/sim/reference/demo.ts';

const { lines, allPass } = runDemo(catalog);
console.log(lines.join('\n'));
process.exit(allPass ? 0 : 1);
