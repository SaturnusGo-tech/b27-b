const normalizeMarkdown = (markdown: string): string =>
  markdown.replace(/\r\n/g, "\n").trim();

const splitOversizedBlock = (
  block: string,
  maxChars: number,
): readonly string[] => {
  const chunks: string[] = [];
  let cursor = block.trim();

  while (cursor.length > maxChars) {
    const safeWindow = cursor.slice(0, maxChars);
    const lastLineBreak = safeWindow.lastIndexOf("\n");
    const splitAt = lastLineBreak > 0 ? lastLineBreak : maxChars;
    const chunk = cursor.slice(0, splitAt).trim();

    if (chunk) {
      chunks.push(chunk);
    }

    cursor = cursor.slice(splitAt).trim();
  }

  if (cursor) {
    chunks.push(cursor);
  }

  return chunks;
};

export const splitTrackerMarkdownComment = (
  markdown: string,
  maxChars: number,
): readonly string[] => {
  const normalized = normalizeMarkdown(markdown);

  if (!normalized) {
    return [];
  }

  if (normalized.length <= maxChars) {
    return [normalized];
  }

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const flushCurrent = (): void => {
    const chunk = current.trim();
    if (chunk) {
      chunks.push(chunk);
    }
    current = "";
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length > maxChars) {
      flushCurrent();
      chunks.push(...splitOversizedBlock(paragraph, maxChars));
      continue;
    }

    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length > maxChars) {
      flushCurrent();
      current = paragraph;
      continue;
    }

    current = candidate;
  }

  flushCurrent();

  return chunks;
};
