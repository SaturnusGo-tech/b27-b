import { IsBoolean, IsOptional } from "class-validator";

export class AnalysisModeTogglesDto {
  @IsOptional()
  @IsBoolean()
  requirementsReview?: boolean;

  @IsOptional()
  @IsBoolean()
  requirementsReviewAndTestCases?: boolean;

  @IsOptional()
  @IsBoolean()
  testCasesOnly?: boolean;
}
