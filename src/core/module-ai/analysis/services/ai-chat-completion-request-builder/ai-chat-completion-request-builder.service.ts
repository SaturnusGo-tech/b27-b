import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type {
  AiCompletionRequestBody,
  AiModelTarget,
  AiStructuredOutputRequest,
} from "../../types/ai-completions/ai-completions.types";
import { buildAiCompletionRequestBody } from "./ai-completion-request-body.factory";

@Injectable()
export class AiChatCompletionRequestBuilderService {
  public constructor(private readonly config: AppConfigService) {}

  build(
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
  ): AiCompletionRequestBody {
    return buildAiCompletionRequestBody({
      request: input,
      target,
      maxOutputTokensLimit: this.config.openAiLimits.maxOutputTokens,
    });
  }
}
