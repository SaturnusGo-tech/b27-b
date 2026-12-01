import { Module } from "@nestjs/common";

import { SourceReferencesModule } from "../../sources/references/source-references.module";
import { DocumentationSourcesController } from "./controllers/documentation-sources/documentation-sources.controller";
import { DocumentationBindingAcquisitionService } from "./services/documentation-binding-acquisition/documentation-binding-acquisition.service";
import { DocumentationBindingNormalizerService } from "./services/documentation-binding-normalizer/documentation-binding-normalizer.service";
import { DocumentationAttachmentBindingService } from "./services/documentation-attachment-binding/documentation-attachment-binding.service";
import { DocumentationAuthInterstitialGuardService } from "./services/documentation-auth-interstitial-guard/documentation-auth-interstitial-guard.service";
import { DocumentationFetchService } from "./services/documentation-fetch/documentation-fetch.service";
import { DocumentationHttpClientService } from "./services/documentation-http-client/documentation-http-client.service";
import { DocumentationHttpRequestService } from "./services/documentation-http-request/documentation-http-request.service";
import { DocumentationHttpResponseReaderService } from "./services/documentation-http-response-reader/documentation-http-response-reader.service";
import { DocumentationLinkDiscoveryService } from "./services/documentation-link-discovery/documentation-link-discovery.service";
import { DocumentationPdfReaderService } from "./services/documentation-pdf-reader/documentation-pdf-reader.service";
import { DocumentationPreviewService } from "./services/documentation-preview/documentation-preview.service";
import { DocumentationReaderRegistryService } from "./services/documentation-reader-registry/documentation-reader-registry.service";
import { DocumentationSourceClassifierService } from "./services/documentation-source-classifier/documentation-source-classifier.service";
import { DocumentationSourceInspectionService } from "./services/documentation-source-inspection/documentation-source-inspection.service";
import { DocumentationSpreadsheetReaderService } from "./services/documentation-spreadsheet-reader/documentation-spreadsheet-reader.service";
import { DocumentationTextExtractorService } from "./services/documentation-text-extractor/documentation-text-extractor.service";
import { DocumentationTextReaderService } from "./services/documentation-text-reader/documentation-text-reader.service";
import { DocumentationUrlPolicyService } from "./services/documentation-url-policy/documentation-url-policy.service";
import { DocumentationWordReaderService } from "./services/documentation-word-reader/documentation-word-reader.service";

@Module({
  imports: [SourceReferencesModule],
  controllers: [DocumentationSourcesController],
  providers: [
    DocumentationUrlPolicyService,
    DocumentationAuthInterstitialGuardService,
    DocumentationHttpResponseReaderService,
    DocumentationHttpRequestService,
    DocumentationHttpClientService,
    DocumentationTextExtractorService,
    DocumentationTextReaderService,
    DocumentationPdfReaderService,
    DocumentationPreviewService,
    DocumentationWordReaderService,
    DocumentationSpreadsheetReaderService,
    DocumentationReaderRegistryService,
    DocumentationFetchService,
    DocumentationSourceClassifierService,
    DocumentationSourceInspectionService,
    DocumentationBindingNormalizerService,
    DocumentationAttachmentBindingService,
    DocumentationLinkDiscoveryService,
    DocumentationBindingAcquisitionService,
  ],
  exports: [
    DocumentationFetchService,
    DocumentationBindingNormalizerService,
    DocumentationAttachmentBindingService,
    DocumentationLinkDiscoveryService,
    DocumentationBindingAcquisitionService,
    DocumentationHttpClientService,
    DocumentationUrlPolicyService,
  ],
})
export class DocumentationAcquisitionModule {}
