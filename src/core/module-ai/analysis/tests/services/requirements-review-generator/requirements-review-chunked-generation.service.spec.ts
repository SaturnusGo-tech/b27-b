import { SourceContextFormatterService } from "../../../../context/services/source-context-formatter/source-context-formatter.service";
import { RequirementsEvidenceLinkBuilderService } from "../../../services/requirements-evidence-link-builder/requirements-evidence-link-builder.service";
import { RequirementsEvidenceResolverService } from "../../../services/requirements-evidence-resolver/requirements-evidence-resolver.service";
import { RequirementsReviewGeneratorService } from "../../../services/requirements-review-generator/requirements-review-generator.service";
import { RequirementsReviewPreflightGuard } from "../../../services/requirements-review-generator/preflight/requirements-review-preflight.guard";
import { RequirementsReviewMergeService } from "../../../services/requirements-review-merge/requirements-review-merge.service";
import { RequirementsReviewSemanticValidatorService } from "../../../services/requirements-review-semantic-validator/requirements-review-semantic-validator.service";
import { ReviewAnalyticsFocusService } from "../../../services/review-analytics-focus/review-analytics-focus.service";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisTemplatePromptContext } from "../../../../templates/types/analysis-template-topology/analysis-template-topology.types";

describe("RequirementsReviewGeneratorService chunking", () => {
  it("chunks an oversized context even when the top-level source count is small", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: emptyReview(),
        outboundAudit: null,
      })),
    };
    const service = new RequirementsReviewGeneratorService(
      {
        requirementsReview: {
          chunkingEnabled: true,
          chunkMinSourceCount: 45,
          chunkMaxSources: 28,
          chunkMaxSourceContextChars: 1_000,
        },
        ai: {
          externalAcceptanceRequired: false,
          orchestration: { finalReviewEnabled: false },
        },
      } as never,
      client as never,
      {
        execute: jest.fn(async (input) => {
          const results = [];
          const manifest = [];
          for (let index = 0; index < input.chunks.length; index += 1) {
            const chunk = input.chunks[index];
            results.push(
              await input.operation({
                chunk,
                chunkId: `requirements_review-chunk-${index + 1}`,
                attemptModel: undefined,
              }),
            );
            const description = input.describeChunk(chunk, index);
            manifest.push({
              chunkId: `requirements_review-chunk-${index + 1}`,
              streamKind: input.streamKind,
              ...description,
              modelAssigned: null,
              attempts: [],
              status: description.wasTruncated ? "degraded" : "succeeded",
              artifactRefs: [`requirements_review-chunk-${index + 1}`],
            });
          }

          return { results, manifest };
        }),
      } as never,
      { createTargetForRole: jest.fn() } as never,
      { accept: jest.fn(async () => null) } as never,
      new RequirementsReviewMergeService(),
      new RequirementsReviewSemanticValidatorService(
        new RequirementsEvidenceResolverService(
          new RequirementsEvidenceLinkBuilderService(),
        ),
      ),
      new ReviewAnalyticsFocusService({ warn: jest.fn() } as never),
      new RequirementsReviewPreflightGuard({ error: jest.fn() } as never),
      new SourceContextFormatterService(),
      { info: jest.fn(), warn: jest.fn() } as never,
    );

    await service.generateWithAudit(makeOversizedContext(), promptContext());

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);

    const request = (
      client.createStructuredObjectWithAudit.mock.calls as unknown as Array<
        [
          Readonly<{
            schemaName: string;
            schema: Readonly<{
              required?: readonly string[];
              properties?: Readonly<Record<string, unknown>>;
            }>;
            prompt: string;
          }>,
        ]
      >
    )[0]![0];
    expect(request.schemaName).toBe("requirements_review_chunk");
    expect(request.schema.required).toEqual([
      "risks",
      "ambiguities",
      "contradictions",
      "gaps",
      "dependencies",
      "nonTestableAreas",
      "criticalChecks",
      "questions",
    ]);
    expect(request.schema.properties).toHaveProperty("risks");
    expect(request.schema.properties).toHaveProperty("gaps");
    expect(request.schema.properties).toHaveProperty("questions");
    expect(request.schema.properties).not.toHaveProperty("findings");
    expect(request.schema.properties).not.toHaveProperty("taskSummary");
    expect(request.prompt).toContain("schema requirements_review_chunk");
    expect(request.prompt).toContain("risks[], ambiguities[]");
    expect(request.prompt).toContain(
      "Не добавляй section/category/type внутрь finding object",
    );
  });

  it("keeps valid chunk section items and drops malformed chunk items", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (
          request: Readonly<{ metadata?: Readonly<{ chunkId?: string }> }>,
        ) => {
          const chunkNumber = Number(
            request.metadata?.chunkId?.match(/chunk-(\d+)$/)?.[1] ?? "1",
          );
          const evidenceId = `evidence:sovaqa-1-${chunkNumber}`;

          return {
            output: {
              risks: [
                {
                  title: "Повтор заголовка",
                  description: "Повтор заголовка",
                  impact: "Повтор заголовка",
                  action: "Модель должна не включать такой item.",
                  severity: "high",
                  evidence: [{ evidenceId }],
                },
              ],
              ambiguities: [],
              contradictions: [],
              gaps: [
                {
                  title: `Не описан fallback CRM ${chunkNumber}`,
                  description:
                    "В чанке есть требование к интеграции, но нет ожидаемого поведения при отказе CRM.",
                  impact:
                    "QA может пропустить отказ интеграции, а пользователь останется без понятного результата.",
                  action:
                    "PM/аналитику нужно зафиксировать expected result и текст ошибки для отказа CRM.",
                  severity: "high",
                  evidence: [{ evidenceId }],
                },
                {
                  title: "Ссылка на отсутствующий evidence",
                  description:
                    "Пункт с чужим evidenceId не должен валить весь chunk.",
                  impact:
                    "Иначе один плохой item уничтожает остальные валидные findings чанка.",
                  action:
                    "Отбросить item без semantic repair и сохранить валидные элементы.",
                  severity: "high",
                  evidence: [{ evidenceId: "evidence:missing" }],
                },
              ],
              dependencies: [],
              nonTestableAreas: [],
              criticalChecks: [],
              questions: [
                {
                  question: `Какой текст показывать при ошибке CRM ${chunkNumber}?`,
                  rationale:
                    "Без expected text невозможно стабилизировать acceptance-критерий.",
                  evidence: [{ evidenceId }],
                },
                {
                  question: "Вопрос без evidence должен быть отброшен",
                  rationale: "Без evidenceId этот вопрос не publishable.",
                  evidence: [],
                },
              ],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, {
      chunkingEnabled: true,
      chunkMinSourceCount: 45,
      chunkMaxSources: 28,
      chunkMaxSourceContextChars: 1_000,
    });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);
    expect(result.artifact.gaps).toHaveLength(3);
    expect(result.artifact.risks).toHaveLength(0);
    expect(result.artifact.questions).toHaveLength(3);
    expect(result.artifact.gaps[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
  });

  it("keeps provider-style chunk section findings with nested copy and evidence aliases", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (
          request: Readonly<{ metadata?: Readonly<{ chunkId?: string }> }>,
        ) => {
          const chunkNumber = Number(
            request.metadata?.chunkId?.match(/chunk-(\d+)$/)?.[1] ?? "1",
          );
          const evidenceId = `evidence:sovaqa-1-${chunkNumber}`;

          return {
            output: {
              risks: [],
              ambiguities: [],
              contradictions: [],
              gaps: [
                {
                  finding: {
                    headline: `Не зафиксирован fallback CRM ${chunkNumber}`,
                    details: {
                      text: "В источнике есть интеграция с CRM, но нет expected result при отказе.",
                    },
                    riskAssessment: {
                      qa: "QA не сможет написать отрицательный сценарий без ожидаемого состояния.",
                      business:
                        "Пользователь может получить неподтвержденное поведение при отказе интеграции.",
                    },
                    recommendedNextSteps: [
                      "PM/аналитику нужно добавить expected result и текст ошибки для отказа CRM.",
                    ],
                    priorityLabel: "High",
                    evidenceRefs: {
                      items: [{ ref: evidenceId }],
                    },
                  },
                },
              ],
              dependencies: [],
              nonTestableAreas: [],
              criticalChecks: [
                {
                  reviewItem: {
                    name: `Проверить ошибку CRM ${chunkNumber}`,
                    summary:
                      "Нужен отдельный acceptance-check на отказ интеграции.",
                    testingImpact: [
                      "Без проверки отказа CRM регрессия может пройти незамеченной.",
                    ],
                    nextAction: {
                      text: "QA должен добавить негативный сценарий отказа CRM в чек-лист релиза.",
                    },
                    severity: { level: "P1 high" },
                    citation: `См. ${evidenceId}`,
                  },
                },
              ],
              questions: [],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, {
      chunkingEnabled: true,
      chunkMinSourceCount: 45,
      chunkMaxSources: 28,
      chunkMaxSourceContextChars: 1_000,
    });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);
    expect(result.artifact.gaps).toHaveLength(3);
    expect(result.artifact.criticalChecks).toHaveLength(3);
    expect(result.artifact.gaps[0]?.title).toBe(
      "Не зафиксирован fallback CRM 1",
    );
    expect(result.artifact.gaps[0]?.severity).toBe("high");
    expect(result.artifact.gaps[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
    expect(result.artifact.criticalChecks[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
  });

  it("keeps real-world chunk findings with action, severity, and evidence aliases", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (
          request: Readonly<{ metadata?: Readonly<{ chunkId?: string }> }>,
        ) => {
          const chunkNumber = Number(
            request.metadata?.chunkId?.match(/chunk-(\d+)$/)?.[1] ?? "1",
          );
          const evidenceId = `evidence:sovaqa-1-${chunkNumber}`;

          return {
            output: {
              risks: [
                {
                  context: `В требованиях описан сценарий интеграции с CRM ${chunkNumber}, но не указано поведение при отказе. Это отдельный риск для QA.`,
                  productRisk:
                    "Команда может проверить только happy path и пропустить состояние, в котором пользователь не получает понятного результата.",
                  recommendedAction:
                    "PM/аналитику нужно зафиксировать expected result, пользовательский текст и критерий приемки для отказа CRM.",
                  priorityLevel: 1,
                  supportingEvidenceIds: [evidenceId],
                },
              ],
              ambiguities: [],
              contradictions: [],
              gaps: [
                {
                  issueSummary: `Не определён SLA обработки заявки ${chunkNumber}`,
                  context:
                    "В источнике описан сценарий обращения, но нет срока реакции или правила перехода в просрочку.",
                  userConsequence:
                    "Пользователь может ждать без предсказуемого статуса, а QA не сможет проверить граничные сроки.",
                  suggestedAction:
                    "Зафиксировать SLA, состояние просрочки и ожидаемые уведомления для пользователя.",
                  criticality: "must have",
                  evidenceSegmentIds: [evidenceId],
                },
              ],
              dependencies: [],
              nonTestableAreas: [],
              criticalChecks: [],
              questions: [],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, {
      chunkingEnabled: true,
      chunkMinSourceCount: 45,
      chunkMaxSources: 28,
      chunkMaxSourceContextChars: 1_000,
    });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);
    expect(result.artifact.risks).toHaveLength(3);
    expect(result.artifact.gaps).toHaveLength(3);
    expect(result.artifact.risks[0]?.title).toContain("Риск");
    expect(result.artifact.risks[0]?.description).toContain(
      "не указано поведение при отказе",
    );
    expect(result.artifact.risks[0]?.severity).toBe("high");
    expect(result.artifact.gaps[0]?.severity).toBe("critical");
    expect(result.artifact.risks[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
    expect(result.artifact.gaps[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
  });

  it("keeps chunk findings that provide an issue/title without a separate description", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (
          request: Readonly<{ metadata?: Readonly<{ chunkId?: string }> }>,
        ) => {
          const chunkNumber = Number(
            request.metadata?.chunkId?.match(/chunk-(\d+)$/)?.[1] ?? "1",
          );
          const evidenceId = `evidence:sovaqa-1-${chunkNumber}`;

          return {
            output: {
              risks: [
                {
                  title: `Не определено поведение при отказе CRM ${chunkNumber}`,
                  impact:
                    "QA сможет проверить только happy path, а отказ интеграции останется непокрытым.",
                  action:
                    "PM/аналитику нужно зафиксировать expected result и пользовательский текст ошибки.",
                  severity: "high",
                  evidence: [{ evidenceId }],
                },
              ],
              ambiguities: [],
              contradictions: [],
              gaps: [],
              dependencies: [],
              nonTestableAreas: [],
              criticalChecks: [],
              questions: [],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, {
      chunkingEnabled: true,
      chunkMinSourceCount: 45,
      chunkMaxSources: 28,
      chunkMaxSourceContextChars: 1_000,
    });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);
    expect(result.artifact.risks).toHaveLength(3);
    expect(result.artifact.risks[0]?.title).toContain("Риск");
    expect(result.artifact.risks[0]?.description).toContain(
      "Не определено поведение при отказе CRM 1",
    );
    expect(result.artifact.risks[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
  });

  it("keeps generic chunk findings when category is inside a nested provider wrapper", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (
          request: Readonly<{ metadata?: Readonly<{ chunkId?: string }> }>,
        ) => {
          const chunkNumber = Number(
            request.metadata?.chunkId?.match(/chunk-(\d+)$/)?.[1] ?? "1",
          );
          const evidenceId = `evidence:sovaqa-1-${chunkNumber}`;

          return {
            output: {
              findings: [
                {
                  reviewItem: {
                    category: "gap",
                    title: `Не описан fallback CRM ${chunkNumber}`,
                    description:
                      "Требование упоминает интеграцию, но не фиксирует поведение при недоступности CRM.",
                    impact: [
                      "Команда QA не сможет стабильно проверить отказ интеграции.",
                      "Пользователь может увидеть неопределенное состояние вместо понятной ошибки.",
                    ],
                    action: {
                      text: "PM/аналитику нужно добавить expected result для недоступности CRM.",
                    },
                    severity: { value: "high" },
                    evidence: [{ reference: evidenceId }],
                  },
                },
              ],
              questions: [],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, {
      chunkingEnabled: true,
      chunkMinSourceCount: 45,
      chunkMaxSources: 28,
      chunkMaxSourceContextChars: 1_000,
    });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);
    expect(result.artifact.gaps).toHaveLength(3);
    expect(result.artifact.gaps[0]?.title).toBe("Не описан fallback CRM 1");
    expect(result.artifact.gaps[0]?.evidenceRefs[0]?.evidenceId).toBe(
      "evidence:sovaqa-1-1",
    );
  });

  it("normalizes provider review JSON variants before strict validation", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: {
          task_summary: {
            title: "Variant artifact",
            objective:
              "Проверить, что нормализация принимает близкий к контракту JSON.",
            scopes: "Домофон; Управляющая компания",
            users: ["Житель"],
            integrations: ["CRM"],
            qa_focus: "Проверить входную точку и ошибки.",
            coverage_summary: "Покрытие по источникам модели.",
          },
          executive_summary: `${"Сводка ".repeat(2_000)}`,
          findings: [
            {
              category: "gap",
              issue: "Не описан fallback при недоступности CRM",
              details:
                "В требованиях нет поведения при ошибке интеграции, поэтому QA не может проверить негативный сценарий.",
              impact:
                "QA может пропустить отказ интеграции, а пользователь останется без понятного результата.",
              action:
                "PM/аналитику нужно зафиксировать ожидаемое поведение и текст ошибки при недоступности CRM.",
              priority: "major",
              evidence: [{ evidenceId: "evidence:sovaqa-1-1" }],
              extraFieldFromProvider: true,
            },
          ],
          critical_checks: [
            {
              name: "Проверить отображение ошибки пользователю",
              summary:
                "Нужна проверка текста и состояния UI при ошибке интеграции.",
              impact:
                "Без этой проверки релиз может уйти с непонятной ошибкой для пользователя.",
              action:
                "QA должен покрыть состояние ошибки CRM отдельной acceptance-проверкой.",
              severity: "critical",
              evidenceRefs: [{ evidenceId: "evidence:sovaqa-1-1" }],
            },
          ],
          open_questions: [
            {
              title: "Какой текст показывать при ошибке CRM?",
              why: "Без текста ошибки невозможно зафиксировать expected result.",
              evidence_ids: ["evidence:sovaqa-1-1"],
            },
          ],
        },
        outboundAudit: null,
      })),
    };
    const service = makeService(client, { chunkingEnabled: false });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(result.artifact.gaps).toHaveLength(1);
    const [gap] = result.artifact.gaps;
    expect(gap).toBeDefined();
    expect(gap!.severity).toBe("high");
    expect(gap!.evidenceRefs[0]?.evidenceId).toBe("evidence:sovaqa-1-1");
    expect(result.artifact.criticalChecks).toHaveLength(1);
    expect(result.artifact.questions).toHaveLength(1);
    expect(result.artifact.executiveSummary.length).toBeLessThanOrEqual(8_000);
  });

  it("rejects findings without evidenceId instead of assigning fallback evidence", async () => {
    const problems = {
      recordRequirementsReviewContextProblem: jest.fn(),
    };
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: {
          ...emptyReview(),
          risks: [
            {
              title: "Нельзя проверить сценарий",
              description:
                "Модель не указала evidenceId, поэтому finding не должен получить первый источник автоматически.",
              impact:
                "Без evidence нельзя доказать пункт и безопасно использовать его в review.",
              action:
                "Модель должна вернуть конкретный evidenceId или убрать finding.",
              severity: "high",
              sourceIds: ["tracker:SOVAQA-1"],
            },
          ],
          questions: [
            {
              question: "Что ожидается в CRM?",
              rationale: "Вопрос тоже не содержит evidenceId.",
              sourceIds: ["tracker:SOVAQA-1"],
            },
          ],
        },
        outboundAudit: null,
      })),
    };
    const service = makeService(
      client,
      { chunkingEnabled: false },
      { problems },
    );

    await expect(
      service.generateWithAudit(makeOversizedContext(), promptContext()),
    ).rejects.toMatchObject({ code: "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID" });
    expect(problems.recordRequirementsReviewContextProblem).toHaveBeenCalledWith(
      expect.objectContaining({
        schemaName: "requirements_review",
        streamKind: "requirements_review",
        role: "requirements_review",
        code: "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
        chunkId: null,
      }),
    );
  });

  it("does not turn unknown generic findings into risks by default", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: {
          ...emptyReview(),
          findings: [
            {
              type: "issue",
              title: "Общий пункт без доменной категории",
              description:
                "Даже с evidenceId generic issue не должен автоматически стать risk.",
              impact:
                "Generic issue без категории не должен попадать в review как риск.",
              action:
                "Модель должна выбрать точную секцию или не возвращать пункт.",
              severity: "high",
              evidence: [{ evidenceId: "evidence:sovaqa-1-1" }],
            },
          ],
        },
        outboundAudit: null,
      })),
    };
    const service = makeService(client, { chunkingEnabled: false });

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(result.artifact.risks).toHaveLength(0);
  });

  it("recovers a small single-task review through the chunk contract when the full review shape is invalid", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (request: Readonly<{ schemaName: string }>) => {
          if (request.schemaName === "requirements_review_chunk") {
            return {
              output: {
                risks: [],
                ambiguities: [],
                contradictions: [],
                gaps: [],
                dependencies: [],
                nonTestableAreas: [],
                criticalChecks: [],
                questions: [
                  {
                    question:
                      "Какая комиссия должна применяться к платежам цифровым рублем?",
                    rationale:
                      "В задаче указано, что размер комиссии будет уточнен позже, но одновременно требуется создавать мерчантов и задавать отдельную комиссию.",
                    evidence: [{ evidenceId: "evidence:pay-1-1" }],
                  },
                ],
              },
              outboundAudit: null,
            };
          }

          return {
            output: {
              ...emptyReview(),
              gaps: [
                {
                  title: "Комиссия не определена",
                  description: "Комиссия не определена",
                  impact:
                    "QA не сможет проверить корректность расчетов до фиксации правила.",
                  action:
                    "PM/аналитику нужно уточнить размер и правило применения комиссии.",
                  severity: "high",
                  evidence: [{ evidenceId: "evidence:pay-1-1" }],
                },
              ],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, { chunkingEnabled: false });

    const result = await service.generateWithAudit(
      makeSmallContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(2);
    expect(
      client.createStructuredObjectWithAudit.mock.calls[1]?.[0].schemaName,
    ).toBe("requirements_review_chunk");
    expect(result.artifact.gaps).toHaveLength(0);
    expect(result.artifact.questions).toHaveLength(1);
    expect(result.artifact.questions[0]?.question).toContain("комиссия");
  });

  it("runs a second questions-only recovery pass for acceptance-rich small tasks", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(
        async (request: Readonly<{
          schemaName: string;
          prompt?: string;
          metadata?: { chunkId?: string | null };
        }>) => {
          if (
            request.schemaName === "requirements_review_chunk" &&
            request.metadata?.chunkId === "single-scope-recovery-questions"
          ) {
            return {
              output: {
                risks: [
                  {
                    issue:
                      "Этот finding должен быть отброшен из questions-pass.",
                    impact:
                      "Второй recovery-pass не должен добавлять findings.",
                    action:
                      "Backend должен оставить только вопросы второго прохода.",
                    severity: "high",
                    evidence: [{ evidenceId: "evidence:story-1" }],
                  },
                ],
                ambiguities: [],
                contradictions: [],
                gaps: [],
                dependencies: [],
                nonTestableAreas: [],
                criticalChecks: [],
                questions: [
                  {
                    question:
                      "Что является финальным UI-решением: сториз, фулскрин-баннер или модальное окно?",
                    rationale:
                      "В источниках одновременно обсуждаются сториз, фулскрин-баннер и модальный экран, а это меняет acceptance criteria.",
                    evidence: [{ evidenceId: "evidence:story-1" }],
                  },
                  {
                    question:
                      "Что именно должно происходить по кнопке «Хорошо»: только закрытие или переход/запрос на backend?",
                    rationale:
                      "В контексте встречаются closeStories, переход на новость и backend-запрос.",
                    evidence: [{ evidenceId: "evidence:story-2" }],
                  },
                  {
                    question:
                      "Должен ли сториз оставаться доступным после одноразового автостарта?",
                    rationale:
                      "Повторный показ и состояние просмотренности влияют на тест-дизайн.",
                    evidence: [{ evidenceId: "evidence:story-4" }],
                  },
                  {
                    question:
                      "Какие аналитические события и атрибуты обязательны для сценария?",
                    rationale:
                      "Без схемы событий нельзя принять аналитику и отличить сценарий от прочих модалок.",
                    evidence: [{ evidenceId: "evidence:story-5" }],
                  },
                ],
              },
              outboundAudit: null,
            };
          }

          if (request.schemaName === "requirements_review_chunk") {
            return {
              output: {
                risks: [],
                ambiguities: [],
                contradictions: [],
                gaps: [],
                dependencies: [],
                nonTestableAreas: [],
                criticalChecks: [],
                questions: [
                  {
                    question:
                      "Нужно ли ограничивать показ экрана конкретными ЖК или объектами?",
                    rationale:
                      "Видимый контекст содержит разные варианты таргетинга, что влияет на rollout и тестовые данные.",
                    evidence: [{ evidenceId: "evidence:story-3" }],
                  },
                ],
              },
              outboundAudit: null,
            };
          }

          return {
            output: {
              ...emptyReview(),
              gaps: [
                {
                  title: "Формат экрана не определен",
                  description: "Формат экрана не определен",
                  impact:
                    "QA не сможет принять сценарий без финального UI-компонента.",
                  action:
                    "PM/аналитику нужно выбрать финальный формат экрана.",
                  severity: "high",
                  evidence: [{ evidenceId: "evidence:story-1" }],
                },
              ],
            },
            outboundAudit: null,
          };
        },
      ),
    };
    const service = makeService(client, { chunkingEnabled: false });

    const result = await service.generateWithAudit(
      makeAcceptanceRichSmallContext(),
      promptContext(),
    );

    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(3);
    expect(
      client.createStructuredObjectWithAudit.mock.calls[2]?.[0].prompt,
    ).toContain("SINGLE_SCOPE_ACCEPTANCE_QUESTIONS_PASS");
    expect(result.artifact.risks).toHaveLength(0);
    expect(result.artifact.gaps).toHaveLength(0);
    expect(result.artifact.questions).toHaveLength(5);
    expect(result.artifact.questions.map((question) => question.question)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("финальным UI-решением"),
        expect.stringContaining("кнопке «Хорошо»"),
        expect.stringContaining("аналитические события"),
      ]),
    );
  });

  it("does not let empty final acceptance erase a useful primary review", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: {
          ...emptyReview(),
          gaps: [
            {
              title: "Не описан fallback при недоступности CRM",
              description:
                "Без ожидаемого поведения при ошибке интеграции QA не может проверить негативный сценарий.",
              impact:
                "QA может пропустить отказ интеграции, и пользователь увидит неподтвержденное поведение.",
              action:
                "PM/аналитику нужно описать fallback, а QA — покрыть негативный сценарий.",
              severity: "high",
              evidence: [{ evidenceId: "evidence:sovaqa-1-1" }],
            },
          ],
        },
        outboundAudit: null,
      })),
    };
    const acceptance = jest.fn(async () => ({
      output: emptyReview(),
      outboundAudit: null,
    }));
    const service = makeService(
      client,
      { chunkingEnabled: false },
      { finalReviewEnabled: true, acceptance },
    );

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(acceptance).toHaveBeenCalledTimes(1);
    expect(result.artifact.gaps).toHaveLength(1);
  });

  it("does not let final acceptance introduce new findings or questions", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: emptyReview(),
        outboundAudit: null,
      })),
    };
    const acceptance = jest.fn(async () => ({
      output: {
        ...emptyReview(),
        gaps: [
          {
            title: "Не описан fallback при недоступности CRM",
            description:
              "Acceptance-модель не должна добавлять новый finding, которого не было в primary review.",
            impact:
              "Итоговый review стал бы не привязан к результатам chunk-owned анализа.",
            action:
              "Оставить добавление новых замечаний только на уровне исходных chunk-items.",
            severity: "high",
            evidence: [{ evidenceId: "evidence:sovaqa-1-1" }],
          },
        ],
        questions: [
          {
            question: "Какой текст показывать при ошибке CRM?",
            rationale:
              "Acceptance-модель не должна добавлять новый вопрос, которого не было в primary review.",
            evidence: [{ evidenceId: "evidence:sovaqa-1-1" }],
          },
        ],
      },
      outboundAudit: null,
    }));
    const service = makeService(
      client,
      { chunkingEnabled: false },
      { finalReviewEnabled: true, acceptance },
    );

    const result = await service.generateWithAudit(
      makeOversizedContext(),
      promptContext(),
    );

    expect(acceptance).toHaveBeenCalledTimes(1);
    expect(result.artifact.gaps).toHaveLength(0);
    expect(result.artifact.questions).toHaveLength(0);
  });

  it("does not retry requirements review generation on unknown evidence", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: {
          ...emptyReview(),
          gaps: [
            {
              title: "Не описан fallback при недоступности CRM",
              description:
                "Finding ссылается на evidenceId, которого нет в исходном контексте.",
              impact:
                "Повтор того же запроса не добавит отсутствующий источник и маскирует contract failure.",
              action:
                "Отклонить artifact как contract failure без repair-retry.",
              severity: "high",
              evidence: [{ evidenceId: "evidence:missing" }],
            },
          ],
        },
        outboundAudit: null,
      })),
    };
    const service = makeService(client, { chunkingEnabled: false });

    await expect(
      service.generateWithAudit(makeOversizedContext(), promptContext()),
    ).rejects.toMatchObject({ code: "AI_OUTPUT_UNKNOWN_EVIDENCE" });
    expect(client.createStructuredObjectWithAudit).toHaveBeenCalledTimes(1);
  });

  it("rejects duplicated title and description instead of rewriting review copy on backend", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: {
          ...emptyReview(),
          gaps: [
            {
              title: "Не описан fallback при недоступности CRM",
              description: "Не описан fallback при недоступности CRM",
              impact:
                "QA может пропустить отказ интеграции, и пользователь увидит неподтвержденное поведение.",
              action:
                "PM/аналитику нужно описать fallback, а QA — покрыть негативный сценарий.",
              severity: "high",
              evidence: [{ evidenceId: "evidence:sovaqa-1-1" }],
            },
          ],
        },
        outboundAudit: null,
      })),
    };
    const service = makeService(client, { chunkingEnabled: false });

    await expect(
      service.generateWithAudit(makeOversizedContext(), promptContext()),
    ).rejects.toMatchObject({ code: "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID" });
  });

  it("fails requirements review generation instead of returning an empty degraded artifact when all chunks fail", async () => {
    const client = {
      createStructuredObjectWithAudit: jest.fn(async () => ({
        output: { invalid: true },
        outboundAudit: null,
      })),
    };
    const service = makeService(client, {
      chunkingEnabled: true,
      chunkMinSourceCount: 45,
      chunkMaxSources: 28,
      chunkMaxSourceContextChars: 1_000,
    });

    await expect(
      service.generateWithAudit(makeOversizedContext(), promptContext()),
    ).rejects.toMatchObject({
      code: "AI_REQUIREMENTS_REVIEW_CHUNKED_GENERATION_FAILED",
    });
  });
});

function makeService(
  client: { createStructuredObjectWithAudit: jest.Mock },
  requirementsReviewConfig: Partial<{
    chunkingEnabled: boolean;
    chunkMinSourceCount: number;
    chunkMaxSources: number;
    chunkMaxSourceContextChars: number;
  }> = {},
  options: Partial<{
    finalReviewEnabled: boolean;
    acceptance: jest.Mock;
    problems: { recordRequirementsReviewContextProblem: jest.Mock };
  }> = {},
): RequirementsReviewGeneratorService {
  return new RequirementsReviewGeneratorService(
    {
      requirementsReview: {
        chunkingEnabled: requirementsReviewConfig.chunkingEnabled ?? true,
        chunkMinSourceCount: requirementsReviewConfig.chunkMinSourceCount ?? 45,
        chunkMaxSources: requirementsReviewConfig.chunkMaxSources ?? 28,
        chunkMaxSourceContextChars:
          requirementsReviewConfig.chunkMaxSourceContextChars ?? 1_000,
      },
      ai: {
        externalAcceptanceRequired: false,
        orchestration: {
          finalReviewEnabled: options.finalReviewEnabled ?? false,
        },
      },
    } as never,
    client as never,
    {
      execute: jest.fn(async (input) => {
        const results = [];
        const manifest = [];
        for (let index = 0; index < input.chunks.length; index += 1) {
          const chunk = input.chunks[index];
          try {
            results.push(
              await input.operation({
                chunk,
                chunkId: `requirements_review-chunk-${index + 1}`,
                attemptModel: undefined,
              }),
            );
          } catch {
            // Mirror production orchestrator semantics for this unit test: failed chunks
            // are represented in the manifest and excluded from the successful result set.
          }
          const description = input.describeChunk(chunk, index);
          manifest.push({
            chunkId: `requirements_review-chunk-${index + 1}`,
            streamKind: input.streamKind,
            ...description,
            modelAssigned: null,
            attempts: [],
            status: results.length > index ? "succeeded" : "failed",
            artifactRefs: [`requirements_review-chunk-${index + 1}`],
          });
        }

        return { results, manifest };
      }),
    } as never,
    { createTargetForRole: jest.fn() } as never,
    { accept: options.acceptance ?? jest.fn(async () => null) } as never,
    new RequirementsReviewMergeService(),
    new RequirementsReviewSemanticValidatorService(
      new RequirementsEvidenceResolverService(
        new RequirementsEvidenceLinkBuilderService(),
      ),
    ),
    new ReviewAnalyticsFocusService({ warn: jest.fn() } as never),
    new RequirementsReviewPreflightGuard({ error: jest.fn() } as never),
    new SourceContextFormatterService(),
    { info: jest.fn(), warn: jest.fn() } as never,
    undefined,
    options.problems as never,
  );
}

function emptyReview() {
  return {
    taskSummary: {
      title: "Разбор Epic",
      goal: "Проверить требования и подготовить QA к анализу scope.",
      scope: ["Проверены доступные требования из чанка."],
      actors: ["QA"],
      systems: ["SOVA"],
      qaFocus: ["Сверить критичные сценарии и открытые вопросы."],
      coverage: "Чанк проверен по доступным evidence-сегментам.",
    },
    executiveSummary: "Чанк проверен, критичных замечаний не найдено.",
    risks: [],
    ambiguities: [],
    contradictions: [],
    gaps: [],
    dependencies: [],
    nonTestableAreas: [],
    criticalChecks: [],
    questions: [],
    reviewAnalyticsFocus: null,
  };
}

function makeOversizedContext(): SourceContext {
  const evidenceSegments = Array.from({ length: 3 }, (_, index) => ({
    evidenceId: `evidence:sovaqa-1-${index + 1}`,
    sourceId: "tracker:SOVAQA-1:description",
    sourceKind: "tracker" as const,
    evidenceKind: "tracker_description" as const,
    label: `Описание ${index + 1}`,
    quote: `Очень длинное требование ${index + 1}. ${"x".repeat(15_000)}`,
    href: "https://issues.example.org/SOVAQA-1",
  }));

  return {
    documentationBindings: [],
    trackerTasks: [
      {
        sourceId: "tracker:SOVAQA-1",
        key: "SOVAQA-1",
        title: "Epic",
        browserUrl: "https://issues.example.org/SOVAQA-1",
        description: "Root scope",
        status: "Open",
        priority: null,
        issueType: "Epic",
        tags: ["SOVA"],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        attachments: [],
        historySignals: [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerScopeReferences: [],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments,
    sourceIndex: {
      primarySourceIds: ["tracker:SOVAQA-1"],
      usedSourceIds: ["tracker:SOVAQA-1"],
    },
    warnings: [],
    aiContextText: evidenceSegments.map((segment) => segment.quote).join("\n"),
    assembledAt: "2026-06-13T00:00:00.000Z",
  };
}

function makeSmallContext(): SourceContext {
  const evidenceSegments = [
    {
      evidenceId: "evidence:pay-1-1",
      sourceId: "tracker:SOVAQA-1:description",
      sourceKind: "tracker" as const,
      evidenceKind: "tracker_description" as const,
      label: "Описание задачи",
      quote:
        "Нужно добавить способ оплаты digital_ruble, поддержать psp_payment_method_id, создать мерчантов и отдельную комиссию. Размер комиссии будет уточнен позже.",
      href: "https://issues.example.org/SOVAQA-1",
    },
  ];

  return {
    documentationBindings: [],
    trackerTasks: [
      {
        sourceId: "tracker:SOVAQA-1",
        key: "SOVAQA-1",
        title: "[DML PAY] Новый способ оплаты - Цифровой рубль",
        browserUrl: "https://issues.example.org/SOVAQA-1",
        description: evidenceSegments[0]!.quote,
        status: "Open",
        priority: null,
        issueType: "Task",
        tags: ["SOVA"],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        attachments: [],
        historySignals: [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerScopeReferences: [],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments,
    sourceIndex: {
      primarySourceIds: ["tracker:SOVAQA-1"],
      usedSourceIds: ["tracker:SOVAQA-1"],
    },
    warnings: [],
    aiContextText: evidenceSegments[0]!.quote,
    assembledAt: "2026-06-13T00:00:00.000Z",
  };
}

function makeAcceptanceRichSmallContext(): SourceContext {
  const evidenceSegments = [
    {
      evidenceId: "evidence:story-1",
      sourceId: "tracker:SOVAQA-2:description",
      sourceKind: "tracker" as const,
      evidenceKind: "tracker_description" as const,
      label: "Формат экрана",
      quote:
        "В TASK_1 обсуждается сториз в ленте с автостартом и 10 слайдами или фулскрин-баннер с обязательным закрытием по кнопке «Хорошо». Также упоминался новый тип модального окна «Инфо».",
      href: "https://issues.example.org/SOVAQA-2",
    },
    {
      evidenceId: "evidence:story-2",
      sourceId: "tracker:SOVAQA-2:comment-1",
      sourceKind: "tracker" as const,
      evidenceKind: "tracker_comment" as const,
      label: "Действие кнопки",
      quote:
        "По кнопке «Хорошо» возможны варианты: закрытие через closeStories, переход на новость УК или fallback в зависимости от версии приложения. Также обсуждался backend-запрос с показом результата пользователю.",
      href: "https://issues.example.org/SOVAQA-2#comment-1",
    },
    {
      evidenceId: "evidence:story-3",
      sourceId: "tracker:SOVAQA-2:comment-2",
      sourceKind: "tracker" as const,
      evidenceKind: "tracker_comment" as const,
      label: "Таргетинг и rollout",
      quote:
        "Нужно уточнить, какие ЖК входят в запуск, показывать всем пользователям ЖК или только пользователям с продуктом «домофоны», а также старт и окончание показа.",
      href: "https://issues.example.org/SOVAQA-2#comment-2",
    },
    {
      evidenceId: "evidence:story-4",
      sourceId: "tracker:SOVAQA-2:comment-3",
      sourceKind: "tracker" as const,
      evidenceKind: "tracker_comment" as const,
      label: "Повторный показ и тайминг",
      quote:
        "После одноразового автостарта сториз может оставаться доступным в ленте или считаться полностью показанным. Для каждого из 10 слайдов обсуждается длительность 6 секунд или партнерская настройка.",
      href: "https://issues.example.org/SOVAQA-2#comment-3",
    },
    {
      evidenceId: "evidence:story-5",
      sourceId: "tracker:SOVAQA-2:comment-4",
      sourceKind: "tracker" as const,
      evidenceKind: "tracker_comment" as const,
      label: "Аналитика и макет",
      quote:
        "Нужны обязательные аналитические события и атрибут, который отличает сценарий про домофон от прочих модалок. Дизайн-ссылка неактуальна, тексты, копирайт и иллюстрация ещё меняются.",
      href: "https://issues.example.org/SOVAQA-2#comment-4",
    },
  ];

  return {
    documentationBindings: [],
    trackerTasks: [
      {
        sourceId: "tracker:SOVAQA-2",
        key: "SOVAQA-2",
        title: "Информационный экран про домофоны",
        browserUrl: "https://issues.example.org/SOVAQA-2",
        description: evidenceSegments.map((segment) => segment.quote).join("\n"),
        status: "Open",
        priority: null,
        issueType: "Task",
        tags: ["SOVA"],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        attachments: [],
        historySignals: [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerScopeReferences: [],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments,
    sourceIndex: {
      primarySourceIds: ["tracker:SOVAQA-2"],
      usedSourceIds: ["tracker:SOVAQA-2"],
    },
    warnings: [],
    aiContextText: evidenceSegments
      .map(
        (segment) =>
          `[EVIDENCE_SEGMENT]\nevidenceId=${segment.evidenceId}\nevidenceRole=clarification\n${segment.quote}`,
      )
      .join("\n\n"),
    assembledAt: "2026-06-13T00:00:00.000Z",
  };
}

function promptContext(): AnalysisTemplatePromptContext {
  return {
    language: "ru",
    template: {
      code: "requirements_completeness_review",
      version: "test",
      title: "Проверка требований",
      description: "Проверка требований",
      isDefault: true,
      isSelectable: true,
      supportedModes: ["requirements_review_and_test_cases"],
      reviewInstructions: [],
      testCaseInstructions: [],
      documentationInstructions: [],
      requiredOutputSections: [],
    },
    topology: {
      scopeId: "scope:SOVAQA-1",
      scopeIndex: 1,
      scopesTotal: 1,
      includeChildTasks: true,
      trackerTaskCount: 1,
      documentationCount: 0,
      hasDocumentation: false,
      hasTrackerMisses: false,
      hasTrackerWarnings: false,
    },
  } as unknown as AnalysisTemplatePromptContext;
}
