<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { fetchJson, mediaUrl } from './api'

interface Member {
  id: number
  name: string
  role: string
  join_time: string
  leave_time: string
  is_current: number
  years: string
  group_name: string
  photo_url: string
  gender: string
  birth_info: string
  nationality: string
  address: string
  email: string
  education: string
  biography: string
  publications: string
  sort_order: number
}

const members = ref<Member[]>([])
const loadError = ref('')

interface PeopleCategory {
  label: string
  groupName: string
}

const categories = ref<PeopleCategory[]>([
  { label: 'Faculty', groupName: 'Faculty' },
  { label: 'Post-Doctoral Fellows', groupName: 'Post-Doctoral Fellows' },
  { label: 'Doctoral Students', groupName: 'Doctoral Students' },
  { label: "Master's Students", groupName: "Master's Students" },
  { label: 'Undergraduates', groupName: 'Undergraduates' },
  { label: 'Research Assistant', groupName: 'Research Assistant' },
  { label: 'Alumni', groupName: 'Alumni' },
])
const searchParams = new URLSearchParams(window.location.search)
const memberId = searchParams.get('id')
const alumniView = searchParams.get('view') === 'alumni'
const isDetailPage = Boolean(memberId)
const peopleScrollStorageKey = 'people-scroll-position'
const selectedMember = computed(() => members.value.find(member => member.id === Number(memberId)) || null)
const peopleBackHref = alumniView ? 'members.html?view=alumni' : 'members.html'
const memberTime = (member: Member) => {
  if (!member.join_time && !member.leave_time) return member.years
  return [member.join_time, member.leave_time || (member.join_time && member.group_name !== 'Alumni' ? 'Present' : '')].filter(Boolean).join(' – ')
}
const savePeopleScroll = () => sessionStorage.setItem(peopleScrollStorageKey, String(window.scrollY))

const peopleSections = computed(() => categories.value
  .map(category => {
    return {
      category,
      members: members.value.filter(member =>
        member.group_name === category.groupName
        && (alumniView ? category.groupName === 'Alumni' : category.groupName !== 'Alumni'),
      ),
    }
  })
  .filter(section => section.members.length > 0)
  .sort((a, b) => {
    const rank = (groupName: string) => {
      if (groupName === 'Faculty') return 0
      if (groupName === 'Post-Doctoral Fellows') return 1
      if (groupName === 'Doctoral Students') return 2
      if (groupName === 'Alumni') return 4
      return 3
    }
    return rank(a.category.groupName) - rank(b.category.groupName)
  }))

onMounted(async () => {
  try {
    const result = await fetchJson<{ value: PeopleCategory[] }>('/api/content/people-menu')
    if (Array.isArray(result.value)) {
      categories.value = result.value.filter(item => item.label?.trim() && item.groupName?.trim())
    }
  } catch (error) {
    console.error('Unable to load people categories:', error)
  }

  try {
    members.value = await fetchJson<Member[]>('/api/members')
  } catch {
    loadError.value = 'Unable to load members.'
  }

  if (!isDetailPage) {
    const savedScrollY = sessionStorage.getItem(peopleScrollStorageKey)
    if (savedScrollY !== null) {
      sessionStorage.removeItem(peopleScrollStorageKey)
      const scrollY = Number(savedScrollY)
      if (Number.isFinite(scrollY) && scrollY >= 0) {
        await nextTick()
        window.scrollTo({ top: scrollY })
      }
    }
  }

  document.title = selectedMember.value
    ? `${selectedMember.value.name} — The Ye Group`
    : isDetailPage
      ? 'Member not found — The Ye Group'
      : alumniView
        ? 'People-Alumni — The Ye Group'
        : 'People-Current Members — The Ye Group'
})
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
      <li><a href="publications.html">Publications</a></li><li><a href="news.html">News</a></li><li><a href="contact.html">Contact</a></li>
    </ul></nav>
    <button class="menu-toggle" id="menuToggle" aria-label="Toggle navigation">&#9776;</button>
  </div>
</header>

<div v-if="!isDetailPage" class="page-head">
  <h1>{{ alumniView ? 'People-Alumni' : 'People-Current Members' }}</h1>
  <p v-if="alumniView">Celebrating the people whose work and spirit remain part of the Ye Group.</p>
  <p v-else>Meet the faculty, researchers, and students shaping our group's work today.</p>
</div>

<main class="people-page">
  <p v-if="loadError" class="section-lead">{{ loadError }}</p>
  <template v-if="isDetailPage">
    <article v-if="selectedMember" class="person-detail-page">
      <a class="people-back-link" :href="peopleBackHref">← All People</a>
      <div class="person-profile">
        <div class="person-profile-photo">
          <img v-if="selectedMember.photo_url" :src="mediaUrl(selectedMember.photo_url)" :alt="selectedMember.name" loading="lazy" decoding="async">
          <span v-else>+</span>
        </div>
        <div class="person-profile-main">
          <h1>{{ selectedMember.name }}</h1>
          <p v-if="selectedMember.role" class="person-position">{{ selectedMember.role }}</p>
          <p v-if="memberTime(selectedMember)" class="person-years">{{ memberTime(selectedMember) }}</p>

          <dl class="person-facts">
            <div v-if="selectedMember.gender"><dt>M/F</dt><dd>{{ selectedMember.gender }}</dd></div>
            <div v-if="selectedMember.birth_info"><dt>Date of birth</dt><dd>{{ selectedMember.birth_info }}</dd></div>
            <div v-if="selectedMember.nationality"><dt>Nationality</dt><dd>{{ selectedMember.nationality }}</dd></div>
            <div v-if="selectedMember.address"><dt>Address</dt><dd>{{ selectedMember.address }}</dd></div>
            <div v-if="selectedMember.email"><dt>Email</dt><dd>{{ selectedMember.email }}</dd></div>
          </dl>

          <section v-if="selectedMember.education" class="person-detail">
            <h2>Education</h2>
            <p v-for="(line, index) in selectedMember.education.split('\n')" :key="index">{{ line }}</p>
          </section>
          <section v-if="selectedMember.biography" class="person-detail">
            <h2>Biography</h2>
            <p v-for="(line, index) in selectedMember.biography.split('\n')" :key="index">{{ line }}</p>
          </section>
          <section v-if="selectedMember.publications" class="person-detail">
            <h2>Publication</h2>
            <p v-for="(line, index) in selectedMember.publications.split('\n')" :key="index">{{ line }}</p>
          </section>
        </div>
      </div>
    </article>
    <p v-else-if="!loadError" class="section-lead">Member not found.</p>
  </template>

  <section v-else v-for="section in peopleSections" :key="section.category.groupName" class="people-group">
    <h1 class="people-title">{{ section.category.label }}</h1>
    <div class="people-grid" :class="{ 'few-members': section.members.length < 5 }">
      <a
        v-for="member in section.members"
        :key="member.id"
        class="person-card"
        :href="`members.html?id=${member.id}${alumniView ? '&view=alumni' : ''}`"
        @click="savePeopleScroll"
      >
        <span class="person-card-photo">
          <img v-if="member.photo_url" :src="mediaUrl(member.photo_url)" :alt="member.name" loading="lazy" decoding="async">
          <span v-else class="person-photo-placeholder">+</span>
        </span>
        <span class="person-card-name">{{ member.name }}</span>
        <span v-if="member.role" class="person-card-role">{{ member.role }}</span>
        <span v-else-if="memberTime(member)" class="person-card-role">{{ memberTime(member) }}</span>
      </a>
    </div>
  </section>
</main>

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
