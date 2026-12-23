<template>
  <nav
    aria-label="Navigation principale"
    class="fixed inset-x-0 bottom-0 z-40 bg-white border-t border-brand-soft pb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-5 sm:w-[440px] sm:rounded-full sm:border-2 sm:px-4 sm:pb-0"
  >
    <div class="grid grid-cols-4 h-[72px]">
      <router-link
        v-for="tab in TABS"
        :key="tab.to"
        :to="tab.to"
        class="flex flex-col items-center justify-center gap-1 rounded-2xl text-[13px] font-semibold text-ink-soft hover:text-brand transition"
        active-class="!text-brand"
      >
        <AppIcon :name="tab.icon" />
        <span>{{ tab.label }}</span>
      </router-link>
    </div>
  </nav>
</template>

<script setup>
import AppIcon from './AppIcon.vue'

const TABS = [
  { to: '/dashboard', label: 'Accueil', icon: 'home' },
  { to: '/workoutlist', label: 'Séances', icon: 'lift' },
  { to: '/progress', label: 'Progrès', icon: 'chart' },
  { to: '/profile', label: 'Profil', icon: 'user' },
]
</script>
