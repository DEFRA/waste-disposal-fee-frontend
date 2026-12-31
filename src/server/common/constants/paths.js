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
  calculationRunDetails: (runId) => `/CalculationRunDetails/${runId}`
}
