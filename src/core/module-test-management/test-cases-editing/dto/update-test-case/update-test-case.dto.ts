import { Type } from "class-transformer";
import { IsInt, Min, ValidateNested } from "class-validator";
import { EditableTestCaseDto } from "../editable-test-case/editable-test-case.dto";

export class UpdateTestCaseDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRevision!: number;

  @ValidateNested()
  @Type(() => EditableTestCaseDto)
  testCase!: EditableTestCaseDto;
}
