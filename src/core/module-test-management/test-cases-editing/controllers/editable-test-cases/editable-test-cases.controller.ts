import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from "@nestjs/common";

import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import type { EditableTestCasesSnapshot } from "../../types/editable-test-cases/editable-test-cases.types";
import { DeleteTestCaseDto } from "../../dto/delete-test-case/delete-test-case.dto";
import { ReplaceTestCasesDto } from "../../dto/replace-test-cases/replace-test-cases.dto";
import { UpdateTestCaseDto } from "../../dto/update-test-case/update-test-case.dto";
import { EditableTestCasesService } from "../../services/editable-test-cases/editable-test-cases.service";

@Controller("api/analysis/sessions")
export class EditableTestCasesController {
  public constructor(
    private readonly service: EditableTestCasesService,
    private readonly users: RequestUserIdService,
  ) {}

  @Get(":sessionId/test-cases")
  async get(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<EditableTestCasesSnapshot> {
    return this.service.get(sessionId, await this.users.resolve(headers));
  }

  @Put(":sessionId/test-cases")
  async replace(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Body() body: ReplaceTestCasesDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<EditableTestCasesSnapshot> {
    return this.service.replace(
      sessionId,
      await this.users.resolve(headers),
      body.expectedRevision,
      body.cases,
    );
  }

  @Put(":sessionId/test-cases/:caseId")
  async updateOne(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Param("caseId") caseId: string,
    @Body() body: UpdateTestCaseDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<EditableTestCasesSnapshot> {
    return this.service.updateOne(
      sessionId,
      await this.users.resolve(headers),
      caseId,
      body.expectedRevision,
      body.testCase,
    );
  }

  @Delete(":sessionId/test-cases/:caseId")
  async deleteOne(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Param("caseId") caseId: string,
    @Query() query: DeleteTestCaseDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<EditableTestCasesSnapshot> {
    return this.service.deleteOne(
      sessionId,
      await this.users.resolve(headers),
      caseId,
      query.expectedRevision,
    );
  }
}
