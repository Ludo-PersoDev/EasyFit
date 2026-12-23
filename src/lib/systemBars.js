import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { isNativeApp } from './nativeSession'

/** Icônes claires en haut (fond indigo), foncées en bas (barre d'onglets blanche). */
export function setUpSystemBars() {
  if (!isNativeApp) return
  SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar })
  SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar })
}
