import { describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { byAttr, expand, findAll } from '../../../tests/helpers/visual.ts';
import { sampleLesson, sampleStepsLesson } from '../../../tests/helpers/sampleLesson.ts';
import { initialState } from '../../lessons/settle.ts';
import { StepCard } from './StepCard.tsx';
import { ghostOf } from '../../lessons/load.ts';
import { ghostToDraw } from '../../render/SolutionGhostLayer.tsx';
import { ChecklistRow, ListRow, SettingActionRow, StarRating } from '../kit/kit.tsx';
import { LessonText } from './LessonText.tsx';
import {
  liveText,
  nextObjectiveText,
  stepCountText,
  stepStripText,
  valueText,
} from './lessonText.ts';

/** All text in a (hook-free) tree; expand() drops strings. */
function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  const v = node as VNode<{ children?: unknown }>;
  if (typeof v.type === 'function') return textOf((v.type as (p: unknown) => unknown)(v.props));
  return textOf(v.props?.children);
}

describe('lesson UI', () => {
  it('REQ-LES-001: lesson text renders bold, part chips with labels, and live values', () => {
    const node = (
      <LessonText
        text={'Place **[LED1]** so it lights.\n\nIt draws {{LED1.current}}.'}
        label={(r) => (r === 'LED1' ? 'D1' : r)}
        values={{ 'LED1.current': { value: 0.0149, unit: 'A' } }}
      />
    );
    const els = expand(node);
    expect(findAll(els, (e) => e.type === 'p')).toHaveLength(2);
    expect(byAttr(els, 'class', 'part-chip')).toHaveLength(0); // bold holds the label as text
    expect(textOf(node)).toBe('Place D1 so it lights.It draws 14.9 mA.');
  });

  it('REQ-LES-001, REQ-LES-015: a value inside bold text is filled in', () => {
    const node = (
      <LessonText
        text="It holds the current to **{{LED1.current}}**."
        label={(r) => r}
        values={{ 'LED1.current': { value: 0.0149, unit: 'A' } }}
      />
    );
    expect(textOf(node)).toBe('It holds the current to 14.9 mA.');
  });

  it('REQ-LES-001: an unknown value shows a dash, not a number', () => {
    expect(valueText(undefined)).toBe('—');
    expect(valueText({ value: 9, unit: 'V' })).toBe('9 V');
  });

  it('REQ-LES-011: a range objective shows the live value against the target', () => {
    expect(liveText({ value: 0.0149, min: 0.005, max: 0.01, unit: 'A' })).toBe(
      'Now 14.9 mA · need 5.00 mA–10.0 mA',
    );
  });

  it('REQ-LES-011: the phone strip names the next objective not yet ticked', () => {
    const goals = [
      { id: 'a', text: 'Light **[LED1]**' },
      { id: 'b', text: 'Measure [B1]' },
    ];
    expect(
      nextObjectiveText(
        goals,
        (id) => id === 'a',
        (r) => r,
      ),
    ).toBe('Measure B1');
    expect(
      nextObjectiveText(
        goals,
        () => true,
        (r) => r,
      ),
    ).toBe('All done');
  });

  it('REQ-LES-011, REQ-UI-010: a checklist row announces its state and shows a live line', () => {
    const todo = (
      <ChecklistRow done={false} live="Now 1 V" liveStatus="warn">
        Goal
      </ChecklistRow>
    );
    const [row] = expand(todo);
    expect(row?.props['data-done']).toBe('false');
    expect(textOf(todo)).toBe('To do: GoalNow 1 V');
    expect(byAttr([row!], 'class', 'checklist-row__live status-text--warn')).toHaveLength(1);
    const doneNode = <ChecklistRow done>Goal</ChecklistRow>;
    const [done] = expand(doneNode);
    expect(textOf(doneNode)).toBe('Done: Goal');
    expect(byAttr([done!], 'class', 'checklist-row__live status-text--warn')).toHaveLength(0);
  });

  it('REQ-LES-009, REQ-UI-010: a list row is one button; a locked row is disabled', () => {
    const onClick = vi.fn();
    const [row] = expand(
      <ListRow title="Your first light" subtitle="Finish 1.1 first" disabled onClick={onClick} />,
    );
    expect(row?.type).toBe('button');
    expect(row?.props['disabled']).toBe(true);
    expect(byAttr([row!], 'class', 'list-row__subtitle')).toHaveLength(1);
  });

  it('REQ-LES-015, REQ-UI-010: star rating clamps to 0–3 and labels itself', () => {
    const [s] = expand(<StarRating stars={2} />);
    expect(s?.props['aria-label']).toBe('2 of 3 stars');
    expect(byAttr([s!], 'class', 'star star--on')).toHaveLength(2);
    expect(expand(<StarRating stars={7} />)[0]?.props['data-stars']).toBe(3);
  });

  it('REQ-LES-016, REQ-UI-010: a setting row with an action is a label and a button', () => {
    const onClick = vi.fn();
    const [row] = expand(
      <SettingActionRow label="Lesson progress" action="Reset" onClick={onClick} />,
    );
    const [button] = findAll([row!], (e) => e.type === 'button');
    (button?.props['onClick'] as () => void)();
    expect(onClick).toHaveBeenCalled();
  });

  it('REQ-LES-013: the solution ghost skips parts and wires already built in the same holes', () => {
    const ghost = ghostOf(sampleLesson())!;
    const doc = structuredClone(sampleLesson().start.doc);
    expect(ghostToDraw(doc, ghost).parts).toHaveLength(ghost.parts.length);
    const g = ghost.parts[0]!;
    doc.parts['D7'] = { ...g, id: 'D7', label: 'D7' };
    expect(ghostToDraw(doc, ghost).parts).toHaveLength(ghost.parts.length - 1);
  });

  it('REQ-LES-020: a steps lesson shows finished steps, then only the current one, with Next on info steps', () => {
    const lesson = sampleStepsLesson();
    const card = (current: number) => {
      const state = { ...initialState(lesson), current };
      const node = (
        <StepCard lesson={lesson} state={state} label={(r) => r} rotation={0} onNext={() => {}} />
      );
      return { els: expand(node), text: textOf(node) };
    };
    const first = card(0);
    expect(first.text).toContain('Step 1 of 4');
    expect(byAttr(first.els, 'data-testid', 'step-next')).toHaveLength(1);
    expect(first.text).not.toContain('Point at');
    const second = card(1);
    expect(byAttr(second.els, 'data-done', 'true')).toHaveLength(1);
    expect(second.text).toContain('Step 2 of 4');
    expect(second.text).toContain('On a phone, press and hold.');
    expect(byAttr(second.els, 'data-testid', 'step-next')).toHaveLength(0);
    // A circuit step's own text asks for Run; the card adds no second Run line.
    expect(card(3).text).not.toContain('to check your circuit');
  });

  it("REQ-LES-020: the intro's step count is singular for one step", () => {
    expect(stepCountText(1)).toBe('1 step.');
    expect(stepCountText(6)).toBe('6 steps, one at a time.');
  });

  it('REQ-LES-020: the phone strip shows the step count and the current step', () => {
    const goals = sampleStepsLesson().objectives;
    expect(stepStripText(goals, 1, (r) => r)).toEqual({ count: '2/4', text: 'Point at hole c10.' });
    expect(stepStripText(goals, 4, (r) => r)).toEqual({ count: '4/4', text: 'All done' });
  });
});
