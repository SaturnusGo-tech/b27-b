export enum AnalysisStage {
  SessionCreated = "session_created",
  RequestValidated = "request_validated",
  ReferencesNormalized = "references_normalized",
  TrackerAcquisition = "tracker_acquisition",
  DocumentationAcquisition = "documentation_acquisition",
  ContextAssembly = "context_assembly",
  RequirementsReview = "requirements_review",
  TestCasesGeneration = "test_cases_generation",
  OutputValidation = "output_validation",
  Persistence = "persistence",
  Finished = "finished",
}
