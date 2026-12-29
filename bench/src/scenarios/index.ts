import { pageScenarios } from './pages.ts'
import { aggregationScenarios, filterScenarios, sortScenarios } from './fns.ts'
import { realUseScenarios } from './real-use.ts'
import { rowModelScenarios } from './row-models.ts'
import type { Scenario } from '../types.ts'

export const scenarios: Array<Scenario> = [
  ...pageScenarios,
  ...realUseScenarios,
  ...rowModelScenarios,
  ...sortScenarios,
  ...filterScenarios,
  ...aggregationScenarios,
]
