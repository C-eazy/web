import { api } from '../api'
import type {
  MpsAdjustResponse,
  MpsBalanceResponse,
  MpsEffectivenessResponse,
  MpsPeriodOption,
  MpsReasonEditRecord,
  MpsTrendResponse,
  MpsVolatilityResponse,
} from './apiTypes'

export const MPS_DATASETS = {
  volatility: 'mps_volatility_analysis',
  balance: 'mps_balance_analysis',
  trend: 'mps_multi_period_trend',
  adjust: 'mps_plan_adjust_ratio',
  effectiveness: 'mps_plan_effectiveness',
  reasonEdit: 'mps_reason_edit',
  periodOptions: 'mps_period_options',
} as const

let datasetIds: Promise<Map<string, number>> | null = null

async function resolveDatasetId(name: string): Promise<number> {
  if (!datasetIds) {
    datasetIds = api.listDatasets()
      .then((datasets) => new Map(datasets.map((dataset) => [dataset.name, dataset.id])))
      .catch((error) => {
        datasetIds = null
        throw error
      })
  }
  const ids = await datasetIds
  const id = ids.get(name)
  if (id == null) {
    throw new Error(`未找到 MPS 数据集：${name}`)
  }
  return id
}

async function runMps<T>(name: string, params?: Record<string, string>, body?: Record<string, string | null>): Promise<T> {
  const id = await resolveDatasetId(name)
  const result = await api.runDataset(id, params, body)
  const row = result.rows[0]
  if (!row) {
    throw new Error('MPS 数据集没有返回数据')
  }
  return row as unknown as T
}

export async function fetchVolatilityAnalysis(entity: string, period: string): Promise<MpsVolatilityResponse> {
  return runMps<MpsVolatilityResponse>(MPS_DATASETS.volatility, { entity, period })
}

export async function fetchPeriodOptions(entity: string): Promise<MpsPeriodOption[]> {
  const id = await resolveDatasetId(MPS_DATASETS.periodOptions)
  const result = await api.runDataset(id, { entity })
  return (result.rows as unknown as MpsPeriodOption[]) ?? []
}

export async function fetchBalanceAnalysis(entity: string, period: string): Promise<MpsBalanceResponse> {
  return runMps<MpsBalanceResponse>(MPS_DATASETS.balance, { entity, period })
}

export async function fetchMultiPeriodTrend(entity: string, start: string, end: string): Promise<MpsTrendResponse> {
  return runMps<MpsTrendResponse>(MPS_DATASETS.trend, { entity, start, end })
}

export async function fetchPlanAdjustRatio(entity: string, period: string): Promise<MpsAdjustResponse> {
  return runMps<MpsAdjustResponse>(MPS_DATASETS.adjust, { entity, period })
}

export async function fetchPlanEffectiveness(entity: string, period: string): Promise<MpsEffectivenessResponse> {
  return runMps<MpsEffectivenessResponse>(MPS_DATASETS.effectiveness, { entity, period })
}

export async function listReasonEdits(
  entity: string,
  period: string,
  scopeType?: string,
): Promise<MpsReasonEditRecord[]> {
  const id = await resolveDatasetId(MPS_DATASETS.reasonEdit)
  const params: Record<string, string> = { entity, period }
  if (scopeType) params.scopeType = scopeType
  const result = await api.runDataset(id, params)
  const row = result.rows[0] as { result?: MpsReasonEditRecord[] } | undefined
  if (Array.isArray(row?.result)) {
    return row.result
  }
  return (result.rows as unknown as MpsReasonEditRecord[]) ?? []
}

export async function saveReasonEdit(input: {
  scopeType: 'material' | 'project'
  entity: string
  periodDate: string
  targetCode: string
  reason: string | null
  note: string | null
  editedBy?: string
}): Promise<void> {
  await runMps(MPS_DATASETS.reasonEdit, undefined, {
    action: 'save',
    scopeType: input.scopeType,
    entity: input.entity,
    periodDate: input.periodDate,
    targetCode: input.targetCode,
    reason: input.reason,
    note: input.note,
    editedBy: input.editedBy ?? null,
  })
}

export async function deleteReasonEdit(input: {
  scopeType: 'material' | 'project'
  entity: string
  periodDate: string
  targetCode: string
}): Promise<void> {
  await runMps(MPS_DATASETS.reasonEdit, undefined, {
    action: 'delete',
    scopeType: input.scopeType,
    entity: input.entity,
    periodDate: input.periodDate,
    targetCode: input.targetCode,
  })
}
