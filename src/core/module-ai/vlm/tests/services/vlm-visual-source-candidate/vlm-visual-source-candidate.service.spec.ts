import { VlmVisualSourceCandidateService } from "../../../services/vlm-visual-source-candidate/vlm-visual-source-candidate.service";
import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

describe("VlmVisualSourceCandidateService", () => {
  it("collects image attachments and inline images from description/comments", () => {
    const service = new VlmVisualSourceCandidateService(makeConfig());
    const candidates = service.collect([
      makeTask({
        attachments: [
          {
            id: "attachment-1",
            name: "screen.png",
            url: "https://issues.example.org/api/attachments/screen.png",
            contentType: "image/png",
            size: 123,
          },
        ],
        description: [
          "Описание с markdown-картинкой ![flow](https://issues.example.org/api/attachments/flow.webp?download=1).",
          "<img src=\"/SOVAQA-1/images/no-extension\" alt=\"wireframe\">",
        ].join("\n"),
        comments: [
          {
            author: "qa",
            createdAt: "2026-06-11T10:00:00.000Z",
            text: [
              "Тут лого нужно убрать: смотри красную стрелку и зачёркивание на скрине https://assets.example.org/comment.jpg",
              "Дубликат attachment ![same](https://issues.example.org/api/attachments/screen.png)",
            ].join("\n"),
          },
        ],
      }),
    ]);

    expect(candidates).toHaveLength(4);
    expect(candidates.map((candidate) => candidate.sourceType)).toEqual([
      "image_attachment",
      "description_image",
      "description_image",
      "comment_image",
    ]);
    expect(candidates.map((candidate) => candidate.url)).toEqual([
      "https://issues.example.org/api/attachments/screen.png",
      "https://issues.example.org/api/attachments/flow.webp?download=1",
      "https://issues.example.org/SOVAQA-1/images/no-extension",
      "https://assets.example.org/comment.jpg",
    ]);
    expect(candidates[3]?.contextLabel).toBe("комментарий 1");
    expect(candidates[3]?.contextText).toContain("Тут лого нужно убрать");
    expect(candidates[3]?.contextText).toContain("красную стрелку");
  });

  it("respects the VLM image limit across attachment and inline sources", () => {
    const service = new VlmVisualSourceCandidateService(makeConfig(2));
    const candidates = service.collect([
      makeTask({
        attachments: [
          {
            id: "attachment-1",
            name: "one.png",
            url: "https://issues.example.org/api/attachments/one.png",
            contentType: "image/png",
            size: 123,
          },
        ],
        description:
          "![two](https://issues.example.org/api/attachments/two.png) ![three](https://issues.example.org/api/attachments/three.png)",
      }),
    ]);

    expect(candidates).toHaveLength(2);
    expect(candidates.map((candidate) => candidate.name)).toEqual([
      "one.png",
      "two.png",
    ]);
  });

  it("does nothing when VLM is disabled", () => {
    const service = new VlmVisualSourceCandidateService(makeConfig(10, false));

    expect(
      service.collect([
        makeTask({
          description: "![screen](https://issues.example.org/screen.png)",
        }),
      ]),
    ).toEqual([]);
  });
});

function makeConfig(
  maxImagesPerScope = 10,
  enabled = true,
): AppConfigService {
  return {
    vlm: {
      enabled,
      maxImagesPerScope,
    },
    visualTrace: {
      trackerWebBaseUrl: "https://issues.example.org",
    },
  } as unknown as AppConfigService;
}

function makeTask(
  patch: Partial<TrackerIssueSnapshot> = {},
): TrackerIssueSnapshot {
  return {
    sourceId: "tracker:SOVAQA-1",
    key: "SOVAQA-1",
    title: "VLM task",
    browserUrl: "https://issues.example.org/SOVAQA-1",
    description: "",
    status: "Open",
    priority: null,
    issueType: "Task",
    tags: [],
    parentKey: null,
    epicKey: null,
    links: [],
    comments: [],
    attachments: [],
    historySignals: [],
    createdAt: null,
    updatedAt: null,
    ...patch,
  };
}
