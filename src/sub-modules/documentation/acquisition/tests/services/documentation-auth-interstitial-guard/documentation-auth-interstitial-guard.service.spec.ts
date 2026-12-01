import { DocumentationAuthInterstitialGuardService } from "../../../services/documentation-auth-interstitial-guard/documentation-auth-interstitial-guard.service";

describe("DocumentationAuthInterstitialGuardService", () => {
  it("rejects workspace login pages before they become document text", () => {
    const service = new DocumentationAuthInterstitialGuardService();
    const body = Buffer.from(`
      <!doctype html>
      <html>
        <head><title>Авторизация</title></head>
        <body>
          <form action="https://login.example.org/auth">
            <label>Логин</label>
            <input name="login" />
            <label>Пароль</label>
            <input name="passwd" />
            <footer>2001-2026 Example</footer>
          </form>
        </body>
      </html>
    `);

    expect(() =>
      service.assertHttpResponse(
        { statusCode: 200, location: null, contentType: "text/html", body },
        new URL("https://issues.example.org/attachments/spec.pdf"),
      ),
    ).toThrow(expect.objectContaining({ code: "DOCUMENT_AUTH_REQUIRED" }));
  });

  it("keeps normal protected-domain document text", () => {
    const service = new DocumentationAuthInterstitialGuardService();

    expect(() =>
      service.assertExtractedText(
        "Требование: после успешной оплаты обновить счет и историю платежей.",
        new URL("https://docs.example.org/project/spec"),
      ),
    ).not.toThrow();
  });
});
