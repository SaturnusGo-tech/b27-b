import { Transform } from "class-transformer";
import { IsOptional, IsString, IsUrl, MaxLength } from "class-validator";

export class DocumentationSourceReaderQueryDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsUrl({ require_protocol: true, protocols: ["https"] })
  @MaxLength(4096)
  url!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(240)
  name?: string;
}

export class DocumentationSourcePreviewQueryDto extends DocumentationSourceReaderQueryDto {}
