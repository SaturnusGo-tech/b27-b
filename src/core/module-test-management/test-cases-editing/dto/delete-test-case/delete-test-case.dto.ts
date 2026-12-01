import { Type } from "class-transformer";
import { IsInt, Min } from "class-validator";

export class DeleteTestCaseDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRevision!: number;
}
