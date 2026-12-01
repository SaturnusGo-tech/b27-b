import { Injectable, OnModuleInit } from "@nestjs/common";
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from "prom-client";

@Injectable()
export class AppMetricsService implements OnModuleInit {
  private readonly registry = new Registry();
  private readonly analysesCreated = new Counter({
    name: "sova_analyses_created_total",
    help: "Created analysis sessions",
    registers: [this.registry],
  });
  private readonly analysesCompleted = new Counter({
    name: "sova_analyses_completed_total",
    help: "Completed analysis sessions",
    labelNames: ["status"],
    registers: [this.registry],
  });
  private readonly analysesFailed = new Counter({
    name: "sova_analyses_failed_total",
    help: "Failed analysis sessions",
    labelNames: ["code"],
    registers: [this.registry],
  });
  private readonly analysesRetried = new Counter({
    name: "sova_analysis_job_retries_total",
    help: "Retried analysis jobs",
    labelNames: ["code"],
    registers: [this.registry],
  });
  private readonly analysisDuration = new Histogram({
    name: "sova_analysis_duration_seconds",
    help: "Wall clock analysis execution duration",
    labelNames: ["status"],
    buckets: [1, 5, 15, 30, 60, 120, 300, 600, 1200],
    registers: [this.registry],
  });
  private readonly stageDuration = new Histogram({
    name: "sova_analysis_stage_duration_seconds",
    help: "Wall clock duration of key analysis stages",
    labelNames: ["stage"],
    buckets: [0.05, 0.2, 1, 5, 15, 30, 60, 180, 600],
    registers: [this.registry],
  });
  private readonly externalDuration = new Histogram({
    name: "sova_external_request_duration_seconds",
    help: "External dependency request duration",
    labelNames: ["provider", "outcome"],
    buckets: [0.05, 0.2, 1, 3, 10, 30, 120, 300],
    registers: [this.registry],
  });
  private readonly externalFailures = new Counter({
    name: "sova_external_failures_total",
    help: "External dependency failures",
    labelNames: ["provider", "code"],
    registers: [this.registry],
  });
  private readonly artifactsProduced = new Counter({
    name: "sova_analysis_artifacts_total",
    help: "Generated analysis artifacts",
    labelNames: ["kind"],
    registers: [this.registry],
  });
  private readonly queueDepth = new Gauge({
    name: "sova_analysis_jobs_depth",
    help: "Queued and running analysis jobs",
    labelNames: ["status"],
    registers: [this.registry],
  });
  private readonly sseReconnects = new Counter({
    name: "sova_sse_reconnects_total",
    help: "Progress SSE stream re-connections",
    registers: [this.registry],
  });
  private readonly sseReplayEvents = new Counter({
    name: "sova_sse_replayed_events_total",
    help: "Progress events replayed from durable storage",
    registers: [this.registry],
  });

  onModuleInit(): void {
    collectDefaultMetrics({ register: this.registry, prefix: "sova_node_" });
  }

  createdAnalysis(): void {
    this.analysesCreated.inc();
  }

  completedAnalysis(status: string, seconds: number): void {
    this.analysesCompleted.inc({ status });
    this.analysisDuration.observe({ status }, seconds);
  }

  failedAnalysis(code: string, seconds: number): void {
    this.analysesFailed.inc({ code });
    this.analysisDuration.observe({ status: "failed" }, seconds);
  }

  retriedAnalysis(code: string): void {
    this.analysesRetried.inc({ code });
  }

  observedStage(stage: string, seconds: number): void {
    this.stageDuration.observe({ stage }, seconds);
  }

  observedExternal(provider: string, outcome: string, seconds: number): void {
    this.externalDuration.observe({ provider, outcome }, seconds);
  }

  failedExternal(provider: string, code: string): void {
    this.externalFailures.inc({ provider, code });
  }

  producedArtifacts(input: Readonly<{
    findings: number;
    questions: number;
    testCases: number;
  }>): void {
    this.artifactsProduced.inc({ kind: "findings" }, input.findings);
    this.artifactsProduced.inc({ kind: "questions" }, input.questions);
    this.artifactsProduced.inc({ kind: "test_cases" }, input.testCases);
  }

  setQueueDepth(status: "queued" | "running", value: number): void {
    this.queueDepth.set({ status }, value);
  }

  observedSseReconnect(replayedEvents: number): void {
    this.sseReconnects.inc();
    if (replayedEvents > 0) {
      this.sseReplayEvents.inc(replayedEvents);
    }
  }

  async render(): Promise<string> {
    return this.registry.metrics();
  }
}
