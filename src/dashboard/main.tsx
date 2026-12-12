import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './dashboard.css'
import { firebaseConfig } from '../sync/firebaseConfig'
import type { DashboardApi } from './api'
import { Dashboard } from './Dashboard'

// Sin Firebase configurado (o con ?demo) se abre con datos inventados para poder probarlo.
const demo = !firebaseConfig || new URLSearchParams(location.search).has('demo')
const api: Promise<DashboardApi> = demo ? import('./demoApi').then((m) => m.createDemoApi()) : import('./firebaseApi').then((m) => m.createFirebaseApi(firebaseConfig!))

api.then((a) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Dashboard api={a} />
    </StrictMode>,
  ),
)
