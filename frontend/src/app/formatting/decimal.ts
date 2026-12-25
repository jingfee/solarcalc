/** Any space, including the no-break spaces Swedish formatting uses for thousands. */
const SPACES = /[\s\p{Zs}]/gu;
const DECIMAL = /^-?\d+([.,]\d+)?$/;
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
