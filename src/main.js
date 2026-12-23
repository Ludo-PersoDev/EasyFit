import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import '@fontsource-variable/outfit'
import './style.css'
import { watchInstallPrompt } from './lib/install'
import { setUpSystemBars } from './lib/systemBars'

watchInstallPrompt()
setUpSystemBars()

const app = createApp(App)
app.use(router)
app.mount('#app')