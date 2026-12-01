export const REQUIREMENTS_REVIEW_QUALITY_GUARDRAILS = [
  "Цель результата — помочь принять продуктовые, разработческие и QA-решения, а не заполнить все разделы любой ценой.",
  "Пустой массив в разделе лучше, чем слабый, косвенный или формальный finding без практического влияния.",
  "Перед добавлением finding проверь три условия: прямой источник в evidence, понятное влияние на бизнес/требование/сценарий, конкретное действие для команды.",
  "Если хотя бы одно из трех условий не выполнено — не добавляй finding и не превращай его в вопрос.",
  "Не пиши проблемы ради проблем: не добавляй общие best practices, гипотетические edge cases, пожелания к процессу и замечания, которые не меняют реализацию, приемку или тест-дизайн.",
  "Не считай отсутствие документации, комментариев, дочерних задач или деталей дефектом само по себе; это проблема только если видимое требование из источников из-за этого нельзя реализовать или проверить.",
  "Историю изменений Tracker используй как risk/audit evidence: не пересказывай changelog, а отмечай только правки, которые меняют бизнес-логику, статус готовности, приоритет, сроки, ответственность, тестовый scope или противоречат текущему описанию/комментариям.",
  "Severity ставь по реальному влиянию: critical — блокер релиза/денег/данных/безопасности/compliance; high — риск ключевого сценария; medium/low — только если это меняет тестовое покрытие или приемку.",
  "Executive summary должен быть коротким: что понятно, что реально блокирует, какой следующий шаг; без пересказа источников и без общих фраз.",
  "Questions формулируй только там, где ответ изменит реализацию, приемку или тестирование; не задавай вопросы для полноты анкеты.",
  "Critical checks добавляй только для подтвержденного поведения или риска; не превращай их в универсальный QA-чеклист.",
] as const;

export const REQUIREMENTS_REVIEW_QUALITY_GUARDRAILS_EN = [
  "The goal is to help the team make product, engineering and QA decisions, not to fill every section at any cost.",
  "An empty array is better than a weak, indirect or formal finding with no practical impact.",
  "Before adding a finding, check three conditions: direct evidence, clear impact on business/requirement/scenario, and a concrete team action.",
  "If any of the three conditions is missing, do not add the finding and do not turn it into a question.",
  "Do not report issues for the sake of reporting issues: no generic best practices, hypothetical edge cases, process wishes, or notes that do not change implementation, acceptance, or test design.",
  "Do not treat missing documentation, comments, child tasks or details as a defect by itself; it is a problem only when a visible requirement cannot be implemented or verified because of it.",
  "Use Tracker history as risk/audit evidence: do not retell the changelog; mention only changes that affect business logic, readiness status, priority, deadlines, ownership, test scope, or contradict the current description/comments.",
  "Assign severity by real impact: critical — release/money/data/security/compliance blocker; high — key scenario risk; medium/low — only if it changes coverage or acceptance.",
  "Executive summary must be short: what is clear, what actually blocks, and the next step; no source retelling and no generic phrases.",
  "Ask questions only when the answer changes implementation, acceptance, or testing; do not ask questions just to complete a checklist.",
  "Add critical checks only for confirmed behavior or risk; do not turn them into a universal QA checklist.",
] as const;

export const TEST_CASES_QUALITY_GUARDRAILS = [
  "Цель результата — компактное полезное покрытие, а не максимально длинный список кейсов.",
  "Каждый test case обязан проверять отдельное поведение, риск или границу, напрямую поддержанные источниками или requirements review.",
  "Лучше меньше сильных кейсов, чем много однотипных вариаций без нового риска или нового ожидаемого результата.",
  "Не выдумывай UI-элементы, API-поля, роли, статусы, ошибки, интеграции и данные, которых нет в источниках.",
  "Если деталей мало, создай минимальный source-backed smoke/acceptance case с нейтральными шагами, а не детальный сценарий из догадок.",
  "Негативные, граничные, интеграционные и регрессионные кейсы добавляй только когда из источников видно соответствующее поведение, зависимость или риск.",
  "Если в Tracker history есть значимый сигнал смены статуса, приоритета, срока, описания или ответственности, учитывай его только как основание для конкретного регрессионного/приёмочного риска.",
  "Шаги должны быть исполнимыми: без 'проверить всё', 'убедиться, что работает' и других непроверяемых формулировок.",
  "Не создавай тест-кейс только для того, чтобы закрыть найденный gap, если gap нельзя превратить в проверяемое действие без новых требований.",
] as const;

export const TEST_CASES_QUALITY_GUARDRAILS_EN = [
  "The goal is compact useful coverage, not the longest possible list of cases.",
  "Each test case must verify a distinct behavior, risk or boundary directly supported by sources or by the requirements review.",
  "Fewer strong cases are better than many repetitive variants with no new risk or expected result.",
  "Do not invent UI elements, API fields, roles, statuses, errors, integrations or data that are absent from sources.",
  "If details are scarce, create a minimal source-backed smoke/acceptance case with neutral steps instead of a detailed invented scenario.",
  "Add negative, boundary, integration and regression cases only when the sources show the relevant behavior, dependency or risk.",
  "If Tracker history contains a significant status, priority, deadline, description or ownership change, use it only as a basis for a concrete regression/acceptance risk.",
  "Steps must be executable: no vague checks such as 'verify everything' or 'make sure it works'.",
  "Do not create a test case just to close a gap if the gap cannot become a verifiable action without new requirements.",
] as const;

export const EXTERNAL_ACCEPTANCE_QUALITY_GUARDRAILS = [
  "Твоя задача — независимая проверка полезности и полноты, а не поиск дополнительных проблем любой ценой.",
  "Не добавляй новый finding или test case, если он не проходит тот же фильтр: прямой источник, практическое влияние, конкретное действие.",
  "Если primary prompt уже покрывает видимые риски, верни компактный artifact без искусственного расширения.",
] as const;

export const buildRequirementsReviewQualityGuardrails = (
  language: "ru" | "en",
): readonly string[] =>
  language === "en"
    ? REQUIREMENTS_REVIEW_QUALITY_GUARDRAILS_EN
    : REQUIREMENTS_REVIEW_QUALITY_GUARDRAILS;

export const buildTestCasesQualityGuardrails = (
  language: "ru" | "en",
): readonly string[] =>
  language === "en"
    ? TEST_CASES_QUALITY_GUARDRAILS_EN
    : TEST_CASES_QUALITY_GUARDRAILS;
