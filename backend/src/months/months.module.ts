import { Module } from '@nestjs/common';
import { MonthsController } from './months.controller';

@Module({ controllers: [MonthsController] })
export class MonthsModule {}
