import type { AnalysisTemplatePromptContext } from "../../../templates/types/analysis-template-topology/analysis-template-topology.types";

const resolveLanguageInstruction = (
  language: AnalysisTemplatePromptContext["language"],
): string =>
  language === "en"
    ? "Write all user-facing narrative fields in English. Keep schema keys, enum values, identifiers and source IDs unchanged."
    : "Пиши все пользовательские текстовые поля артефакта на русском языке. Ключи schema, enum-значения, идентификаторы и sourceIds не переводи.";

const resolveScopeIsolationInstruction = (
  context: AnalysisTemplatePromptContext,
): string =>
  context.language === "en"
    ? context.topology.scopesTotal > 1
      ? `You are looking at scope ${context.topology.scopeIndex} of ${context.topology.scopesTotal} within one session. Analyze only the current scope ${context.topology.scopeId} and do not mix it with adjacent scopes.`
      : `You are looking at the only scope ${context.topology.scopeId}. Analyze only its contents.`
    : context.topology.scopesTotal > 1
      ? `Перед тобой scope ${context.topology.scopeIndex} из ${context.topology.scopesTotal} в рамках одной сессии. Анализируй только текущий scope ${context.topology.scopeId} и не смешивай его с соседними scope.`
      : `Перед тобой единственный scope ${context.topology.scopeId}. Анализируй только его содержимое.`;

const resolveChildTraversalInstruction = (
  context: AnalysisTemplatePromptContext,
): string =>
  context.language === "en"
    ? context.topology.includeChildTasks
      ? "Child task traversal was enabled for the root issue. Use child Tracker context as clarification of the current scope, not as an independent adjacent scope."
      : "Child task traversal was not requested for the root issue. Do not assume child task contents beyond the provided sources."
    : context.topology.includeChildTasks
      ? "Для root-задачи был разрешён обход дочерних задач. Используй дочерний Tracker-контекст как уточнение текущего scope, а не как самостоятельный соседний scope."
      : "Обход дочерних задач для root-задачи не запрашивался. Не предполагай содержимое child-задач сверх предоставленных источников.";

const resolveDocumentationInstruction = (
  context: AnalysisTemplatePromptContext,
): string =>
  context.language === "en"
    ? context.topology.hasDocumentation
      ? `The current scope has linked documentation sources: ${context.topology.documentationCount}. Use only this documentation and do not carry its requirements into other scopes.`
      : "No documentation is linked to the current scope. Use only the provided Tracker context and do not infer requirements beyond it."
    : context.topology.hasDocumentation
      ? `К текущему scope привязано документаций: ${context.topology.documentationCount}. Используй только эту документацию и не переноси её требования на другие scope.`
      : "К текущему scope документация не привязана. Опирайся только на предоставленный Tracker-контекст и не достраивай требования сверх него.";

const resolveAcquisitionCautionInstruction = (
  context: AnalysisTemplatePromptContext,
): string | null =>
  context.topology.hasTrackerMisses || context.topology.hasTrackerWarnings
    ? context.language === "en"
      ? "Some linked Tracker context may be unavailable or constrained by read limits. Do not compensate with guesses; formulate conclusions and questions only from visible sources."
      : "Часть связанного Tracker-контекста могла быть недоступна или ограничена лимитами чтения. Не компенсируй это догадками; выводы и вопросы формулируй только из видимых источников."
    : null;

const resolveTemplateFocusInstruction = (
  context: AnalysisTemplatePromptContext,
): string =>
  context.language === "en"
    ? `Template ${context.template.code} defines the selection focus, not an obligation to fill every category. If sources do not contain material for the template focus, return fewer items and do not create artificial issues.`
    : `Шаблон ${context.template.code} задаёт фокус отбора, а не обязанность заполнить все категории. Если в источниках нет материала по фокусу шаблона, возвращай меньше элементов и не создавай искусственные проблемы.`;

export const buildAnalysisTemplateDirectiveLines = (
  context: AnalysisTemplatePromptContext,
): readonly string[] => {
  const caution = resolveAcquisitionCautionInstruction(context);

  return [
    resolveLanguageInstruction(context.language),
    context.language === "en"
      ? `Active analysis profile: ${context.template.code}@${context.template.version}.`
      : `Активный аналитический профиль: ${context.template.code}@${context.template.version}.`,
    resolveScopeIsolationInstruction(context),
    resolveChildTraversalInstruction(context),
    resolveDocumentationInstruction(context),
    resolveTemplateFocusInstruction(context),
    context.language === "en"
      ? "Do not move generic template requirements into the result unless they are confirmed by the current sources."
      : "Не переноси типовые требования шаблона в результат, если они не подтверждены текущими источниками.",
    ...(caution ? [caution] : []),
  ];
};
