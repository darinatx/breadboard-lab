import { describe, expect, it } from 'vitest';
import { parseText, plainText, rolesIn } from './text.ts';

describe('lesson text', () => {
  it('REQ-LES-001: bold, italic, role chips and value placeholders become spans', () => {
    expect(parseText('Make **[LED1]** glow: *now* {{LED1.current}}.')).toEqual([
      [
        { kind: 'text', text: 'Make ' },
        { kind: 'bold', text: '[LED1]' },
        { kind: 'text', text: ' glow: ' },
        { kind: 'italic', text: 'now' },
        { kind: 'text', text: ' ' },
        { kind: 'value', role: 'LED1', key: 'current' },
        { kind: 'text', text: '.' },
      ],
    ]);
  });

  it('REQ-LES-001: blank lines split paragraphs; single newlines join', () => {
    expect(
      parseText('One\ntwo\n\nThree').map((p) => p.map((s) => ('text' in s ? s.text : ''))),
    ).toEqual([['One two'], ['Three']]);
    expect(parseText('')).toEqual([]);
  });

  it('REQ-LES-011: roles can be listed and replaced by part labels', () => {
    expect(rolesIn('[R1] then {{LED2.current}} and [R1]')).toEqual(['R1', 'LED2']);
    expect(plainText('Make [LED1] light up', () => 'LED2')).toBe('Make LED2 light up');
  });
});
