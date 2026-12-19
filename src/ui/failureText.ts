/**
 * The "What happened?" card's words (Phase 4 design §11; REQ-FAIL-014). Pure, and with no
 * part-specific imports: it works from the failure event's cause and numbers.
 */
import type { FailureEvent } from '../sim/snapshot.ts';
import { si } from './format.ts';

export interface CardInput {
  event: FailureEvent;
  /** The part's label ('' for the meter) and kind name. */
  label: string;
  name: string;
  /** Junction parts: forward voltage at the rated current (the variant's vRef). */
  forwardVoltage?: number;
  /** Junction parts: the reverse-voltage rating. */
  reverseRating?: number;
  /** Resistances in the parts bin, ascending. */
  stock: readonly number[];
}

export interface CardText {
  headline: string;
  numbers: string;
  cause: string;
  fix: string;
}

/** Current a suggested series resistor aims for (an LED's comfortable 15 mA). */
export const TARGET_CURRENT = 0.015;
/** Below this much external resistance the circuit counts as having no current limit. */
const NO_LIMIT_OHMS = 20;

const T = { digits: 2, trim: true };
const V = (x: number) => si(x, 'V', T);
const A = (x: number) => si(x, 'A', T);
const W = (x: number) => si(x, 'W', T);
const R = (x: number) => si(x, 'Ω', T);
const S = (x: number) => si(x, 's', T);
const times = (ratio: number) =>
  ratio >= 10 ? String(Math.round(ratio)) : String(Number(ratio.toFixed(1)));

/** The smallest stocked resistance giving at most 15 mA (the largest if none does). */
export function suggestResistor(
  emf: number,
  vf: number,
  rInternal: number,
  stock: readonly number[],
): number {
  const sorted = [...stock].sort((a, b) => a - b);
  return sorted.find((r) => (emf - vf) / (r + rInternal) <= TARGET_CURRENT) ?? sorted.at(-1) ?? 470;
}

/** "LED1" stays as it is; "R1" becomes "Resistor R1". */
const partName = (label: string, name: string): string =>
  label.toUpperCase().startsWith(name.toUpperCase()) ? label : `${name} ${label}`;

export function failureText(input: CardInput): CardText {
  const { event: e, label, name } = input;
  const meter = e.partId.startsWith('__');
  const named = partName(label, name);
  const subject = meter ? "The meter's fuse" : named;
  const verb =
    e.kind === 'vented'
      ? ['burst', 'burst']
      : e.kind === 'blown'
        ? ['blew', 'blown']
        : e.kind === 'overheated'
          ? ['overheated', 'overheated']
          : ['burned out', 'burned out'];
  const headline = e.wouldHave
    ? `${subject} would have ${verb[1]}. Permanent damage is off, so it keeps working.`
    : `${subject} ${verb[0]}.`;

  const ratio = e.rating > 0 ? e.peak / e.rating : 0;
  const where = meter ? 'the meter' : named;
  const numbers =
    e.quantity === 'voltage'
      ? `It had about ${V(e.peak)} across it${e.cause === 'reverse-polarity' ? ' the wrong way round' : ''} — ${times(ratio)} times its ${V(e.rating)} ${e.cause === 'reverse-polarity' ? 'reverse limit' : 'rating'} — for ${S(e.overloadSeconds)}.`
      : e.quantity === 'power'
        ? `It turned about ${W(e.peak)} into heat — ${times(ratio)} times its ${W(e.rating)} rating — for ${S(e.overloadSeconds)}.`
        : `About ${A(e.peak)} flowed through ${where} — ${times(ratio)} times its ${A(e.rating)} ${meter ? 'fuse rating' : 'limit'} — for ${S(e.overloadSeconds)}.`;

  return { headline, numbers, ...causeAndFix(input) };
}

function causeAndFix(input: CardInput): { cause: string; fix: string } {
  const { event: e } = input;
  const src = e.source;

  if (e.partId.startsWith('__'))
    return {
      cause:
        'In amps mode the meter is almost a wire (0.1 Ω), so putting its probes across a voltage makes a short.',
      fix: 'Replace the fuse from the meter panel. To measure current, put the meter in series: break the circuit and bridge the gap with the probes.',
    };

  if (e.cause === 'reverse-polarity')
    return {
      cause: `${input.label || 'It'} was in backwards: its − leg was ${e.peak.toFixed(1)} V above its + leg. Electrolytics only take a voltage one way round.`,
      fix: 'Turn it so the striped leg goes to −.',
    };

  if (e.cause === 'overvoltage')
    return {
      cause: `It had about ${V(e.peak)} across it, more than the ${V(e.rating)} printed on it.`,
      fix: `Use a can rated above ${V(e.peak)}, or lower the supply.`,
    };

  if (e.kind === 'blown')
    return {
      cause: 'The fuse did its job: it opened before anything else was damaged.',
      fix: 'Find the short or overload, then replace the fuse.',
    };

  if (e.kind === 'overheated') {
    const external = src ? src.emf / e.peak - src.rInternal : Infinity;
    if (src && external < 1)
      return {
        cause: `Its terminals were connected with almost no resistance, so only its own ${R(src.rInternal)} limited the current: ${V(src.emf)} ÷ ${R(src.rInternal)} ≈ ${A(src.emf / src.rInternal)}. Batteries get hot and can be damaged.`,
        fix: 'Remove the short: every path from + to − needs something that limits the current.',
      };
    return {
      cause: `It had to supply about ${A(e.peak)}, more than its ${A(e.rating)} safe limit.`,
      fix: 'Use more resistance in the circuit so it draws less current.',
    };
  }

  if (e.cause === 'overpower') {
    const ohms = (e.partVoltage * e.partVoltage) / e.peak;
    return {
      cause: `P = V² ÷ R = (${V(Math.abs(e.partVoltage))})² ÷ ${R(ohms)} ≈ ${W(e.peak)}, more than its ${W(e.rating)} rating.`,
      fix: 'Use a bigger resistance, or a resistor rated for more power.',
    };
  }

  if (e.cause === 'reverse-breakdown') {
    const across = src ? V(src.emf) : 'a voltage';
    const limit = input.reverseRating !== undefined ? `its ${V(input.reverseRating)}` : 'its';
    return {
      cause: `It was connected backwards across ${across}, more than ${limit} reverse limit, so it broke down and conducted.`,
      fix: 'Turn it around (Flip), and add a resistor in series.',
    };
  }

  // Forward overcurrent through a junction (LED, diode).
  const vf = input.forwardVoltage;
  if (src && vf !== undefined && e.peak > 0) {
    const total = (src.emf - vf) / e.peak;
    const series = (src.emf - Math.abs(e.partVoltage)) / e.peak - src.rInternal;
    const pick = suggestResistor(src.emf, vf, src.rInternal, input.stock);
    const gives = A((src.emf - vf) / (pick + src.rInternal));
    const sum = `(${V(src.emf)} − ${V(vf)}) ÷ ${R(total)} ≈ ${A(e.peak)}`;
    if (series < NO_LIMIT_OHMS)
      return {
        cause: `Nothing but the battery's own ${R(src.rInternal)} (and the part's own small resistance) limited the current: ${sum}.`,
        fix: `Add a resistor in series: ${R(pick)} gives about ${gives}.`,
      };
    return {
      cause: `The resistance in series, about ${R(series)}, was too small: ${sum}.`,
      fix: `Use ${R(pick)} or more: it gives about ${gives}.`,
    };
  }
  return {
    cause: 'More current flowed than it can take.',
    fix: 'Add a resistor in series, or a bigger one.',
  };
}
