import { describe, expect, it } from 'vitest';
import { HALF_MAX, halfSnapPx, keepNeed } from './BottomSheet.tsx';

describe('sheet half snap (REQ-MOB-009, REQ-INS-021, REQ-UI-011)', () => {
  it('REQ-MOB-009: without content to keep, the half snap is half the stage above the selection bar', () => {
    expect(halfSnapPx(700, 0)).toBe(350);
    expect(halfSnapPx(528, 0)).toBe(264);
  });

  it('REQ-MOB-009, REQ-INS-021: the half snap grows just enough to show the kept content whole, never past three quarters', () => {
    // 375 × 812: half the 700 px stage already shows the scope screen.
    expect(halfSnapPx(700, 338)).toBe(350);
    // 360 × 640: half the 528 px stage is too short, so the snap is the height that shows it.
    expect(halfSnapPx(528, 330)).toBe(330);
    // A very short stage keeps the top of the board in view.
    expect(HALF_MAX).toBe(0.75);
    expect(halfSnapPx(400, 330)).toBe(300);
  });

  it('REQ-MOB-009: what the kept content needs is measured from the sheet top, scrolling undone, with the body padding under it', () => {
    expect(keepNeed({ sheetTop: 406, keepBottom: 740, scrollTop: 0, padBottom: 12 })).toBe(346);
    // Scrolled 40 px down, the content sits 40 px higher on screen but needs the same height.
    expect(keepNeed({ sheetTop: 406, keepBottom: 700, scrollTop: 40, padBottom: 12 })).toBe(346);
    // Hidden content (another tab) needs nothing.
    expect(keepNeed(null)).toBe(0);
  });
});
