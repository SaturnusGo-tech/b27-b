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
  MinLength,
  ValidateNested,
} from "class-validator";

import {
  type AnalysisTemplateCode,
} from "../../../templates/types/analysis-template-code/analysis-template-code";
import { ANALYSIS_TEMPLATE_CODES } from "../../../templates/constants/analysis-template-code/analysis-template-code.constants";
import { AnalysisMode } from "../../types/analysis-mode/analysis-mode";
import { AnalysisModelSelectionDto } from "../analysis-model-selection/analysis-model-selection.dto";
import { AnalysisModeTogglesDto } from "../analysis-mode-toggles/analysis-mode-toggles.dto";
import { ANALYSIS_WIKI_DOCUMENTATION_MODES } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";

export class AnalysisTrackerReferenceDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(2048)
  reference!: string;

  @IsBoolean()
  includeChildTasks!: boolean;
}

export class AnalysisDocumentationBindingDto {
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

export class AnalysisWikiDocumentationDto {
  @IsOptional()
  @IsBoolean()
  writeConsent?: boolean;

  @IsOptional()
  @IsIn([...ANALYSIS_WIKI_DOCUMENTATION_MODES])
  mode?: (typeof ANALYSIS_WIKI_DOCUMENTATION_MODES)[number];

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(512)
  targetRootSlug?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(1024)
  parentPageSlug?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(1024)
  pageSlug?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(256)
  title?: string;
}

export class CreateAnalysisSessionDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(160)
  displayName?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AnalysisTrackerReferenceDto)
  trackerReferences!: AnalysisTrackerReferenceDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnalysisDocumentationBindingDto)
  documentationBindings?: AnalysisDocumentationBindingDto[];

  @IsOptional()
  @IsEnum(AnalysisMode)
  mode?: AnalysisMode;

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalysisModeTogglesDto)
  modeToggles?: AnalysisModeTogglesDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalysisModelSelectionDto)
  modelSelection?: AnalysisModelSelectionDto;

  @IsOptional()
  @IsIn(["ru", "en"])
  language?: "ru" | "en";

  @IsOptional()
  @IsIn([...ANALYSIS_TEMPLATE_CODES])
  templateCode?: AnalysisTemplateCode;

  @IsOptional()
  @IsBoolean()
  populateTrackerTask?: boolean;

  @IsOptional()
  @IsBoolean()
  publishTestCasesToTms?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalysisWikiDocumentationDto)
  wikiDocumentation?: AnalysisWikiDocumentationDto;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotencyKey?: string;
}

export class RetryFailedAnalysisSessionDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === "string" ? item.trim() : item))
      : value,
  )
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(2048, { each: true })
  trackerReferences?: string[];
}
