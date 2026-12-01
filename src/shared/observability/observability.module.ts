import {
  Global,
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from "@nestjs/common";

import { MetricsController } from "./controllers/metrics/metrics.controller";
import { RequestContextMiddleware } from "./middlewares/request-context/request-context.middleware";
import { AppMetricsService } from "./services/app-metrics/app-metrics.service";
import { RequestContextService } from "./services/request-context/request-context.service";
import { StructuredLoggerService } from "./services/structured-logger/structured-logger.service";

@Global()
@Module({
  controllers: [MetricsController],
  providers: [
    RequestContextService,
    RequestContextMiddleware,
    StructuredLoggerService,
    AppMetricsService,
  ],
  exports: [RequestContextService, StructuredLoggerService, AppMetricsService],
})
export class ObservabilityModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestContextMiddleware)
      .forRoutes({ path: "*", method: RequestMethod.ALL });
  }
}
