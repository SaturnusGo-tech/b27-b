import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type {
  AnalysisActiveJobsSummary,
  AnalysisActiveJobRecord,
  AnalysisExecutionJobFailure,
  AnalysisExecutionJobRecord,
  AnalysisJobQueueDepth,
} from "../../types/analysis-job/model/analysis-job.types";
import type {
  AnalysisActiveJobRow,
  AnalysisExecutionJobRow,
  AnalysisJobQueueDepthRow,
} from "../../types/database/analysis-job-row.types";
import {
  ANALYSIS_JOB_QUEUE_DEPTH_SQL,
  CANCEL_ANALYSIS_JOB_BY_SESSION_ID_SQL,
  SELECT_ANALYSIS_JOB_BY_SESSION_ID_SQL,
  CLAIM_NEXT_ANALYSIS_JOB_SQL,
  COMPLETE_ANALYSIS_JOB_SQL,
  EXPIRE_ANALYSIS_JOB_SQL,
  FAIL_ANALYSIS_JOB_SQL,
  HEARTBEAT_ANALYSIS_JOB_SQL,
  INSERT_ANALYSIS_JOB_SQL,
  LOCK_STALE_ANALYSIS_JOBS_SQL,
  RESCHEDULE_ANALYSIS_JOB_SQL,
  DEFER_ANALYSIS_JOB_SQL,
  SELECT_ACTIVE_ANALYSIS_JOBS_FOR_USER_SQL,
} from "../../sql/analysis-jobs/analysis-jobs.sql";
import { AnalysisJobsRepositoryLookupBase } from "./lookup/analysis-jobs.repository.ts-lookup.base";

@Injectable()
export class AnalysisJobsRepository extends AnalysisJobsRepositoryLookupBase {
  public constructor(protected readonly database: PostgresDatabaseService) {
      super();
    }
}
