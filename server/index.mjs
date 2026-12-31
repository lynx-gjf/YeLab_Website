import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import 'dotenv/config'
import express from 'express'
import multer from 'multer'
import compression from 'compression'
import bcrypt from 'bcryptjs'
import sharp from 'sharp'
import { DatabaseSync } from 'node:sqlite'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(rootDir, 'data')
const uploadsDir = path.join(rootDir, 'uploads')
const databaseFile = path.join(dataDir, 'website.sqlite')
const maxPeopleImageBytes = 500_000
const username = (process.env.ADMIN_USERNAME || 'admin').trim()
const configuredPassword = process.env.ADMIN_PASSWORD

if (!configuredPassword) {
  throw new Error('ADMIN_PASSWORD must be configured in the server environment')
}

const adminPasswordHash = bcrypt.hashSync(configuredPassword, 12)

fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(uploadsDir, { recursive: true })

const publicAssetsDir = path.join(rootDir, 'public', 'assets')
if (fs.existsSync(publicAssetsDir)) {
  for (const name of fs.readdirSync(publicAssetsDir)) {
    const source = path.join(publicAssetsDir, name)
    const target = path.join(uploadsDir, name)
    if (fs.statSync(source).isFile() && !fs.existsSync(target)) {
      fs.copyFileSync(source, target)
    }
  }
}

const db = new DatabaseSync(databaseFile)
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS page_content (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS daily_visits (
    visit_date TEXT NOT NULL,
    visitor_hash TEXT NOT NULL,
    PRIMARY KEY (visit_date, visitor_hash)
  );

  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    years TEXT NOT NULL DEFAULT '',
    group_name TEXT NOT NULL DEFAULT '',
    photo_url TEXT NOT NULL DEFAULT '',
    gender TEXT NOT NULL DEFAULT '',
    birth_info TEXT NOT NULL DEFAULT '',
    nationality TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    education TEXT NOT NULL DEFAULT '',
    biography TEXT NOT NULL DEFAULT '',
    publications TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS publications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    authors TEXT NOT NULL DEFAULT '',
    journal TEXT NOT NULL DEFAULT '',
    year INTEGER,
    doi_url TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'article',
    highlighted INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    link_url TEXT NOT NULL DEFAULT '',
    published_at TEXT,
    published INTEGER NOT NULL DEFAULT 1,
    show_on_home INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`)

db.exec('DROP TABLE IF EXISTS users')

const newsGalleryMigration = 'add-news-gallery-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(newsGalleryMigration)) {
  const newsColumns = db.prepare('PRAGMA table_info(news)').all().map(column => column.name)
  if (!newsColumns.includes('gallery_json')) {
    db.exec("ALTER TABLE news ADD COLUMN gallery_json TEXT NOT NULL DEFAULT '[]'")
  }
  db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(newsGalleryMigration)
}

const newsHomeVisibilityMigration = 'add-news-home-visibility-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(newsHomeVisibilityMigration)) {
  const newsColumns = db.prepare('PRAGMA table_info(news)').all().map(column => column.name)
  if (!newsColumns.includes('show_on_home')) {
    db.exec('ALTER TABLE news ADD COLUMN show_on_home INTEGER NOT NULL DEFAULT 1')
  }
  db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(newsHomeVisibilityMigration)
}

const memberColumns = db.prepare('PRAGMA table_info(members)').all().map(column => column.name)
const memberColumnDefinitions = {
  join_time: "TEXT NOT NULL DEFAULT ''",
  leave_time: "TEXT NOT NULL DEFAULT ''",
  is_current: 'INTEGER NOT NULL DEFAULT 1',
  gender: "TEXT NOT NULL DEFAULT ''",
  birth_info: "TEXT NOT NULL DEFAULT ''",
  nationality: "TEXT NOT NULL DEFAULT ''",
  address: "TEXT NOT NULL DEFAULT ''",
  email: "TEXT NOT NULL DEFAULT ''",
  education: "TEXT NOT NULL DEFAULT ''",
  biography: "TEXT NOT NULL DEFAULT ''",
  publications: "TEXT NOT NULL DEFAULT ''",
}
let memberTimeFieldsAdded = false
for (const [name, definition] of Object.entries(memberColumnDefinitions)) {
  if (!memberColumns.includes(name)) {
    db.exec(`ALTER TABLE members ADD COLUMN ${name} ${definition}`)
    if (['join_time', 'leave_time', 'is_current'].includes(name)) memberTimeFieldsAdded = true
  }
}
if (memberTimeFieldsAdded) {
  const membersToMigrate = db.prepare('SELECT id, years, group_name FROM members').all()
  const updateMemberTimes = db.prepare(`
    UPDATE members SET join_time = ?, leave_time = ?, is_current = ? WHERE id = ?
  `)
  for (const member of membersToMigrate) {
    const joinTime = member.years.match(/进(?:组|室|站)时间：?([^；;]+)/)?.[1]?.trim() || ''
    const leaveTime = member.years.match(/(?:离开|离组|出站)时间：?([^；;]+)/)?.[1]?.trim() || ''
    updateMemberTimes.run(joinTime, leaveTime, leaveTime || member.group_name === 'Alumni' ? 0 : 1, member.id)
  }
}

const publicationColumns = db.prepare('PRAGMA table_info(publications)').all().map(column => column.name)
if (!publicationColumns.includes('highlighted')) {
  db.exec('ALTER TABLE publications ADD COLUMN highlighted INTEGER NOT NULL DEFAULT 0')
}

const secretFile = path.join(dataDir, 'session.secret')
let sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) {
  if (fs.existsSync(secretFile)) {
    sessionSecret = fs.readFileSync(secretFile, 'utf8').trim()
  } else {
    sessionSecret = crypto.randomBytes(48).toString('base64url')
    fs.writeFileSync(secretFile, sessionSecret, { mode: 0o600 })
  }
}

const professorProfiles = JSON.parse(fs.readFileSync(path.join(rootDir, 'src', 'professor-profiles.json'), 'utf8'))
const defaultContent = {
  home: {
    heroTitle: 'Welcome to The Ye Group',
    heroText: '',
    backgroundImage: '/uploads/group-photo.jpg',
    backgroundBlur: 2,
    backgroundOverlay: 79,
    researchAreas: [],
    highlights: [],
  },
  'people-menu': [
    { label: 'Faculty', groupName: 'Faculty' },
    { label: 'Post-Doctoral Fellows', groupName: 'Post-Doctoral Fellows' },
    { label: 'Doctoral Students', groupName: 'Doctoral Students' },
    { label: "Master's Students", groupName: "Master's Students" },
    { label: 'Undergraduates', groupName: 'Undergraduates' },
    { label: 'Research Assistant', groupName: 'Research Assistant' },
    { label: 'Alumni', groupName: 'Alumni' },
  ],
  members: { title: 'Group Members', lead: '', groups: [] },
  publications: { title: 'Publications', lead: '', items: [] },
  ...professorProfiles,
  contact: {
    title: 'Contact Us',
    subtitle: 'Get in touch with the Ye Group at Peking University',
    address: 'Peking University Health Science Center, 38 Xueyuan Road, Beijing 100191, China',
    telephone: '+86-10-82805736',
    email: 'xinshan@bjmu.edu.cn',
    office: 'Medical Science and Technology Building, Peking University',
    links: [
      { label: 'School of Pharmaceutical Sciences, PKU', url: 'https://sps.bjmu.edu.cn/' },
      { label: 'Peking University Health Science Center', url: 'https://www.bjmu.edu.cn/' },
      { label: 'State Key Laboratory of Natural and Biomimetic Drugs', url: 'http://sklnbd.bjmu.edu.cn/' },
    ],
  },
}

const defaultHomeSlides = [
  {
    title: 'Synthesis of Complex Oligosaccharides and Polysaccharides',
    tag: 'Complex Oligosaccharide Synthesis',
    description: 'Assembling nature’s most intricate sugar chains sits at the core of our work.',
    imageUrl: '/uploads/research-2-arabinogalactan-92mer.png',
    citation: 'Nat. Commun., 2017, 8, 14851 · Nat. Synth., 2024, 3, 245-255',
  },
  {
    title: 'Automated Synthesis of Complex Glycans',
    tag: 'Automated Glycan Synthesis',
    description: 'We build automation directly into chemical synthesis to make long, branched glycans accessible.',
    imageUrl: '/uploads/research-1-automated-synthesizer.png',
    citation: 'Nature Synthesis, 2022, 1, 854-863',
  },
  {
    title: 'Methodology for Carbohydrate Synthesis',
    tag: 'Synthetic Methodology',
    description: 'New methods enable efficient and stereoselective assembly of complex carbohydrate structures.',
    imageUrl: '/uploads/research-3-one-pot-strategy.png',
    citation: 'Angew. Chem. Int. Ed., 2004, 43, 5221-5224',
  },
  {
    title: 'Synthesis of Branched Arabinogalactans',
    tag: 'Glycochemistry',
    description: 'Exploring complex glycan structures and their biological activities.',
    imageUrl: '/uploads/research-4-140mer-library.png',
    citation: 'Nature Synthesis, 2024',
  },
]

const contentInsert = db.prepare(`
  INSERT OR IGNORE INTO page_content (key, value) VALUES (?, ?)
`)
for (const [key, value] of Object.entries(defaultContent)) {
  contentInsert.run(key, JSON.stringify(value))
}
const contactContentSeed = 'seed-managed-contact-content-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(contactContentSeed)) {
  const existingContact = db.prepare('SELECT value FROM page_content WHERE key = ?').get('contact')
  if (existingContact) {
    const savedContact = parseContent(existingContact.value)
    if (savedContact && typeof savedContact === 'object' && !Array.isArray(savedContact)) {
      const isUnconfigured = !savedContact.subtitle && !savedContact.lead
        && !savedContact.address && !savedContact.telephone && !savedContact.email
        && !savedContact.office
      const migratedContact = isUnconfigured
        ? defaultContent.contact
        : {
          ...defaultContent.contact,
          ...savedContact,
          subtitle: savedContact.subtitle || savedContact.lead || defaultContent.contact.subtitle,
          links: Array.isArray(savedContact.links) ? savedContact.links : defaultContent.contact.links,
        }
      db.prepare("UPDATE page_content SET value = ?, updated_at = datetime('now') WHERE key = ?")
        .run(JSON.stringify(migratedContact), 'contact')
    }
  }
  db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(contactContentSeed)
}
const professorProfileSeed = 'seed-managed-professor-profiles-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(professorProfileSeed)) {
  const existingYeProfile = db.prepare('SELECT value FROM page_content WHERE key = ?').get('prof-ye')
  if (existingYeProfile) {
    const savedProfile = parseContent(existingYeProfile.value)
    if (savedProfile?.title === 'Prof. Xinshan Ye' && savedProfile.lead === '' && Array.isArray(savedProfile.sections) && savedProfile.sections.length === 0) {
      db.prepare("UPDATE page_content SET value = ?, updated_at = datetime('now') WHERE key = ?")
        .run(JSON.stringify(defaultContent['prof-ye']), 'prof-ye')
    }
  }
  db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(professorProfileSeed)
}
const professorImagePathMigration = 'repair-prof-ye-image-path-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(professorImagePathMigration)) {
  const imageProfile = db.prepare('SELECT value FROM page_content WHERE key = ?').get('prof-ye')
  const profile = imageProfile ? parseContent(imageProfile.value) : null
  const webpSource = path.join(publicAssetsDir, 'prof-ye.webp')
  const pngSource = path.join(publicAssetsDir, 'prof-ye.png')
  if (profile?.imageUrl === '/assets/prof-ye.webp' && !fs.existsSync(webpSource) && fs.existsSync(pngSource)) {
    profile.imageUrl = '/assets/prof-ye.png'
    db.prepare("UPDATE page_content SET value = ?, updated_at = datetime('now') WHERE key = ?")
      .run(JSON.stringify(profile), 'prof-ye')
  }
  db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(professorImagePathMigration)
}
contentInsert.run('home-slides', JSON.stringify(defaultHomeSlides))
contentInsert.run('home-slide-interval', JSON.stringify(6.5))

function decodeHtml(value) {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '...')
    .replace(/&mdash;/g, '—')
    .replace(/&middot;/g, '·')
    .replace(/&rsquo;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
}

function seedPublicationsFromVue() {
  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM publications').get().count
  if (existingCount >= 150) return
  const vueFile = path.join(rootDir, 'src', 'Publications.vue')
  if (!fs.existsSync(vueFile)) return
  const source = fs.readFileSync(vueFile, 'utf8')
  const blocks = [...source.matchAll(/<div class="year-block[^"]*" id="y(\d{4})"[^>]*>([\s\S]*?)<\/ol>\s*<\/div>/g)]
  const insert = db.prepare(`
    INSERT INTO publications (title, authors, journal, year, doi_url, category, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  let imported = 0
  if (existingCount > 0) db.prepare('DELETE FROM publications').run()
  for (const block of blocks) {
    const year = Number(block[1])
    const body = block[2]
    const items = [...body.matchAll(/<li>([\s\S]*?)<\/li>/g)]
    items.forEach((item, index) => {
      const html = item[1]
      const titleMatch = html.match(/<span class="ptitle">(.*?)<\/span>/s)
      const journalMatch = html.match(/<span class="pj">(.*?)<\/span>/s)
      const doiMatch = html.match(/<a class="pdoi" href="([^"]+)"/)
      if (!titleMatch) return
      const title = decodeHtml(titleMatch[1]).trim()
      const journal = decodeHtml(journalMatch?.[1] || '').trim()
      const authorsHtml = html
        .replace(titleMatch[0], '')
        .replace(journalMatch?.[0] || '', '')
        .replace(/<span class="pnum">.*?<\/span>/s, '')
      const authors = decodeHtml(authorsHtml)
        .replace(/<br>\s*/gi, ' ')
        .replace(/DOI.*/gi, '')
        .replace(/\s+/g, ' ')
        .replace(/^,\s*/, '')
        .trim()
      insert.run(title, authors, journal, year, doiMatch?.[1] || '', 'article', index)
      imported += 1
    })
  }
  if (imported > 0) console.log(`[migration] Imported ${imported} publications into SQLite`)
}

seedPublicationsFromVue()

const homeHighlightsMigration = 'seed-home-highlights-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(homeHighlightsMigration)) {
  const initialHighlights = [
    {
      title: 'Comprehensive synthesis and anticoagulant evaluation of a diverse fucoidan library',
      authors: 'Si-Cong Chen, Xianjin Qin, Nanyu Xiong, ..., Mingyi Wu*, Xin-Shan Ye*',
      journal: 'Nature Communications',
      year: 2025,
    },
    {
      title: 'Synthesis of branched arabinogalactans up to a 140-mer from Panax notoginseng and their anti-pancreatic cancer activity',
      authors: 'Xianjin Qin, Chenghao Xu, Mingli Liu, ..., Juan Mo, Xin-Shan Ye*',
      journal: 'Nature Synthesis, 3, 245-255',
      year: 2024,
    },
    {
      title: 'Automated solution-phase multiplicative synthesis of complex glycans up to a 1080-mer',
      authors: 'Wenlong Yao, De-Cai Xiong, Yun Yang, ..., Miao Liu, Xin-Shan Ye*',
      journal: 'Nature Synthesis, 1, 854-863',
      year: 2022,
    },
    {
      title: 'Iterative synthesis of 2-deoxyoligosaccharides enabled by stereoselective visible-light-promoted glycosylation',
      authors: 'Kai-Meng Liu, Peng-Yu Wang, Zhen-Yan Guo, De-Cai Xiong*, ..., Xin-Shan Ye*',
      journal: 'Angewandte Chemie International Edition, 61, e202114726',
      year: 2022,
    },
    {
      title: 'Total synthesis of mycobacterial arabinogalactan containing 92 monosaccharide units',
      authors: 'Yong Wu, De-Cai Xiong, Si-Cong Chen, Yong-Shi Wang, Xin-Shan Ye*',
      journal: 'Nature Communications, 8, 14851',
      year: 2017,
    },
  ]
  db.exec('BEGIN')
  try {
    const findPublication = db.prepare('SELECT id FROM publications WHERE lower(trim(title)) = lower(trim(?)) LIMIT 1')
    const insertPublication = db.prepare(`
      INSERT INTO publications (title, authors, journal, year, category, highlighted)
      VALUES (?, ?, ?, ?, 'article', 1)
    `)
    const highlightPublication = db.prepare('UPDATE publications SET highlighted = 1 WHERE id = ?')
    for (const publication of initialHighlights) {
      const existing = findPublication.get(publication.title)
      if (existing) {
        highlightPublication.run(existing.id)
      } else {
        insertPublication.run(publication.title, publication.authors, publication.journal, publication.year)
      }
    }
    db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(homeHighlightsMigration)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

if (db.prepare('SELECT COUNT(*) AS count FROM members').get().count === 0) {
  db.prepare(`
    INSERT INTO members (name, role, years, group_name, photo_url, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'Xinshan Ye',
    'Professor / PI',
    '',
    'Principal Investigator',
    '/uploads/prof-ye.png',
    0,
  )
}

const app = express()
app.disable('x-powered-by')
app.use(compression())
app.use(express.json({ limit: '2mb' }))
app.use((req, res, next) => {
  const allowedOrigin = process.env.PUBLIC_ORIGIN
  if (allowedOrigin && req.headers.origin && req.headers.origin === allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Credentials', 'true')
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
app.use('/uploads', express.static(uploadsDir, {
  immutable: true,
  maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
}))

function sign(value) {
  return crypto.createHmac('sha256', sessionSecret).update(value).digest('base64url')
}

function createSession(user) {
  const expiresAt = Date.now() + (12 * 60 * 60 * 1000)
  const payload = Buffer.from(JSON.stringify({
    uid: user.id,
    username: user.username,
    exp: expiresAt,
  })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

function readCookies(header = '') {
  const cookies = {}
  for (const pair of header.split(';')) {
    const [rawName, ...rawValue] = pair.trim().split('=')
    if (!rawName) continue
    cookies[rawName] = decodeURIComponent(rawValue.join('='))
  }
  return cookies
}

function getSession(req) {
  const token = readCookies(req.headers.cookie).admin_session
  if (!token) return null
  const separator = token.lastIndexOf('.')
  if (separator < 1) return null
  const payload = token.slice(0, separator)
  const signature = token.slice(separator + 1)
  const expected = sign(payload)
  const signatureBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)
  if (signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
    return null
  }
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (session.uid !== 1 || session.username !== username || session.exp < Date.now()) return null
    return { id: 1, username }
  } catch {
    return null
  }
}

function requireAuth(req, res, next) {
  const user = getSession(req)
  if (!user) return res.status(401).json({ error: 'Authentication required' })
  req.user = user
  next()
}

function parseContent(value) {
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

const siteTimeZone = 'Asia/Shanghai'

function getSiteDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: siteTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function shiftDate(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function secondsUntilNextSiteDate(date = new Date()) {
  const [year, month, day] = getSiteDate(date).split('-').map(Number)
  const nextMidnightUtc = Date.UTC(year, month - 1, day + 1) - 8 * 60 * 60 * 1000
  return Math.max(1, Math.ceil((nextMidnightUtc - date.getTime()) / 1000))
}

const researchAssistantCategoryMigration = 'add-research-assistant-people-category-v1'
if (!db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(researchAssistantCategoryMigration)) {
  const menuRow = db.prepare('SELECT value FROM page_content WHERE key = ?').get('people-menu')
  const categories = menuRow ? parseContent(menuRow.value) : null
  if (Array.isArray(categories)) {
    if (!categories.some(category => category?.groupName === 'Research Assistant')) {
      categories.push({ label: 'Research Assistant', groupName: 'Research Assistant' })
      db.prepare("UPDATE page_content SET value = ?, updated_at = datetime('now') WHERE key = ?")
        .run(JSON.stringify(categories), 'people-menu')
    }
    db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(researchAssistantCategoryMigration)
  } else {
    console.warn('[migration] The people-menu content is not a list; Research Assistant was not added')
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: 'sqlite' })
})

let lastVisitCleanupDate = ''

app.post('/api/analytics/visit', (req, res) => {
  const visitDate = getSiteDate()
  let visitorId = readCookies(req.headers.cookie).site_visitor
  if (!visitorId || !/^[A-Za-z0-9_-]{43}$/.test(visitorId)) {
    visitorId = crypto.randomBytes(32).toString('base64url')
    res.setHeader(
      'Set-Cookie',
      `site_visitor=${visitorId}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${secondsUntilNextSiteDate()}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
    )
  }

  const visitorHash = sign(`site-visitor:${visitDate}:${visitorId}`)
  db.prepare('INSERT OR IGNORE INTO daily_visits (visit_date, visitor_hash) VALUES (?, ?)')
    .run(visitDate, visitorHash)

  if (lastVisitCleanupDate !== visitDate) {
    db.prepare('DELETE FROM daily_visits WHERE visit_date < ?').run(shiftDate(visitDate, -364))
    lastVisitCleanupDate = visitDate
  }

  res.status(204).end()
})

app.get('/api/analytics/visits', requireAuth, (req, res) => {
  const allowedRanges = new Set([7, 30, 90, 365])
  const days = Number(req.query.days || 30)
  if (!allowedRanges.has(days)) {
    return res.status(400).json({ error: 'days must be one of 7, 30, 90, or 365' })
  }

  const endDate = getSiteDate()
  const startDate = shiftDate(endDate, -(days - 1))
  const counts = db.prepare(`
    SELECT visit_date AS date, COUNT(*) AS visitors
    FROM daily_visits
    WHERE visit_date BETWEEN ? AND ?
    GROUP BY visit_date
  `).all(startDate, endDate)
  const countsByDate = new Map(counts.map(row => [row.date, row.visitors]))
  const visits = Array.from({ length: days }, (_, index) => {
    const date = shiftDate(startDate, index)
    return { date, visitors: countsByDate.get(date) || 0 }
  })

  res.json({ timeZone: siteTimeZone, startDate, endDate, visits })
})

app.post('/api/auth/login', (req, res) => {
  const usernameValue = typeof req.body?.username === 'string' ? req.body.username.trim() : ''
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!usernameValue || !password) {
    return res.status(400).json({ error: 'Username and password are required' })
  }

  const passwordMatches = bcrypt.compareSync(password, adminPasswordHash)
  if (usernameValue !== username || !passwordMatches) {
    return res.status(401).json({ error: 'Invalid username or password' })
  }

  const user = { id: 1, username }
  const token = createSession(user)
  res.setHeader('Set-Cookie', [
    `admin_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${12 * 60 * 60}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
  ].join(', '))
  res.json({ username: user.username })
})

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', `admin_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`)
  res.json({ ok: true })
})

app.get('/api/auth/me', (req, res) => {
  const user = getSession(req)
  if (!user) return res.status(401).json({ authenticated: false })
  res.json({ authenticated: true, username: user.username })
})

app.get('/api/content/:key', (req, res) => {
  const key = req.params.key.replace(/[^a-z0-9-]/gi, '').slice(0, 64)
  const row = db.prepare('SELECT key, value, updated_at FROM page_content WHERE key = ?').get(key)
  if (!row) return res.status(404).json({ error: 'Content not found' })
  res.json({ key: row.key, value: parseContent(row.value), updatedAt: row.updated_at })
})

app.get('/api/content', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value, updated_at FROM page_content ORDER BY key').all()
  res.json(rows.map(row => ({
    key: row.key,
    value: parseContent(row.value),
    updatedAt: row.updated_at,
  })))
})

app.put('/api/content/:key', requireAuth, (req, res) => {
  const key = req.params.key.replace(/[^a-z0-9-]/gi, '').slice(0, 64)
  if (!key || req.body === undefined) {
    return res.status(400).json({ error: 'A valid key and value are required' })
  }
  const value = typeof req.body === 'object' && 'value' in req.body ? req.body.value : req.body
  db.prepare(`
    INSERT INTO page_content (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = datetime('now')
  `).run(key, JSON.stringify(value))
  res.json({ key, value })
})

app.get('/api/home-slides', (_req, res) => {
  const row = db.prepare('SELECT value FROM page_content WHERE key = ?').get('home-slides')
  res.json(parseContent(row.value))
})

app.get('/api/home-slides/interval', (_req, res) => {
  const row = db.prepare('SELECT value FROM page_content WHERE key = ?').get('home-slide-interval')
  res.json({ intervalSeconds: parseContent(row.value) })
})

app.put('/api/home-slides/interval', requireAuth, (req, res) => {
  const intervalSeconds = Number(req.body?.intervalSeconds)
  if (!Number.isFinite(intervalSeconds) || intervalSeconds < 1 || intervalSeconds > 120) {
    return res.status(400).json({ error: '轮播停留时间须在 1 到 120 秒之间' })
  }
  db.prepare(`
    UPDATE page_content SET value = ?, updated_at = datetime('now') WHERE key = ?
  `).run(JSON.stringify(intervalSeconds), 'home-slide-interval')
  res.json({ intervalSeconds })
})

app.put('/api/home-slides', requireAuth, (req, res) => {
  const slides = req.body?.slides
  if (!Array.isArray(slides) || slides.length !== 4) {
    return res.status(400).json({ error: 'Exactly four slides are required' })
  }
  const normalized = []
  for (const [index, slide] of slides.entries()) {
    if (!slide || typeof slide !== 'object') {
      return res.status(400).json({ error: `Slide ${index + 1} is invalid` })
    }
    const imageUrl = typeof slide.imageUrl === 'string' ? slide.imageUrl.trim() : ''
    if (imageUrl && !imageUrl.startsWith('/uploads/') && !/^https?:\/\//i.test(imageUrl)) {
      return res.status(400).json({ error: `Slide ${index + 1} image must be an uploaded image URL` })
    }
    normalized.push({
      title: String(slide.title || '').trim().slice(0, 200),
      tag: String(slide.tag || '').trim().slice(0, 100),
      description: String(slide.description || '').trim().slice(0, 1000),
      imageUrl,
      citation: String(slide.citation || '').trim().slice(0, 300),
    })
  }
  db.prepare(`
    UPDATE page_content SET value = ?, updated_at = datetime('now') WHERE key = ?
  `).run(JSON.stringify(normalized), 'home-slides')
  res.json(normalized)
})

function memberCurrentFlag(groupName) {
  return groupName === 'Alumni' ? 0 : 1
}

app.get('/api/members', (_req, res) => {
  const rows = db.prepare('SELECT * FROM members ORDER BY sort_order, id').all()
  res.json(rows.map(row => ({ ...row, is_current: memberCurrentFlag(row.group_name) })))
})

app.post('/api/members', requireAuth, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
  if (!name) return res.status(400).json({ error: 'Member name is required' })
  const groupName = String(req.body.groupName || req.body.group_name || '')
  const result = db.prepare(`
    INSERT INTO members (
      name, role, years, join_time, leave_time, is_current, group_name, photo_url,
      gender, birth_info, nationality, address, email, education, biography,
      publications, sort_order
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    String(req.body.role || ''),
    String(req.body.years || ''),
    String(req.body.joinTime ?? req.body.join_time ?? ''),
    String(req.body.leaveTime ?? req.body.leave_time ?? ''),
    memberCurrentFlag(groupName),
    groupName,
    String(req.body.photoUrl || req.body.photo_url || ''),
    String(req.body.gender || ''),
    String(req.body.birthInfo || req.body.birth_info || ''),
    String(req.body.nationality || ''),
    String(req.body.address || ''),
    String(req.body.email || ''),
    String(req.body.education || ''),
    String(req.body.biography || ''),
    String(req.body.publications || ''),
    Number.isFinite(Number(req.body.sortOrder ?? req.body.sort_order)) ? Number(req.body.sortOrder ?? req.body.sort_order) : 0,
  )
  res.status(201).json(db.prepare('SELECT * FROM members WHERE id = ?').get(result.lastInsertRowid))
})

app.put('/api/members/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM members WHERE id = ?').get(id)
  if (!existing) return res.status(404).json({ error: 'Member not found' })
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name
  if (!name) return res.status(400).json({ error: 'Member name is required' })
  const groupName = String(req.body.groupName ?? req.body.group_name ?? existing.group_name)
  db.prepare(`
    UPDATE members SET
      name = ?,
      role = ?,
      years = ?,
      join_time = ?,
      leave_time = ?,
      is_current = ?,
      group_name = ?,
      photo_url = ?,
      gender = ?,
      birth_info = ?,
      nationality = ?,
      address = ?,
      email = ?,
      education = ?,
      biography = ?,
      publications = ?,
      sort_order = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name,
    String(req.body.role ?? existing.role),
    String(req.body.years ?? existing.years),
    String(req.body.joinTime ?? req.body.join_time ?? existing.join_time),
    String(req.body.leaveTime ?? req.body.leave_time ?? existing.leave_time),
    memberCurrentFlag(groupName),
    groupName,
    String(req.body.photoUrl ?? req.body.photo_url ?? existing.photo_url),
    String(req.body.gender ?? existing.gender),
    String(req.body.birthInfo ?? req.body.birth_info ?? existing.birth_info),
    String(req.body.nationality ?? existing.nationality),
    String(req.body.address ?? existing.address),
    String(req.body.email ?? existing.email),
    String(req.body.education ?? existing.education),
    String(req.body.biography ?? existing.biography),
    String(req.body.publications ?? existing.publications),
    Number.isFinite(Number(req.body.sortOrder ?? req.body.sort_order ?? existing.sort_order))
      ? Number(req.body.sortOrder ?? req.body.sort_order ?? existing.sort_order)
      : existing.sort_order,
    id,
  )
  res.json(db.prepare('SELECT * FROM members WHERE id = ?').get(id))
})

app.delete('/api/members/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const result = db.prepare('DELETE FROM members WHERE id = ?').run(id)
  if (result.changes === 0) return res.status(404).json({ error: 'Member not found' })
  res.status(204).end()
})

app.get('/api/publications', (_req, res) => {
  const rows = db.prepare('SELECT * FROM publications ORDER BY year DESC, sort_order, id').all()
  res.json(rows)
})

app.post('/api/publications', requireAuth, (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : ''
  if (!title) return res.status(400).json({ error: 'Publication title is required' })
  const result = db.prepare(`
    INSERT INTO publications (title, authors, journal, year, doi_url, category, highlighted, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    title,
    String(req.body.authors || ''),
    String(req.body.journal || ''),
    req.body.year ? Number(req.body.year) : null,
    String(req.body.doiUrl || req.body.doi_url || ''),
    String(req.body.category || 'article'),
    req.body.highlighted ? 1 : 0,
    Number.isFinite(Number(req.body.sortOrder ?? req.body.sort_order)) ? Number(req.body.sortOrder ?? req.body.sort_order) : 0,
  )
  res.status(201).json(db.prepare('SELECT * FROM publications WHERE id = ?').get(result.lastInsertRowid))
})

app.put('/api/publications/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM publications WHERE id = ?').get(id)
  if (!existing) return res.status(404).json({ error: 'Publication not found' })
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title
  if (!title) return res.status(400).json({ error: 'Publication title is required' })
  db.prepare(`
    UPDATE publications SET
      title = ?, authors = ?, journal = ?, year = ?, doi_url = ?, category = ?,
      highlighted = ?, sort_order = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title,
    String(req.body.authors ?? existing.authors),
    String(req.body.journal ?? existing.journal),
    req.body.year === undefined ? existing.year : (req.body.year ? Number(req.body.year) : null),
    String(req.body.doiUrl ?? req.body.doi_url ?? existing.doi_url),
    String(req.body.category ?? existing.category),
    req.body.highlighted === undefined ? existing.highlighted : (req.body.highlighted ? 1 : 0),
    Number.isFinite(Number(req.body.sortOrder ?? req.body.sort_order ?? existing.sort_order))
      ? Number(req.body.sortOrder ?? req.body.sort_order ?? existing.sort_order)
      : existing.sort_order,
    id,
  )
  res.json(db.prepare('SELECT * FROM publications WHERE id = ?').get(id))
})

app.delete('/api/publications/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const result = db.prepare('DELETE FROM publications WHERE id = ?').run(id)
  if (result.changes === 0) return res.status(404).json({ error: 'Publication not found' })
  res.status(204).end()
})

function serializeNewsRow(row) {
  const { gallery_json: galleryJson, ...news } = row
  return { ...news, gallery: JSON.parse(galleryJson || '[]') }
}

function normalizeNewsGallery(value) {
  if (!Array.isArray(value) || value.some(imageUrl => typeof imageUrl !== 'string')) return null
  return [...new Set(value.map(imageUrl => imageUrl.trim()).filter(Boolean))]
}

app.get('/api/news', (req, res) => {
  const includeUnpublished = getSession(req) !== null
  const rows = includeUnpublished
    ? db.prepare('SELECT * FROM news ORDER BY published_at DESC, sort_order, id DESC').all()
    : db.prepare("SELECT * FROM news WHERE published = 1 ORDER BY published_at DESC, sort_order, id DESC").all()
  res.json(rows.map(serializeNewsRow))
})

app.post('/api/news', requireAuth, (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : ''
  if (!title) return res.status(400).json({ error: 'News title is required' })
  const gallery = normalizeNewsGallery(req.body?.gallery ?? [])
  if (!gallery) return res.status(400).json({ error: 'News gallery must be a list of image URLs' })
  const showOnHome = req.body.showOnHome === undefined ? 1 : (req.body.showOnHome === true ? 1 : 0)
  const result = db.prepare(`
    INSERT INTO news (title, summary, content, image_url, link_url, published_at, published, show_on_home, sort_order, gallery_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    title,
    String(req.body.summary || ''),
    String(req.body.content || ''),
    String(req.body.imageUrl || req.body.image_url || ''),
    String(req.body.linkUrl || req.body.link_url || ''),
    req.body.publishedAt || req.body.published_at || null,
    req.body.published === false ? 0 : 1,
    showOnHome,
    Number.isFinite(Number(req.body.sortOrder ?? req.body.sort_order)) ? Number(req.body.sortOrder ?? req.body.sort_order) : 0,
    JSON.stringify(gallery),
  )
  res.status(201).json(serializeNewsRow(db.prepare('SELECT * FROM news WHERE id = ?').get(result.lastInsertRowid)))
})

app.put('/api/news/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(id)
  if (!existing) return res.status(404).json({ error: 'News not found' })
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title
  if (!title) return res.status(400).json({ error: 'News title is required' })
  const gallery = req.body?.gallery === undefined
    ? JSON.parse(existing.gallery_json || '[]')
    : normalizeNewsGallery(req.body.gallery)
  if (!gallery) return res.status(400).json({ error: 'News gallery must be a list of image URLs' })
  const showOnHome = req.body.showOnHome === undefined
    ? existing.show_on_home
    : (req.body.showOnHome === true ? 1 : 0)
  db.prepare(`
    UPDATE news SET
      title = ?, summary = ?, content = ?, image_url = ?, link_url = ?, published_at = ?,
      published = ?, show_on_home = ?, sort_order = ?, gallery_json = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title,
    String(req.body.summary ?? existing.summary),
    String(req.body.content ?? existing.content),
    String(req.body.imageUrl ?? req.body.image_url ?? existing.image_url),
    String(req.body.linkUrl ?? req.body.link_url ?? existing.link_url),
    req.body.publishedAt ?? req.body.published_at ?? existing.published_at,
    req.body.published === undefined ? existing.published : (req.body.published ? 1 : 0),
    showOnHome,
    Number.isFinite(Number(req.body.sortOrder ?? req.body.sort_order ?? existing.sort_order))
      ? Number(req.body.sortOrder ?? req.body.sort_order ?? existing.sort_order)
      : existing.sort_order,
    JSON.stringify(gallery),
    id,
  )
  res.json(serializeNewsRow(db.prepare('SELECT * FROM news WHERE id = ?').get(id)))
})

app.delete('/api/news/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const result = db.prepare('DELETE FROM news WHERE id = ?').run(id)
  if (result.changes === 0) return res.status(404).json({ error: 'News not found' })
  res.status(204).end()
})

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '')
      callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`)
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) {
      return callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname))
    }
    callback(null, true)
  },
})

function directImagePath(urlPath) {
  const filename = path.basename(urlPath)
  const file = path.join(uploadsDir, filename)
  return fs.existsSync(file) && fs.statSync(file).isFile() ? file : null
}

async function encodeWebpUnderLimit(inputPath, maxBytes) {
  const metadata = await sharp(inputPath).metadata()
  if (!metadata.width || !metadata.height || metadata.format === 'gif') {
    throw new Error('Unsupported or animated image format')
  }
  let width = metadata.width
  let quality = 84
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const output = await sharp(inputPath)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer()
    if (output.length <= maxBytes) return output
    if (quality > 50) {
      quality -= 8
    } else {
      width = Math.max(1, Math.floor(width * 0.85))
      quality = 76
    }
  }
  throw new Error(`Image cannot be compressed below ${maxBytes} bytes`)
}

async function writeOptimizedImage(sourcePath, targetPath, maxBytes) {
  const output = await encodeWebpUnderLimit(sourcePath, maxBytes)
  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  const temporaryPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`
  try {
    fs.writeFileSync(temporaryPath, output, { flag: 'wx' })
    fs.renameSync(temporaryPath, targetPath)
  } finally {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath)
  }
  return output.length
}

function optimizedUploadTarget(urlPath) {
  const filename = path.basename(urlPath)
  const extension = path.extname(filename).toLowerCase()
  const stem = filename.slice(0, -extension.length)
  const outputName = `${stem}-${crypto.createHash('sha1').update(urlPath).digest('hex').slice(0, 8)}.webp`
  return {
    path: path.join(uploadsDir, outputName),
    url: `/uploads/${outputName}`,
  }
}

app.post('/api/media/compress-upload', requireAuth, async (req, res) => {
  const urlPath = req.body?.url
  if (typeof urlPath !== 'string' || !/^\/uploads\/[^/]+$/.test(urlPath)) {
    return res.status(400).json({ error: 'Invalid uploaded image URL' })
  }
  const sourcePath = directImagePath(urlPath)
  if (!sourcePath) return res.status(404).json({ error: 'Uploaded image not found' })

  const originalBytes = fs.statSync(sourcePath).size
  if (originalBytes <= maxPeopleImageBytes) {
    return res.json({ url: urlPath, originalBytes, newBytes: originalBytes, compressed: false })
  }

  const target = optimizedUploadTarget(urlPath)
  const newBytes = await writeOptimizedImage(sourcePath, target.path, maxPeopleImageBytes)
  res.json({ url: target.url, originalBytes, newBytes, compressed: true })
})

app.post('/api/uploads', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Image file is required' })
  res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    filename: req.file.filename,
    size: req.file.size,
  })
})

app.get('/api/media', requireAuth, (_req, res) => {
  const files = fs.readdirSync(uploadsDir)
    .filter(name => name !== '.gitkeep')
    .map(name => {
      const file = path.join(uploadsDir, name)
      const stats = fs.statSync(file)
      return {
        filename: name,
        url: `/uploads/${name}`,
        size: stats.size,
        modifiedAt: stats.mtime.toISOString(),
      }
    })
    .filter(file => !fs.statSync(path.join(uploadsDir, file.filename)).isDirectory())
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
  res.json(files)
})

app.delete('/api/media/:filename', requireAuth, (req, res) => {
  const filename = path.basename(req.params.filename)
  const file = path.join(uploadsDir, filename)
  if (!filename || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return res.status(404).json({ error: 'Media file not found' })
  }
  fs.unlinkSync(file)
  res.status(204).end()
})

app.get('/admin', (_req, res) => {
  res.setHeader('X-Admin-Route', 'backend')
  res.setHeader('Cache-Control', 'no-store')
  res.sendFile(path.join(rootDir, 'server', 'admin.html'))
})

app.get('/admin/', (_req, res) => {
  res.setHeader('X-Admin-Route', 'backend')
  res.setHeader('Cache-Control', 'no-store')
  res.sendFile(path.join(rootDir, 'server', 'admin.html'))
})

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds 10 MB' : 'Invalid upload' })
  }
  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
})

const distDir = path.join(rootDir, 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    maxAge: 0,
    setHeaders(res, filePath) {
      const assetsDir = path.join(distDir, 'assets')
      const relativeAssetPath = path.relative(assetsDir, filePath)
      const isHashedAsset = relativeAssetPath
        && !relativeAssetPath.startsWith('..')
        && !path.isAbsolute(relativeAssetPath)
        && /-[a-zA-Z0-9_-]{8,}\./.test(path.basename(filePath))
      res.setHeader('Cache-Control', isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : 'no-cache')
    },
  }))
  app.use((_req, res) => {
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

const port = Number(process.env.PORT || 3000)
app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`)
})
