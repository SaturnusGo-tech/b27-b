import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

const ITEM_KINDS = ["finding", "question"] as const;
const VOTES = ["positive", "negative"] as const;

export class UpsertReviewItemFeedbackDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  scopeId!: string;

  @IsIn(ITEM_KINDS)
  itemKind!: (typeof ITEM_KINDS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sectionKey?: string | null;

  @IsIn(VOTES)
  vote!: (typeof VOTES)[number];

  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(80, { each: true })
  reasonCodes!: string[];

  @IsString()
  @MaxLength(4_000)
  comment!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(600)
  itemTitle!: string;

  @IsString()
  @MaxLength(2_000)
  itemExcerpt!: string;
}
