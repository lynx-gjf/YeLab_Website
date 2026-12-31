import { createApp } from 'vue'
import App from './App.vue'

void fetch('/api/analytics/visit', {
  method: 'POST',
  credentials: 'same-origin',
}).then((response) => {
  if (!response.ok) console.warn(`Visit analytics request failed: ${response.status}`)
}).catch((error: unknown) => {
  console.warn('Visit analytics request failed', error)
})

createApp(App).mount('#app')
