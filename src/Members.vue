<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchJson, mediaUrl } from './api'

interface Member {
  id: number
  name: string
  role: string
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
const activeMemberIds = ref<Record<string, number | null>>({})
const loadError = ref('')

interface PeopleCategory {
  label: string
  groupName: string
}

const categories = ref<PeopleCategory[]>([
  { label: 'Post-Doctoral Fellows', groupName: 'Post-Doctoral Fellows' },
  { label: 'Doctoral Students', groupName: 'Doctoral Students' },
  { label: "Master's Students", groupName: "Master's Students" },
  { label: 'Undergraduates', groupName: 'Undergraduates' },
  { label: 'Research Assistant', groupName: 'Research Assistant' },
])
function membersInCategory(groupName: string) {
  return members.value.filter(member => member.group_name === groupName)
}

const peopleSections = computed(() => categories.value
  .map(category => {
    const groupMembers = membersInCategory(category.groupName)
    return {
      category,
      members: groupMembers,
      activeMember: groupMembers.find(member => member.id === activeMemberIds.value[category.groupName]) || groupMembers[0] || null,
    }
  })
  .filter(section => section.members.length > 0))

function selectMember(groupName: string, id: number) {
  activeMemberIds.value[groupName] = id
}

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

  for (const category of categories.value) {
    activeMemberIds.value[category.groupName] = membersInCategory(category.groupName)[0]?.id || null
  }
})
</script>

<template>
<header>
  <div class="header-inner">
    <a href="index.html" class="logo">Ye Group<small>Glycochemistry &amp; Glycopharmaceutical Research</small></a>
    <nav id="siteNav"><ul>
      <li><a href="index.html">Home</a></li><li><a href="prof-ye.html">Prof. Ye</a></li>
      <li><a href="index.html#research">Research</a></li><li><a href="members.html">People</a></li>
      <li><a href="publications.html">Publications</a></li><li><a href="news.html">News</a></li><li><a href="contact.html">Contact</a></li>
    </ul></nav>
    <button class="menu-toggle" id="menuToggle" aria-label="Toggle navigation">&#9776;</button>
  </div>
</header>

<main class="people-page">
  <p v-if="loadError" class="section-lead">{{ loadError }}</p>
  <section v-for="section in peopleSections" :key="section.category.groupName" class="people-group">
    <h1 class="people-title">{{ section.category.label }}</h1>
    <div v-if="section.activeMember" class="people-layout">
      <article class="person-profile">
        <div class="person-profile-photo">
          <img v-if="section.activeMember.photo_url" :src="mediaUrl(section.activeMember.photo_url)" :alt="section.activeMember.name">
          <span v-else>+</span>
        </div>
        <div class="person-profile-main">
          <h2>{{ section.activeMember.name }}</h2>
          <p v-if="section.activeMember.role" class="person-position">{{ section.activeMember.role }}</p>
          <p v-if="section.activeMember.years" class="person-years">{{ section.activeMember.years }}</p>

          <dl class="person-facts">
            <div v-if="section.activeMember.gender"><dt>M/F</dt><dd>{{ section.activeMember.gender }}</dd></div>
            <div v-if="section.activeMember.birth_info"><dt>Date of birth</dt><dd>{{ section.activeMember.birth_info }}</dd></div>
            <div v-if="section.activeMember.nationality"><dt>Nationality</dt><dd>{{ section.activeMember.nationality }}</dd></div>
            <div v-if="section.activeMember.address"><dt>Address</dt><dd>{{ section.activeMember.address }}</dd></div>
            <div v-if="section.activeMember.email"><dt>Email</dt><dd>{{ section.activeMember.email }}</dd></div>
          </dl>

          <section v-if="section.activeMember.education" class="person-detail">
            <h3>Education</h3>
            <p v-for="(line, index) in section.activeMember.education.split('\n')" :key="index">{{ line }}</p>
          </section>
          <section v-if="section.activeMember.biography" class="person-detail">
            <h3>Biography</h3>
            <p v-for="(line, index) in section.activeMember.biography.split('\n')" :key="index">{{ line }}</p>
          </section>
          <section v-if="section.activeMember.publications" class="person-detail">
            <h3>Publication</h3>
            <p v-for="(line, index) in section.activeMember.publications.split('\n')" :key="index">{{ line }}</p>
          </section>
        </div>
      </article>

      <aside class="people-sidebar">
        <button
          v-for="member in section.members"
          :key="member.id"
          type="button"
          class="people-list-item"
          :class="{ active: member.id === section.activeMember.id }"
          @click="selectMember(section.category.groupName, member.id)"
        >
          <span class="people-thumb">
            <img v-if="member.photo_url" :src="mediaUrl(member.photo_url)" :alt="member.name">
            <span v-else>+</span>
          </span>
          <span>{{ member.name }}</span>
        </button>
      </aside>
    </div>
  </section>
</main>

<footer>
  <div class="footer-content">
    <div class="footer-about"><h3>The Ye Group</h3><p>Glycochemistry, glycopharmaceutical chemistry and chemical glycobiology.</p></div>
    <div class="footer-links"><h4>Navigate</h4><ul>
      <li><a href="/">Home</a></li><li><a href="/prof-ye.html">Prof. Ye</a></li>
      <li><a href="/members.html">People</a></li><li><a href="/publications.html">Publications</a></li>
      <li><a href="/news.html">News</a></li><li><a href="/contact.html">Contact</a></li>
    </ul></div>
  </div>
  <div class="footer-bottom"><p>Peking University Health Science Center, 38 Xueyuan Road, Beijing 100191, China</p><p>The Ye Group &copy; 2026 All Rights Reserved</p></div>
</footer>
</template>
