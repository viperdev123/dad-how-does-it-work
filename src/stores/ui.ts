import { ref } from 'vue'
import { defineStore } from 'pinia'
import { useStorage } from '@vueuse/core'

/** App-level UI state (SPEC §3): detail mode is remembered, sound always starts off. */
export const useUiStore = defineStore('ui', () => {
  const detail = useStorage('dhw-detail', false)
  const sound = ref(false)
  return { detail, sound }
})
