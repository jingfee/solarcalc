/**
 * A minimal copy of what GodEl's price page and its Everviz scripts look like, with made-up
 * numbers. The real ones are much longer, but shaped like this.
 */

export const PAGE_URL = 'https://godel.se/elavtal-priser/forsta-elpriset/';

export const page = `<html><body><script type="application/json">{"text":"\\u003Cdiv id=\\"everviz-layout-LAYOUT_1\\"\\u003E\\u003Cscript src=\\"https://app.everviz.com/inject/LAYOUT_1/?v=2\\" defer=\\"defer\\"\\u003E\\u003C/script\\u003E"}</script></body></html>`;

const script = (options: object) => `(function () {
  var chartCreated = false;

  var options = ${JSON.stringify(options)};

  function createLayout() {}
})();
`;

export const layout = script({
  template: [],
  data: [
    { hash: 'quarter-3', name: 'Elområde 3 - Kvartspris' },
    { hash: 'month_1', name: 'Elområde 1 - Månadspris' },
    { hash: 'month-3', name: 'Elområde  3 - Månadspris' },
  ],
});

/** The table, with `total` as what the row "Totalt elpris" says, in öre/kWh. */
export const table = (total: string) =>
  script({
    data: {
      value: [
        ['', '', '<div><span>RÖRLIGT</span></div>'],
        [{ value: null }, '<div>Moms (25%) </div>', { value: '<div>24,69</div>' }],
        [
          { value: '<div><strong>Totalt elpris</strong></div>', colSpan: 2 },
          // What a merged cell covers.
          { mergeId: 'row_0_column_0' },
          { value: `<div>${total}</div>` },
        ],
        ['', '', ''],
      ],
    },
  });

/** What GodEl and Everviz answer, by URL. */
export const site = (total = '123,45'): Record<string, string> => ({
  [PAGE_URL]: page,
  'https://app.everviz.com/inject/LAYOUT_1/': layout,
  'https://app.everviz.com/inject/month-3/': table(total),
});
