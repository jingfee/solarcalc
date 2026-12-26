import { Module } from '@nestjs/common';
import { VariableSupplyPriceController } from './variable-supply-price.controller';

@Module({ controllers: [VariableSupplyPriceController] })
export class GodelModule {}
