import {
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
} from '@nestjs/common';
import { between, desc, eq } from 'drizzle-orm';
import type { YearlyPrices } from '@solarcalc/shared';
import { z } from 'zod';
import type { AppDatabase } from '../db/database';
import { DATABASE } from '../db/database.module';
import { months, yearlyPrices } from '../db/schema';
import { parse } from '../parse';

const price = z
  .number()
  .nonnegative()
  .refine((value) => Number(value.toFixed(5)) === value, 'At most 5 decimals');

const prices = z.object({
  flatGridPrice: price,
  summerTimeOfUseGridPrice: price,
  feedInPrice: price,
  taxReduction: price,
});

const pricesOfAYear = prices.extend({ year: z.int().min(2000).max(2100) });

const noSuchYear = () => new NotFoundException('There are no prices for that year');

@Controller('yearly-prices')
export class YearlyPricesController {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** Newest year first. */
  @Get()
  list(): YearlyPrices[] {
    return this.db.select().from(yearlyPrices).orderBy(desc(yearlyPrices.year)).all();
  }

  @Post()
  add(@Body() body: unknown): YearlyPrices {
    const added = parse(pricesOfAYear, body);
    const { changes } = this.db.insert(yearlyPrices).values(added).onConflictDoNothing().run();
    if (changes === 0) throw new ConflictException('There are already prices for that year');
    return added;
  }

  @Put(':year')
  edit(@Param('year') year: string, @Body() body: unknown): YearlyPrices {
    const update = parse(prices, body);
    const edited = this.db
      .update(yearlyPrices)
      .set(update)
      .where(eq(yearlyPrices.year, Number(year)))
      .returning()
      .get();
    if (!edited) throw noSuchYear();
    return edited;
  }

  @Delete(':year')
  @HttpCode(204)
  delete(@Param('year') year: string): void {
    const registered = this.db
      .select()
      .from(months)
      .where(between(months.month, `${year}-01`, `${year}-12`))
      .limit(1)
      .get();
    if (registered) throw new ConflictException('The year has registered months');
    const { changes } = this.db
      .delete(yearlyPrices)
      .where(eq(yearlyPrices.year, Number(year)))
      .run();
    if (changes === 0) throw noSuchYear();
  }
}
