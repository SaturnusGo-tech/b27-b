import { Global, Module } from "@nestjs/common";

import { PostgresDatabaseService } from "./postgres/services/postgres-database/postgres-database.service";

@Global()
@Module({
  providers: [PostgresDatabaseService],
  exports: [PostgresDatabaseService],
})
export class PostgresPersistenceModule {}
