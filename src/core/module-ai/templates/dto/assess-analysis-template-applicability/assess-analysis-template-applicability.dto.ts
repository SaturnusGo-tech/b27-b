import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from "class-validator";

import { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisTemplateCode } from "../../types/analysis-template-code/analysis-template-code";
import { ANALYSIS_TEMPLATE_CODES } from "../../constants/analysis-template-code/analysis-template-code.constants";

class ApplicabilityTrackerReferenceDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(2048)
  reference!: string;

  @IsBoolean()
  includeChildTasks!: boolean;
}

class ApplicabilityDocumentationBindingDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsUrl({ require_protocol: true, protocols: ["https"] })
  @MaxLength(4096)
  documentationUrl!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(2048)
  trackerReference!: string;
}

export class AssessAnalysisTemplateApplicabilityDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ApplicabilityTrackerReferenceDto)
  trackerReferences!: ApplicabilityTrackerReferenceDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplicabilityDocumentationBindingDto)
  documentationBindings?: ApplicabilityDocumentationBindingDto[];

  @IsEnum(AnalysisMode)
  mode!: AnalysisMode;

  @IsOptional()
  @IsIn([...ANALYSIS_TEMPLATE_CODES])
  templateCode?: AnalysisTemplateCode;
}
