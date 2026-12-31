/**
 * The service's page paths, so routes and links agree. hapi paths are
 * case-sensitive, so each is written exactly as the links to it are.
 */
export const paths = {
  home: '/',
  standardError: '/StandardError',
  changeFinancialYear: '/ChangeFinancialYear',
  viewDefaultParameters: '/ViewDefaultParameters',
  defaultParametersUploadFile: '/DefaultParametersUploadFile',
  defaultParametersUpload: '/DefaultParametersUploadFile/Upload',
  defaultParametersProcess: '/DefaultParametersUploadFile/Process',
  defaultParametersUploadErrors: '/DefaultParametersUploadFile/Errors',
  defaultParametersTemplate: '/DefaultParametersUploadFile/DownloadCsvTemplate',
  defaultParametersConfirmation: '/DefaultParametersConfirmation',
  viewLocalAuthorityDisposalCosts: '/ViewLocalAuthorityDisposalCosts',
  localAuthorityUploadFile: '/LocalAuthorityUploadFile',
  localAuthorityUpload: '/LocalAuthorityUploadFile/Upload',
  localAuthorityProcess: '/LocalAuthorityUploadFile/Process',
  localAuthorityUploadErrors: '/LocalAuthorityUploadFile/Errors',
  localAuthorityTemplate: '/LocalAuthorityUploadFile/DownloadCsvTemplate',
  localAuthorityConfirmation: '/LocalAuthorityConfirmation',
  runANewCalculation: '/RunANewCalculation',
  runCalculator: '/CalculationRun/RunCalculator',
  runCalculatorConfirmation: '/Confirmation',
  calculationRunDetails: (runId) => `/CalculationRunDetails/${runId}`,
  setRunClassification: (runId) => `/SetRunClassification/${runId}`,
  setRunClassificationSubmit: '/SetRunClassification/Submit',
  calculationRunDelete: (runId) => `/CalculationRunDelete/${runId}`,
  calculationRunDeleteSubmit: '/CalculationRunDelete',
  downloadResultFile: (runId) => `/DownloadResultFile/${runId}`,
  downloadError: '/DownloadError',
  // Pages the .NET frontend still serves. CDP's proxy sends these to it.
  billingInstructions: (runId) => `/BillingInstructions/${runId}`,
  checkBillingDecisionsFromRunDetails: (runId) =>
    `/CheckBillingDecisions/${runId}?fromCalculationDetails=True`,
  retryDraftBillingFile: (runId) => `/RetryDraftBillingFile/${runId}`,
  sendBillingFile: (runId) => `/SendBillingFile/${runId}`,
  downloadBillingFile: (runId) => `/DownloadBillingFile/${runId}`
}
