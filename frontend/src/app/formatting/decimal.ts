/** Any space, including the no-break spaces Swedish formatting uses for thousands. */
const SPACES = /[\s\p{Zs}]/gu;
const DECIMAL = /^-?\d+([.,]\d+)?$/;
const KRONOR = new Intl.NumberFormat('sv-SE', {
  style: 'currency',
  currency: 'SEK',
});
const WHOLE = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 });
const KWH = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 3 });
const PERCENT = new Intl.NumberFormat('sv-SE', { style: 'percent', maximumFractionDigits: 0 });
const PRICE = new Intl.NumberFormat('sv-SE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 5,
});

/** Reads a number the owner typed, with a decimal comma or point. Null when it is not one number. */
export function parseDecimal(text: string): number | null {
  const compact = text.replace(SPACES, '').replace('−', '-');
  return DECIMAL.test(compact) ? Number(compact.replace(',', '.')) : null;
}

/** A number as it is filled into an input. */
export function formatDecimalInput(value: number): string {
  return String(value).replace('.', ',');
}

/** A price in kr/kWh as it is shown. */
export function formatPrice(value: number): string {
  return PRICE.format(value);
}

/** An amount in kronor as it is shown. */
export function formatKronor(value: number): string {
  // No minus sign on an amount that rounds to zero.
  return KRONOR.format(Math.abs(value) < 0.005 ? 0 : value);
}

/** An amount of energy as it is shown. */
export function formatKwh(value: number): string {
  return `${KWH.format(value)} kWh`;
}

/** A ratio as a percentage, or a dash when there is none. */
export function formatPercent(ratio: number | null): string {
  return ratio === null ? '–' : PERCENT.format(ratio);
}

/** A price or value per kWh with its unit, or a dash when there is none. */
export function formatPerKwh(value: number | null): string {
  return value === null ? '–' : `${formatPrice(value)} kr/kWh`;
}

/** A number without decimals, for a table that names the unit in a heading. */
export function formatWhole(value: number): string {
  // No minus sign on a number that rounds to zero.
  return WHOLE.format(Math.abs(value) < 0.5 ? 0 : value);
}

/** A difference without decimals, with a plus or minus sign. */
export function formatWholeChange(value: number): string {
  return `${value >= 0.5 ? '+' : ''}${formatWhole(value)}`;
}
