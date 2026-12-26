/**
 * The variable supply price on GodEl's price page. The page embeds an Everviz layout, whose script
 * lists the tables, each with a script of its own. What is fetched is only read as data.
 */
import { z } from 'zod';

const PRICE_PAGE = 'https://godel.se/elavtal-priser/forsta-elpriset/';
const EVERVIZ = 'https://app.everviz.com/inject';

/** For all three requests together. */
const TIMEOUT_MS = 10_000;

/** Compared without spaces, as they vary. */
const TABLE_NAME = 'elområde3-månadspris';
const ROW_NAME = 'Totalt elpris';

const layoutOptions = z.object({
  data: z.array(z.object({ name: z.string(), hash: z.string().regex(/^[\w-]+$/) })),
});

const cell = z.union([z.string(), z.object({ value: z.string().nullish() })]);
const tableOptions = z.object({ data: z.object({ value: z.array(z.array(cell)) }) });

/** The `var options = {…};` line of an Everviz script. */
function optionsOf<T>(script: string, schema: z.ZodType<T>): T {
  const json = /^\s*var options = (\{.*\});\s*$/m.exec(script)?.[1];
  if (!json) throw new Error('No options in the Everviz script');
  return schema.parse(JSON.parse(json));
}

const textOf = (value: z.infer<typeof cell>) =>
  ((typeof value === 'string' ? value : value.value) ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function tableHash(layout: string): string {
  const table = optionsOf(layout, layoutOptions).data.find(
    ({ name }) => name.replace(/\s/g, '').toLowerCase() === TABLE_NAME,
  );
  if (!table) throw new Error('GodEl has no monthly table for SE3');
  return table.hash;
}

/** The total price in the table, in kr/kWh. The table has it in öre with a decimal comma. */
function totalPrice(table: string): number {
  const row = optionsOf(table, tableOptions)
    .data.value.map((cells) => cells.map(textOf))
    .find(([name]) => name === ROW_NAME);
  const [price, ...others] = row?.slice(1).filter((text) => text !== '') ?? [];
  const compact = price?.replace(/ /g, '').replace('−', '-');
  if (others.length > 0 || !compact || !/^-?\d+(,\d+)?$/.test(compact)) {
    throw new Error('GodEl’s table has no single total price');
  }
  return Number((Number(compact.replace(',', '.')) / 100).toFixed(5));
}

/** Throws on a timeout, an error answer or anything unexpected. */
export async function fetchGodelPrice(fetcher: typeof fetch): Promise<number> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const read = async (url: string) => {
    const response = await fetcher(url, { signal });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.text();
  };

  const layout = /https:\/\/app\.everviz\.com\/inject\/([\w-]+)\//.exec(
    await read(PRICE_PAGE),
  )?.[1];
  if (!layout) throw new Error('GodEl’s price page has no Everviz layout');
  const hash = tableHash(await read(`${EVERVIZ}/${layout}/`));
  return totalPrice(await read(`${EVERVIZ}/${hash}/`));
}
