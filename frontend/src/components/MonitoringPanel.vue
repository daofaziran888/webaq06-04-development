<template>
  <section class="monitoring-panel" data-testid="monitoring-panel" :data-focus="focus">
    <header class="monitoring-head">
      <div>
        <h3>按监测点裁定有效上限</h3>
        <p>
          按「报告编号 + 监测点 + 指标名称」选择生效中的阈值版本；普通强调标记不改变指标名称核对，
          其他监测点和其他报告不得借用上限。
        </p>
      </div>
      <button class="btn ghost" data-testid="reset-monitoring-scenario" type="button" @click="resetScenario">
        重置交班场景
      </button>
    </header>

    <p v-if="message" class="monitoring-message" role="status" data-testid="monitoring-message">{{ message }}</p>

    <div class="table-scroll basis-scroll">
      <table class="data-table basis-table" data-testid="breach-basis-table">
        <thead>
          <tr>
            <th>报告</th>
            <th>监测点</th>
            <th>指标（核对名）</th>
            <th>实测</th>
            <th>裁定有效上限</th>
            <th>适用依据</th>
            <th>结果</th>
            <th>依据签收</th>
            <th>阈值详情</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="decision in breachDecisions" :key="`breach-${decision.measurementId}`" :data-testid="`breach-${decision.measurementId}`">
            <td>{{ decision.reportId || '—' }}</td>
            <td>{{ decision.point || '未登记监测点' }}</td>
            <td>
              <span :title="decision.rawName">{{ decision.name }}</span>
              <small v-if="decision.rawName !== decision.name" class="name-raw">原始：{{ decision.rawName }}</small>
            </td>
            <td>{{ decision.valueText }}</td>
            <td><strong>{{ decision.effectiveUpper != null ? decision.effectiveUpper : (decision.upperText || '—') }}</strong></td>
            <td class="basis-cell">{{ decision.basis }}</td>
            <td><span class="level-tag" :class="`level-${decision.alertLevel}`">{{ decision.alertLevel }}</span></td>
            <td>{{ decision.signed ? '已签收' : '未签收' }}</td>
            <td>
              <RouterLink v-if="decision.thresholdId" class="link" :to="`/threshold/${decision.thresholdId}`"
                :data-testid="`basis-threshold-detail-${decision.thresholdId}`">详情</RouterLink>
              <span v-else>—</span>
            </td>
          </tr>
          <tr v-if="!breachDecisions.length">
            <td colspan="9" class="empty-state">当前没有需要显示适用依据的超限结果。</td>
          </tr>
        </tbody>
      </table>
    </div>

    <details class="all-decisions" data-testid="all-decision-details">
      <summary>全部监测点裁定核对（含第二份报告 60 / 上限 65 的正常记录）</summary>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>报告</th><th>监测点</th><th>指标</th><th>实测</th><th>下限</th><th>上限</th>
              <th>裁定层级</th><th>结论</th><th>依据编号</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="decision in decisions" :key="`all-${decision.measurementId}`">
              <td>{{ decision.reportId || '—' }}</td>
              <td>{{ decision.point || '—' }}</td>
              <td>{{ decision.name }}</td>
              <td>{{ decision.valueText }}</td>
              <td>{{ decision.lowerText }}</td>
              <td>{{ decision.upperText }}</td>
              <td>{{ decision.matchLevel }}</td>
              <td :class="{ 'breach-text': decision.breached }">{{ decision.breached ? `超限（${decision.direction}）` : '正常/依据缺失' }}</td>
              <td>{{ decision.basisNo || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>

    <section v-if="focus !== 'threshold'" class="case-list" aria-label="交班换限处置">
      <article
        v-for="item in cases"
        :key="item.caseId"
        class="case-card"
        :data-testid="`monitoring-case-${item.caseId}`"
      >
        <h4>交班换限案例 · {{ item.caseId }}</h4>
        <p class="case-scope">
          范围回执：{{ item.reportId }} / {{ item.point || '未登记监测点' }} / {{ item.name }}
        </p>
        <ul class="basis-list">
          <li v-for="basis in item.bases" :key="`basis-${basis.measurementId}`" :data-testid="`case-basis-${basis.measurementId}`">
            {{ basis.basisNo || `实测#${basis.measurementId}` }} · {{ basis.measuredText || '时间未登记' }} ·
            {{ basis.name }} {{ basis.valueText }}，有效上限 {{ basis.effectiveUpper != null ? basis.effectiveUpper : (basis.upperText || '—') }} ·
            <strong :class="{ 'breach-text': basis.breached }">{{ basis.breached ? '连续超限' : '未超限' }}</strong> ·
            依据{{ basis.signed ? '已签收' : '未签收' }}<span v-if="basis.signedBy">（{{ basis.signedBy }}）</span>
          </li>
        </ul>

        <div v-if="item.original" class="alert-flow" :data-testid="`original-alert-card-${item.original.id}`">
          <h5>
            原观察预警
            <span class="original-no" data-testid="original-alert-number">{{ item.original['观察编号'] || `预警#${item.original.id}` }}</span>
            <span class="badge">{{ item.original['预警类别'] || item.original.status }}</span>
          </h5>
          <dl class="receipt-meta">
            <div><dt>原上限</dt><dd>{{ item.original['原观察上限'] || item.original['触发阈值'] }}</dd></div>
            <div><dt>换限后上限</dt><dd>{{ item.original['换限后上限'] || '—' }}</dd></div>
            <div><dt>核对状态</dt><dd>{{ item.original['换限核对状态'] || '未提交' }}</dd></div>
            <div><dt>观察状态</dt><dd>{{ item.original['观察状态'] || '观察已发' }}</dd></div>
            <div><dt>正式标记</dt><dd>{{ item.original['正式标记'] || '未标记' }}</dd></div>
          </dl>

          <form v-if="!item.reviewSubmitted" class="review-form" @submit.prevent="submitReview(item)">
            <label class="route-option">
              <input v-model="choices[item.caseId]" type="radio" value="convert" />
              <span><strong>沿原号转正式</strong>：标记原号后保留上限 55 和已办观察，不新增预警。</span>
            </label>
            <label class="route-option">
              <input v-model="choices[item.caseId]" type="radio" value="separate" />
              <span><strong>另立正式预警</strong>：为换限后实测建立唯一新待办，原号只交已结束观察记录。</span>
            </label>
            <div class="review-actions">
              <button class="btn primary" type="submit" data-testid="submit-threshold-review">提交一次换限核对</button>
              <span class="supervisor-note">主管意见：{{ item.original['主管核准'] || '已允许两种处置' }}</span>
            </div>
          </form>

          <div v-else class="review-result">
            <p class="route-line" data-testid="review-route">
              已提交换限核对：<strong>{{ item.route === 'convert' ? '沿原号转正式' : '另立正式预警' }}</strong>
              <span v-if="item.original['换限核对时间']">（{{ item.original['换限核对时间'] }}）</span>
            </p>

            <template v-if="item.route === 'convert'">
              <button
                v-if="!item.originalFormal"
                class="btn primary"
                type="button"
                :data-testid="`mark-original-${item.original.id}`"
                @click="markAlert(item.original)"
              >
                带原号到预警信号点标记预警
              </button>
              <div v-else class="receipt-box" data-testid="original-formal-receipt">
                <DossierContent :body="receiptFor(item.original)" audience="review" />
              </div>
              <button
                class="btn primary"
                type="button"
                :disabled="!item.originalFormal"
                :data-testid="`send-original-dossier-${item.original.id}`"
                @click="openDossier(item.original)"
              >
                将原号办成的正式预警交给证据包
              </button>
              <p class="hint">也可在下方「预警信号」表格中找到原号，直接点击该行的「标记预警」。</p>
            </template>

            <template v-else>
              <button
                class="btn"
                type="button"
                data-testid="send-observation-dossier"
                @click="openDossier(item.original)"
              >
                将原号已结束的观察记录交证据包
              </button>
              <div v-if="item.todo" class="todo-card" :data-testid="`new-todo-${item.todo.id}`">
                <h6>新待办：{{ item.todo['当前状态'] }}（#{{ item.todo.id }}）</h6>
                <p>
                  依据 {{ item.todo['依据编号'] || '—' }} · 有效上限
                  <strong>{{ item.todo['有效上限'] || item.todo['触发阈值'] }}</strong>
                  · {{ item.todo['阈值版本'] || '' }}
                </p>
                <button
                  v-if="!item.todoFormal"
                  class="btn primary"
                  type="button"
                  :data-testid="`mark-todo-${item.todo.id}`"
                  @click="markAlert(item.todo)"
                >
                  从新待办标记预警
                </button>
                <template v-else>
                  <div class="receipt-box" data-testid="new-formal-receipt">
                    <DossierContent :body="receiptFor(item.todo)" audience="review" />
                  </div>
                  <button
                    class="btn primary"
                    type="button"
                    :data-testid="`send-new-dossier-${item.todo.id}`"
                    @click="openDossier(item.todo)"
                  >
                    将新待办办成的正式预警交证据包
                  </button>
                </template>
              </div>
              <p v-else class="hint">新待办尚未写入，请稍候刷新；它只对应换限后的真实实测依据。</p>
            </template>
          </div>
        </div>
      </article>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listRows } from '@/data/local-store'
import type { ActionResult, EntryRow } from '@/data/types'
import DossierContent from '@/views/DossierContent.vue'
import {
  MONITORING_EVENT,
  buildAlertReceipt,
  buildEffectiveUpperDecisions,
  buildMonitoringCases,
  evaluateAlertEvidence,
  type ReviewRoute,
} from '@/domain/monitoring'
import {
  markMonitoringAlert,
  resetMonitoringScenario,
  submitThresholdReview,
} from '@/api/monitoring-service'

const props = withDefaults(defineProps<{ focus?: 'all' | 'alert' | 'threshold' }>(), { focus: 'all' })
const emit = defineEmits<{ changed: [] }>()
const router = useRouter()

const refreshTick = ref(0)
const message = ref('')
const choices = reactive<Record<string, ReviewRoute>>({})

function refresh(): void {
  refreshTick.value += 1
}

function handleStorageChange(): void {
  refresh()
}

onMounted(() => window.addEventListener(MONITORING_EVENT, handleStorageChange))
onBeforeUnmount(() => window.removeEventListener(MONITORING_EVENT, handleStorageChange))

const decisions = computed(() => {
  void refreshTick.value
  return buildEffectiveUpperDecisions(listRows('indicator'), listRows('threshold'))
})

const breachDecisions = computed(() => decisions.value.filter((decision) => decision.breached))

const cases = computed(() => {
  void refreshTick.value
  return buildMonitoringCases(listRows('alert'), decisions.value)
})

watch(cases, (items) => {
  for (const item of items) {
    if (!choices[item.caseId]) choices[item.caseId] = 'convert'
  }
}, { immediate: true })

function showResult(result: ActionResult): void {
  message.value = result.message
  if (!result.ok) {
    // 让错误信息在面板内可见；工作台外层也会捕获按钮错误。
    console.warn(result.message)
  }
  refresh()
  emit('changed')
}

function submitReview(item: { caseId: string; original?: EntryRow }): void {
  if (!item.original) {
    message.value = '案例缺少原观察预警，无法提交换限核对。'
    return
  }
  const route = choices[item.caseId] ?? 'convert'
  showResult(submitThresholdReview(Number(item.original.id), route))
}

function markAlert(row: EntryRow): void {
  showResult(markMonitoringAlert(Number(row.id)))
}

function resetScenario(): void {
  showResult(resetMonitoringScenario())
}

function receiptFor(row: EntryRow): string {
  return evaluateAlertEvidence(row).receipt ?? buildAlertReceipt(row)
}

function openDossier(row: EntryRow): void {
  const report = String(row['报告编号'] ?? '')
  void router.push({
    path: '/dossier',
    query: { report, kind: 'alert', source: String(row.id), receipt: 'monitoring' },
  })
}

// 保持 props 在模板类型检查中被使用。
void props
</script>

<style scoped>
.monitoring-panel {
  margin: 0 0 16px;
  padding: 16px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.monitoring-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
.monitoring-head h3 { margin: 0 0 6px; font-size: 18px; }
.monitoring-head p { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.6; max-width: 900px; }
.monitoring-message { margin: 10px 0; padding: 8px 12px; background: #fff7e6; border: 1px solid #f0c36d; border-radius: 6px; font-size: 13px; }
.basis-scroll { margin: 12px 0; }
.basis-table { min-width: 1080px; }
.basis-cell { min-width: 320px; max-width: 520px; white-space: normal; line-height: 1.55; }
.name-raw { display: block; color: var(--muted); }
.level-tag { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; background: #eef2f7; }
.level-严重 { background: #fee4e2; color: #b42318; }
.level-警告 { background: #fffaeb; color: #b54708; }
.level-注意 { background: #eff8ff; color: #175cd3; }
.all-decisions { margin: 10px 0; }
.all-decisions summary { cursor: pointer; font-weight: 600; padding: 8px 0; }
.breach-text { color: #b42318; }
.case-list { display: grid; gap: 12px; margin-top: 14px; }
.case-card { border: 1px solid var(--border); border-radius: 10px; padding: 14px; background: #fbfdfb; }
.case-card h4 { margin: 0 0 8px; }
.case-scope { margin: 0 0 10px; font-size: 13px; color: #344e40; }
.basis-list { margin: 0 0 12px; padding-left: 20px; display: grid; gap: 4px; font-size: 13px; line-height: 1.6; }
.alert-flow { border-top: 1px dashed var(--border); padding-top: 12px; }
.alert-flow h5, .todo-card h6 { margin: 0 0 8px; font-size: 15px; }
.original-no { margin-left: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--brand); }
.badge { margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: #e6ede7; color: #344e40; font-size: 12px; }
.receipt-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin: 0 0 12px; }
.receipt-meta div { background: #f4f7f4; border-radius: 6px; padding: 8px; }
.receipt-meta dt { font-size: 12px; color: var(--muted); }
.receipt-meta dd { margin: 2px 0 0; font-weight: 600; }
.review-form { display: grid; gap: 8px; }
.route-option { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.6; }
.review-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.supervisor-note { color: var(--muted); font-size: 12px; }
.review-result { display: grid; gap: 10px; justify-items: start; }
.route-line { margin: 0; font-size: 14px; }
.hint { margin: 0; color: var(--muted); font-size: 12px; }
.receipt-box { width: min(760px, 100%); border: 1px solid #cfe0d4; background: #fff; border-radius: 8px; padding: 10px 12px; font-size: 13px; line-height: 1.7; }
.todo-card { width: min(760px, 100%); border: 1px solid #e4c77a; background: #fffdf5; border-radius: 8px; padding: 12px; display: grid; gap: 8px; }
.todo-card p { margin: 0; font-size: 13px; line-height: 1.6; }
@media (max-width: 720px) {
  .monitoring-head { flex-direction: column; }
  .review-actions { align-items: stretch; }
}
</style>
