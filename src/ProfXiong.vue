<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchJson, mediaUrl } from './api'

interface ProfileSection {
  title: string
  items: string[]
}

interface ProfileContent {
  title: string
  subtitle: string
  imageUrl: string
  name: string
  intro: string[]
  email: string
  telephone: string
  sections: ProfileSection[]
}

const profile = ref<ProfileContent | null>(null)
const loadError = ref('')
const isLoading = ref(true)

onMounted(async () => {
  try {
    const result = await fetchJson<{ value: ProfileContent }>('/api/content/prof-xiong')
    profile.value = result.value
  } catch (error) {
    console.error('Unable to load Professor Xiong profile:', error)
    loadError.value = 'Unable to load this profile. Please make sure the website backend is running.'
  } finally {
    isLoading.value = false
  }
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
                <li><a href="prof-xiong.html" class="active">Prof. Xiong</a></li>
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

<div class="page-head">
    <template v-if="profile">
        <h1>{{ profile.title }}</h1>
        <p>{{ profile.subtitle }}</p>
    </template>
    <h1 v-else>Professor Xiong</h1>
</div>

<section class="alt-bg">
    <div class="container">
        <p v-if="isLoading" class="section-lead" role="status">Loading profile...</p>
        <p v-else-if="loadError" class="section-lead" role="alert">{{ loadError }}</p>
        <div v-else-if="profile" class="about-content">
            <div class="about-image">
                <img :src="mediaUrl(profile.imageUrl)" :alt="profile.title" loading="lazy" decoding="async">
            </div>
            <div class="about-text">
                <h3>{{ profile.name }}</h3>
                <p v-for="(paragraph, index) in profile.intro" :key="`intro-${index}`">{{ paragraph }}</p>
                <p v-if="profile.email || profile.telephone">
                    <strong v-if="profile.email">Email:</strong>
                    <a v-if="profile.email" :href="`mailto:${profile.email}`">{{ profile.email }}</a>
                    <strong v-if="profile.telephone"> Tel:</strong>
                    <a v-if="profile.telephone" :href="`tel:${profile.telephone}`">{{ profile.telephone }}</a>
                </p>
                <template v-for="(section, index) in profile.sections" :key="`${section.title}-${index}`">
                    <h4>{{ section.title }}</h4>
                    <ul><li v-for="(item, itemIndex) in section.items" :key="`${index}-${itemIndex}`">{{ item }}</li></ul>
                </template>
                <p><a href="publications.html">View the group&rsquo;s publications</a></p>
            </div>
        </div>
    </div>
</section>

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
                <li><a href="index.html">Home</a></li>
                <li><a href="prof-ye.html">Prof. Ye</a></li>
                <li><a href="prof-xiong.html">Prof. Xiong</a></li>
                <li><a href="index.html#research">Research Areas</a></li>
                <li><a href="members.html">Members</a></li>
                <li><a href="publications.html">Publications</a></li>
                <li><a href="contact.html">Contact</a></li>
            </ul>
        </div>
    </div>
    <div class="footer-bottom">
        <p>Peking University Health Science Center, 38 Xueyuan Road, Beijing 100191, China</p>
        <p>The Ye Group &copy; 2026 All Rights Reserved</p>
    </div>
</footer>
</template>
