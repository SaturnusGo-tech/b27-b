export const TEST_CASES_UNKNOWN_SOURCE_RETRY_SUFFIX = [
  "",
  "[STRICT_SOURCE_RETRY]",
  "Предыдущий structured artifact был отклонён, потому что сослался на sourceId, которого нет в NORMALIZED_SOURCE_CONTEXT.",
  "Верни новый полный JSON artifact с нуля.",
  "Используй только точные значения sourceId, явно показанные в NORMALIZED_SOURCE_CONTEXT.",
  "Не сокращай, не преобразуй и не придумывай sourceId.",
].join("\n");

export const buildTestCasesUnknownSourceRetrySuffix = (
  language: "ru" | "en",
): string =>
  language === "en"
    ? [
        "",
        "[STRICT_SOURCE_RETRY]",
        "The previous structured artifact was rejected because it referenced a sourceId that is absent from NORMALIZED_SOURCE_CONTEXT.",
        "Return a new full JSON artifact from scratch.",
        "Use only exact sourceId values explicitly shown in NORMALIZED_SOURCE_CONTEXT.",
        "Do not shorten, transform, or invent sourceId values.",
      ].join("\n")
    : TEST_CASES_UNKNOWN_SOURCE_RETRY_SUFFIX;

export const buildTestCasesLowSpecificityRetrySuffix = (
  language: "ru" | "en",
): string =>
  language === "en"
    ? [
        "",
        "[STRICT_HUMAN_RUNNABLE_QA_RETRY]",
        "The previous artifact was rejected as low-specificity QA water.",
        "Return a new full JSON artifact from scratch.",
        "Every case must be runnable by a QA engineer without rereading the Epic: exact entry point, role, test data, action text/control/API surface, and observable assertion are required.",
        "Do not use placeholder preconditions such as 'service is deployed', 'roles are configured', or 'user is authorized' unless the source names the exact stand, role, account or configuration.",
        "Do not write generic steps such as 'send a request about X'; include where the request is sent and what exact text/action is performed.",
      ].join("\n")
    : [
        "",
        "[STRICT_HUMAN_RUNNABLE_QA_RETRY]",
        "Предыдущий artifact отклонён как low-specificity QA water.",
        "Верни новый полный JSON artifact с нуля.",
        "Каждый кейс должен быть исполним QA без повторного чтения Epic: обязательны точная точка входа, роль, тестовые данные, текст/контрол/API-surface действия и наблюдаемая проверка.",
        "Не используй placeholder-preconditions вроде 'сервис развернут', 'роли настроены', 'пользователь авторизован', если source не называет конкретный стенд, роль, аккаунт или настройку.",
        "Не пиши общие шаги вроде 'отправить запрос о X'; укажи, где отправляется запрос и какой именно текст/действие выполняется.",
      ].join("\n");
