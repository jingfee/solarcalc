import { Module } from '@nestjs/common';
import { YearlyPricesController } from './yearly-prices.controller';

@Module({ controllers: [YearlyPricesController] })
export class YearlyPricesModule {}
