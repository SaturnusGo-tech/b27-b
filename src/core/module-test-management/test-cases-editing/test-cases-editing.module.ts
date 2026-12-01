import { Module } from "@nestjs/common";

import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { EditableTestCasesController } from "./controllers/editable-test-cases/editable-test-cases.controller";
import { EditableTestCasesRepository } from "./repositories/editable-test-cases/editable-test-cases.repository";
import { EditableTestCasesService } from "./services/editable-test-cases/editable-test-cases.service";

@Module({
  imports: [PostgresPersistenceModule],
  controllers: [EditableTestCasesController],
  providers: [EditableTestCasesRepository, EditableTestCasesService],
  exports: [EditableTestCasesService],
})
export class TestCasesEditingModule {}
