/** Writes `src/lessons/lesson.schema.json` from the declaration (ADR-012; REQ-LES-001). */
import { writeFileSync } from 'node:fs';
import { lessonJsonSchema } from '../src/lessons/schema.ts';

const path = new URL('../src/lessons/lesson.schema.json', import.meta.url);
writeFileSync(path, JSON.stringify(lessonJsonSchema(), null, 2) + '\n');
console.log('Wrote', path.pathname);
