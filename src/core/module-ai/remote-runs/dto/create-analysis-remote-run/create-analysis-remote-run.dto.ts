import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

import { AnalysisModelSelectionDto } from "../../../sessions/dto/analysis-model-selection/analysis-model-selection.dto";
import { AnalysisWikiDocumentationDto } from "../../../sessions/dto/create-analysis-session/create-analysis-session.dto";
import { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import { ANALYSIS_TEMPLATE_CODES } from "../../../templates/constants/analysis-template-code/analysis-template-code.constants";
import type { AnalysisTemplateCode } from "../../../templates/types/analysis-template-code/analysis-template-code";

export class AnalysisRemoteRunOverridesDto {
  @IsOptional()
  @IsBoolean()
  includeChildTasks?: boolean;

  @IsOptional()
  @IsIn(["ru", "en"])
  language?: "ru" | "en";

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalysisModelSelectionDto)
  modelSelection?: AnalysisModelSelectionDto;

  @IsOptional()
  @IsEnum(AnalysisMode)
  mode?: AnalysisMode;

  @IsOptional()
  @IsIn([...ANALYSIS_TEMPLATE_CODES])
  templateCode?: AnalysisTemplateCode;

  @IsOptional()
  @IsBoolean()
  populateTrackerTask?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalysisWikiDocumentationDto)
  wikiDocumentation?: AnalysisWikiDocumentationDto;
}

export class CreateAnalysisRemoteRunDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  scenarioId!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  trackerReference!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  idempotencyKey?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalysisRemoteRunOverridesDto)
  overrides?: AnalysisRemoteRunOverridesDto;
}
