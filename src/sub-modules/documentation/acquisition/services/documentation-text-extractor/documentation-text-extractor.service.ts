import { Injectable } from "@nestjs/common";
import { load } from "cheerio";

@Injectable()
export class DocumentationTextExtractorService {
  extract(body: Buffer, contentType: string): string {
    const text = body.toString("utf8");
    const mime = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
    if (mime === "text/plain" || mime === "text/markdown" || mime === "application/markdown") {
      return this.normalize(text);
    }

    const $ = load(text);
    $("script,style,noscript,template,svg,canvas").remove();
    const extractedText = $("body").text() || $.root().text();
    return this.normalize(extractedText);
  }

  private normalize(value: string): string {
    return value.replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
  }
}
