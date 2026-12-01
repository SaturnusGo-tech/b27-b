import { AnalysisStage } from "../../../src/core/module-ai/sessions/types/analysis-stage/analysis-stage";
import { ProgressEventDraftBuilderService } from "../../../src/sub-modules/progress/events/services/progress-event-draft-builder/progress-event-draft-builder.service";

describe("Progress TMS knowledge event", () => {
  it("maps TMS knowledge progress to the knowledge workflow node", () => {
    const builder = new ProgressEventDraftBuilderService();

    const event = builder.event(
      "agent_step_completed",
      AnalysisStage.TestCasesGeneration,
      "completed",
      "QA-профиль тест-кейсов собран",
      {
        toolName: "tms_test_cases_knowledge_profile",
        matchedExamplesCount: 18,
      },
    );

    expect(event.payload).toMatchObject({
      workflowNodeId: "knowledge-tms-profile",
      stageLabel: "QA-эталоны TMS",
      eventLabel: "QA-профиль TMS подготовлен",
      matchedExamplesCount: 18,
    });
  });
});

