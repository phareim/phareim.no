<template>
  <main class="admin" lang="nb">
    <section>
      <header class="px-text">
        <a href="/">← Phareim.no</a>
        <span>Admin</span>
      </header>
      <h1 class="px-text">
        <svg aria-hidden="true" viewBox="0 0 16 16" width="42" height="42" shape-rendering="crispEdges">
          <path fill="#f88330" d="M8 3h7v7h-5v2H8v2H5v2H1v-5l5-5V3z" />
          <path fill="#ffd23f" d="M8 1h6v1h1v6h-1v1H9v2H7v2H4v2H1v-4l5-5V3h2z" />
          <path fill="#fff3ac" d="M8 1h6v1H8v1H7v3H6V3h2zM1 11h1v3H1z" />
          <path fill="#140b2e" d="M10 3h3v3h-3z" />
        </svg>
        Spilltilgang
      </h1>
      <template v-if="state === 'ready'">
        <p>Velg hvilke spill hver konto kan åpne. Endringer lagres med én gang.</p>
        <form role="search" @submit.prevent="load(0)">
          <input v-model="query" type="search" maxlength="100" aria-label="Brukernavn" placeholder="Søk etter brukernavn" :disabled="busy">
          <button type="submit" class="px-btn" :disabled="busy">Søk</button>
        </form>
        <p class="notice" role="status">{{ busy ? 'Venter på svar …' : notice }}</p>
        <div v-if="users.length" class="list">
          <div class="row heading px-text" aria-hidden="true">
            <span>Spillkonto</span><span v-for="name in services" :key="name">{{ name }}</span>
          </div>
          <div v-for="user in users" :key="user.id" class="row">
            <strong>{{ user.username }}</strong>
            <button
              v-for="(name, service) in services" :key="service"
              class="switch" type="button" role="switch"
              :aria-label="user.username + ' – ' + name"
              :aria-checked="user.grants.includes(service)" :disabled="busy"
              @click="toggle(user, service)"
            >
              <span>{{ name }}</span>
              <i aria-hidden="true" />
              {{ user.grants.includes(service) ? 'På' : 'Av' }}
            </button>
          </div>
        </div>
        <p v-else class="empty">{{ searched || offset ? 'Ingen kontoer funnet.' : 'Her vises spillkontoer når noen registrerer seg ved Check In.' }}</p>
        <nav v-if="offset || more" aria-label="Sider">
          <button class="px-btn" :disabled="busy || !offset" @click="load(offset - 50)">← Forrige</button>
          <span>Side {{ offset / 50 + 1 }}</span>
          <button class="px-btn" :disabled="busy || !more" @click="load(offset + 50)">Neste →</button>
        </nav>
        <footer>Spillene er bare åpne i Norge. Tilgang her gir ingen rettigheter i VIP-rommet eller Reader.</footer>
      </template>
      <div v-else role="status">
        <p v-if="state === 'checking'">Sjekker tilgang …</p>
        <template v-else-if="state === 'out'">
          <p>Logg inn med administratorkontoen for å gi spilltilgang.</p>
          <a class="px-btn" :href="login">Logg inn</a>
        </template>
        <p v-else-if="state === 'denied'">Denne kontoen har ikke administratortilgang.</p>
        <template v-else>
          <p>Kunne ikke hente kontoene.</p>
          <button class="px-btn" :disabled="busy" @click="load(0)">Prøv igjen</button>
        </template>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { AUTH_BASE, authPageUrl } from '~/themes/zelda/account'

useHead({ title: 'Spilltilgang · phareim.no', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
if (import.meta.server) {
  useResponseHeader('Content-Security-Policy').value = "frame-ancestors 'none'"
  useResponseHeader('Cache-Control').value = 'private, no-store'
}
const login = authPageUrl('signin', 'https://phareim.no/admin', AUTH_BASE, false)
const services = { miniworld: 'Mini World', figur: 'Lag Din Figur' }
type Service = keyof typeof services
type Account = { id: string; username: string; grants: Service[] }
const state = ref<'checking' | 'ready' | 'out' | 'denied' | 'error'>('checking')
const users = ref<Account[]>([])
const query = ref('')
const searched = ref('')
const offset = ref(0)
const more = ref(false)
const busy = ref(false)
const notice = ref('')

async function request(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  notice.value = ''
  try {
    await action()
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    users.value = []
    state.value = status === 401 ? 'out' : status === 403 ? 'denied' : 'error'
  } finally { busy.value = false }
}

function load(start: number) {
  return request(async () => {
    const q = start ? searched.value : query.value.trim()
    const result = await $fetch<{ users: Account[], more: boolean }>('/api/admin/users', { query: { q, offset: start }, retry: 0 })
    users.value = result.users
    more.value = result.more
    offset.value = start
    searched.value = q
    state.value = 'ready'
  })
}

function toggle(user: Account, service: Service) {
  return request(async () => {
    const allow = !user.grants.includes(service)
    const result = await $fetch<{ grants: Service[] }>('/api/admin/access', { method: 'POST', body: { id: user.id, service, allow } })
    user.grants = result.grants
    notice.value = user.username + (result.grants.includes(service) ? ' har fått tilgang til ' : ' har mistet tilgang til ') + services[service] + '.'
  })
}
onMounted(() => load(0))
</script>

<style scoped>
.admin {
  height: var(--app-height);
  overflow: auto;
  touch-action: pan-y;
  background: radial-gradient(ellipse at 30% 0, #241043, #0b0616 75%);
  color: #fff4ff;
  font: 400 17px/1.5 var(--font-person);
}
section { width: min(810px, 88%); margin: auto; padding: calc(24px + var(--app-safe-top)) 0 calc(40px + var(--app-safe-bottom)); }
header, form, nav, h1, .switch { display: flex; align-items: center; gap: 16px; }
header, nav { justify-content: space-between; }
header { color: #ff73bb; }
a { color: #2ff3ff; text-decoration: none; }
a:hover { text-decoration: underline; }
h1 { margin-top: 40px; font-size: 40px; text-shadow: 4px 4px #6b2985; }
p { margin: 14px 0 22px; }
input { flex: 1; width: 0; min-height: 46px; font: inherit; background: #100820; color: inherit; border: 1px solid #6e5693; padding: 8px 12px; }
input::placeholder { color: #bda9d8; }
.px-btn { display: inline-block; padding: 12px 20px; }
.notice { color: #74ffd9; min-height: 24px; margin: 12px 0; }
.empty { padding: 36px 18px; text-align: center; color: #d7ceff; background: #1c1236; }
.row { display: grid; align-items: center; grid-template-columns: minmax(0,1fr) 165px 165px; border-bottom: 1px solid #493365; padding: 10px 12px; }
.row:nth-child(even) { background: #23173c; }
.heading { color: #ffd23f; font-size: 16px; }
.heading span:not(:first-child) { text-align: center; }
strong { font: 700 16px var(--font-machine); user-select: text; overflow-wrap: anywhere; }
.switch { justify-content: center; height: 48px; color: #d2c3e6; gap: 10px; background: none; border: 0; cursor: pointer; font: 500 16px var(--font-person); }
.switch span { display: none; }
.switch i { width: 36px; border: 2px solid currentColor; padding: 3px; }
.switch i::after { content: ''; display: block; width: 16px; height: 16px; background: currentColor; }
.switch[aria-checked=true] { color: #74ffd9; }
.switch[aria-checked=true] i::after { margin-left: auto; }
.switch:hover { background: #382256; }
:focus-visible { outline: 2px solid #ffd23f; outline-offset: 3px; }
button:disabled { opacity: 0.6; cursor: default; }
nav { margin-top: 24px; }
footer { margin-top: 32px; color: #c3b4df; font-size: 15px; }
@media (max-width: 620px) {
  h1 { font-size: 24px; margin-top: 26px; gap: 10px; }
  .row { grid-template-columns: 1fr; gap: 2px; }
  .heading { display: none; }
  .switch { padding: 0; }
  .switch span { display: block; margin-right: auto; }
  .px-btn { padding: 12px; }
  nav { gap: 5px; font-size: 14px; }
}
</style>
