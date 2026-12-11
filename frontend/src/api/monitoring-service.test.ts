import { beforeEach, describe, expect, it } from 'vitest'
import { listRows } from '@/data/local-store'
import { filterRows } from './local-service'
import {
  markMonitoringAlert,
  resetMonitoringScenario,
  submitThresholdReview,
} from './monitoring-service'
import { evaluateAlertEvidence } from '@/domain/monitoring'
import type { EntryRow } from '@/data/types'

const CASE_ID = 'CASE-MP-A-20261210'

function scenarioAlert(id: number): EntryRow {
  return listRows('alert').find((row) => Number(row.id) === id) ?? ({} as EntryRow)
}

beforeEach(() => {
  window.localStorage.clear()
  resetMonitoringScenario()
})

describe('监测点换限服务', () => {
  it('检索时忽略指标名称外层普通强调标记', () => {
    const rows: EntryRow[] = [
      { id: 1, status: '拟稿', pending: true, abnormal: false, 指标名称: '<strong>同名指标</strong>' },
    ]
    expect(filterRows(rows, { 指标名称: '同名指标' })).toHaveLength(1)
    expect(filterRows(rows, { 指标名称: '**同名指标**' })).toHaveLength(1)
  })

  it('沿原号转正式：不新增预警，标记幂等且回执保留 55 与已办观察', () => {
    const review = submitThresholdReview(701, 'convert')
    expect(review.ok).toBe(true)
    expect(listRows('alert').some((row) => Number(row.id) === 702)).toBe(false)

    const marked = markMonitoringAlert(701)
    expect(marked.ok).toBe(true)
    expect(marked.message).toContain('55')
    expect(marked.message).toContain('已办观察')

    const original = scenarioAlert(701)
    expect(original['预警类别']).toBe('正式预警')
    expect(original['处置路径']).toBe('沿原号转正式')
    expect(original['有效上限']).toBe('55')
    expect(original['原观察上限']).toBe('50')
    expect(original['观察处置']).toBe('已办观察')

    const policy = evaluateAlertEvidence(original)
    expect(policy.allowed).toBe(true)
    expect(policy.kind).toBe('formal-conversion')
    expect(policy.receipt).toContain('有效上限保留为 <strong>55</strong>')
    expect(policy.receipt).toContain('已办观察')

    const repeat = markMonitoringAlert(701)
    expect(repeat.ok).toBe(true)
    const formalOriginals = listRows('alert').filter(
      (row) => row['监测案例编号'] === CASE_ID && row['预警类别'] === '正式预警' && row['预警角色'] === 'original-observation',
    )
    expect(formalOriginals).toHaveLength(1)
  })

  it('另办路径：先结束原观察，生成唯一新待办，标记前拒绝正式证据', () => {
    const review = submitThresholdReview(701, 'separate')
    expect(review.ok).toBe(true)
    expect(review.message).toContain('702')

    const originalAfterReview = scenarioAlert(701)
    expect(originalAfterReview['换限核对路径']).toBe('另立正式预警')
    expect(originalAfterReview['观察状态']).toBe('观察已结束')
    expect(evaluateAlertEvidence(originalAfterReview).kind).toBe('observation-ended')

    const todoBefore = scenarioAlert(702)
    expect(todoBefore.status).toBe('拟稿')
    expect(todoBefore['预警角色']).toBe('separate-formal-todo')
    expect(todoBefore['有效上限']).toBe('55')
    expect(evaluateAlertEvidence(todoBefore).allowed).toBe(false)

    const convertMarkOnOriginal = markMonitoringAlert(701)
    expect(convertMarkOnOriginal.ok).toBe(false)
    expect(convertMarkOnOriginal.message).toContain('沿原号转正式')

    const markedTodo = markMonitoringAlert(702)
    expect(markedTodo.ok).toBe(true)
    const todoAfter = scenarioAlert(702)
    expect(todoAfter.status).toBe('已核准')
    expect(todoAfter['正式标记']).toBe('已完成')
    expect(evaluateAlertEvidence(todoAfter)).toMatchObject({ allowed: true, kind: 'formal-separate' })

    const originalAfter = scenarioAlert(701)
    expect(evaluateAlertEvidence(originalAfter).kind).toBe('observation-ended')

    const repeat = markMonitoringAlert(702)
    expect(repeat.ok).toBe(true)
    const formalTodos = listRows('alert').filter(
      (row) => row['监测案例编号'] === CASE_ID && row['预警角色'] === 'separate-formal-todo' && row['正式标记'] === '已完成',
    )
    expect(formalTodos).toHaveLength(1)
  })

  it('未提交换限核对时不能直接标记原号转正式', () => {
    const result = markMonitoringAlert(701)
    expect(result.ok).toBe(false)
    expect(result.message).toContain('换限核对')
    expect(scenarioAlert(701)['正式标记']).toBe('未标记')
  })

  it('同一次核对不能在两条路径间重复改道', () => {
    expect(submitThresholdReview(701, 'convert').ok).toBe(true)
    const second = submitThresholdReview(701, 'separate')
    expect(second.ok).toBe(false)
    expect(second.message).toContain('只能提交一次')
    expect(scenarioAlert(701)['换限核对路径']).toBe('沿原号转正式')
  })

  it('重置后恢复未核对的原观察场景并清除另办待办', () => {
    submitThresholdReview(701, 'separate')
    markMonitoringAlert(702)
    expect(listRows('alert').some((row) => Number(row.id) === 702)).toBe(true)

    const reset = resetMonitoringScenario()
    expect(reset.ok).toBe(true)
    expect(listRows('alert').some((row) => Number(row.id) === 702)).toBe(false)
    const original = scenarioAlert(701)
    expect(original['换限核对状态']).toBe('未提交')
    expect(original['正式标记']).toBe('未标记')
    expect(original['有效上限']).toBe('50')
  })
})
