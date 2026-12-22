<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 40 })
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 40 40" aria-hidden="true">
    <path
      d="M20 3l3 4.2 5-1.4.6 5.2 4.8 2-2.4 4.6 2.4 4.6-4.8 2-.6 5.2-5-1.4L20 37l-3-4.2-5 1.4-.6-5.2-4.8-2 2.4-4.6-2.4-4.6 4.8-2 .6-5.2 5 1.4z"
      fill="var(--acc)"
    />
    <circle cx="20" cy="20" r="8.5" fill="var(--panel)" />
    <text
      x="20"
      y="25"
      text-anchor="middle"
      font-family="Mitr"
      font-weight="600"
      font-size="14"
      fill="var(--ink)"
    >
      ?
    </text>
  </svg>
</template>
