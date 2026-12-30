<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchJson } from './api'

interface ContactLink {
    label: string
    url: string
}

interface ContactContent {
    title: string
    subtitle: string
    address: string
    telephone: string
    email: string
    office: string
    links: ContactLink[]
}

const contact = ref<ContactContent | null>(null)
const loadError = ref('')
const isLoading = ref(true)

onMounted(async () => {
    try {
        const result = await fetchJson<{ value: ContactContent }>('/api/content/contact')
        contact.value = result.value
    } catch (error) {
        console.error('Unable to load contact information:', error)
        loadError.value = 'Unable to load contact information. Please make sure the website backend is running.'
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

<div class="page-head">
    <template v-if="contact">
        <h1>{{ contact.title }}</h1>
        <p>{{ contact.subtitle }}</p>
    </template>
    <h1 v-else>Contact</h1>
</div>

<!-- ===================== Contact ===================== -->
<section class="alt-bg">
    <div class="container">
        <p v-if="isLoading" class="section-lead" role="status">Loading contact information...</p>
        <p v-else-if="loadError" class="section-lead" role="alert">{{ loadError }}</p>
        <div v-else-if="contact" class="contact-content">
            <div class="contact-info">
                <h3>Contact Information</h3>
                <p v-if="contact.address"><strong>Address:</strong> {{ contact.address }}</p>
                <p v-if="contact.telephone"><strong>Tel:</strong> <a :href="`tel:${contact.telephone}`">{{ contact.telephone }}</a></p>
                <p v-if="contact.email"><strong>Email:</strong> <a :href="`mailto:${contact.email}`">{{ contact.email }}</a></p>
                <p v-if="contact.office"><strong>Office:</strong> {{ contact.office }}</p>
            </div>
            <div v-if="contact.links.length" class="contact-info">
                <h3>Related Links</h3>
                <p v-for="(link, index) in contact.links" :key="`${link.url}-${index}`">
                    <a :href="link.url" target="_blank" rel="noopener">{{ link.label }}</a>
                </p>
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
