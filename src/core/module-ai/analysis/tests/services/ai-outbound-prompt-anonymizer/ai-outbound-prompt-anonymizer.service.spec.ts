import { AiOutboundPromptAnonymizerService } from "../../../services/ai-outbound-prompt-anonymizer/ai-outbound-prompt-anonymizer.service";

describe("AI outbound prompt anonymizer", () => {
  it("sanitizes sensitive values before an external model receives the prompt", () => {
    const anonymizer = new AiOutboundPromptAnonymizerService();
    const prompt = [
      "text:",
      "Иван Петров просит проверить оплату после отмены заказа.",
      "Комментарий сохраняет бизнес-суть: нужно проверить повторное списание.",
      "Email: ivan.petrov@example.internal",
      "Phone: +7 999 123-45-67",
      "Link: https://tracker.internal.example/QUEUE-123?user=ivan&token=raw",
      "Authorization: Bearer abcdefghijklmnop",
      "cookie=sessionid=secret-cookie",
      "Задача QUEUE-123 воспроизводится повторно.",
      "",
      "Повтор email: ivan.petrov@example.internal",
    ].join("\n");

    const result = anonymizer.anonymize(prompt, "preserve_context_semantics");

    expect(result.prompt).toContain("нужно проверить повторное списание");
    expect(result.prompt).not.toContain("Иван Петров");
    expect(result.prompt).not.toContain("ivan.petrov@example.internal");
    expect(result.prompt).not.toContain("+7 999 123-45-67");
    expect(result.prompt).not.toContain("tracker.internal.example");
    expect(result.prompt).not.toContain("token=raw");
    expect(result.prompt).not.toContain("abcdefghijklmnop");
    expect(result.prompt).not.toContain("secret-cookie");
    expect(result.prompt).not.toContain("QUEUE-123");
    expect(result.prompt).toContain("[PERSON_1]");
    expect(result.prompt).toContain("[EMAIL_1]");
    expect(result.prompt).toContain("[PHONE_1]");
    expect(result.prompt).toContain("[LINK_1]");
    expect(result.prompt).toContain("[SECRET_1]");
    expect(result.prompt).toContain("[TASK_1]");
    expect((result.prompt.match(/\[EMAIL_1\]/g) ?? []).length).toBe(2);
  });

  it("keeps raw replacement mapping out of the external audit record", () => {
    const anonymizer = new AiOutboundPromptAnonymizerService();
    const anonymization = anonymizer.anonymize(
      "text:\nМария Иванова смотрит https://wiki.internal.example/page",
      "preserve_context_semantics",
    );

    const audit = anonymizer.createAuditRecord({
      model: "gpt-5.5",
      endpoint: "/chat/completions",
      schemaName: "requirements_review",
      anonymization,
    });

    expect(JSON.stringify(audit.redactions)).not.toContain("Мария Иванова");
    expect(JSON.stringify(audit.redactions)).not.toContain("wiki.internal.example");
    expect(audit.anonymizedPrompt).not.toContain("Мария Иванова");
    expect(audit.anonymizedPrompt).not.toContain("wiki.internal.example");
  });
});
