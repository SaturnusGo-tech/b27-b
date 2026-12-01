import { AI_EXTERNAL_AUTO_MODEL_ID } from "../../../analysis/constants/ai-model-selection/ai-model-selection.constants";
import { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type {
  AnalysisRemoteRunAllowedOverride,
  AnalysisRemoteRunScenario,
  AnalysisRemoteRunScenarioId,
} from "../../types/analysis-remote-run/analysis-remote-run.types";

export const ANALYSIS_REMOTE_RUN_SCENARIO_IDS = [
  "sova_ai_pay_attention_run_shift_left",
  "sova_ai_pay_attention_run_audit",
  "sova_ai_pay_attention_run_test_cases",
  "sova_ai_pay_attention_run_audit_and_test_cases",
] as const satisfies readonly AnalysisRemoteRunScenarioId[];

const STANDARD_REMOTE_RUN_OVERRIDES = [
  "includeChildTasks",
  "language",
  "modelSelection",
  "wikiDocumentation",
] as const satisfies readonly AnalysisRemoteRunAllowedOverride[];

export const ANALYSIS_REMOTE_RUN_SCENARIOS: readonly AnalysisRemoteRunScenario[] = [
  {
    id: "sova_ai_pay_attention_run_shift_left",
    triggerTag: "sova_ai_pay_attention_run_shift_left",
    title: "Shift-left проверка полноты требований",
    description:
      "Удалённый аудит постановки до разработки: полнота требований, критерии приемки, пробелы и вопросы.",
    mode: AnalysisMode.RequirementsReview,
    templateCode: "requirements_completeness_review",
    populateTrackerTask: true,
    includeChildTasks: true,
    language: "ru",
    modelSelection: {
      mode: "external",
      modelId: AI_EXTERNAL_AUTO_MODEL_ID,
    },
    allowedOverrides: STANDARD_REMOTE_RUN_OVERRIDES,
  },
  {
    id: "sova_ai_pay_attention_run_audit",
    triggerTag: "sova_ai_pay_attention_run_audit",
    title: "Аудит требований",
    description:
      "Удалённый продуктовый QA-аудит задачи и связанных источников с публикацией результата в Tracker.",
    mode: AnalysisMode.RequirementsReview,
    templateCode: "standard_product_review",
    populateTrackerTask: true,
    includeChildTasks: true,
    language: "ru",
    modelSelection: {
      mode: "external",
      modelId: AI_EXTERNAL_AUTO_MODEL_ID,
    },
    allowedOverrides: STANDARD_REMOTE_RUN_OVERRIDES,
  },
  {
    id: "sova_ai_pay_attention_run_test_cases",
    triggerTag: "sova_ai_pay_attention_run_test_cases",
    title: "Генерация тест-кейсов",
    description:
      "Удалённая генерация тест-кейсов по задаче и связанному контексту с публикацией результата в Tracker.",
    mode: AnalysisMode.TestCasesOnly,
    templateCode: "test_coverage_design",
    populateTrackerTask: true,
    includeChildTasks: true,
    language: "ru",
    modelSelection: {
      mode: "external",
      modelId: AI_EXTERNAL_AUTO_MODEL_ID,
    },
    allowedOverrides: STANDARD_REMOTE_RUN_OVERRIDES,
  },
  {
    id: "sova_ai_pay_attention_run_audit_and_test_cases",
    triggerTag: "sova_ai_pay_attention_run_audit_and_test_cases",
    title: "Аудит и тест-кейсы",
    description:
      "Удалённый аудит требований и генерация тест-кейсов одним запуском существующего Sova pipeline.",
    mode: AnalysisMode.RequirementsReviewAndTestCases,
    templateCode: "standard_product_review",
    populateTrackerTask: true,
    includeChildTasks: true,
    language: "ru",
    modelSelection: {
      mode: "external",
      modelId: AI_EXTERNAL_AUTO_MODEL_ID,
    },
    allowedOverrides: STANDARD_REMOTE_RUN_OVERRIDES,
  },
];
