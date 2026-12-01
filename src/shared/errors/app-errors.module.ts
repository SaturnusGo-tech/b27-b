import { Global, Module } from "@nestjs/common";

import { AppExceptionFilter } from "./filters/app-exception/app-exception.filter";
import { RedactionService } from "./services/redaction/redaction.service";

@Global()
@Module({
  providers: [RedactionService, AppExceptionFilter],
  exports: [RedactionService, AppExceptionFilter],
})
export class AppErrorsModule {}
