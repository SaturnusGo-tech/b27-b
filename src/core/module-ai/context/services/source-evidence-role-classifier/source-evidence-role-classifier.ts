import type { SourceEvidenceSegment } from "../../types/source-evidence/model/source-evidence.types";
import type { SourceEvidenceRole } from "../../types/source-evidence-role/source-evidence-role.types";

type EvidenceRoleInput = Pick<
  SourceEvidenceSegment,
  "evidenceKind" | "label" | "quote" | "sourceKind"
>;

export const classifySourceEvidenceRole = (
  segment: EvidenceRoleInput,
): SourceEvidenceRole => {
  const text = normalizeText(`${segment.label}\n${segment.quote}`);

  if (segment.evidenceKind === "tracker_history_signal") {
    return "history_signal";
  }

  if (hasExternalNoise(text)) {
    return "external_noise";
  }

  if (segment.evidenceKind === "visual_observation") {
    if (hasDesignMockup(text) || hasExpectedVisualState(text)) {
      return "design_mockup";
    }

    if (hasKnownDefect(text)) {
      return "known_defect";
    }

    return "example_data";
  }

  if (hasDesignMockup(text)) {
    return "design_mockup";
  }

  if (segment.evidenceKind === "tracker_comment") {
    if (hasQaLogistics(text) && !hasStrongRequirementLanguage(text)) return "qa_logistics";
    if (hasKnownDefect(text)) return "known_defect";
    if (hasRequirementClarification(text)) return "clarification";
    if (hasExampleData(text)) return "example_data";
    return "discussion";
  }

  if (segment.evidenceKind === "documentation_text") {
    if (hasQaLogistics(text) && !hasRequirementLanguage(text)) return "qa_logistics";
    if (hasKnownDefect(text) && !hasRequirementLanguage(text)) return "known_defect";
    return "requirement_source";
  }

  if (
    segment.evidenceKind === "tracker_title" ||
    segment.evidenceKind === "tracker_tags" ||
    segment.evidenceKind === "tracker_description"
  ) {
    return "requirement_source";
  }

  return "discussion";
};

const normalizeText = (value: string): string =>
  value
    .replace(/\s+/g, " ")
    .replace(/ё/g, "е")
    .trim()
    .toLowerCase();

const hasExternalNoise = (text: string): boolean =>
  /(?:sign in|log in|login|authorization required|страница входа|форма входа|авторизуйтесь|требуется авторизация|403 forbidden|404 not found|access denied|нет доступа к документу)/i
    .test(text);

const hasQaLogistics = (text: string): boolean =>
  /(?:можно тестировать|готово к тестированию|перед qa|перед проверк|до приемк|до при[её]мк|подтвердить актуальн|актуальн(?:ая|ую|ый).{0,60}(?:ревизи|стенд|коммит|ветк|сборк|депло[йе])|стенд|окружени|environment|test2|dev-?стенд|qa-?стенд|sandbox|ревизи|ветк|branch|merge|мердж|revert|реверт|deploy|депло[йе]|сборк|build|можно выкатывать|можно катить)/i
    .test(text);

const hasKnownDefect = (text: string): boolean =>
  /(?:известн(?:ый|ая|ое)?\s+баг|known defect|known issue|уже найден|уже зафиксирован|заведен(?:а)? баг|баг-?лог|bug[-\s]?log|дефект текущ|текущ(?:ая|ей|ую)? реализац|runtime|не работает|падает|ошибка|exception|stack trace|api stream error|stream error|server error|\b5\d{2}\b|500|502|503|504|авторизац.{0,80}падает|скриншот бага|воспроизводится|hotfix|hf)/i
    .test(text) && !hasStrongRequirementLanguage(text);

const hasDesignMockup = (text: string): boolean =>
  /(?:макет|figma|design|mockup|wireframe|прототип|ожидаем(?:ый|ое|ая|ые) экран|expected state|expected ui|эталонн(?:ый|ая|ое)|acceptance example|пример ожидаемого|должно выглядеть|визуальн(?:ое|ый|ая) требован)/i
    .test(text);

const hasExpectedVisualState = (text: string): boolean =>
  /(?:долж(?:ен|на|но|ны).{0,80}(?:отображ|показ|виден|экран|кнопк|поле|баннер|сториз)|ожидаем(?:ый|ое|ая|ые).{0,80}(?:состояни|отображ|экран|ui))/i
    .test(text);

const hasExampleData = (text: string): boolean =>
  /(?:пример(?:ы)?\s+(?:картин|изображ|фото|payload|json|данн|ответа|запроса)|sample(?:\s+payload|\s+image|\s+data)?|demo data|демо(?:нстрационн)?(?:ые|ая)?\s+данн|скриншот-пример|example image|example payload|тестов(?:ые|ая)\s+данн|на фото|фото(?:счетчик|сч[её]тчик)?)/i
    .test(text);

const hasRequirementClarification = (text: string): boolean =>
  hasStrongRequirementLanguage(text) &&
  /(?:уточн|договорились|решили|pm подтвердил|аналитик подтвердил|принимать как|считать успешн|долж(?:ен|на|но|ны)|нужно|требуется|обязательно|expected|acceptance|критери[ий]|scope|скоуп|входит|не входит|правило|бизнес-?правил)/i
    .test(text);

const hasRequirementLanguage = (text: string): boolean =>
  /(?:долж(?:ен|на|но|ны)|нужно|требуется|надо|обязательно|ожидаем(?:ый|ое|ая|ые)|expected|acceptance|критери[ий]|scope|скоуп|входит|не входит|меня[ею]т scope|границ[аы] scope|правило|бизнес-?правил|сценари|пользователь|qa должен|pm должен|аналитик должен)/i
    .test(text);

const hasStrongRequirementLanguage = (text: string): boolean =>
  /(?:ожидаем(?:ый|ое|ая|ые)|expected|acceptance|критери[ий]|scope|скоуп|входит|не входит|меня[ею]т scope|границ[аы] scope|правило|бизнес-?правил|сценари|пользователь|qa должен|pm должен|аналитик должен|долж(?:ен|на|но|ны).{0,100}(?:отображ|показ|скрыва|сохраня|созда|закрыв|переход|отправ|возвращ|доступ|получ|выбира|валидир|провер|разреш|запрещ))/i
    .test(text);
