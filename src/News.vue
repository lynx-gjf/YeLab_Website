<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchJson, mediaUrl } from './api'

interface NewsItem {
  id: number
  title: string
  summary: string
  content: string
  image_url: string
  gallery: string[]
  link_url: string
  published_at: string | null
}

const newsItems = ref<NewsItem[]>([])
const loadError = ref('')
const newsLoaded = ref(false)
const requestedNewsId = Number(new URLSearchParams(window.location.search).get('id'))
const isDetailPage = Number.isSafeInteger(requestedNewsId) && requestedNewsId > 0
const selectedNews = computed(() => newsItems.value.find(item => item.id === requestedNewsId))

onMounted(async () => {
  try {
    newsItems.value = await fetchJson<NewsItem[]>('/api/news')
  } catch {
    loadError.value = 'Unable to load news.'
  } finally {
    newsLoaded.value = true
  }
})

function newsDetailUrl(id: number) {
  return `news.html?id=${encodeURIComponent(id)}`
}
</script>

<template>
<header>
  <div class="header-inner">
    <a href="index.html" class="logo">Ye Group<small>Glycochemistry &amp; Glycopharmaceutical Research</small></a>
    <nav id="siteNav"><ul>
      <li><a href="index.html">Home</a></li><li><a href="prof-ye.html">Prof. Ye</a></li><li><a href="prof-xiong.html">Prof. Xiong</a></li>
      <li class="nav-dropdown">
        <a href="members.html">People</a>
        <ul class="nav-submenu" id="peopleSubmenu">
          <li><a href="members.html">Current Members</a></li>
          <li><a href="members.html?view=alumni">Alumni</a></li>
        </ul>
      </li>
      <li><a href="publications.html">Publications</a></li><li><a href="news.html" class="active">News</a></li><li><a href="contact.html">Contact</a></li>
    </ul></nav>
    <button class="menu-toggle" id="menuToggle" aria-label="Toggle navigation">&#9776;</button>
  </div>
</header>

<div class="page-head">
  <h1>News</h1>
  <p>Latest updates from the Ye Group</p>
</div>
<section>
  <div class="container">
    <p v-if="loadError" class="section-lead">{{ loadError }}</p>
    <article v-if="isDetailPage && selectedNews" class="news-detail">
      <a href="news.html" class="news-back">&larr; Back to News</a>
      <span v-if="selectedNews.published_at" class="pub-year">{{ selectedNews.published_at.slice(0, 10) }}</span>
      <h2>{{ selectedNews.title }}</h2>
      <p v-if="selectedNews.summary" class="news-detail-summary">{{ selectedNews.summary }}</p>
      <div v-if="selectedNews.gallery.length" class="news-gallery">
        <img
          v-for="(photo, index) in selectedNews.gallery"
          :key="photo"
          :src="mediaUrl(photo)"
          :alt="`${selectedNews.title} photo ${index + 1}`"
          loading="lazy"
          decoding="async"
        >
      </div>
      <p v-if="selectedNews.content" class="news-detail-content">{{ selectedNews.content }}</p>
      <a
        v-if="selectedNews.link_url"
        :href="selectedNews.link_url"
        target="_blank"
        rel="noopener"
        class="btn ghost"
      >Original source</a>
    </article>
    <div v-else-if="isDetailPage && !newsLoaded" class="news-detail">
      <p class="section-lead">Loading news...</p>
    </div>
    <div v-else-if="isDetailPage" class="news-detail">
      <p class="section-lead">News item not found.</p>
      <a href="news.html" class="btn ghost">Back to News</a>
    </div>
    <div v-else class="news-grid">
      <article v-for="item in newsItems" :key="item.id" class="news-card">
        <a class="news-card-main" :href="newsDetailUrl(item.id)">
          <img v-if="item.image_url" :src="mediaUrl(item.image_url)" :alt="item.title" loading="lazy" decoding="async">
          <div class="news-card-body">
            <span v-if="item.published_at" class="pub-year">{{ item.published_at.slice(0, 10) }}</span>
            <h2>{{ item.title }}</h2>
            <p v-if="item.summary">{{ item.summary }}</p>
            <p v-else-if="item.content">{{ item.content }}</p>
            <span class="btn ghost">Read More</span>
          </div>
        </a>
        <a
          v-if="item.link_url"
          :href="item.link_url"
          target="_blank"
          rel="noopener"
          class="news-card-external"
        >Original source</a>
      </article>
    </div>
  </div>
</section>
<footer>
  <div class="footer-content">
    <div class="footer-about"><h3>The Ye Group</h3><p>Glycochemistry, glycopharmaceutical chemistry and chemical glycobiology.</p></div>
    <div class="footer-links"><h4>Navigate</h4><ul>
      <li><a href="/">Home</a></li><li><a href="/prof-ye.html">Prof. Ye</a></li><li><a href="/prof-xiong.html">Prof. Xiong</a></li>
      <li><a href="/members.html">People</a></li><li><a href="/publications.html">Publications</a></li>
      <li><a href="/news.html">News</a></li><li><a href="/contact.html">Contact</a></li>
    </ul></div>
  </div>
  <div class="footer-bottom"><p>Peking University Health Science Center, 38 Xueyuan Road, Beijing 100191, China</p><p>The Ye Group &copy; 2026 All Rights Reserved</p></div>
</footer>
</template>
