const KRONOR = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 });

export interface Tick {
  label: string;
  /** Where the tick sits along its axis, in percent from the bottom or the left. */
  pct: number;
}

export interface ValueTick extends Tick {
  zero: boolean;
}

export interface Axis {
  ticks: ValueTick[];
  /** How far down from the top of the plot a value is, in percent. */
  top: (value: number) => number;
}

/** A value axis in kronor that takes in zero and every value, with round steps. */
export function kronorAxis(values: number[]): Axis {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rough = (high - low || 100) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].find((times) => times * power >= rough)! * power;
  const min = Math.floor(low / step) * step;
  const max = Math.max(Math.ceil(high / step) * step, min + step);
  const share = (value: number) => ((value - min) / (max - min)) * 100;
  // One unit along the whole axis.
  const thousands = Math.max(-min, max) >= 10_000;
  return {
    ticks: Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => {
      const value = min + index * step;
      return {
        label: thousands ? `${KRONOR.format(value / 1000)} tkr` : `${KRONOR.format(value)} kr`,
        pct: share(value),
        zero: value === 0,
      };
    }),
    top: (value) => 100 - share(value),
  };
}
