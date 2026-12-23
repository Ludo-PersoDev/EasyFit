<template>
  <!-- Fond de la barre d'état du téléphone, quand l'app s'affiche dessous -->
  <div class="fixed inset-x-0 top-0 z-[60] h-[env(safe-area-inset-top)] bg-brand"></div>
  <div :class="{ 'pb-40': route.meta.tabs }">
    <router-view />
  </div>
  <template v-if="route.meta.tabs">
    <TabBar />
    <CoachCompanion />
  </template>
</template>

<script setup>
import { useRoute } from 'vue-router'
import CoachCompanion from './components/CoachCompanion.vue'
import TabBar from './components/TabBar.vue'

const route = useRoute()
</script>
