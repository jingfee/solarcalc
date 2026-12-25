import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  type Type,
} from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { DatedAmount } from '@solarcalc/shared';
import { z } from 'zod';
import type { AppDatabase } from '../db/database';
import { DATABASE } from '../db/database.module';
import { adjustments, investments } from '../db/schema';
import { parse } from '../parse';

const date = z.iso
  .date()
  .refine((value) => value >= '2000' && value < '2101', 'The year must be 2000 to 2100');

const amount = z
  .number()
  .refine((value) => Number(value.toFixed(2)) === value, 'At most 2 decimals');

const noSuchRow = () => new NotFoundException('There is no such row');

/** The routes of one list of dated amounts; the lists differ only in which amounts they take. */
function datedAmountsController(
  path: string,
  table: typeof investments | typeof adjustments,
  amounts: z.ZodType<number>,
): Type {
  const row = z.object({ date, description: z.string().trim().min(1).max(200), amount: amounts });

  @Controller(path)
  class DatedAmountsController {
    constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

    /** Newest date first. */
    @Get()
    list(): DatedAmount[] {
      return this.db.select().from(table).orderBy(desc(table.date), desc(table.id)).all();
    }

    @Post()
    add(@Body() body: unknown): DatedAmount {
      return this.db.insert(table).values(parse(row, body)).returning().get();
    }

    @Put(':id')
    edit(@Param('id') id: string, @Body() body: unknown): DatedAmount {
      const edited = this.db
        .update(table)
        .set(parse(row, body))
        .where(eq(table.id, Number(id)))
        .returning()
        .get();
      if (!edited) throw noSuchRow();
      return edited;
    }

    @Delete(':id')
    @HttpCode(204)
    delete(@Param('id') id: string): void {
      const { changes } = this.db
        .delete(table)
        .where(eq(table.id, Number(id)))
        .run();
      if (changes === 0) throw noSuchRow();
    }
  }

  return DatedAmountsController;
}

export const InvestmentsController = datedAmountsController(
  'investments',
  investments,
  amount.positive(),
);

export const AdjustmentsController = datedAmountsController(
  'adjustments',
  adjustments,
  amount.refine((value) => value !== 0, 'May not be zero'),
);
