import { calculateMonth } from '../src/calculation/month-result';

/** Made-up prices and months. */
const PRICES = {
  year: 2025,
  flatGridPrice: 0.5,
  summerTimeOfUseGridPrice: 0.3,
  feedInPrice: 0.1,
  taxReduction: 0.6,
};

const WINTER = {
  month: '2025-01',
  bought: 1000,
  produced: 300,
  sold: 100,
  timeOfUseGridPrice: 0.4,
  fifteenMinuteSupplyPrice: 0.8,
  fixedFee: null,
  variableSupplyPrice: 1,
  supplyEarnings: 50,
};

const SUMMER = { ...WINTER, month: '2025-06', timeOfUseGridPrice: null };

describe('calculating a month', () => {
  it('splits the solar gain into its parts', () => {
    const { selfUsed, solarGain } = calculateMonth(WINTER, PRICES);

    expect(selfUsed).toBe(200);
    expect(solarGain.selfUsedGrid).toBeCloseTo(100);
    expect(solarGain.selfUsedSupply).toBeCloseTo(200);
    expect(solarGain.feedIn).toBeCloseTo(10);
    expect(solarGain.supplyEarnings).toBe(50);
    expect(solarGain.taxReduction).toBeCloseTo(60);
    expect(solarGain.total).toBeCloseTo(420);
  });

  it('adds the time-of-use and 15-minute gains', () => {
    const result = calculateMonth(WINTER, PRICES);

    expect(result.timeOfUseGain).toBeCloseTo(100);
    expect(result.fifteenMinuteGain).toBeCloseTo(200);
    expect(result.gain).toBeCloseTo(720);
  });

  it('gives the cost without and with the setup', () => {
    const result = calculateMonth(WINTER, PRICES);

    expect(result.costWithout).toBeCloseTo(1800);
    expect(result.costWith).toBeCloseTo(1080);
  });

  it('uses the yearly summer price in a summer month', () => {
    expect(calculateMonth(SUMMER, PRICES).timeOfUseGain).toBeCloseTo(200);
  });

  it.each(['11', '12', '01', '02', '03'])('uses the month’s own price in month %s', (month) => {
    const result = calculateMonth({ ...WINTER, month: `2025-${month}` }, PRICES);

    expect(result.timeOfUseGain).toBeCloseTo(100);
  });

  it.each(['04', '10'])('uses the yearly price in month %s', (month) => {
    const result = calculateMonth({ ...SUMMER, month: `2025-${month}` }, PRICES);

    expect(result.timeOfUseGain).toBeCloseTo(200);
  });

  it('gives the key figures', () => {
    const result = calculateMonth(WINTER, PRICES);

    expect(result.selfSufficiency).toBeCloseTo(200 / 1200);
    expect(result.selfUseShare).toBeCloseTo(200 / 300);
    expect(result.valuePerUsedKwh).toBeCloseTo(1.5);
    expect(result.valuePerSoldKwh).toBeCloseTo(1.2);
  });

  it('can gain less than nothing', () => {
    const result = calculateMonth(
      {
        ...WINTER,
        produced: 0,
        sold: 0,
        supplyEarnings: -30,
        timeOfUseGridPrice: 0.7,
        fifteenMinuteSupplyPrice: 1.4,
      },
      PRICES,
    );

    expect(result.solarGain.total).toBeCloseTo(-30);
    expect(result.timeOfUseGain).toBeCloseTo(-200);
    expect(result.fifteenMinuteGain).toBeCloseTo(-400);
    expect(result.gain).toBeCloseTo(-630);
  });

  it('has no ratio where the divisor is zero', () => {
    const result = calculateMonth({ ...WINTER, bought: 0, produced: 0, sold: 0 }, PRICES);

    expect(result.selfSufficiency).toBeNull();
    expect(result.selfUseShare).toBeNull();
    expect(result.valuePerUsedKwh).toBeNull();
    expect(result.valuePerSoldKwh).toBeNull();
  });

  it.each([
    WINTER,
    SUMMER,
    {
      ...WINTER,
      variableSupplyPrice: -0.2,
      fifteenMinuteSupplyPrice: -0.5,
      supplyEarnings: -12.34,
    },
    { ...SUMMER, bought: 0, produced: 812.5, sold: 812.5 },
    { ...WINTER, bought: 1234.567, produced: 0.3, sold: 0.1, fifteenMinuteSupplyPrice: 2.12345 },
  ])('has a gain equal to the cost without the setup minus the cost with it', (input) => {
    const result = calculateMonth(input, PRICES);

    expect(result.costWithout - result.costWith).toBeCloseTo(result.gain, 8);
    expect(result.gain).toBeCloseTo(
      result.solarGain.total + result.timeOfUseGain + result.fifteenMinuteGain,
      8,
    );
  });
});
