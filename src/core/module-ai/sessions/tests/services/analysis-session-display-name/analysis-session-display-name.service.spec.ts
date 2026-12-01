import { AnalysisSessionDisplayNameService } from "../../../services/analysis-session-display-name/analysis-session-display-name.service";

describe("AnalysisSessionDisplayNameService", () => {
  const service = new AnalysisSessionDisplayNameService();

  it("formats generated run versions as short labels", () => {
    expect(service.fromRunCount("EXAMPLE-304", 0)).toBe("V1");
    expect(service.fromRunCount("EXAMPLE-304", 1)).toBe("V2");
    expect(service.format("EXAMPLE-304", 7)).toBe("V7");
  });
});
