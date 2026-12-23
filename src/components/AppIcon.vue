<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="w-6 h-6 shrink-0"
  >
    <path v-for="d in ICONS[name]" :key="d" :d="d" />
  </svg>
</template>

<script setup>
const ICONS = {
  home: ['M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  lift: ['M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11'],
  chart: ['M4 19l5-6 4 3 7-10', 'M15 6h5v5'],
  user: ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4 21c1-5 4-7 8-7s7 2 8 7'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  plus: ['M12 5v14M5 12h14'],
  close: ['M6 6l12 12M18 6L6 18'],
  left: ['M15 6l-6 6 6 6'],
  right: ['M9 6l6 6-6 6'],
  play: ['M8 5l11 7-11 7z'],
  map: ['M12 21c4-5 7-8 7-12a7 7 0 10-14 0c0 4 3 7 7 12z', 'M12 11.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z'],
  search: ['M11 18a7 7 0 100-14 7 7 0 000 14z', 'M20 20l-4-4'],
  chevron: ['M6 9l6 6 6-6'],
  edit: ['M4 20l1-4L16 5l3 3L8 19z', 'M14 7l3 3'],
  trash: ['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'],
  info: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 11v5M12 8v.01'],
  download: ['M12 4v11M7 10.5l5 5 5-5M5 20h14'],
  calendar: ['M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
}

defineProps({
  name: { type: String, required: true },
})
</script>
