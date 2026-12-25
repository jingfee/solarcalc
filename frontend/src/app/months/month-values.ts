import type { MonthInput, MonthUpdate } from '@solarcalc/shared';
import { formatDecimalInput, parseDecimal } from '../formatting/decimal';
import { isWinterMonth } from './month';

type ValueField = Exclude<keyof MonthUpdate, 'fixedFee'>;

export interface FieldSpec {
  name: ValueField;
  label: string;
  unit: 'kWh' | 'kr/kWh' | 'kr';
  /** The most decimals it takes; any number when left out. */
  decimals?: number;
  mayBeNegative?: boolean;
}

export const FIELDS = {
  bought: { name: 'bought', label: 'Köpt', unit: 'kWh' },
  produced: { name: 'produced', label: 'Producerat', unit: 'kWh' },
  sold: { name: 'sold', label: 'Inmatat', unit: 'kWh' },
  timeOfUseGridPrice: {
    name: 'timeOfUseGridPrice',
    label: 'Tidstariff',
    unit: 'kr/kWh',
    decimals: 5,
  },
  fifteenMinuteSupplyPrice: {
    name: 'fifteenMinuteSupplyPrice',
    label: 'Elhandel faktura',
    unit: 'kr/kWh',
    decimals: 5,
    mayBeNegative: true,
  },
  variableSupplyPrice: {
    name: 'variableSupplyPrice',
    label: 'Elhandel marknad',
    unit: 'kr/kWh',
    decimals: 5,
    mayBeNegative: true,
  },
  supplyEarnings: {
    name: 'supplyEarnings',
    label: 'Tjänat elhandel',
    unit: 'kr',
    decimals: 2,
    mayBeNegative: true,
  },
} as const satisfies Record<ValueField, FieldSpec>;

/** What is in the form's inputs. `cost` is only used to calculate the 15-minute supply price. */
export type Draft = Record<ValueField | 'fixedFee' | 'cost' | 'year' | 'monthNumber', string>;

export const EMPTY_DRAFT: Draft = {
  year: '',
  monthNumber: '',
  bought: '',
  produced: '',
  sold: '',
  timeOfUseGridPrice: '',
  cost: '',
  fixedFee: '',
  fifteenMinuteSupplyPrice: '',
  variableSupplyPrice: '',
  supplyEarnings: '',
};

/** The draft of a registered month, for editing it. */
export function draftOf(month: MonthInput): Draft {
  const input = (value: number | null) => (value === null ? '' : formatDecimalInput(value));
  return {
    year: month.month.slice(0, 4),
    monthNumber: month.month.slice(5),
    bought: input(month.bought),
    produced: input(month.produced),
    sold: input(month.sold),
    timeOfUseGridPrice: input(month.timeOfUseGridPrice),
    cost: '',
    fixedFee: input(month.fixedFee),
    fifteenMinuteSupplyPrice: input(month.fifteenMinuteSupplyPrice),
    variableSupplyPrice: input(month.variableSupplyPrice),
    supplyEarnings: input(month.supplyEarnings),
  };
}

/**
 * (cost of bought electricity − fixed fee) ÷ bought, to 5 decimals. Null until all three are
 * numbers and something was bought.
 */
export function fifteenMinutePrice(draft: Draft): number | null {
  const cost = parseDecimal(draft.cost);
  const fee = parseDecimal(draft.fixedFee);
  const bought = parseDecimal(draft.bought);
  if (cost === null || fee === null || bought === null || bought <= 0) return null;
  return Number(((cost - fee) / bought).toFixed(5));
}

/** One field's number, or what is wrong with it. */
function readField(draft: Draft, field: FieldSpec): number | string {
  const { label, decimals, mayBeNegative } = field;
  if (draft[field.name].trim() === '') return `Fyll i ${label}.`;
  const value = parseDecimal(draft[field.name]);
  if (value === null) return `${label}: skriv ett tal, till exempel 0,5.`;
  if (!mayBeNegative && value < 0) return `${label} kan inte vara negativt.`;
  if (decimals !== undefined && Number(value.toFixed(decimals)) !== value) {
    return `${label}: högst ${decimals} decimaler.`;
  }
  return value;
}

/** The values the form holds for `month`, or what is wrong with them. */
export function readValues(draft: Draft, month: string): MonthUpdate | string {
  // Kept also when the price is typed, to prefill the next month.
  let fixedFee: number | null = null;
  if (draft.fixedFee.trim() !== '') {
    fixedFee = parseDecimal(draft.fixedFee);
    if (fixedFee === null || fixedFee < 0) return 'Fast avgift: skriv ett tal, 0 eller mer.';
    if (Number(fixedFee.toFixed(2)) !== fixedFee) return 'Fast avgift: högst 2 decimaler.';
  }
  if (draft.cost.trim() !== '') {
    if (parseDecimal(draft.cost) === null) return 'Kostnad för köpt el: skriv ett tal.';
    if (fixedFee === null) return 'Fyll i Fast avgift.';
    const price = fifteenMinutePrice(draft);
    if (price === null) return 'Priset kan inte räknas ut utan köpt el.';
    draft = { ...draft, fifteenMinuteSupplyPrice: formatDecimalInput(price) };
  }

  const values = {} as Record<ValueField, number | null>;
  for (const field of Object.values(FIELDS)) {
    if (field.name === 'timeOfUseGridPrice' && !isWinterMonth(month)) {
      values[field.name] = null;
      continue;
    }
    const value = readField(draft, field);
    if (typeof value === 'string') return value;
    values[field.name] = value;
  }
  if (values.sold! > values.produced!) return 'Inmatat kan inte vara mer än producerat.';
  return { ...(values as Omit<MonthUpdate, 'fixedFee'>), fixedFee };
}
