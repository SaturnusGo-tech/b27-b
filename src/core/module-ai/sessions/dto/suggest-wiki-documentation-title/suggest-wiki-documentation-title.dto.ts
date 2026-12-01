import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  ValidateNested,
} from "class-validator";

import { AnalysisTrackerReferenceDto } from "../create-analysis-session/create-analysis-session.dto";

export class SuggestWikiDocumentationTitleDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AnalysisTrackerReferenceDto)
  trackerReferences!: AnalysisTrackerReferenceDto[];

  @IsOptional()
  @IsIn(["ru", "en"])
  language?: "ru" | "en";
}
