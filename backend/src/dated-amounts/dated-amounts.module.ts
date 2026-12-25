import { Module } from '@nestjs/common';
import { AdjustmentsController, InvestmentsController } from './dated-amounts.controller';

@Module({ controllers: [InvestmentsController, AdjustmentsController] })
export class DatedAmountsModule {}
