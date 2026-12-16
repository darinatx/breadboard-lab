/** Renders lesson text: paragraphs, bold, italic, part chips and live values (REQ-LES-001). */
import type { RecapValue } from '../../lessons/recap.ts';
import { parseText } from '../../lessons/text.ts';
import { valueText } from './lessonText.ts';

export function LessonText(props: {
  text: string;
  label: (role: string) => string;
  values?: Record<string, RecapValue | null> | undefined;
  inline?: boolean | undefined;
}) {
  const paragraphs = parseText(props.text);
  const spans = (p: (typeof paragraphs)[number]) =>
    p.map((s, i) => {
      switch (s.kind) {
        case 'text':
          return s.text;
        case 'bold':
          return <strong key={i}>{inline(s.text, props.label, props.values)}</strong>;
        case 'italic':
          return <em key={i}>{s.text}</em>;
        case 'role':
          return (
            <span key={i} class="part-chip">
              {props.label(s.role)}
            </span>
          );
        case 'value':
          return (
            <strong key={i} class="lesson-value">
              {valueText(props.values?.[`${s.role}.${s.key}`])}
            </strong>
          );
      }
    });
  if (props.inline) return <>{paragraphs.flatMap((p) => spans(p))}</>;
  return (
    <div class="lesson-text">
      {paragraphs.map((p, i) => (
        <p key={i}>{spans(p)}</p>
      ))}
    </div>
  );
}

/** Bold text may hold a role or a value, e.g. **[LED1]** or **{{LED1.current}}**. */
function inline(
  text: string,
  label: (role: string) => string,
  values: Record<string, RecapValue | null> | undefined,
): string {
  return text
    .replace(/\{\{([A-Z][A-Za-z]*[0-9]*\.[a-z]+)\}\}/g, (_m, k: string) => valueText(values?.[k]))
    .replace(/\[([A-Z][A-Za-z]*[0-9]*)\]/g, (_m, r: string) => label(r));
}
