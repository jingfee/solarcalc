import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  UnprocessableEntityException,
} from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { Month, MonthInput, MonthsResponse, YearlyPrices } from '@solarcalc/shared';
import { z } from 'zod';
import { calculateMonth, isWinterMonth } from '../calculation/month-result';
import { CLOCK, type Clock } from '../clock';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import type { AppDatabase } from '../db/database';
import { DATABASE } from '../db/database.module';
import { months, yearlyPrices } from '../db/schema';
import { parse } from '../parse';

const decimals = (count: number) =>
  z.number().refine((value) => Number(value.toFixed(count)) === value, `At most ${count} decimals`);

const kwh = z.number().nonnegative();
const price = decimals(5);
const kronor = decimals(2);

const values = z.object({
  bought: kwh,
  produced: kwh,
  sold: kwh,
  timeOfUseGridPrice: price.nonnegative().nullable(),
  fifteenMinuteSupplyPrice: price,
  fixedFee: kronor.nonnegative().nullable(),
  variableSupplyPrice: price,
  supplyEarnings: kronor,
});

const valuesOfAMonth = values.extend({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Must be a month, YYYY-MM'),
});

/** The rules that take more than one field. */
function check(month: MonthInput): MonthInput {
  if (month.sold > month.produced) throw new BadRequestException('sold may not exceed produced');
  if (isWinterMonth(month.month) !== (month.timeOfUseGridPrice !== null)) {
    throw new BadRequestException('timeOfUseGridPrice is for winter months, and required in them');
  }
  return month;
}

const noSuchMonth = () => new NotFoundException('That month is not registered');

@Controller('months')
export class MonthsController {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Newest month first. */
  @Get()
  list(): MonthsResponse {
    const prices = new Map(
      this.db
        .select()
        .from(yearlyPrices)
        .all()
        .map((row) => [row.year, row]),
    );
    const rows = this.db.select().from(months).orderBy(desc(months.month)).all();
    return {
      latestFinishedMonth: this.latestFinishedMonth(),
      // Prices cannot be deleted while their year has months.
      months: rows.map((row) => withResult(row, prices.get(yearOf(row.month))!)),
    };
  }

  @Get(':month')
  read(@Param('month') month: string): Month {
    const row = this.db.select().from(months).where(eq(months.month, month)).get();
    if (!row) throw noSuchMonth();
    return withResult(row, this.pricesOf(row.month));
  }

  @Post()
  add(@Body() body: unknown): Month {
    const added = check(parse(valuesOfAMonth, body));
    if (added.month > this.latestFinishedMonth()) {
      throw new BadRequestException('Only a finished month can be registered');
    }
    const prices = this.pricesOf(added.month);
    const { changes } = this.db.insert(months).values(added).onConflictDoNothing().run();
    if (changes === 0) throw new ConflictException('That month is already registered');
    return withResult(added, prices);
  }

  @Put(':month')
  edit(@Param('month') month: string, @Body() body: unknown): Month {
    this.read(month);
    const edited = check({ ...parse(values, body), month });
    this.db.update(months).set(edited).where(eq(months.month, month)).run();
    return withResult(edited, this.pricesOf(month));
  }

  @Delete(':month')
  @HttpCode(204)
  delete(@Param('month') month: string): void {
    const { changes } = this.db.delete(months).where(eq(months.month, month)).run();
    if (changes === 0) throw noSuchMonth();
  }

  private pricesOf(month: string): YearlyPrices {
    const prices = this.db
      .select()
      .from(yearlyPrices)
      .where(eq(yearlyPrices.year, yearOf(month)))
      .get();
    if (!prices) throw new UnprocessableEntityException('That year has no yearly prices');
    return prices;
  }

  /** The month before the ongoing one where the owner is, as `YYYY-MM`. */
  private latestFinishedMonth(): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: this.config.timezone,
      year: 'numeric',
      month: 'numeric',
    }).formatToParts(this.clock.now());
    const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
    // Months count from 0 in Date, so this is the previous one, also in January.
    const previous = new Date(Date.UTC(part('year'), part('month') - 2));
    return previous.toISOString().slice(0, 7);
  }
}

const yearOf = (month: string) => Number(month.slice(0, 4));

const withResult = (month: MonthInput, prices: YearlyPrices): Month => ({
  ...month,
  result: calculateMonth(month, prices),
});
