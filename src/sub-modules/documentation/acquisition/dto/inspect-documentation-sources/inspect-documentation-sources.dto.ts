import { Transform } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsString,
  IsUrl,
  MaxLength,
} from "class-validator";

export class InspectDocumentationSourcesDto {
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === "string" ? item.trim() : item))
      : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @IsUrl({ require_protocol: true, protocols: ["https"] }, { each: true })
  @MaxLength(4096, { each: true })
  documentationUrls!: string[];
}
