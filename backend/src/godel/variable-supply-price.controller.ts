import { ConflictException, Controller, Get, Inject, Logger, Param } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { VariableSupplyPriceResponse } from '@solarcalc/shared';
import { previousMonth } from '../calculation/helpers';
import { CLOCK, type Clock, latestFinishedMonth } from '../clock';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import type { AppDatabase } from '../db/database';
import { DATABASE } from '../db/database.module';
import { months } from '../db/schema';
import { FETCH } from '../fetch';
import { fetchGodelPrice } from './godel-price';

@Controller('variable-supply-price')
export class VariableSupplyPriceController {
  private readonly logger = new Logger(VariableSupplyPriceController.name);

  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(FETCH) private readonly fetcher: typeof fetch,
  ) {}

  /**
   * GodEl's page does not say which month its price is for, so it is only offered for the latest
   * finished month, while that one is not registered.
   */
  @Get(':month')
  async read(@Param('month') month: string): Promise<VariableSupplyPriceResponse> {
    if (
      month !== latestFinishedMonth(this.clock, this.config.timezone) ||
      this.registeredMonth(month)
    ) {
      throw new ConflictException('Only for the latest finished month, before it is registered');
    }

    let price: number;
    try {
      price = await fetchGodelPrice(this.fetcher);
    } catch (error) {
      this.logger.warn(`Could not fetch GodEl’s price: ${String(error)}`);
      return { price: null, reason: 'failed' };
    }

    const previous = this.registeredMonth(previousMonth(month));
    if (previous?.variableSupplyPrice === price) return { price: null, reason: 'notUpdated' };
    return { price, checkIt: !previous };
  }

  private registeredMonth(month: string) {
    return this.db.select().from(months).where(eq(months.month, month)).get();
  }
}
