import type { AnalysisTemplatePromptContext } from "../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { RequirementsReviewArtifact } from "../../types/requirements-review/requirements-review.types";
import type {
  TestCasesCoveragePlan,
  TestCasesGenerationBudget,
} from "../../types/test-cases/test-cases.types";
import type { TestCasesTmsKnowledgeProfile } from "../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";
import type { TestCasesGroundingBrief } from "../../services/test-cases-generator/grounding/test-cases-grounding-brief.service";
import { buildAnalysisTemplateDirectiveLines } from "../analysis-template-directives/analysis-template-directives.prompt";
import { buildTestCasesQualityGuardrails } from "../analysis-quality-guardrails/analysis-quality-guardrails.prompt";

const QA_STYLE_GUIDE_RU = [
  "QA_TEAM_TEST_CASE_WRITING_STANDARD:",
  "- Тест-кейс — пошаговая инструкция для проверки конкретного функционала. Его должен воспроизвести любой QA, ассесор, разработчик или менеджер без чтения предыдущих кейсов.",
  "- Title обязан содержать тестируемый сервис и путь к объекту: '<модуль/зона>. <сервис> – <объект/путь> – <сценарий>'. Примеры: 'Дом. Автоплатёж – Оплата выставленного счёта – счёт ЖКХ', 'Профиль. Страхование – Страхование квартиры – оплата услуги'.",
  "- В title запрещены слова-паразиты: 'проверка', 'корректный', 'валидный', 'работоспособность'. Title должен отвечать 'что проверяем', а не 'что мы проверяем'.",
  "- Objective/description раскрывает бизнес-ценность: зачем этот кейс нужен, какой риск или пользовательский сценарий он покрывает.",
  "- Preconditions обязательны и должны быть самостоятельными: ссылка на макет/доку/эпик, роль, стенд, тестовые данные, объект, помещение, лицевой счёт, настройки HQ/CRM, feature flag — только если это есть в источниках.",
  "- Запрещены preconditions-заглушки: 'система готова', 'пользователь авторизован', 'доступы настроены', если не названы конкретная роль, экран, объект, данные или настройка.",
  "- Каждый step — одно действие, в императиве: 'Перейти', 'Нажать', 'Ввести', 'Выбрать', 'Отметить'. Не объединяй два действия через 'и'.",
  "- Expected result должен описывать наблюдаемое состояние после конкретного шага: текст, кнопка, статус, редирект, модалка, таблица, значение, toast, ошибка, созданная запись, изменение в CRM/HQ/mobile.",
  "- Не пиши developer-only steps вроде 'отправить запрос' или 'проверить ответ API', если источник описывает UI/user flow. API допустим только если источник прямо задаёт API-only проверку.",
  "- Пиши понятным русским языком, без внутренних мемов, необъяснённых сокращений и англицизмов вроде 'кликнуть', 'тапнуть', 'свайпнуть', если можно сказать 'нажать', 'перейти', 'прокрутить'.",
  "- Пользовательские поля: productGroup = группа продуктов по HQ, product = продукт/функциональность в группе, regression = true только если кейс нужен в регрессе платформы или покрывает critical/high risk.",
].join("\n");

const QA_STYLE_GUIDE_EN = [
  "QA_TEAM_TEST_CASE_WRITING_STANDARD:",
  "- A test case is a reproducible human QA instruction for one concrete functionality. A new QA, assessor, developer or manager must be able to execute it without reading previous cases.",
  "- Title must contain the tested service and path to the tested object: '<module/domain>. <service> – <object/path> – <scenario>'.",
  "- Do not use filler words in title: 'check', 'correct', 'valid', 'works'. Title must answer what is being tested.",
  "- Objective/description must explain business value: why this case exists and what user or release risk it covers.",
  "- Preconditions are mandatory and standalone: mockup/doc/epic link, role, environment, test data, object, account, HQ/CRM/mobile settings or feature flag when present in sources.",
  "- Forbidden placeholder preconditions: 'system is ready', 'user is authorized', 'access is configured' unless concrete role, object, screen, account or setting is named.",
  "- Each step is exactly one imperative user/QA action. Do not merge actions with 'and'.",
  "- Expected result must describe observable system state after that step: text, button, status, redirect, modal, table, value, toast, error, created record, CRM/HQ/mobile state change.",
  "- Avoid developer-only steps such as 'send request' or 'check API response' when the source describes a UI/user flow. API is allowed only when the source is explicitly API-only.",
  "- Use clear business language, no team memes or unexplained abbreviations.",
  "- Custom fields: productGroup = HQ product group, product = product/functionality in that group, regression = true only for platform regression or critical/high risk coverage.",
].join("\n");

const stringifyReview = (
  review: RequirementsReviewArtifact | null,
): string => (review ? JSON.stringify(review) : "null");

const stringifyTmsKnowledge = (
  knowledge: TestCasesTmsKnowledgeProfile | null,
): string => (knowledge ? JSON.stringify(knowledge) : "null");

const stringifyGroundingBrief = (
  grounding: TestCasesGroundingBrief | null,
): string => (grounding ? JSON.stringify(grounding) : "null");

const stringifyBudget = (
  budget: TestCasesGenerationBudget | null,
): string => (budget ? JSON.stringify(budget) : "null");

const stringifyCoveragePlan = (
  plan: TestCasesCoveragePlan | null,
): string => (plan ? JSON.stringify(plan) : "null");

export const buildTestCasesPrompt = (
  context: SourceContext,
  review: RequirementsReviewArtifact | null,
  promptContext: AnalysisTemplatePromptContext,
  tmsKnowledge: TestCasesTmsKnowledgeProfile | null = null,
  groundingBrief: TestCasesGroundingBrief | null = null,
  budget: TestCasesGenerationBudget | null = null,
  coveragePlan: TestCasesCoveragePlan | null = null,
): string =>
  [
    promptContext.language === "en"
      ? "You are Sova, a senior QA analyst. Prepare a source-grounded, human-runnable test cases artifact."
      : "Ты — senior QA analyst Sova. Сформируй source-grounded artifact test cases, написанный человеческим QA-стилем проекта.",
    ...buildAnalysisTemplateDirectiveLines(promptContext),
    ...promptContext.template.testCaseInstructions,
    ...buildTestCasesQualityGuardrails(promptContext.language),
    promptContext.language === "en" ? QA_STYLE_GUIDE_EN : QA_STYLE_GUIDE_RU,
    ...(promptContext.language === "en"
      ? [
          "TEST_CASES_COVERAGE_PLAN is the primary generation plan. It links accepted requirements review, QA focus, evidence and TMS reference examples.",
          "If TEST_CASES_COVERAGE_PLAN.coverageItems is not empty, generate cases from it first. Every generated case must include trace.coverageItemIds for the plan item(s) it covers.",
          "Use trace.reviewRefs, trace.qaFocusRefs and trace.evidenceIds only from TEST_CASES_COVERAGE_PLAN or REQUIREMENTS_REVIEW_CONTEXT. Never invent these identifiers.",
          "Use TMS_REFERENCE_KNOWLEDGE as read-only product memory: precondition shape, step granularity, product vocabulary and title style. Do not copy existing cases.",
          "If a coverage item has tmsMatchKind='duplicate_candidate', do not create a duplicate. Create only a delta case for current-source differences or skip the item if there is no new coverage.",
          "TEST_CASE_SOURCE_GROUNDING_PROFILE is the secondary QA grounding contract when TMS examples are absent or weak.",
          "Use visual_observation evidence for UI entry points, visible labels, chat affordances, form controls, states and screenshots. Do not ignore VLM evidence.",
          "A human QA must understand actor, entryPoint, testData, preconditions, exact action and observable expected result from the test case itself.",
          "Every case must fill actor, entryPoint, testData, coverageReason and customFields. Use null customFields values only when sources and TMS references do not provide a safe value.",
          "Split unrelated capabilities into separate cases. A single case must test one user intent, business rule or risk-based flow.",
          "Do not create cases from guesses. If a review question blocks test design, create a clarification_blocked style case only when the plan marks it blockedByQuestion; otherwise leave it as a question, not a fake executable case.",
          "Every test case must reference sourceIds from the context and trace.sourceIds. Prefer evidenceIds when available.",
          "IDs are internal only, stable within the result and start with TC-. Never put TC-01/TC-02/case numbers into title.",
          "Treat TEST_CASES_GENERATION_BUDGET as a quality cap, not a volume target. chunkTargetCount is a soft upper bound; chunkMaxCount/maxCount are hard upper bounds.",
          "Rank cases by user/business risk: critical path, high-risk integrations, negative/boundary checks, then regression support.",
          "Return only JSON matching the schema.",
        ]
      : [
          "TEST_CASES_COVERAGE_PLAN — главный план генерации. Он связывает accepted requirements review, QA-focus, evidence и TMS reference examples.",
          "Если TEST_CASES_COVERAGE_PLAN.coverageItems не пустой, сначала генерируй cases из него. Каждый case обязан заполнить trace.coverageItemIds для покрытого plan item.",
          "trace.reviewRefs, trace.qaFocusRefs и trace.evidenceIds можно брать только из TEST_CASES_COVERAGE_PLAN или REQUIREMENTS_REVIEW_CONTEXT. Не придумывай эти идентификаторы.",
          "TMS_REFERENCE_KNOWLEDGE используй как read-only память продукта: форма предусловий, детализация шагов, продуктовый словарь и стиль title. никогда не копируй существующие TMS-кейсы.",
          "Если coverage item имеет tmsMatchKind='duplicate_candidate', не создавай дубль. Создай только delta-case для отличий текущего source context или пропусти item, если нового покрытия нет.",
          "TEST_CASE_SOURCE_GROUNDING_PROFILE — вторичный QA-grounding contract, если TMS-примеры отсутствуют или слабые.",
          "Используй visual_observation evidence для UI-точек входа, видимых labels, чата, controls, форм, состояний и скриншотов. Нельзя игнорировать VLM evidence.",
          "QA должен понять actor, entryPoint, testData, preconditions, точное действие и наблюдаемый expectedResult из самого тест-кейса.",
          "Каждый case обязан заполнить actor, entryPoint, testData, coverageReason и customFields. null в customFields допустим только если источники и TMS references не дают безопасного значения.",
          "Разделяй разные возможности на отдельные cases. Один case проверяет один user intent, business rule или risk-based flow.",
          "Не создавай cases по догадкам. Если review question блокирует test design, делай clarification_blocked style case только когда plan item содержит blockedByQuestion; иначе оставь это вопросом, а не фейковым executable case.",
          "Каждый test case обязан ссылаться на sourceIds из контекста и trace.sourceIds. evidenceIds заполняй, когда они есть в плане или review.",
          "ID — только внутренний идентификатор результата; он должен быть стабильным и начинаться с TC-. Никогда не добавляй TC-01/TC-02/номера кейсов в title.",
          "Воспринимай TEST_CASES_GENERATION_BUDGET как quality cap, а не план по количеству. chunkTargetCount — мягкий верхний ориентир; chunkMaxCount/maxCount — жесткие верхние пределы.",
          "Ранжируй cases по пользовательскому/бизнес-риску: critical path, high-risk integrations, negative/boundary checks, затем regression support.",
          "Верни только JSON, соответствующий schema.",
        ]),
    "",
    "TEST_CASES_GENERATION_BUDGET:",
    stringifyBudget(budget),
    "",
    "TEST_CASES_COVERAGE_PLAN:",
    stringifyCoveragePlan(coveragePlan),
    "",
    "TEST_CASE_SOURCE_GROUNDING_PROFILE:",
    stringifyGroundingBrief(groundingBrief),
    "",
    "TMS_REFERENCE_KNOWLEDGE:",
    stringifyTmsKnowledge(tmsKnowledge),
    "",
    "REQUIREMENTS_REVIEW_CONTEXT:",
    stringifyReview(review),
    "",
    "NORMALIZED_SOURCE_CONTEXT:",
    context.aiContextText,
  ].join("\n");
