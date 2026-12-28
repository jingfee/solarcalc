import {
  formatDecimalInput,
  formatKronor,
  formatPrice,
  formatWhole,
  formatWholeChange,
  parseDecimal,
} from './decimal';

describe('parseDecimal', () => {
  it.each([
    ['0,51234', 0.51234],
    ['0.51234', 0.51234],
    [' 1 234,5 ', 1234.5],
    ['-0,5', -0.5],
    ['−0,5', -0.5],
    ['7', 7],
  ])('reads %j', (text, value) => expect(parseDecimal(text)).toBe(value));

  it.each(['', 'abc', '1,2,3', '1,', ',5', '1e3'])('refuses %j', (text) =>
    expect(parseDecimal(text)).toBeNull(),
  );
});

describe('showing a price', () => {
  it('fills an input with a decimal comma', () => expect(formatDecimalInput(0.6)).toBe('0,6'));

  it.each([
    [0.6, '0,60'],
    [0.51234, '0,51234'],
    [0, '0,00'],
  ])('shows %f with 2 to 5 decimals', (value, text) => expect(formatPrice(value)).toBe(text));
});

describe('showing kronor', () => {
  it.each([
    [1234.5, '1 234,50 kr'],
    [-500, '−500,00 kr'],
    [0, '0,00 kr'],
  ])('shows %f with 2 decimals', (value, text) =>
    // Swedish formatting separates with no-break spaces.
    expect(formatKronor(value).replace(/\s/g, ' ')).toBe(text),
  );
});

describe('showing whole numbers', () => {
  it.each([
    [1234.5, '1 235', '+1 235'],
    [-500.4, '−500', '−500'],
    [0.4, '0', '0'],
    [-0.4, '0', '0'],
    [0.5, '1', '+1'],
    [-0.5, '−1', '−1'],
  ])('shows %f without decimals', (value, whole, change) => {
    expect(formatWhole(value).replace(/\s/g, ' ')).toBe(whole);
    expect(formatWholeChange(value).replace(/\s/g, ' ')).toBe(change);
  });
});
