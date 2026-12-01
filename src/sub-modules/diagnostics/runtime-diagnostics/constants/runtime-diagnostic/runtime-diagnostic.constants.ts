import type { RuntimeDiagnosticSeverity } from "../../types/runtime-diagnostic/runtime-diagnostic.types";

export const RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS = {
  severity: "diagnosticSeverity",
  module: "diagnosticModule",
  location: "diagnosticLocation",
  operation: "diagnosticOperation",
  code: "diagnosticCode",
  probableCause: "diagnosticProbableCause",
  markdown: "diagnosticMarkdown",
  httpStatus: "diagnosticHttpStatus",
  retryable: "diagnosticRetryable",
} as const;

export const RUNTIME_DIAGNOSTIC_SEVERITY_LABELS: Readonly<
  Record<RuntimeDiagnosticSeverity, string>
> = {
  warning: "Предупреждение",
  error: "Ошибка",
};

export const RUNTIME_DIAGNOSTIC_MARKDOWN_TITLE =
  "Диагностический лог Sova";

export const RUNTIME_DIAGNOSTIC_DEFAULT_PROBABLE_CAUSE =
  "Точная причина требует проверки server-side логов, однако backend сохранил безопасный диагностический контекст для быстрого разбора.";

export const RUNTIME_DIAGNOSTIC_CAUSE_BY_HTTP_STATUS: Readonly<
  Record<number, string>
> = {
  401: "Внешний сервис отклонил авторизацию. Вероятны истёкший токен, неверная конфигурация OAuth или недоступный service account.",
  403: "Внешний сервис запретил доступ к ресурсу. Вероятны недостаточные права, закрытый проект или ограничение на чтение конкретной сущности.",
  404: "Запрошенный ресурс не найден либо недоступен текущему интеграционному аккаунту.",
  408: "Зависимость не ответила в допустимое время. Сценарий похож на сетевой timeout.",
  425: "Внешняя система временно не готова обработать запрос; повтор позже обычно корректен.",
  429: "Внешний сервис ограничил частоту запросов. Сценарий похож на rate limit или квоту.",
};

export const RUNTIME_DIAGNOSTIC_CAUSE_BY_CODE: Readonly<Record<string, string>> = {
  ANALYSIS_RECOVERY_SCHEDULED:
    "Worker обнаружил потерю heartbeat или истечение lease и безопасно вернул job в очередь исполнения.",
  ANALYSIS_COMPLETED_WITH_WARNINGS:
    "Анализ завершён, но один или несколько вспомогательных шагов завершились нефатальными предупреждениями. Изучите warning-события в ходе анализа.",
};

export const RUNTIME_DIAGNOSTIC_CAUSE_BY_CATEGORY: Readonly<
  Record<string, string>
> = {
  business_validation:
    "Запрос или текущее состояние не соответствуют допустимому бизнес-контракту.",
  external_dependency:
    "Сбой произошёл на стороне внешней зависимости либо при обращении к ней.",
  transient_retryable:
    "Зафиксирован временный сбой зависимости; backend допускает повтор выполнения.",
  pipeline_execution:
    "Пайплайн анализа прервался до достижения согласованного терминального состояния.",
  persistence:
    "Проблема возникла при сохранении данных или обновлении состояния в persistence-слое.",
  data_contract:
    "Ответ внешней системы или AI-провайдера не соответствует ожидаемому контракту данных.",
  configuration:
    "Backend обнаружил некорректную или неполную конфигурацию окружения.",
};
