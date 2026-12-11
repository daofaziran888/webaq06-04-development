import { listRows, saveRows } from '@/data/local-store'
import { MONITORING_SCENARIO_ROWS, MONITORING_SCENARIO_ALERT_TODO_ID } from '@/data/monitoring-scenario'
import {
  MONITORING_EVENT,
  buildEffectiveUpperDecisions,
  caseScopeKey,
  fieldText,
  type ReviewRoute,
} from '@/domain/monitoring'
import type { ActionResult, EntryRow } from '@/data/types'

function emitChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(MONITORING_EVENT))
  }
}

function nowText(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function cloneScenarioRows(rows: EntryRow[]): EntryRow[] {
  return JSON.parse(JSON.stringify(rows)) as EntryRow[]
}

function findAlert(alertId: number): EntryRow | undefined {
  return listRows('alert').find((row) => Number(row.id) === alertId)
}

function caseDecisionsFor(original: EntryRow) {
  const decisions = buildEffectiveUpperDecisions(listRows('indicator'), listRows('threshold'))
  const key = caseScopeKey(
    fieldText(original, '报告编号', '适用报告'),
    fieldText(original, '监测点', '监测点编号'),
    fieldText(original, '指标名称'),
  )
  return decisions.filter((decision) => decision.scopeKey === key)
}

export function isMonitoringAlertRow(row: EntryRow): boolean {
  return Boolean(fieldText(row, '监测案例编号') || fieldText(row, '预警角色'))
}

/**
 * 值班员在原观察预警上提交唯一一次换限核对。
 * convert：沿原号转正式，不按阈值版本新增预警。
 * separate：只为换限后真实实测依据生成一个新待办。
 */
export function submitThresholdReview(alertId: number, route: ReviewRoute): ActionResult {
  const alerts = listRows('alert')
  const index = alerts.findIndex((row) => Number(row.id) === alertId)
  if (index < 0) return { ok: false, message: `没有找到预警编号 ${alertId}` }
  const original = alerts[index]
  const role = fieldText(original, '预警角色')
  if (role !== 'original-observation' && fieldText(original, '预警类别') !== '观察预警') {
    return { ok: false, message: '请在原观察预警上提交换限核对。' }
  }

  const existingRouteText = fieldText(original, '换限核对路径')
  if (fieldText(original, '换限核对状态') === '已提交') {
    const existingRoute: ReviewRoute = existingRouteText.includes('另立') ? 'separate' : 'convert'
    if (existingRoute === route) {
      return { ok: true, message: '本次换限核对已提交，重复提交不会再登记一笔。' }
    }
    return {
      ok: false,
      message: '同一案例只能提交一次换限核对；如需切换“沿原号转正式/另立”，请先重置交班场景。',
    }
  }

  const decisions = caseDecisionsFor(original)
  const signedBases = decisions.filter((decision) => decision.signed)
  if (decisions.length === 0 || signedBases.length !== decisions.length) {
    return { ok: false, message: '同一监测点的交班实测依据尚未全部签收，不能提交换限核对。' }
  }
  const approval = fieldText(original, '主管核准')
  if (approval && !approval.includes('同意') && !approval.includes('允许')) {
    return { ok: false, message: '主管尚未核准该换限处置路径。' }
  }

  const routeLabel = route === 'convert' ? '沿原号转正式' : '另立正式预警'
  const updatedOriginal: EntryRow = {
    ...original,
    换限核对状态: '已提交',
    换限核对路径: routeLabel,
    换限核对时间: nowText(),
    主管核准: approval || '主管已同意两种处置路径',
    核对次数: 1,
    观察状态: route === 'separate' ? '观察已结束' : '待沿原号转正式',
  }

  const nextAlerts = alerts.map((row) => (Number(row.id) === alertId ? updatedOriginal : row))

  if (route === 'separate') {
    const latestBreach = decisions
      .filter((decision) => decision.breached)
      .sort((a, b) => (b.measuredAt ?? b.measurementId) - (a.measuredAt ?? a.measurementId))[0]
    const caseId = fieldText(original, '监测案例编号') || `CASE-${alertId}`
    const existingTodo = nextAlerts.find(
      (row) => fieldText(row, '预警角色') === 'separate-formal-todo' && fieldText(row, '监测案例编号') === caseId,
    )
    if (!existingTodo && latestBreach) {
      const fixedId = caseId === 'CASE-MP-A-20261210'
        ? MONITORING_SCENARIO_ALERT_TODO_ID
        : Math.max(0, ...nextAlerts.map((row) => Number(row.id) || 0)) + 1
      const todo: EntryRow = {
        id: fixedId,
        status: '拟稿',
        pending: true,
        abnormal: false,
        指标名称: String(latestBreach.name || original['指标名称'] || ''),
        触发阈值: String(latestBreach.effectiveUpper ?? latestBreach.upperText ?? ''),
        当前状态: '新待办：换限后实测超限',
        报告编号: fieldText(original, '报告编号'),
        报告标识: fieldText(original, '报告标识'),
        监测点: fieldText(original, '监测点'),
        预警类别: '正式预警候选',
        预警角色: 'separate-formal-todo',
        监测案例编号: caseId,
        关联原观察号: fieldText(original, '观察编号') || `预警#${original.id}`,
        依据编号: latestBreach.basisNo,
        阈值编号: latestBreach.thresholdId ?? '',
        有效上限: latestBreach.effectiveUpper != null ? String(latestBreach.effectiveUpper) : latestBreach.upperText,
        阈值版本: latestBreach.version,
        签收状态: latestBreach.signed ? '已签收' : '未签收',
        换限核对状态: '已提交',
        正式标记: '未标记',
        经手分析师: latestBreach.signedBy || fieldText(original, '经手分析师'),
        登记日期: latestBreach.measuredText.slice(0, 10) || nowText().slice(0, 10),
        备注: '由换限后真实实测依据生成的唯一新待办；按报告+测点去重会漏掉本待办，但不会按每个阈值版本重复派警。',
      }
      nextAlerts.push(todo)
    }
  }

  saveRows('alert', nextAlerts)
  emitChanged()

  if (route === 'convert') {
    return {
      ok: true,
      message: `换限核对已提交（${routeLabel}）。接班人可只带原号 ${fieldText(original, '观察编号') || alertId} 到预警信号点点击「标记预警」。`,
    }
  }
  const todo = nextAlerts.find((row) => fieldText(row, '预警角色') === 'separate-formal-todo')
  return {
    ok: true,
    message: `换限核对已提交（${routeLabel}），已形成新待办 ${todo ? `#${todo.id}` : ''}；接班人须从该新待办标记正式预警。`,
  }
}

/** 预警信号页「标记预警」按钮进入监测点流程时的统一裁定。 */
export function markMonitoringAlert(alertId: number): ActionResult {
  const row = findAlert(alertId)
  if (!row) return { ok: false, message: `没有找到编号为 ${alertId} 的预警` }
  const role = fieldText(row, '预警角色')

  if (role === 'original-observation') {
    const routeText = fieldText(row, '换限核对路径')
    if (fieldText(row, '换限核对状态') !== '已提交' || !routeText.includes('沿原号')) {
      return { ok: false, message: '请先在原预警提交一次换限核对，并选择「沿原号转正式」。' }
    }
    if (fieldText(row, '正式标记') === '已完成') {
      return { ok: true, message: '原号已完成一次正式标记；重复提交只保留同一条正式标记，不新增预警。' }
    }

    const decisions = caseDecisionsFor(row)
    const latest = decisions
      .filter((decision) => decision.matched)
      .sort((a, b) => (b.measuredAt ?? b.thresholdId ?? 0) - (a.measuredAt ?? a.thresholdId ?? 0))[0]
    const newUpper = fieldText(row, '换限后上限')
      || (latest?.effectiveUpper != null ? String(latest.effectiveUpper) : fieldText(row, '有效上限', '触发阈值'))
    const newVersion = latest?.version || fieldText(row, '阈值版本')
    const oldUpper = fieldText(row, '原观察上限') || fieldText(row, '触发阈值') || '50'
    const observationNo = fieldText(row, '观察编号') || `预警#${row.id}`

    const updated: EntryRow = {
      ...row,
      status: '已核准',
      pending: false,
      abnormal: false,
      当前状态: '正式预警（沿原号转正式）',
      预警类别: '正式预警',
      处置路径: '沿原号转正式',
      有效上限: newUpper,
      原观察上限: oldUpper,
      阈值版本: newVersion,
      观察处置: '已办观察',
      正式标记: '已完成',
      正式标记时间: nowText(),
      核对回执: `沿原号转正式：保留正式有效上限 ${newUpper}（${newVersion || '当前版本'}）；原观察号 ${observationNo} 按上限 ${oldUpper} 发出，已办观察。`,
    }
    const next = listRows('alert').map((item) => (Number(item.id) === alertId ? updated : item))
    saveRows('alert', next)
    emitChanged()
    return {
      ok: true,
      message: `原号 ${observationNo} 已标记为正式预警；回执保留上限 ${newUpper} 和已办观察，可提交正式证据材料。`,
    }
  }

  if (role === 'separate-formal-todo') {
    const caseId = fieldText(row, '监测案例编号')
    const original = listRows('alert').find((item) => fieldText(item, '监测案例编号') === caseId
      && fieldText(item, '预警角色') === 'original-observation')
    if (!original || fieldText(original, '换限核对路径')?.includes('另立') !== true) {
      return { ok: false, message: '请先在原观察预警提交换限核对并选择「另立正式预警」。' }
    }
    if (fieldText(row, '正式标记') === '已完成') {
      return { ok: true, message: '该新待办已标记为正式预警；重复提交不会重复记正式标记。' }
    }

    const upper = fieldText(row, '有效上限', '触发阈值') || '55'
    const version = fieldText(row, '阈值版本')
    const updatedTodo: EntryRow = {
      ...row,
      status: '已核准',
      pending: false,
      abnormal: false,
      当前状态: '正式预警（另立）',
      预警类别: '正式预警',
      处置路径: '另立正式预警',
      正式标记: '已完成',
      正式标记时间: nowText(),
      核对回执: `另立正式预警：换限后实测依据 ${fieldText(row, '依据编号') || row.id} 按有效上限 ${upper}${version ? `（${version}）` : ''} 裁定。`,
    }
    const updatedOriginal: EntryRow | undefined = original
      ? { ...original, 关联新正式预警编号: String(row.id), 另办状态: '新正式预警已标记' }
      : undefined
    const next = listRows('alert').map((item) => {
      if (Number(item.id) === alertId) return updatedTodo
      if (updatedOriginal && Number(item.id) === Number(original!.id)) return updatedOriginal
      return item
    })
    saveRows('alert', next)
    emitChanged()
    return { ok: true, message: `新待办 #${row.id} 已标记为正式预警，现在可将该正式预警交给证据包确认材料。` }
  }

  return { ok: false, message: '该预警不属于监测点换限流程，请使用普通标记动作。' }
}

/** 恢复题设交班场景：清除流程中生成的新待办和核对状态。 */
export function resetMonitoringScenario(): ActionResult {
  const removeIds = new Set<number>([
    ...MONITORING_SCENARIO_ROWS.threshold.map((row) => Number(row.id)),
    ...MONITORING_SCENARIO_ROWS.indicator.map((row) => Number(row.id)),
    ...MONITORING_SCENARIO_ROWS.alert.map((row) => Number(row.id)),
    MONITORING_SCENARIO_ALERT_TODO_ID,
  ])

  for (const moduleKey of ['threshold', 'indicator', 'alert', 'handover'] as const) {
    const kept = listRows(moduleKey).filter((row) => {
      if (removeIds.has(Number(row.id))) return false
      if (moduleKey === 'alert'
        && fieldText(row, '监测案例编号') === 'CASE-MP-A-20261210'
        && fieldText(row, '预警角色') === 'separate-formal-todo') {
        return false
      }
      return true
    })
    const seedRows = cloneScenarioRows(MONITORING_SCENARIO_ROWS[moduleKey] ?? [])
    saveRows(moduleKey, [...kept, ...seedRows])
  }
  emitChanged()
  return { ok: true, message: '交班换限题设场景已重置：原观察预警恢复为未核对，另办新待办已清除。' }
}
