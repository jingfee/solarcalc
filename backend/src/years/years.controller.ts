import { BadRequestException, Controller, Get, Inject, Param } from '@nestjs/common';
import type { YearMonth, YearResponse } from '@solarcalc/shared';
import { yearOf } from '../calculation/helpers';
import { calculateYear, changeFromYearBefore, figuresOf } from '../calculation/year-result';
import { CLOCK, type Clock, ongoingMonth } from '../clock';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import type { AppDatabase } from '../db/database';
import { DATABASE } from '../db/database.module';
import { adjustments, yearlyPrices } from '../db/schema';
import { registeredMonths } from '../months/registered-months';

@Controller('years')
export class YearsController {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('current')
  current(): YearResponse {
    return this.yearResponse(yearOf(ongoingMonth(this.clock, this.config.timezone)));
  }

  @Get(':year')
  read(@Param('year') year: string): YearResponse {
    if (!/^\d{4}$/.test(year) || Number(year) < 2000 || Number(year) > 2100) {
      throw new BadRequestException('The year must be 2000 to 2100');
    }
    return this.yearResponse(Number(year));
  }

  private yearResponse(year: number): YearResponse {
    const ongoing = ongoingMonth(this.clock, this.config.timezone);
    const registered = new Map(registeredMonths(this.db).map((month) => [month.month, month]));
    const allAdjustments = this.db.select().from(adjustments).all();

    const months = Array.from({ length: 12 }, (_, index): YearMonth => {
      const number = String(index + 1).padStart(2, '0');
      const month = `${year}-${number}`;
      const found = registered.get(month);
      if (!found) return { month, status: month < ongoing ? 'unregistered' : 'unfinished' };
      return {
        month,
        status: 'registered',
        figures: figuresOf(found),
        changeFromYearBefore: changeFromYearBefore(found, registered.get(`${year - 1}-${number}`)),
      };
    });

    // The year before the ongoing one is always there, to register December in January.
    const yearsWithData = [
      yearOf(ongoing) - 1,
      ...[...registered.keys()].map(yearOf),
      ...allAdjustments.map(({ date }) => yearOf(date)),
      ...this.db
        .select()
        .from(yearlyPrices)
        .all()
        .map((row) => row.year),
    ];

    return {
      year,
      firstYear: Math.min(...yearsWithData),
      lastYear: Math.max(yearOf(ongoing), ...yearsWithData),
      months,
      ...calculateYear(
        [...registered.values()].filter(({ month }) => yearOf(month) === year),
        allAdjustments.filter(({ date }) => yearOf(date) === year).map(({ amount }) => amount),
      ),
    };
  }
}
