/** Key values for a variant, read from its params (REQ-INT-003; design §10). Pure. */
import { ratingsOf, type PartDef, type VariantDef } from '../catalog/define.ts';
import { si } from './format.ts';

const T = { trim: true };

export interface Fact {
  label: string;
  value: string;
}

export function partFacts(def: PartDef, v: VariantDef): Fact[] {
  const p = v.params;
  const n = (k: string) => (typeof p[k] === 'number' ? (p[k] as number) : null);
  const facts: Fact[] = [];
  const r = n('resistance');
  if (r !== null) facts.push({ label: 'Resistance', value: `${si(r, 'Ω', T)}` });
  const vRef = n('vRef');
  const iRef = n('iRef');
  if (vRef !== null && iRef !== null)
    facts.push({ label: 'Forward voltage', value: `${si(vRef, 'V', T)} at ${si(iRef, 'A', T)}` });
  const volts = n('voltage');
  if (volts !== null) facts.push({ label: 'Voltage', value: `${si(volts, 'V', T)}` });
  const ri = n('rInternal');
  if (ri !== null) facts.push({ label: 'Internal resistance', value: `${si(ri, 'Ω', T)}` });
  const rating = ratingsOf(def, v);
  const maxI = rating.maxCurrent;
  if (maxI !== undefined) facts.push({ label: 'Max current', value: `${si(maxI, 'A', T)}` });
  const maxP = rating.maxPower;
  if (maxP !== undefined) facts.push({ label: 'Max power', value: `${si(maxP, 'W', T)}` });
  const capacity = n('capacityMah');
  if (capacity !== null) facts.push({ label: 'Capacity', value: `${capacity} mAh` });
  return facts;
}
