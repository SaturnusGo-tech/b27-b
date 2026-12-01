import { Global, Module } from "@nestjs/common";
import { WorkspaceCatalogService } from "./workspace-catalog.service";
import { WorkspaceController } from "./workspace.controller";
import { WorkspaceExportsService } from "./workspace-exports.service";

@Global()
@Module({
  controllers: [WorkspaceController],
  providers: [WorkspaceCatalogService, WorkspaceExportsService],
  exports: [WorkspaceCatalogService, WorkspaceExportsService],
})
export class WorkspaceModule {}
