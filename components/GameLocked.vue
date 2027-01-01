<template>
  <div class="locked" lang="nb">
    <section class="px-box">
      <h1 class="px-text">{{ title }}</h1>
      <p>Spillkontoen <strong>{{ account.user.value?.name }}</strong> har ikke tilgang ennå. Petter kan åpne spillet for deg.</p>
      <button class="px-btn" type="button" @click="refresh">Sjekk igjen</button>
      <button class="px-btn px-btn--pink" type="button" :disabled="account.busy.value" @click="account.logOut()">Logg ut</button>
      <p v-if="account.problem.value" role="alert">{{ account.problem.value }}</p>
      <a href="/">Tilbake til byen</a>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { AccountApi } from '~/composables/useAccount'
defineProps<{ title: string; account: AccountApi }>()
const refresh = () => window.location.reload()
</script>

<style scoped>
.locked { position: absolute; inset: 0; display: grid; place-items: center; overflow: auto; padding: 22px 22px calc(22px + var(--app-safe-bottom)); }
section { max-width: 380px; text-align: center; color: white; padding: 26px 18px; }
h1 { font-size: 24px; color: #ffd23f; }
p { font: 400 18px/1.5 var(--font-person); text-transform: none; overflow-wrap: anywhere; }
button, a { display: block; padding: 14px; margin: 20px auto 0; }
a { color: #2ff3ff; }
</style>
