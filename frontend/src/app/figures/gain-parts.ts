import type { GainParts } from '@solarcalc/shared';

/**
 * What a gain is made of, with its Swedish name and chart colour. In stacking order, which the
 * colours are validated for on the card's surface.
 */
export const GAIN_PARTS: readonly {
  name: Exclude<keyof GainParts, 'total'>;
  label: string;
  colour: string;
}[] = [
  { name: 'solarGain', label: 'Solproduktion', colour: 'var(--color-chart-solar)' },
  {
    name: 'timeOfUseGain',
    label: 'Besparning tidstariff',
    colour: 'var(--color-chart-time-of-use)',
  },
  {
    name: 'fifteenMinuteGain',
    label: 'Besparning timpris',
    colour: 'var(--color-chart-fifteen-minute)',
  },
  { name: 'adjustments', label: 'Övriga poster', colour: 'var(--color-chart-adjustments)' },
];

export const gainPartLabel = (name: keyof GainParts) =>
  GAIN_PARTS.find((part) => part.name === name)!.label;
