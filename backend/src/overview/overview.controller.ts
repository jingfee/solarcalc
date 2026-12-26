import { Controller, Get, Inject } from '@nestjs/common';
import type { OverviewResponse } from '@solarcalc/shared';
import { calculateOverview } from '../calculation/overview';
import type { AppDatabase } from '../db/database';
import { DATABASE } from '../db/database.module';
import { adjustments, investments } from '../db/schema';
import { registeredMonths } from '../months/registered-months';

@Controller('overview')
export class OverviewController {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  @Get()
  read(): OverviewResponse {
    return calculateOverview(
      registeredMonths(this.db),
      this.db.select().from(investments).all(),
      this.db.select().from(adjustments).all(),
    );
  }
}
