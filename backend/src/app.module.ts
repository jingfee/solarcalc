import { type DynamicModule, Global, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { AuthModule } from './auth/auth.module';
import { BackupModule } from './backup/backup.module';
import { CLOCK, type Clock } from './clock';
import type { AppConfig } from './config/config';
import { ConfigModule } from './config/config.module';
import { DatedAmountsModule } from './dated-amounts/dated-amounts.module';
import { DatabaseModule, type DatabaseLocation } from './db/database.module';
import { FETCH } from './fetch';
import { GodelModule } from './godel/godel.module';
import { HealthController } from './health/health.controller';
import { MonthsModule } from './months/months.module';
import { OverviewModule } from './overview/overview.module';
import { YearlyPricesModule } from './yearly-prices/yearly-prices.module';
import { YearsModule } from './years/years.module';

export const API_PREFIX = 'api';

export interface AppOptions {
  /** Validated configuration. */
  config: AppConfig;
  /** Where the database lives. Defaults to the configured data directory; tests use memory. */
  database?: DatabaseLocation;
  /** Directory holding the built frontend. When omitted, only the API is served (e.g. in development). */
  staticDir?: string;
  /** Current time; injectable for tests. */
  now?: Clock['now'];
  /** How other sites are reached; injectable for tests. */
  fetch?: typeof fetch;
}

@Global()
@Module({})
export class AppModule {
  static register(options: AppOptions): DynamicModule {
    const staticFrontendModules = options.staticDir
      ? [
          ServeStaticModule.forRoot({
            rootPath: options.staticDir,
            // Unknown /api routes must stay JSON 404s instead of falling back to the frontend.
            exclude: [`/${API_PREFIX}/{*path}`],
          }),
        ]
      : [];

    return {
      module: AppModule,
      providers: [
        { provide: CLOCK, useValue: { now: options.now ?? (() => new Date()) } },
        { provide: FETCH, useValue: options.fetch ?? fetch },
      ],
      exports: [CLOCK, FETCH],
      imports: [
        ConfigModule.register(options.config),
        DatabaseModule.register(options.database ?? { dataDir: options.config.dataDir }),
        ScheduleModule.forRoot(),
        AuthModule,
        YearlyPricesModule,
        DatedAmountsModule,
        MonthsModule,
        OverviewModule,
        GodelModule,
        YearsModule,
        BackupModule,
        ...staticFrontendModules,
      ],
      controllers: [HealthController],
    };
  }
}
