import { IsString, MaxLength, MinLength } from "class-validator";

export class TestCaseStepDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  action!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  expectedResult!: string;
}
