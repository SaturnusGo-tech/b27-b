import { Transform } from "class-transformer";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

import { AI_MODEL_EXECUTION_MODES } from "../../../analysis/constants/ai-model-selection/ai-model-selection.constants";
import type { AiModelExecutionMode } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";

export class AnalysisModelSelectionDto {
  @IsOptional()
  @IsIn([...AI_MODEL_EXECUTION_MODES])
  mode?: AiModelExecutionMode;

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(128)
  modelId?: string;
}
