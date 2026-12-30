<script setup lang="ts">
import { computed, onMounted } from 'vue'
import Home from './Home.vue'
import Members from './Members.vue'
import Publications from './Publications.vue'
import ProfYe from './ProfYe.vue'
import ProfXiong from './ProfXiong.vue'
import Contact from './Contact.vue'
import News from './News.vue'

const page = computed(() => {
  const path = window.location.pathname
  if (path.endsWith('/members.html') || path.endsWith('/members')) return Members
  if (path.endsWith('/publications.html') || path.endsWith('/publications')) return Publications
  if (path.endsWith('/prof-ye.html') || path.endsWith('/prof-ye')) return ProfYe
  if (path.endsWith('/prof-xiong.html') || path.endsWith('/prof-xiong')) return ProfXiong
  if (path.endsWith('/contact.html') || path.endsWith('/contact')) return Contact
  if (path.endsWith('/news.html') || path.endsWith('/news')) return News
  return Home
})

onMounted(() => {
  const titles: Record<string, string> = {
    Home: 'The Ye Group — Glycochemistry & Glycopharmaceutical Research',
    Members: 'Members — The Ye Group',
    Publications: 'Publications — The Ye Group',
    ProfYe: 'Prof. Ye — The Ye Group',
    ProfXiong: 'Prof. Xiong — The Ye Group',
    Contact: 'Contact — The Ye Group',
    News: 'News — The Ye Group',
  }
  if (page.value.name !== 'Members') {
    document.title = titles[page.value.name ?? 'Home'] ?? titles.Home
  }
})
</script>

<template>
  <component :is="page" />
</template>
