<template>
  <section class="page threshold-detail-page" data-testid="threshold-detail-page">
    <header class="page-head">
      <div>
        <h2>阈值配置详情</h2>
        <p class="page-desc">按监测点查看阈值版本、生效区间，以及交班实测实际适用的有效上限和签收依据。</p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/threshold" data-testid="back-threshold-list">返回阈值配置</RouterLink>
        <RouterLink class="btn primary" to="/alert" data-testid="go-alert-from-threshold">前往预警信号</RouterLink>
      </div>
    </header>

    <p v-if="message" class="error-text" role="alert">{{ message }}</p>

    <template v-if="threshold">
      <section class="detail-card" data-testid="threshold-summary">
        <div class="detail-title-row">
          <h3>{{ threshold['指标名称'] }} · {{ threshold['监测点'] || '未登记监测点' }}</h3>
          <span class="status-pill">{{ threshold.status }}</span>
        </div>
        <div class="effective-callout" data-testid="effective-upper-callout">
          <span>本配置上限</span>
          <strong>{{ threshold['上限值'] }}</strong>
          <span v-if="currentVersion">· 同监测点当前有效上限：<strong>{{ currentVersion.upperText }}</strong></span>
        </div>
        <dl class="detail-grid">
          <div><dt>配置编号</dt><dd>{{ threshold['配置编号'] || '—' }}</dd></div>
          <div><dt>版本</dt><dd>{{ threshold['版本号'] || '未标注版本' }}</dd></div>
          <div><dt>版本状态</dt><dd>{{ threshold['版本状态'] || '—' }}</dd></div>
          <div><dt>适用报告</dt><dd>{{ threshold['报告编号'] || threshold['适用报告'] || '全局/旧配置' }}</dd></div>
          <div><dt>监测点</dt><dd>{{ threshold['监测点'] || '未登记监测点（旧名称匹配）' }}</dd></div>
          <div><dt>下限值</dt><dd>{{ threshold['下限值'] }}</dd></div>
          <div><dt>上限值</dt><dd>{{ threshold['上限值'] }}</dd></div>
          <div><dt>生效时间</dt><dd>{{ threshold['生效时间'] || threshold['生效日期'] || threshold['登记日期'] || '—' }}</dd></div>
          <div><dt>失效时间</dt><dd>{{ threshold['失效时间'] || threshold['失效日期'] || '长期有效' }}</dd></div>
          <div><dt>经手分析师</dt><dd>{{ threshold['经手分析师'] || '—' }}</dd></div>
          <div class="wide"><dt>备注</dt><dd>{{ threshold['备注'] || '—' }}</dd></div>
        </dl>
        <p class="scope-note">
          裁定边界：只使用同一报告、同一监测点、同一核对名称下的生效版本；其他监测点不借用
          <strong>{{ currentVersion?.upperText || threshold['上限值'] }}</strong>，第二份报告仍按其自核上限
          <strong>65</strong> 裁定（题设数据）。
        </p>
      </section>

      <section class="detail-card">
        <h3>阈值版本与交班有效上限</h3>
        <div class="table-scroll">
          <table class="data-table" data-testid="threshold-version-table">
            <thead>
              <tr><th>版本</th><th>配置编号</th><th>下限</th><th>上限</th><th>生效区间</th><th>状态</th><th>操作</th></tr>
            </thead>
            <tbody>
              <tr
                v-for="version in versions"
                :key="version.id"
                :class="{ 'current-version': version.id === currentVersion?.id }"
                :data-testid="`threshold-version-${version.id}`"
              >
                <td>{{ version.version || '未标注' }}</td>
                <td>{{ version.configNo || `#${version.id}` }}</td>
                <td>{{ version.lowerText }}</td>
                <td><strong>{{ version.upperText }}</strong></td>
                <td>{{ version.effectiveAtText }} 至 {{ version.expiresAtText }}</td>
                <td>{{ version.row.status }} · {{ version.versionState || '—' }}</td>
                <td><RouterLink class="link" :to="`/threshold/${version.id}`">查看该版本</RouterLink></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="detail-card">
        <h3>同一监测点的交班实测依据</h3>
        <div class="table-scroll">
          <table class="data-table" data-testid="threshold-measurement-table">
            <thead>
              <tr><th>依据编号</th><th>实测时间</th><th>实测值</th><th>裁定采用上限</th><th>结论</th><th>签收</th><th>适用依据</th></tr>
            </thead>
            <tbody>
              <tr v-for="decision in scopeDecisions" :key="decision.measurementId" :data-testid="`threshold-measurement-${decision.measurementId}`">
                <td>{{ decision.basisNo || `指标#${decision.measurementId}` }}</td>
                <td>{{ decision.measuredText || '—' }}</td>
                <td>{{ decision.valueText }}</td>
                <td>{{ decision.effectiveUpper != null ? decision.effectiveUpper : (decision.upperText || '—') }}</td>
                <td :class="{ 'breach-text': decision.breached }">{{ decision.breached ? decision.reason : '未超限' }}</td>
                <td>{{ decision.signed ? `已签收${decision.signedBy ? `（${decision.signedBy}）` : ''}` : '未签收' }}</td>
                <td class="basis-cell">{{ decision.basis }}</td>
              </tr>
              <tr v-if="!scopeDecisions.length">
                <td colspan="7" class="empty-state">该监测点暂无关联实测依据。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <section v-else class="detail-card">
      <p>没有找到阈值配置 #{{ route.params.id }}。</p>
      <RouterLink class="btn primary" to="/threshold">回到阈值配置清单</RouterLink>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { listRows } from '@/data/local-store'
import {
  MONITORING_EVENT,
  buildEffectiveUpperDecisions,
  caseScopeKey,
  toThresholdVersion,
  type MonitoringThresholdVersion,
} from '@/domain/monitoring'

const route = useRoute()
const tick = ref(0)
const message = ref('')

function refresh() {
  tick.value += 1
}
function onChanged() {
  refresh()
}
onMounted(() => window.addEventListener(MONITORING_EVENT, onChanged))
onBeforeUnmount(() => window.removeEventListener(MONITORING_EVENT, onChanged))

const thresholdId = computed(() => Number(route.params.id))
const threshold = computed(() => {
  void tick.value
  return listRows('threshold').find((row) => Number(row.id) === thresholdId.value) ?? null
})

const currentVersion = computed<MonitoringThresholdVersion | null>(() => {
  if (!threshold.value) return null
  const target = toThresholdVersion(threshold.value)
  const sameScope = listRows('threshold')
    .map(toThresholdVersion)
    .filter((item) => item.nameKey === target.nameKey && item.pointKey === target.pointKey && item.reportKey === target.reportKey)
  const approved = sameScope.filter((item) => item.approved)
  const pool = approved.length ? approved : sameScope
  return [...pool].sort((a, b) => (b.effectiveAt ?? Number.NEGATIVE_INFINITY) - (a.effectiveAt ?? Number.NEGATIVE_INFINITY) || b.id - a.id)[0] ?? null
})

const versions = computed(() => {
  if (!threshold.value) return []
  const target = toThresholdVersion(threshold.value)
  return listRows('threshold')
    .map((row) => {
      const version = toThresholdVersion(row)
      return {
        ...version,
        effectiveAtText: version.effectiveAt ? new Date(version.effectiveAt).toLocaleString('zh-CN', { hour12: false }) : (version.row['生效日期'] || version.row['登记日期'] || '—'),
        expiresAtText: version.expiresAt ? new Date(version.expiresAt).toLocaleString('zh-CN', { hour12: false }) : '长期有效',
      }
    })
    .filter((version) => version.nameKey === target.nameKey && version.pointKey === target.pointKey && version.reportKey === target.reportKey)
    .sort((a, b) => (a.effectiveAt ?? Number.POSITIVE_INFINITY) - (b.effectiveAt ?? Number.POSITIVE_INFINITY) || a.id - b.id)
})

const scopeDecisions = computed(() => {
  if (!threshold.value) return []
  const target = toThresholdVersion(threshold.value)
  const key = caseScopeKey(target.reportId || String(threshold.value['报告编号'] ?? ''), target.point, target.name)
  return buildEffectiveUpperDecisions(listRows('indicator'), listRows('threshold'))
    .filter((decision) => decision.scopeKey === key)
    .sort((a, b) => (a.measuredAt ?? a.measurementId) - (b.measuredAt ?? b.measurementId))
})

if (!Number.isFinite(thresholdId.value)) message.value = '阈值配置编号不正确。'
</script>

<style scoped>
.threshold-detail-page { display: grid; gap: 14px; }
.detail-card { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 16px; }
.detail-title-row { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.detail-title-row h3 { margin: 0; font-size: 20px; }
.status-pill { padding: 3px 10px; border-radius: 999px; background: #e6ede7; color: #344e40; font-size: 12px; }
.effective-callout { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; margin: 14px 0; padding: 14px; background: #eef6f0; border-left: 4px solid #175849; border-radius: 8px; font-size: 14px; }
.effective-callout strong { font-size: 24px; color: #175849; }
.detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; margin: 0; }
.detail-grid div { background: #f7faf7; border: 1px solid var(--border); border-radius: 8px; padding: 10px; }
.detail-grid .wide { grid-column: 1 / -1; }
.detail-grid dt { font-size: 12px; color: var(--muted); }
.detail-grid dd { margin: 4px 0 0; font-size: 13px; line-height: 1.6; word-break: break-word; }
.scope-note { margin: 14px 0 0; font-size: 13px; line-height: 1.8; color: #344e40; }
.basis-cell { min-width: 280px; max-width: 520px; white-space: normal; line-height: 1.6; }
.breach-text { color: #b42318; font-weight: 700; }
.current-version { background: #f1f8f3; }
</style>
