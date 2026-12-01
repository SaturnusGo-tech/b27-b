import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import { TestCaseStepDto } from "../test-case-step/test-case-step.dto";

const PRIORITIES = ["low", "medium", "high", "critical"] as const;
const TEST_TYPES = ["functional", "negative", "integration", "regression", "boundary"] as const;

export class EditableTestCaseDto {
  @IsString()
  @Matches(/^TC-[A-Z0-9][A-Z0-9-]{1,80}$/)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(3_000)
  objective!: string;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(1_500, { each: true })
  preconditions!: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => TestCaseStepDto)
  steps!: TestCaseStepDto[];

  @IsIn(PRIORITIES)
  priority!: (typeof PRIORITIES)[number];

  @IsIn(TEST_TYPES)
  testType!: (typeof TEST_TYPES)[number];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(160, { each: true })
  sourceIds!: string[];
}
