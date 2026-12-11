<template>
  <section class="page monitoring-desk-page">
    <header class="page-head">
      <div>
        <h2>监测点裁定工作台</h2>
        <p class="page-desc">
          核对每个监测点在交班时点有效的阈值版本，展示超限适用依据，并完成观察预警沿原号转正式或另立正式预警。
        </p>
      </div>
      <RouterLink class="btn" to="/threshold">前往阈值配置</RouterLink>
    </header>
    <MonitoringPanel focus="all" />
  </section>
</template>

<script setup lang="ts">
import MonitoringPanel from '@/components/MonitoringPanel.vue'
</script>
