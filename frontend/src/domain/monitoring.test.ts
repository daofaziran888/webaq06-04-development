import { describe, expect, it } from 'vitest'
import type { EntryRow } from '@/data/types'
import { MONITORING_SCENARIO_ROWS } from '@/data/monitoring-scenario'
import {
  buildEffectiveUpperDecisions,
  buildMonitoringCases,
  detectThresholdBreaches,
  evaluateAlertEvidence,
  normalizeIndicatorName,
} from './monitoring'

function row(id: number, override: Partial<EntryRow> = {}): EntryRow {
  return { id, status: '已核准', pending: false, abnormal: false, ...override }
}

describe('指标名称普通强调标记核对', () => {
  it.each([
    ['**同名指标**', '同名指标'],
    ['__同名指标__', '同名指标'],
    ['<strong>同名指标</strong>', '同名指标'],
    ['<em>同名</em>指标', '同名指标'],
    [' 同 名​指标 ', '同名指标'],
  ])('规范化 %s -> %s', (raw, expected) => {
    expect(normalizeIndicatorName(raw)).toBe(expected)
  })

  it('裸名称 60 对上限 50 列为超限并给出依据', () => {
    const decisions = buildEffectiveUpperDecisions(
      [row(1, { 指标名称: '同名指标', 当前数值: '60', 监测点: 'MP-A' })],
      [row(2, { 指标名称: '同名指标', 上限值: '50', 下限值: '0', 监测点: 'MP-A' })],
    )
    expect(decisions[0].breached).toBe(true)
    expect(decisions[0].effectiveUpper).toBe(50)
    expect(decisions[0].basis).toContain('MP-A')
    expect(decisions[0].basis).toContain('上限 50')
  })

  it('指标名带普通强调标记时仍能匹配裸名称阈值', () => {
    const decisions = buildEffectiveUpperDecisions(
      [row(1, { 指标名称: '<strong>同名指标</strong>', 当前数值: '60', 监测点: 'MP-A' })],
      [row(2, { 指标名称: '同名指标', 上限值: '50', 下限值: '0', 监测点: 'MP-A' })],
    )
    expect(decisions[0].matched).toBe(true)
    expect(decisions[0].breached).toBe(true)
    expect(detectThresholdBreaches(
      [row(1, { 指标名称: '**同名指标**', 当前数值: '60' })],
      [row(2, { 指标名称: '同名指标', 上限值: '50', 下限值: '0' })],
    )[0].basis).toContain('上限 50')
  })
})

describe('按监测点和报告裁定有效上限', () => {
  it('两份报告同名指标 60 分别使用 50 和已核准的 65', () => {
    const decisions = buildEffectiveUpperDecisions(
      [
        row(1, { 报告编号: 'REPO-0001', 指标名称: '同名指标', 当前数值: '60', 监测点: 'MP-A' }),
        row(2, { 报告编号: 'REPO-0002', 指标名称: '同名指标', 当前数值: '60', 监测点: 'MP-B' }),
      ],
      [
        row(10, { 报告编号: 'REPO-0001', 指标名称: '同名指标', 上限值: '50', 下限值: '0', 监测点: 'MP-A' }),
        row(11, { 报告编号: 'REPO-0002', 指标名称: '同名指标', 上限值: '65', 下限值: '0', 监测点: 'MP-B' }),
      ],
    )
    expect(decisions[0]).toMatchObject({ reportId: 'REPO-0001', effectiveUpper: 50, breached: true })
    expect(decisions[1]).toMatchObject({ reportId: 'REPO-0002', effectiveUpper: 65, breached: false })
  })

  it('其他监测点不能借用 REPO-0001 的 55', () => {
    const decisions = buildEffectiveUpperDecisions(
      [row(1, { 报告编号: 'REPO-0003', 指标名称: '同名指标', 当前数值: '60', 监测点: 'MP-C' })],
      [
        row(10, { 报告编号: 'REPO-0001', 指标名称: '同名指标', 上限值: '55', 监测点: 'MP-A', status: '已核准' }),
        row(11, { 报告编号: 'REPO-0003', 指标名称: '同名指标', 上限值: '70', 监测点: 'MP-C', status: '已核准' }),
      ],
    )
    expect(decisions[0].thresholdId).toBe(11)
    expect(decisions[0].effectiveUpper).toBe(70)
  })

  it('同一监测点按实测时间选择旧上限 50 和新正式上限 55', () => {
    const decisions = buildEffectiveUpperDecisions(
      [
        row(1, { 指标名称: '同名指标', 当前数值: '60', 监测点: 'MP-A', 实测时间: '2026-12-10 16:20' }),
        row(2, { 指标名称: '同名指标', 当前数值: '58', 监测点: 'MP-A', 实测时间: '2026-12-10 22:05' }),
        row(3, { 指标名称: '同名指标', 当前数值: '54', 监测点: 'MP-A', 实测时间: '2026-12-11 08:00' }),
      ],
      [
        row(10, { 指标名称: '同名指标', 上限值: '50', 监测点: 'MP-A', 生效时间: '2026-12-01 00:00', 失效时间: '2026-12-10 18:00' }),
        row(11, { 指标名称: '同名指标', 上限值: '55', 监测点: 'MP-A', 生效时间: '2026-12-10 18:00' }),
      ],
    )
    expect(decisions[0]).toMatchObject({ thresholdId: 10, effectiveUpper: 50, breached: true })
    expect(decisions[1]).toMatchObject({ thresholdId: 11, effectiveUpper: 55, breached: true })
    expect(decisions[2]).toMatchObject({ thresholdId: 11, effectiveUpper: 55, breached: false })
  })

  it('题设种子数据形成两笔签收依据和第二份正常记录', () => {
    const decisions = buildEffectiveUpperDecisions(
      MONITORING_SCENARIO_ROWS.indicator,
      MONITORING_SCENARIO_ROWS.threshold,
    )
    const firstCase = decisions.filter((d) => d.reportId === 'REPO-0001')
    expect(firstCase.map((d) => [d.measurementId, d.effectiveUpper, d.breached, d.signed])).toEqual([
      [701, 50, true, true],
      [702, 55, true, true],
    ])
    const second = decisions.find((d) => d.measurementId === 703)
    expect(second).toMatchObject({ effectiveUpper: 65, breached: false, signed: true })

    const cases = buildMonitoringCases(MONITORING_SCENARIO_ROWS.alert, decisions)
    expect(cases).toHaveLength(1)
    expect(cases[0].allBasesSigned).toBe(true)
    expect(cases[0].reviewSubmitted).toBe(false)
  })
})

describe('预警证据资格与回执', () => {
  it('未完成转换的原号不能作为正式材料', () => {
    const original = MONITORING_SCENARIO_ROWS.alert[0]
    const policy = evaluateAlertEvidence(original)
    expect(policy.allowed).toBe(false)
    expect(policy.message).toContain('换限核对')
  })

  it('沿原号标记后允许正式材料，回执保留 55 和已办观察', () => {
    const original = row(701, {
      ...MONITORING_SCENARIO_ROWS.alert[0],
      换限核对状态: '已提交',
      换限核对路径: '沿原号转正式',
      正式标记: '已完成',
      预警类别: '正式预警',
      处置路径: '沿原号转正式',
      有效上限: '55',
      原观察上限: '50',
      观察处置: '已办观察',
    })
    const policy = evaluateAlertEvidence(original)
    expect(policy.allowed).toBe(true)
    expect(policy.kind).toBe('formal-conversion')
    expect(policy.receipt).toContain('55')
    expect(policy.receipt).toContain('已办观察')
    expect(policy.receipt).toContain('OBS-MP-A-01')
  })

  it('另办路径中原号只能提交已结束观察记录，新待办标记前不能确认正式材料', () => {
    const original = row(701, {
      ...MONITORING_SCENARIO_ROWS.alert[0],
      换限核对状态: '已提交',
      换限核对路径: '另立正式预警',
      观察状态: '观察已结束',
    })
    expect(evaluateAlertEvidence(original)).toMatchObject({ allowed: true, kind: 'observation-ended' })

    const todo = row(702, {
      指标名称: '同名指标',
      报告编号: 'REPO-0001',
      监测点: 'MP-A（一号监测点）',
      监测案例编号: 'CASE-MP-A-20261210',
      预警角色: 'separate-formal-todo',
      有效上限: '55',
      正式标记: '未标记',
    })
    const blocked = evaluateAlertEvidence(todo)
    expect(blocked.allowed).toBe(false)
    expect(blocked.message).toContain('新待办')

    const markedTodo = { ...todo, 正式标记: '已完成', 预警类别: '正式预警', 处置路径: '另立正式预警' }
    const allowed = evaluateAlertEvidence(markedTodo)
    expect(allowed.allowed).toBe(true)
    expect(allowed.kind).toBe('formal-separate')
    expect(allowed.receipt).toContain('55')
  })
})
