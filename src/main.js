import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import '@fontsource-variable/outfit'
import './style.css'
import { watchAppUpdate } from './lib/appUpdate'
import { watchInstallPrompt } from './lib/install'
import { setUpSystemBars } from './lib/systemBars'
import { watchAppReminders } from './lib/appReminders'
import { refreshWebPush } from './lib/webPush'

watchInstallPrompt()
setUpSystemBars()
watchAppReminders()
watchAppUpdate()
refreshWebPush()

const app = createApp(App)
app.use(router)
app.mount('#app')