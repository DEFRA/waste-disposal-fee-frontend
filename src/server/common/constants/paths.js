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
  viewLocalAuthorityDisposalCosts: '/ViewLocalAuthorityDisposalCosts',
  localAuthorityUploadFile: '/LocalAuthorityUploadFile',
  runANewCalculation: '/RunANewCalculation',
  calculationRunDetails: (runId) => `/CalculationRunDetails/${runId}`
}
