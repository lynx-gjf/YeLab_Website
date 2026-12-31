<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { fetchJson, mediaUrl } from './api'

interface HomeSlide {
  title: string
  tag: string
  description: string
  imageUrl: string
  citation: string
}

interface NewsItem {
  id: number
  title: string
  summary: string
  image_url: string
  link_url: string
  published_at: string | null
  show_on_home: number
}

interface Publication {
  id: number
  title: string
  authors: string
  journal: string
  year: number | null
  doi_url: string
  highlighted: number
}

interface HomeContent {
  backgroundImage?: string
  backgroundBlur?: number
  backgroundOverlay?: number
}

const newsItems = ref<NewsItem[]>([])
const highlightedPublications = ref<Publication[]>([])
const homeSlides = ref<HomeSlide[]>([])
const activeSlide = ref(0)
const homeContent = ref<HomeContent>({
  backgroundImage: '/uploads/group-photo.jpg',
  backgroundBlur: 2,
  backgroundOverlay: 79,
})
let slideTimer: ReturnType<typeof setInterval> | undefined

const heroStyle = computed(() => ({
  '--hero-background-image': `url("${(homeContent.value.backgroundImage || '/uploads/group-photo.jpg').replace(/["\\\n\r]/g, '')}")`,
  '--hero-background-blur': `${Math.max(0, Math.min(12, Number(homeContent.value.backgroundBlur) || 0))}px`,
  '--hero-overlay-opacity': String(Math.max(0, Math.min(100, Number(homeContent.value.backgroundOverlay ?? 79))) / 100),
}))

function newsDetailUrl(id: number) {
  return `news.html?id=${encodeURIComponent(id)}`
}

function showSlide(index: number) {
  activeSlide.value = (index + homeSlides.value.length) % homeSlides.value.length
}

onMounted(async () => {
  try {
    const result = await fetchJson<{ value: HomeContent }>('/api/content/home')
    homeContent.value = { ...homeContent.value, ...result.value }
  } catch (error) {
    console.error('Unable to load homepage background settings:', error)
  }

  try {
    homeSlides.value = await fetchJson<HomeSlide[]>('/api/home-slides')
    let intervalSeconds = 6.5
    try {
      const settings = await fetchJson<{ intervalSeconds: number }>('/api/home-slides/interval')
      intervalSeconds = Math.max(1, Math.min(120, Number(settings.intervalSeconds) || 6.5))
    } catch (error) {
      console.error('Unable to load homepage carousel timing:', error)
    }
    slideTimer = setInterval(() => showSlide(activeSlide.value + 1), intervalSeconds * 1000)
  } catch (error) {
    homeSlides.value = []
    console.error('Unable to load homepage carousel slides:', error)
  }

  try {
    newsItems.value = (await fetchJson<NewsItem[]>('/api/news'))
      .filter((item) => item.show_on_home !== 0)
      .slice(0, 6)
  } catch {
    newsItems.value = []
  }

  try {
    const publications = await fetchJson<Publication[]>('/api/publications')
    highlightedPublications.value = publications.filter((publication) => publication.highlighted)
  } catch (error) {
    console.error('Unable to load homepage highlights:', error)
  }
})

onUnmounted(() => {
  if (slideTimer) clearInterval(slideTimer)
})
</script>

<template>
<header>
    <div class="header-inner">
        <a href="index.html" class="logo">
            Ye Group
            <small>Glycochemistry &amp; Glycopharmaceutical Research</small>
        </a>
        <nav id="siteNav">
            <ul>
                <li><a href="index.html">Home</a></li>
                <li><a href="prof-ye.html">Prof. Ye</a></li>
                <li><a href="prof-xiong.html">Prof. Xiong</a></li>
                <li class="nav-dropdown">
                    <a href="members.html">People</a>
                    <ul class="nav-submenu" id="peopleSubmenu">
                        <li><a href="members.html">Current Members</a></li>
                        <li><a href="members.html?view=alumni">Alumni</a></li>
                    </ul>
                </li>
                <li><a href="publications.html">Publications</a></li>
                <li><a href="news.html">News</a></li>
                <li><a href="contact.html">Contact</a></li>

            </ul>
        </nav>
        <button class="menu-toggle" id="menuToggle" aria-label="Toggle navigation">&#9776;</button>
    </div>
</header>

<!-- ===================== Hero: typewriter headline ===================== -->
<section class="hero" id="home" :style="heroStyle">
    <h1 class="hero-title">
        Welcome to
        <span class="typed"
              id="typedText"
              data-phrases='["The Ye Group"]'
              data-type-speed="110"
              data-delete-speed="55"
              data-hold="2400"></span><span class="caret" aria-hidden="true"></span>
    </h1>
    <p class="hero-sub reveal" data-delay="200">
        Our group focuses on the synthesis of complex oligosaccharides, the development of
        methodologies for carbohydrate synthesis, and chemical glycobiology.
    </p>
    <a href="#research" class="btn reveal" data-delay="400">Learn More</a>
</section>

<!-- ===================== Our Research: highlights carousel ===================== -->
<section class="carousel alt-bg" id="highlights-carousel">
    <h2 class="section-title">Our Research</h2>
    <p class="section-lead">Four highlights from our work in glycochemistry and glycan synthesis</p>

    <div class="container">
        <div class="reveal" data-vue-carousel>
            <div v-for="(slide, index) in homeSlides" :key="index" class="carousel-slide" :class="{ active: index === activeSlide }">
                <span class="slide-tag">{{ slide.tag }}</span>
                <h3 class="slide-title">{{ slide.title }}</h3>
                <p class="slide-desc">{{ slide.description }}</p>
                <div class="slide-figure">
                    <img v-if="slide.imageUrl" :src="mediaUrl(slide.imageUrl)" :alt="slide.title" loading="lazy" decoding="async">
                </div>
                <p v-if="slide.citation" class="slide-citation">{{ slide.citation }}</p>
            </div>

            <div v-if="homeSlides.length" class="carousel-nav">
                <button class="carousel-arrow" aria-label="Previous highlight" @click="showSlide(activeSlide - 1)">&#10094;</button>
                <div class="carousel-dots">
                    <button v-for="(_, index) in homeSlides" :key="index" :class="{ active: index === activeSlide }" :aria-label="`Highlight ${index + 1}`" @click="showSlide(index)"></button>
                </div>
                <button class="carousel-arrow" aria-label="Next highlight" @click="showSlide(activeSlide + 1)">&#10095;</button>
            </div>
        </div>
    </div>
</section>

<!-- ===================== Research Areas ===================== -->
<section id="research">
    <h2 class="section-title">Research Areas</h2>
    <p class="section-lead">Three interlocking themes drive our work</p>
    <div class="container">
        <div class="research-areas">
            <div class="research-card reveal">
                <div class="thumb" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
                    Oligosaccharide Synthesis
                </div>
                <h3>Synthesis of Complex Oligosaccharides</h3>
                <p>Chemical synthesis of structurally complex and biologically important oligosaccharides, including tumor-associated carbohydrate antigens and glycoconjugates.</p>
            </div>
            <div class="research-card reveal" data-delay="120">
                <div class="thumb" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">
                    Synthetic Methodology
                </div>
                <h3>Development of Carbohydrate Synthetic Methods</h3>
                <p>Development of new glycosylation strategies and methodologies for the efficient and stereoselective construction of complex carbohydrate structures.</p>
            </div>
            <div class="research-card reveal" data-delay="240">
                <div class="thumb" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);">
                    Chemical Glycobiology
                </div>
                <h3>Chemical Glycobiology</h3>
                <p>Exploring the roles of glycans in biological processes using chemical tools, including glycosidase and glycosyltransferase inhibitors and glycan-based probes.</p>
            </div>
        </div>
    </div>
</section>

<!-- ===================== News ===================== -->
<section v-if="newsItems.length" id="news">
    <h2 class="section-title">News</h2>
    <p class="section-lead">Latest updates from the Ye Group</p>
    <div class="container">
        <div class="pub-list">
            <article v-for="item in newsItems" :key="item.id" class="pub-item reveal is-visible">
                <a class="home-news-detail" :href="newsDetailUrl(item.id)">
                    <img v-if="item.image_url" :src="mediaUrl(item.image_url)" :alt="item.title" loading="lazy" decoding="async" style="width:100%;max-height:220px;object-fit:cover;border-radius:8px;margin-bottom:12px;">
                    <span v-if="item.published_at" class="pub-year">{{ item.published_at.slice(0, 10) }}</span>
                    <h4>{{ item.title }}</h4>
                    <p v-if="item.summary" class="meta">{{ item.summary }}</p>
                </a>
                <a v-if="item.link_url" :href="item.link_url" target="_blank" rel="noopener" class="btn ghost">Read More</a>
            </article>
        </div>
    </div>
</section>

<!-- ===================== Highlights (short list, links out) ===================== -->
<section v-if="highlightedPublications.length" id="group-highlights">
    <h2 class="section-title">Highlights</h2>
    <p class="section-lead">A short selection of recent work &mdash; the full list lives on the Publications page</p>
    <div class="container">
        <div class="pub-list">
            <article v-for="publication in highlightedPublications" :key="publication.id" class="pub-item reveal is-visible">
                <span v-if="publication.year" class="pub-year">{{ publication.year }}</span>
                <h4>{{ publication.title }}</h4>
                <p v-if="publication.authors" class="meta">{{ publication.authors }}</p>
                <p v-if="publication.journal" class="meta"><span class="journal">{{ publication.journal }}</span></p>
            </article>
        </div>

        <div class="list-more reveal">
            <a href="/publications" class="btn ghost">View All Publications</a>
            <a href="/members" class="btn ghost" style="margin-left: 12px;">Meet the Group</a>
        </div>
    </div>
</section>

<!-- ===================== Contact ===================== -->

<footer>

    <div class="footer-content">
        <div class="footer-about">
            <h3>The Ye Group</h3>
            <p>We are dedicated to research in glycochemistry, glycopharmaceutical chemistry and chemical
               glycobiology, developing novel methodologies for oligosaccharide synthesis and exploring the
               vital roles of glycans in biological processes to contribute to human health.</p>
        </div>
        <div class="footer-links">
            <h4>Navigate</h4>
            <ul>
                <li><a href="/">Home</a></li>
                <li><a href="/prof-ye.html">Prof. Ye</a></li>
                <li><a href="/prof-xiong.html">Prof. Xiong</a></li>
                <li><a href="/#research">Research Areas</a></li>
                <li><a href="/members.html">Members</a></li>
                <li><a href="/publications.html">Publications</a></li>
            </ul>
        </div>
    </div>
    <div class="footer-bottom">
        <p>Peking University Health Science Center, 38 Xueyuan Road, Beijing 100191, China</p>
        <p>The Ye Group &copy; 2026 All Rights Reserved</p>
    </div>
</footer>
</template>
