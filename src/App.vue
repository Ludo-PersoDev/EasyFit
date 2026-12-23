<template>
  <div :class="{ 'pb-24 sm:pb-28': route.meta.tabs }">
    <router-view />
  </div>
  <TabBar v-if="route.meta.tabs" />
</template>

<script setup>
import { useRoute } from 'vue-router'
import TabBar from './components/TabBar.vue'

const route = useRoute()
</script>
