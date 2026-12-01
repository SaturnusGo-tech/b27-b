import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsInt, Min, ValidateNested } from "class-validator";
import { EditableTestCaseDto } from "../editable-test-case/editable-test-case.dto";

export class ReplaceTestCasesDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRevision!: number;

  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => EditableTestCaseDto)
  cases!: EditableTestCaseDto[];
}
