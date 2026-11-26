import { createRoot } from 'react-dom/client'
import { App } from './App'
import { runSelfTest } from './selftest'
import './styles.css'
import type { Api } from '../../shared/types'

declare global {
  interface Window {
    api: Api
  }
}

const st = new URLSearchParams(location.search).get('selftest')
if (st !== null) {
  void runSelfTest(Number(st) || 8)
} else {
  createRoot(document.getElementById('root')!).render(<App />)
}
