import { Injectable, OnApplicationShutdown } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisBrowserLauncherService } from "../../analysis-browser-launcher/analysis-browser-launcher.service";
import type {
  AnalysisAgentBrowserSession,
  AnalysisAgentBrowserSessionState,
} from "../../../types/analysis-agent-browser-session/analysis-agent-browser-session.types";

type VisualScrollTarget = Readonly<{
  selector?: string;
  y?: number;
  deltaY?: number;
  durationMs: number;
}>;

type VisualScrollOutcome = Readonly<{
  scrolled: boolean;
  cursor: Readonly<{ x: number; y: number }> | null;
  focus: Readonly<{ x: number; y: number; width: number; height: number }> | null;
  containerFingerprint: string | null;
  beforeScrollTop: number | null;
  afterScrollTop: number | null;
  fallbackUsed: boolean;
  fallbackReason: string | null;
}>;

type VisualDocumentPreview = Readonly<{
  title: string;
  sourceId: string;
  url: string;
  contentFamily: string;
  readerToolName: string;
  text: string;
}>;
import { AnalysisAgentBrowserSessionServiceTabsBase } from "../tabs/analysis-agent-browser-session-tabs.base";

export abstract class AnalysisAgentBrowserSessionServiceCursorBase extends AnalysisAgentBrowserSessionServiceTabsBase {
  protected async scrollInsidePage(page: import("playwright").Page, target: VisualScrollTarget): Promise<VisualScrollOutcome> { if (target.selector) { await page .locator(target.selector) .first() .scrollIntoViewIfNeeded({ timeout: this.config.visualTrace.screenshotTimeoutMs }) .catch(() => undefined); } const outcome = await page.evaluate(async (input) => { type SerializableOutcome = VisualScrollOutcome; const anchor = input.selector ? document.querySelector(input.selector) : null; const scrollingElement = document.scrollingElement ?? document.documentElement; const isScrollable = (element: Element): element is HTMLElement => { if (!(element instanceof HTMLElement)) return false; const style = window.getComputedStyle(element); const overflowY = style.overflowY.toLowerCase(); if (!/(auto|scroll|overlay)/.test(overflowY)) return false; return element.scrollHeight > element.clientHeight + 12; }; const isVisible = (element: Element): boolean => { const rect = element.getBoundingClientRect(); return (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth); }; const usableMainPane = (element: HTMLElement): boolean => { const rect = element.getBoundingClientRect(); return (rect.width >= window.innerWidth * 0.34 && rect.height >= window.innerHeight * 0.38 && rect.right > window.innerWidth * 0.42 && rect.bottom > window.innerHeight * 0.42); }; const score = (element: HTMLElement): number => { const rect = element.getBoundingClientRect(); const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)); const mainAxisBonus = rect.right > window.innerWidth * 0.48 ? 250000 : 0; const centerBonus = rect.left < window.innerWidth * 0.62 && rect.right > window.innerWidth * 0.38 ? 120000 : 0; const semanticBonus = /issue|task|wiki|article|content|scroll|main/i.test(`${element.id} ${element.className} ${element.getAttribute("data-test") ?? ""} ${element.getAttribute("role") ?? ""}`) ? 180000 : 0; return visibleHeight * Math.min(rect.width, window.innerWidth) + mainAxisBonus + centerBonus + semanticBonus; }; const explicitSelectors = [ '[data-test*="issue"]', '[data-test*="Issue"]', '[data-test*="task"]', '[data-test*="Task"]', '[data-test*="wiki"]', '[data-test*="Wiki"]', '[data-test*="content"]', '[data-test*="Content"]', '[data-test*="scroll"]', '[data-test*="Scroll"]', '[role="main"]', "main", "article", '[class*="issue"]', '[class*="Issue"]', '[class*="wiki"]', '[class*="Wiki"]', '[class*="content"]', '[class*="Content"]', '[class*="scroll"]', '[class*="Scroll"]', ]; const findContainer = (): Element => { let node = anchor?.parentElement ?? null; while (node && node !== document.body) { if (isScrollable(node) && usableMainPane(node)) return node; node = node.parentElement; } const explicit = explicitSelectors .flatMap((selector) => Array.from(document.querySelectorAll(selector))) .filter((element): element is HTMLElement => element instanceof HTMLElement && isScrollable(element) && isVisible(element) && usableMainPane(element)) .sort((left, right) => score(right) - score(left)); if (explicit[0]) return explicit[0]; const centerElement = document.elementFromPoint(window.innerWidth * 0.56, window.innerHeight * 0.58); node = centerElement instanceof HTMLElement ? centerElement : null; while (node && node !== document.body) { if (isScrollable(node) && usableMainPane(node)) return node; node = node.parentElement; } const allScrollable = Array.from(document.querySelectorAll("section,main,article,div")) .filter((element): element is HTMLElement => element instanceof HTMLElement && isScrollable(element) && isVisible(element) && usableMainPane(element)) .sort((left, right) => score(right) - score(left)); return allScrollable[0] ?? scrollingElement; }; const container = findContainer(); const isDocumentScroll = container === scrollingElement || container === document.documentElement || container === document.body; const scrollNode = container as HTMLElement; const containerRect = isDocumentScroll ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : scrollNode.getBoundingClientRect(); const readTop = (): number => isDocumentScroll ? window.scrollY || scrollingElement.scrollTop : scrollNode.scrollTop; const writeTop = (value: number): void => { if (isDocumentScroll) { window.scrollTo(0, value); return; } scrollNode.scrollTop = value; }; const maxTop = Math.max(0, isDocumentScroll ? scrollingElement.scrollHeight - window.innerHeight : scrollNode.scrollHeight - scrollNode.clientHeight); const before = readTop(); const anchorRect = anchor?.getBoundingClientRect() ?? null; const focus = anchorRect ? { x: Math.round(anchorRect.x), y: Math.round(anchorRect.y), width: Math.round(anchorRect.width), height: Math.round(anchorRect.height), } : null; const cursor = null; if (maxTop <= 0) { return { scrolled: false, cursor, focus, containerFingerprint: null, beforeScrollTop: before, afterScrollTop: before, fallbackUsed: isDocumentScroll, fallbackReason: "container_not_scrollable", } satisfies SerializableOutcome; } let deltaY: number; if (anchorRect) { deltaY = anchorRect.top - containerRect.top - containerRect.height * 0.34 + anchorRect.height * 0.12; } else if (typeof input.y === "number") { deltaY = Math.max(-640, Math.min(640, input.y)); } else { deltaY = Math.max(-640, Math.min(640, input.deltaY ?? 0)); } const targetTop = Math.max(0, Math.min(maxTop, before + deltaY)); if (Math.abs(targetTop - before) < 2) { return { scrolled: false, cursor, focus, containerFingerprint: fingerprint(container), beforeScrollTop: before, afterScrollTop: before, fallbackUsed: isDocumentScroll, fallbackReason: "scroll_delta_too_small_or_at_boundary", } satisfies SerializableOutcome; } const durationMs = Math.max(0, Math.min(input.durationMs, 1200)); if (durationMs <= 0) { writeTop(targetTop); } else { await new Promise<void>((resolve) => { const startedAt = performance.now(); const from = before; const distance = targetTop - from; const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3); const tick = (now: number): void => { const progress = Math.min(1, (now - startedAt) / durationMs); writeTop(from + distance * easeOutCubic(progress)); if (progress >= 1) { resolve(); return; } window.requestAnimationFrame(tick); }; window.requestAnimationFrame(tick); }); } const after = readTop(); return { scrolled: Math.abs(after - before) >= 2, cursor, focus, containerFingerprint: fingerprint(container), beforeScrollTop: Math.round(before), afterScrollTop: Math.round(after), fallbackUsed: isDocumentScroll, fallbackReason: isDocumentScroll ? "document_scroll_fallback" : null, } satisfies SerializableOutcome; function fingerprint(element: Element): string { const html = element as HTMLElement; return [ element.tagName.toLowerCase(), html.id ? `#${html.id}` : "", html.getAttribute("role") ? `[role=${html.getAttribute("role")}]` : "", html.getAttribute("data-test") ? `[data-test=${html.getAttribute("data-test")}]` : "", String(html.className || "").split(/\s+/).filter(Boolean).slice(0, 4).join("."), ].filter(Boolean).join(""); } }, target); return outcome; }
  /**
     * Glides the virtual cursor to an element's centre. Visible while streamed
     * (isBusy false, CSS-transition spans a tick). Returns false if the element
     * is not present.
     */
    async moveCursorToSelector(
      sessionId: string,
      selector: string,
      action: string,
    ): Promise<boolean> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return false;
  
      session.currentAction = action;
      try {
        const count = await session.page
          .locator(selector)
          .count()
          .catch(() => 0);
        if (count <= 0) return false;
        await session.page
          .locator(selector)
          .first()
          .scrollIntoViewIfNeeded({ timeout: this.config.visualTrace.screenshotTimeoutMs })
          .catch(() => undefined);
  
        const box = await session.page
          .locator(selector)
          .first()
          .boundingBox()
          .catch(() => null);
        if (!box) return false;
  
        session.cursor = {
          x: Math.round(box.x + box.width / 2),
          y: Math.round(box.y + box.height / 2),
        };
        session.focus = {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
        await session.page
          .waitForTimeout(Math.min(this.config.visualTrace.cursorMoveMs, 650))
          .catch(() => undefined);
        return true;
      } catch {
        return false;
      }
    }
}
