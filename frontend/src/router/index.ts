import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import ReportDossier from '@/views/ReportDossier.vue'
import DossierIntake from '@/views/DossierIntake.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import MonitoringDesk from '@/views/MonitoringDesk.vue'
import ThresholdDetail from '@/views/ThresholdDetail.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/dossier/intake', name: 'dossier-intake', component: DossierIntake },
    { path: '/dossier', name: 'dossier', component: ReportDossier },
    { path: '/monitoring', name: 'monitoring-desk', component: MonitoringDesk },
    { path: '/threshold/:id', name: 'threshold-detail', component: ThresholdDetail },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
