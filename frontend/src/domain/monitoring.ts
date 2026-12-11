import type { EntryRow } from '@/data/types'

/**
 * 按「报告 + 监测点 + 指标名称」裁定有效上限。
 *
 * 名称核对会先去掉普通强调标记（Markdown/HTML 的 strong、em 等），
 * 但阈值回执中的重点标记仍由证据渲染层保留。
 */

export const MONITORING_EVENT = 'risk-report-desk:monitoring-changed'

export function fieldText(row: EntryRow | undefined, ...keys: string[]): string {
  if (!row) return ''
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim()
    }
  }
  return ''
}

/** 去掉包裹名称的普通强调/排版标记，只保留用于核对的字句。 */
export function normalizeEmphasisName(input: unknown): string {
  let text = String(input ?? '')
  text = text.replace(/<\s*\/?\s*(?:strong|em|b|i|u|mark|span|font|del|ins|cite|dfn)\b[^>]*>/gi, '')
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2')
    .replace(/(^|[^_])_([^_\n]+)_/g, '$1$2')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
  return text.normalize('NFKC').replace(/\s+/g, '').trim()
}

export const normalizeIndicatorName = normalizeEmphasisName

/** 检索时也忽略普通强调标记和多余空白。 */
export function normalizeSearchText(input: unknown): string {
  return normalizeEmphasisName(input).replace(/\s+/g, ' ')
}

export function normalizePointKey(input: unknown): string {
  return normalizeEmphasisName(input).toUpperCase().replace(/\s+/g, '')
}

export function normalizeScopeText(input: unknown): string {
  return normalizeEmphasisName(input).replace(/\s+/g, '')
}

export function parseNumeric(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input)) return input
  const text = String(input ?? '').trim()
  if (!text) return null
  const matched = text.match(/-?\d+(?:\.\d+)?/)
  if (!matched) return null
  const value = Number(matched[0])
  return Number.isFinite(value) ? value : null
}

export function parseTimestamp(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input)) return input
  const raw = String(input ?? '').trim()
  if (!raw) return null
  const iso = raw.replace(/^(\d{4}-\d{2}-\d{2})\s+/, '$1T')
  const time = Date.parse(iso)
  return Number.isNaN(time) ? null : time
}

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export type MatchLevel =
  | 'point-report-version'
  | 'point-version'
  | 'report-version'
  | 'name-version'
  | 'legacy-name'
  | 'default'
  | 'none'

export interface MonitoringMeasurement {
  row: EntryRow
  id: number
  reportId: string
  point: string
  pointKey: string
  name: string
  nameKey: string
  rawName: string
  valueText: string
  value: number | null
  measuredAt: number | null
  measuredText: string
  basisNo: string
  signed: boolean
  signedBy: string
}

export interface MonitoringThresholdVersion {
  row: EntryRow
  id: number
  configNo: string
  reportId: string
  reportKey: string
  point: string
  pointKey: string
  name: string
  nameKey: string
  rawName: string
  lowerText: string
  upperText: string
  lower: number | null
  upper: number | null
  version: string
  effectiveAt: number | null
  expiresAt: number | null
  approved: boolean
  versionState: string
}

export interface EffectiveUpperDecision {
  measurementId: number
  reportId: string
  point: string
  pointKey: string
  name: string
  nameKey: string
  rawName: string
  valueText: string
  value: number | null
  measuredAt: number | null
  measuredText: string
  basisNo: string
  signed: boolean
  signedBy: string
  matched: boolean
  matchLevel: MatchLevel
  thresholdId: number | null
  thresholdRow?: EntryRow
  configNo: string
  version: string
  lowerText: string
  upperText: string
  lower: number | null
  upper: number | null
  effectiveUpper: number | null
  basis: string
  reason: string
  breached: boolean
  direction: 'upper' | 'lower' | null
  alertLevel: string
  scopeKey: string
}

export function toMeasurement(row: EntryRow): MonitoringMeasurement {
  const rawName = fieldText(row, '指标名称', '名称')
  const point = fieldText(row, '监测点', '监测点编号', '测点', '监控点')
  const reportId = fieldText(row, '报告编号', '适用报告', '报告标识')
  const signedText = fieldText(row, '签收状态', '依据签收', '签收情况')
  return {
    row,
    id: Number(row.id) || 0,
    reportId,
    point,
    pointKey: normalizePointKey(point),
    rawName,
    name: normalizeIndicatorName(rawName),
    nameKey: normalizeIndicatorName(rawName).toUpperCase(),
    valueText: fieldText(row, '当前数值', '实测值', '数值'),
    value: parseNumeric(row['当前数值'] ?? row['实测值'] ?? row['数值']),
    measuredText: fieldText(row, '实测时间', '测量时间', '采集时间', '登记日期'),
    measuredAt: parseTimestamp(
      row['实测时间'] ?? row['测量时间'] ?? row['采集时间'] ?? row['登记日期'],
    ),
    basisNo: fieldText(row, '依据编号', '实测依据编号', '证据编号'),
    signed: signedText.includes('已签收') || signedText.includes('已收齐') || signedText === '签收',
    signedBy: fieldText(row, '签收人', '值班员', '经手分析师'),
  }
}

export function toThresholdVersion(row: EntryRow): MonitoringThresholdVersion {
  const rawName = fieldText(row, '指标名称', '名称')
  const point = fieldText(row, '监测点', '监测点编号', '测点', '监控点')
  const reportId = fieldText(row, '报告编号', '适用报告')
  return {
    row,
    id: Number(row.id) || 0,
    configNo: fieldText(row, '配置编号', '阈值编号'),
    reportId,
    reportKey: normalizeScopeText(reportId).toUpperCase(),
    point,
    pointKey: normalizePointKey(point),
    rawName,
    name: normalizeIndicatorName(rawName),
    nameKey: normalizeIndicatorName(rawName).toUpperCase(),
    lowerText: fieldText(row, '下限值', '下限'),
    upperText: fieldText(row, '上限值', '上限'),
    lower: parseNumeric(row['下限值'] ?? row['下限']),
    upper: parseNumeric(row['上限值'] ?? row['上限']),
    version: fieldText(row, '版本号', '阈值版本', '版本') || fieldText(row, '配置编号'),
    effectiveAt: parseTimestamp(row['生效时间'] ?? row['生效日期'] ?? row['登记日期']),
    expiresAt: parseTimestamp(row['失效时间'] ?? row['失效日期'] ?? row['废止时间']),
    approved: fieldText(row, 'status') === '已核准',
    versionState: fieldText(row, '版本状态', '配置状态'),
  }
}

function alertLevelForGap(bound: number, gap: number): string {
  if (!Number.isFinite(bound) || bound === 0) {
    return gap > 0 ? '严重' : '注意'
  }
  const ratio = Math.abs(gap) / Math.abs(bound)
  if (ratio > 0.5) return '严重'
  if (ratio > 0.2) return '警告'
  return '注意'
}

function scopeMatchScore(m: MonitoringMeasurement, t: MonitoringThresholdVersion): number {
  if (m.nameKey !== t.nameKey) return -1
  const samePoint = Boolean(m.pointKey && t.pointKey && m.pointKey === t.pointKey)
  const sameReport = Boolean(m.reportId && t.reportId && normalizeScopeText(m.reportId).toUpperCase() === t.reportKey)

  if (m.pointKey) {
    if (samePoint) {
      if (sameReport) return 4
      if (!t.reportId) return 3
      return -1
    }
    // 监测点是硬边界：不能借用其他监测点的版本。
    return -1
  }

  // 旧数据没有监测点时，保留报告级和全局名称匹配。
  if (sameReport) return 2
  if (!t.pointKey && !t.reportId) return 1
  return -1
}

function chooseVersion(
  m: MonitoringMeasurement,
  candidates: MonitoringThresholdVersion[],
): { threshold: MonitoringThresholdVersion; level: MatchLevel } | null {
  const scored = candidates
    .map((threshold) => ({ threshold, score: scopeMatchScore(m, threshold) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
  if (!scored.length) return null

  const bestScopeScore = scored[0].score
  let scopeCandidates = scored.filter((item) => item.score === bestScopeScore).map((item) => item.threshold)

  // 已核准版本优先；旧测试/草稿数据没有核准状态时仍可参与兼容判断。
  const approved = scopeCandidates.filter((t) => t.approved)
  if (approved.length) scopeCandidates = approved

  const at = m.measuredAt ?? Date.now()
  const effectiveAtTime = (t: MonitoringThresholdVersion) => t.effectiveAt ?? Number.NEGATIVE_INFINITY
  const inPeriod = scopeCandidates.filter((t) => {
    const starts = t.effectiveAt === null || t.effectiveAt <= at
    const ends = t.expiresAt === null || t.expiresAt > at
    return starts && ends
  })
  const pool = inPeriod.length ? inPeriod : scopeCandidates

  pool.sort((a, b) => {
    const timeDiff = effectiveAtTime(b) - effectiveAtTime(a)
    if (timeDiff !== 0) return timeDiff
    return b.id - a.id
  })
  const threshold = pool[0]

  let level: MatchLevel = 'name-version'
  if (bestScopeScore === 4) level = 'point-report-version'
  else if (bestScopeScore === 3) level = 'point-version'
  else if (bestScopeScore === 2) {
    level = m.pointKey ? 'report-version' : 'report-version'
  } else if (bestScopeScore === 1) level = 'legacy-name'
  return { threshold, level }
}

function buildBasis(m: MonitoringMeasurement, t: MonitoringThresholdVersion, level: MatchLevel): string {
  const scope = [m.reportId || '未绑定报告', m.point || '未登记监测点', m.name].join(' / ')
  const version = t.version ? ` ${t.version}` : ''
  const config = t.configNo ? `（${t.configNo}#${t.id}）` : `（阈值#${t.id}）`
  const upper = t.upperText || 'N/A'
  const levelLabel: Record<MatchLevel, string> = {
    'point-report-version': '监测点+报告+版本',
    'point-version': '监测点+版本',
    'report-version': '报告+版本',
    'name-version': '指标名称+版本',
    'legacy-name': '旧版全局名称',
    default: '默认规则',
    none: '无适用配置',
  }
  return `${scope}｜裁定依据[${levelLabel[level]}]${config}${version}｜有效上限 ${upper}`
}

export function buildEffectiveUpperDecisions(
  indicatorRows: EntryRow[],
  thresholdRows: EntryRow[],
): EffectiveUpperDecision[] {
  const measurements = indicatorRows.map(toMeasurement)
  const thresholds = thresholdRows.map(toThresholdVersion)

  return measurements.map((m): EffectiveUpperDecision => {
    const scopeKey = caseScopeKey(m.reportId, m.point, m.name)
    const chosen = chooseVersion(m, thresholds)

    if (!chosen) {
      // 兼容历史逻辑：完全没有同名阈值时，数值达到 80 使用默认上限。
      if (m.value !== null && m.value >= 80) {
        const breached = true
        const gap = m.value - 80
        return {
          measurementId: m.id,
          reportId: m.reportId,
          point: m.point,
          pointKey: m.pointKey,
          name: m.name,
          nameKey: m.nameKey,
          rawName: m.rawName,
          valueText: m.valueText,
          value: m.value,
          measuredAt: m.measuredAt,
          measuredText: m.measuredText,
          basisNo: m.basisNo,
          signed: m.signed,
          signedBy: m.signedBy,
          matched: false,
          matchLevel: 'default',
          thresholdId: null,
          configNo: '',
          version: '',
          lowerText: 'N/A',
          upperText: '80',
          lower: null,
          upper: 80,
          effectiveUpper: 80,
          basis: `${[m.reportId || '未绑定报告', m.point || '未登记监测点', m.name].join(' / ')}｜无阈值配置，使用默认上限 80`,
          reason: '未找到同名监测点阈值，按默认上限裁定',
          breached,
          direction: 'upper',
          alertLevel: m.value >= 95 ? '严重' : alertLevelForGap(80, gap),
          scopeKey,
        }
      }
      return {
        measurementId: m.id,
        reportId: m.reportId,
        point: m.point,
        pointKey: m.pointKey,
        name: m.name,
        nameKey: m.nameKey,
        rawName: m.rawName,
        valueText: m.valueText,
        value: m.value,
        measuredAt: m.measuredAt,
        measuredText: m.measuredText,
        basisNo: m.basisNo,
        signed: m.signed,
        signedBy: m.signedBy,
        matched: false,
        matchLevel: 'none',
        thresholdId: null,
        configNo: '',
        version: '',
        lowerText: '',
        upperText: '',
        lower: null,
        upper: null,
        effectiveUpper: null,
        basis: '没有可借用的监测点/报告阈值依据',
        reason: '同名阈值不存在，或阈值属于其他报告/监测点；不得跨点借用上限',
        breached: false,
        direction: null,
        alertLevel: '正常',
        scopeKey,
      }
    }

    const { threshold: t, level } = chosen
    let breached = false
    let direction: 'upper' | 'lower' | null = null
    let alertLevel = '正常'
    let reason = '实测值在有效上下限范围内'

    if (m.value !== null) {
      if (t.lower !== null && m.value < t.lower) {
        breached = true
        direction = 'lower'
        alertLevel = alertLevelForGap(t.lower, t.lower - m.value)
        reason = `实测 ${m.valueText} 低于监测点有效下限 ${t.lowerText}`
      }
      if (t.upper !== null && m.value > t.upper) {
        breached = true
        direction = 'upper'
        alertLevel = alertLevelForGap(t.upper, m.value - t.upper)
        reason = `实测 ${m.valueText} 超过按监测点裁定的有效上限 ${t.upperText}`
      }
    } else {
      const valueLower = m.valueText.toLowerCase()
      if (t.lowerText && valueLower < t.lowerText.toLowerCase()) {
        breached = true
        direction = 'lower'
        alertLevel = '注意'
        reason = `文本值 ${m.valueText} 低于下限 ${t.lowerText}`
      }
      if (t.upperText && valueLower > t.upperText.toLowerCase()) {
        breached = true
        direction = 'upper'
        alertLevel = '注意'
        reason = `文本值 ${m.valueText} 超过上限 ${t.upperText}`
      }
    }

    return {
      measurementId: m.id,
      reportId: m.reportId,
      point: m.point,
      pointKey: m.pointKey,
      name: m.name,
      nameKey: m.nameKey,
      rawName: m.rawName,
      valueText: m.valueText,
      value: m.value,
      measuredAt: m.measuredAt,
      measuredText: m.measuredText,
      basisNo: m.basisNo,
      signed: m.signed,
      signedBy: m.signedBy,
      matched: true,
      matchLevel: level,
      thresholdId: t.id,
      thresholdRow: t.row,
      configNo: t.configNo,
      version: t.version,
      lowerText: t.lowerText || 'N/A',
      upperText: t.upperText || 'N/A',
      lower: t.lower,
      upper: t.upper,
      effectiveUpper: t.upper,
      basis: buildBasis(m, t, level),
      reason,
      breached,
      direction,
      alertLevel: breached ? alertLevel : '正常',
      scopeKey,
    }
  })
}

/** 兼容旧调用：返回的每条结果现在携带监测点适用依据。 */
export interface ThresholdAlertTrigger {
  indicatorName: string
  currentValue: string
  lowerBound: string
  upperBound: string
  triggered: boolean
  alertLevel: string
  monitoringPoint?: string
  reportId?: string
  thresholdId?: number | null
  thresholdVersion?: string
  basis?: string
  matchLevel?: MatchLevel
  signed?: boolean
  basisNo?: string
}

export function detectThresholdBreaches(
  indicatorRows: EntryRow[],
  thresholdRows: EntryRow[],
): ThresholdAlertTrigger[] {
  return buildEffectiveUpperDecisions(indicatorRows, thresholdRows).map((d) => ({
    indicatorName: d.name,
    currentValue: d.valueText,
    lowerBound: d.lowerText,
    upperBound: d.upperText,
    triggered: d.breached,
    alertLevel: d.alertLevel,
    monitoringPoint: d.point,
    reportId: d.reportId,
    thresholdId: d.thresholdId,
    thresholdVersion: d.version,
    basis: d.basis,
    matchLevel: d.matchLevel,
    signed: d.signed,
    basisNo: d.basisNo,
  }))
}

// ============================================================
// 交班换限案例与证据材料资格
// ============================================================

export type ReviewRoute = 'convert' | 'separate'

export interface MonitoringCaseView {
  caseId: string
  reportId: string
  point: string
  pointKey: string
  name: string
  nameKey: string
  original?: EntryRow
  todo?: EntryRow
  alerts: EntryRow[]
  decisions: EffectiveUpperDecision[]
  bases: EffectiveUpperDecision[]
  reviewSubmitted: boolean
  route: ReviewRoute | ''
  originalFormal: boolean
  todoFormal: boolean
  allBasesSigned: boolean
}

export function caseScopeKey(reportId: string, point: string, name: string): string {
  return [normalizeScopeText(reportId).toUpperCase(), normalizePointKey(point), normalizeIndicatorName(name).toUpperCase()].join('|')
}

export function buildMonitoringCases(
  alertRows: EntryRow[],
  decisions: EffectiveUpperDecision[],
): MonitoringCaseView[] {
  const caseAlerts = alertRows.filter((row) => fieldText(row, '监测案例编号'))
  const groups = new Map<string, EntryRow[]>()
  for (const alert of caseAlerts) {
    const caseId = fieldText(alert, '监测案例编号')
    const list = groups.get(caseId) ?? []
    list.push(alert)
    groups.set(caseId, list)
  }

  return [...groups.entries()].map(([caseId, alerts]) => {
    const original = alerts.find((row) => fieldText(row, '预警角色') === 'original-observation')
      ?? alerts.find((row) => fieldText(row, '预警类别') === '观察预警')
      ?? alerts[0]
    const todo = alerts.find((row) => fieldText(row, '预警角色') === 'separate-formal-todo')
    const reportId = fieldText(original, '报告编号', '适用报告')
    const point = fieldText(original, '监测点', '监测点编号')
    const name = fieldText(original, '指标名称')
    const key = caseScopeKey(reportId, point, name)
    const caseDecisions = decisions.filter((d) => d.scopeKey === key)
    const bases = caseDecisions.filter((d) => d.basisNo || d.measuredText)
    const routeText = fieldText(original, '换限核对路径')
    const route: ReviewRoute | '' = routeText.includes('另立') ? 'separate' : routeText.includes('沿原号') ? 'convert' : ''
    const reviewSubmitted = fieldText(original, '换限核对状态').includes('已提交')
    const originalFormal = fieldText(original, '正式标记') === '已完成' || fieldText(original, '预警类别') === '正式预警' && fieldText(original, '处置路径').includes('沿原号')
    const todoFormal = todo ? fieldText(todo, '正式标记') === '已完成' || fieldText(todo, '预警类别') === '正式预警' : false
    const signedBases = bases.filter((d) => d.signed)
    return {
      caseId,
      reportId,
      point,
      pointKey: normalizePointKey(point),
      name: normalizeIndicatorName(name),
      nameKey: normalizeIndicatorName(name).toUpperCase(),
      original,
      todo,
      alerts,
      decisions: caseDecisions,
      bases,
      reviewSubmitted,
      route,
      originalFormal,
      todoFormal,
      allBasesSigned: bases.length >= 2 && signedBases.length === bases.length,
    }
  })
}

export type AlertEvidenceKind = 'ordinary' | 'formal-conversion' | 'formal-separate' | 'observation-ended'

export interface AlertEvidencePolicy {
  allowed: boolean
  kind: AlertEvidenceKind
  message: string
  receipt?: string
}

export function buildAlertReceipt(row: EntryRow): string {
  const role = fieldText(row, '预警角色')
  const path = fieldText(row, '处置路径')
  const upper = fieldText(row, '有效上限', '触发阈值') || '—'
  const oldUpper = fieldText(row, '原观察上限', '原上限') || fieldText(row, '触发阈值') || '—'
  const observationNo = fieldText(row, '观察编号', '关联原观察号') || `预警#${row.id}`
  const caseId = fieldText(row, '监测案例编号')
  const point = fieldText(row, '监测点') || '未登记监测点'
  const name = normalizeIndicatorName(fieldText(row, '指标名称'))
  const version = fieldText(row, '阈值版本') || fieldText(row, '版本号')
  const scope = escapeHtml([fieldText(row, '报告编号'), point, name].filter(Boolean).join(' / '))
  const keyUpper = `<strong>${escapeHtml(upper)}</strong>`
  const keyOld = `<strong>${escapeHtml(oldUpper)}</strong>`
  const keyObs = `<strong>${escapeHtml(observationNo)}</strong>`
  const keyPoint = `<strong>${escapeHtml(point)}</strong>`

  if (role === 'original-observation' && path.includes('沿原号')) {
    return [
      '<p>预警转正式回执（沿原号处置）</p>',
      `<p>裁定范围：${scope}；监测点 ${keyPoint} 的交班连续超限已合并核对。</p>`,
      `<p>本次正式有效上限保留为 ${keyUpper}${version ? `（${escapeHtml(version)}）` : ''}。</p>`,
      `<p>原观察号 ${keyObs} 曾按上限 ${keyOld} 发出观察预警，该观察记录标记为<strong>已办观察</strong>，不另派正式预警。</p>`,
      caseId ? `<p>案例编号：${escapeHtml(caseId)}</p>` : '',
    ].join('')
  }

  if (role === 'separate-formal-todo' || path.includes('另立')) {
    return [
      '<p>另立正式预警回执</p>',
      `<p>裁定范围：${scope}；新待办依据为换限后实测。</p>`,
      `<p>正式有效上限：${keyUpper}${version ? `（${escapeHtml(version)}）` : ''}；预警号 ${keyObs}。</p>`,
      '<p>原观察记录仅作为已结束观察材料保留，本回执对应新标记的正式预警。</p>',
    ].join('')
  }

  if (role === 'original-observation') {
    return [
      '<p>已结束观察记录回执</p>',
      `<p>裁定范围：${scope}；观察号 ${keyObs} 已结束。</p>`,
      `<p>原观察适用上限：${keyOld}${version ? `（${escapeHtml(version)}）` : ''}。</p>`,
      '<p>本材料只证明原观察预警已办结，不替代换限后新待办的正式预警。</p>',
    ].join('')
  }

  return `<p>预警回执：${escapeHtml(name)}；触发阈值 ${keyUpper}；状态 ${escapeHtml(fieldText(row, '当前状态') || row.status)}。</p>`
}

export function evaluateAlertEvidence(row: EntryRow): AlertEvidencePolicy {
  const isCaseAlert = Boolean(fieldText(row, '监测案例编号') || fieldText(row, '预警角色'))
  if (!isCaseAlert) {
    return { allowed: true, kind: 'ordinary', message: '普通预警记录可加入证据包。' }
  }

  const role = fieldText(row, '预警角色')
  const formalMarked = fieldText(row, '正式标记') === '已完成'
  const routeText = fieldText(row, '换限核对路径')
  const observationState = fieldText(row, '观察状态')

  if (role === 'original-observation') {
    if (formalMarked && fieldText(row, '预警类别') === '正式预警' && fieldText(row, '处置路径').includes('沿原号')) {
      return {
        allowed: true,
        kind: 'formal-conversion',
        message: '原号已沿原号转正式，可提交正式材料；回执保留上限 55 与已办观察。',
        receipt: buildAlertReceipt(row),
      }
    }
    if (routeText.includes('另立') && observationState.includes('已结束')) {
      return {
        allowed: true,
        kind: 'observation-ended',
        message: '原号只能作为已结束的观察记录提交；正式预警须使用新待办标记后的记录。',
        receipt: buildAlertReceipt(row),
      }
    }
    if (routeText.includes('沿原号')) {
      return { allowed: false, kind: 'formal-conversion', message: '换限核对已选择沿原号转正式，但原号尚未在预警信号点完成标记，不能提交正式材料。' }
    }
    return {
      allowed: false,
      kind: 'observation-ended',
      message: '原观察预警尚未完成换限核对或结束，不能作为已结束观察记录提交；请先在原预警提交一次换限核对。',
    }
  }

  if (role === 'separate-formal-todo') {
    if (formalMarked && fieldText(row, '预警类别') === '正式预警') {
      return {
        allowed: true,
        kind: 'formal-separate',
        message: '新待办已标记为正式预警，可提交正式材料。',
        receipt: buildAlertReceipt(row),
      }
    }
    return {
      allowed: false,
      kind: 'formal-separate',
      message: '换限后新待办尚未在预警信号点标记预警；必须从新待办标记后才可确认正式预警材料。',
    }
  }

  return { allowed: true, kind: 'ordinary', message: '该监测点预警记录可加入证据包。', receipt: buildAlertReceipt(row) }
}
