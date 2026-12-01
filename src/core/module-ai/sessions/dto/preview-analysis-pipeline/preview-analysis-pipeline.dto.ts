import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from "class-validator";

import {
  type AnalysisTemplateCode,
} from "../../../templates/types/analysis-template-code/analysis-template-code";
import { ANALYSIS_TEMPLATE_CODES } from "../../../templates/constants/analysis-template-code/analysis-template-code.constants";
import { AnalysisMode } from "../../types/analysis-mode/analysis-mode";
import { AnalysisModelSelectionDto } from "../analysis-model-selection/analysis-model-selection.dto";
import { AnalysisModeTogglesDto } from "../analysis-mode-toggles/analysis-mode-toggles.dto";
import {
  AnalysisDocumentationBindingDto,
  AnalysisTrackerReferenceDto,
  AnalysisWikiDocumentationDto,
} from "../create-analysis-session/create-analysis-session.dto";

export class PreviewAnalysisPipelineDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  pipelineId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AnalysisTrackerReferenceDto)
  trackerReferences?: AnalysisTrackerReferenceDto[];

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
}
