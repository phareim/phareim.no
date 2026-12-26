<template>
  <div class="vg2-hub">
    <nav class="vg2-tabs" aria-label="Rooms of the Deep Dish">
      <button
        v-for="(r, id) in ROOMS"
        :key="id"
        type="button"
        class="vg2-tab"
        :class="{ 'vg2-tab--on': room === id }"
        @click="go(id)"
      >{{ r.name.replace('THE ', '') }}</button>
    </nav>

    <!-- Co-Pilot & Crew Vibe meter: tap for bond banter arcs. -->
    <button
      type="button"
      class="vg2-bond"
      :class="{ 'vg2-bond--cheese': extraCheese }"
      @click="vibeBanter"
    >
      <span class="vg2-bond__label">{{ extraCheese ? '* EXTRA CHEESE *' : `VIBE · ${vibeName}` }}</span>
      <span class="vg2-bond__bar" aria-hidden="true">
        <span class="vg2-bond__fill" :style="{ width: `${save.bond}%` }" />
      </span>
      <span class="vg2-bond__pct">{{ save.bond }}%</span>
    </button>

    <div class="vg2-room" :class="`vg2-room--${room}`">
      <div class="vg2-room__pic" :style="{ backgroundImage: `url(/voyagers2/room-${room}.png)` }" aria-hidden="true">
        <!-- The chalkboard in the kitchen: the sortie's route, drawn in chalk. -->
        <div v-if="room === 'kitchen' && spots.board" class="vg2-board" :style="box(spots.board)">
          <span class="vg2-board__title">{{ brief.title }}</span>
          <span v-for="(nav, i) in navNames" :key="i" class="vg2-board__nav">{{ i + 1 }}. {{ nav }}</span>
        </div>
        <!-- The killboard in the break room: kills, score, crew morale and bond. -->
        <div v-if="room === 'breakroom' && spots.board" class="vg2-board" :style="box(spots.board)">
          <span class="vg2-board__title">{{ pilotName }} · {{ save.kills }}K</span>
          <span class="vg2-board__nav">PTS {{ save.score }}</span>
          <span class="vg2-board__nav">CREW {{ moralePct }}% · VIBE {{ save.bond }}%</span>
        </div>
        <button
          v-for="p in here"
          v-show="spots[p]"
          :key="'spot-' + p"
          type="button"
          class="vg2-spot"
          :style="spots[p] ? box(spots[p]) : undefined"
          :aria-label="'Talk to ' + nameOf(p)"
          @click="talkTo(p)"
        />
        <button
          v-for="pr in roomProps"
          v-show="spots[pr]"
          :key="'prop-' + pr"
          type="button"
          class="vg2-spot"
          :class="{ 'vg2-spot--hot': pr === 'pizza' && volcanoWaiting }"
          :style="spots[pr] ? box(spots[pr]) : undefined"
          :aria-label="'Inspect ' + pr"
          @click="inspect(pr)"
        />
        <button v-if="room === 'hangar' && spots.calzone" type="button" class="vg2-spot" :style="box(spots.calzone)" aria-label="Launch" @click="$emit('launch')" />
        <button v-if="room === 'breakroom' && spots.tv" type="button" class="vg2-spot" :style="box(spots.tv)" aria-label="The television" @click="tv" />
      </div>

      <!-- Who is here: the faces, always tappable (the picture's people are too, when it has loaded). -->
      <div class="vg2-people">
        <button v-for="p in here" :key="p" type="button" class="vg2-person" :class="{ 'vg2-person--new': isNew(p) }" @click="talkTo(p)">
          <span class="vg2-face vg2-face--small" :style="{ backgroundImage: `url(${face(p)})` }" aria-hidden="true" />
          <span class="vg2-person__name">{{ nameOf(p).split(' ').slice(-1)[0] }}</span>
        </button>
        <button v-if="room === 'kitchen' && volcanoWaiting" type="button" class="vg2-person vg2-person--new" @click="inspect('pizza')">
          <span class="vg2-face vg2-face--small" :style="{ backgroundImage: 'url(/galaga/portrait-rex-eating.png)' }" aria-hidden="true" />
          <span class="vg2-person__name">SLICE</span>
        </button>
        <button v-if="room === 'breakroom'" type="button" class="vg2-person" @click="tv">
          <span class="vg2-face vg2-face--small" :style="{ backgroundImage: 'url(/galaga/portrait-babs-wink.png)' }" aria-hidden="true" />
          <span class="vg2-person__name">TV</span>
        </button>
        <button v-if="room === 'breakroom'" type="button" class="vg2-person vg2-person--new" @click="inspect('arcade')">
          <span class="vg2-face vg2-face--small" :style="{ backgroundImage: 'url(/voyagers2/portrait-parmesan-calm.png)' }" aria-hidden="true" />
          <span class="vg2-person__name">GAUNTLET</span>
        </button>
      </div>
    </div>

    <!-- The talk: a face, a line, tap for the next; a choice at the end of some. -->
    <div class="vg2-talk" @click="next">
      <template v-if="say">
        <span class="vg2-face" :style="{ backgroundImage: `url(${face(sayWho!, say.mood)})` }" aria-hidden="true" />
        <div class="vg2-talk__words">
          <p class="vg2-talk__name">{{ nameOf(sayWho!) }}</p>
          <p class="vg2-talk__text">{{ say.text }}</p>
          <div v-if="choice && line === lines.length - 1" class="vg2-choices">
            <button v-for="(c, i) in choice" :key="i" type="button" class="vg2-btn" @click.stop="choose(i)">{{ c.label }}</button>
          </div>
          <p v-else class="vg2-talk__more vg2-blink">{{ line < lines.length - 1 ? '▸' : '' }}</p>
        </div>
      </template>
      <p v-else class="vg2-talk__hint">{{ hint('CLICK SOMEONE TO TALK. THE CALZONE IS IN THE HANGAR.', 'TAP SOMEONE TO TALK. THE CALZONE IS IN THE HANGAR.') }}</p>
    </div>

    <div class="vg2-hub__foot">
      <button type="button" class="vg2-btn vg2-btn--gold" @click="$emit('launch')">LAUNCH · {{ brief.title }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The Deep Dish between sorties (DESIGN.md, "The Deep Dish"): three rooms,
 * each a picture with the crew in it and their faces under it to tap, a box
 * of talk (some talks end on a choice of two that moves the crew's morale or
 * the partner's mood), Nonna's briefing at the kitchen counter, the
 * killboard, Babs on the television. The words are `story/hub.ts`. The save
 * is the Landing's; this asks for changes with `update`.
 */
import { addBond, bondLabel, isExtraCheese, TREE } from './engine/campaign'
import type { Save, SortieId } from './engine/campaign'
import { MISSIONS } from './engine/missions'
import { SPEAKERS } from './story/cues'
import type { SpeakerId } from './story/cues'
import { BRIEFINGS, crewBanterArc, GENERIC, HOROSCOPE, propTalk, ROOMS, speaker, TALKS } from './story/hub'
import type { Choice, PropId, RoomId, Say } from './story/hub'
import ROOM_SPOTS from './roomSpots.json'

const props = defineProps<{ save: Save; sortie: SortieId }>()
const emit = defineEmits<{ launch: []; gauntlet: []; update: [save: Save] }>()
const { hint } = useInputMode()

type Box = [number, number, number, number]
const SPOTS = ROOM_SPOTS as unknown as Record<string, Record<string, Box>>
const ROOM_PROPS: Record<RoomId, PropId[]> = {
  kitchen: ['oven', 'radio', 'pizza', 'porthole'],
  hangar: ['moped', 'door'],
  breakroom: ['arcade', 'vending'],
}

const room = ref<RoomId>('kitchen')
const lines = ref<Say[]>([])
const line = ref(0)
const choice = ref<[Choice, Choice] | null>(null)
const talking = ref<SpeakerId | PropId | null>(null)

const brief = computed(() => BRIEFINGS[props.sortie])
const act = computed(() => TREE[props.sortie].act)
const navNames = computed(() => (MISSIONS[props.sortie]?.navs ?? []).slice(1).map(n => n.name).concat('HOME'))
const pilotName = computed(() => props.save.pilot.toUpperCase())
const moralePct = computed(() => Math.round(props.save.morale * 100))
const vibeName = computed(() => bondLabel(props.save.bond))
const extraCheese = computed(() => isExtraCheese(props.save.bond))
const spots = computed(() => SPOTS[`room-${room.value}`] ?? {})
const roomProps = computed(() => ROOM_PROPS[room.value as RoomId] ?? [])
const volcanoWaiting = computed(() => props.sortie === 'hansshot' && !props.save.flags.sugarCrash && !props.save.flags.skippedVolcano)
/** Hans is gone after he takes the Franchise's contract. */
const ORDER: SortieId[] = ['firstshift', 'convoy', 'siege', 'takeout', 'spilled', 'hansshot', 'dare', 'buffet', 'lastslice', 'finale']
const here = computed((): SpeakerId[] => {
  const after = ORDER.indexOf(props.sortie) > ORDER.indexOf('hansshot')
  const r: RoomId = room.value as RoomId
  return ROOMS[r].people.filter((p: SpeakerId) => !(p === 'duo' && after))
})
const say = computed(() => lines.value[line.value] ?? null)
const sayWho = computed(() => (say.value ? speaker(say.value, props.save.pilot) : null))

function nameOf(who: SpeakerId): string {
  return SPEAKERS[who].name
}

function face(who: SpeakerId, mood?: string): string {
  const sp = SPEAKERS[who]
  return `/${sp.dir}/portrait-${who}-${mood ?? sp.moods[0]}.png`
}

function box(b: Box): Record<string, string> {
  return { left: `calc(${b[0]} * var(--u))`, top: `calc(${b[1]} * var(--u))`, width: `calc(${b[2]} * var(--u))`, height: `calc(${b[3]} * var(--u))` }
}

function isNew(p: SpeakerId): boolean {
  return !!TALKS[props.sortie]?.[p] && !props.save.flags[`heard-${props.sortie}-${p}`]
}

function go(id: RoomId): void {
  room.value = id
  lines.value = []
  choice.value = null
}

function play(says: Say[], ch: [Choice, Choice] | null = null): void {
  lines.value = says
  line.value = 0
  choice.value = ch
}

function talkTo(p: SpeakerId): void {
  talking.value = p
  if (p === 'nonna') {
    // Nonna is the briefing.
    play([...brief.value.says, { who: 'mei', text: `ON YOUR WING: ${brief.value.wing}.` }, ...(TALKS[props.sortie]?.nonna?.says ?? [])], TALKS[props.sortie]?.nonna?.choice ?? null)
  } else {
    const t = TALKS[props.sortie]?.[p]
    if (t) play(t.says, props.save.flags[`chose-${props.sortie}-${p}`] ? null : t.choice ?? null)
    else play(GENERIC[p] ?? [{ who: p, text: '...' }])
  }
  const flag = `heard-${props.sortie}-${p}`
  const isFirst = !props.save.flags[flag] && p !== 'nonna' && !!TALKS[props.sortie]?.[p]
  const nextSave = isFirst ? addBond(props.save, 4) : props.save
  emit('update', { ...nextSave, flags: { ...nextSave.flags, [flag]: true } })
}

function inspect(id: PropId): void {
  talking.value = id
  const t = propTalk(id, props.sortie, props.save.flags, act.value, props.save.bond)
  const allowChoice = id === 'arcade' ? true : !props.save.flags[`chose-${props.sortie}-${id}`]
  play(t.says, allowChoice ? t.choice ?? null : null)
  // First inspection of each prop per sortie warms up Crew Vibe / Bond (cannot be spammed).
  const bFlag = `bond-${props.sortie}-prop-${id}`
  if (!props.save.flags[bFlag]) {
    const gain = id === 'pizza' ? 6 : id === 'radio' ? 4 : 3
    const nextSave = addBond(props.save, gain)
    emit('update', { ...nextSave, flags: { ...nextSave.flags, [bFlag]: true } })
  }
}

function vibeBanter(): void {
  talking.value = null
  play(crewBanterArc(props.save.bond, props.sortie))
}

function tv(): void {
  talking.value = 'babs'
  play([{ who: 'babs', mood: 'purr', text: 'THIS IS BABS ARELLA ON LOVE BAND 96.9 WITH YOUR STARS.' }, { who: 'babs', mood: 'wink', text: HOROSCOPE[props.sortie] }])
  const bFlag = `bond-${props.sortie}-tv`
  if (!props.save.flags[bFlag]) {
    const nextSave = addBond(props.save, 3)
    emit('update', { ...nextSave, flags: { ...nextSave.flags, [bFlag]: true } })
  }
}

function next(): void {
  if (!say.value) return
  if (choice.value && line.value === lines.value.length - 1) return
  if (line.value < lines.value.length - 1) line.value++
  else lines.value = []
}

function choose(i: number): void {
  const c = choice.value?.[i]
  const who = talking.value
  if (!c || !who) return
  if (c.action === 'gauntlet') {
    choice.value = null
    emit('gauntlet')
    return
  }
  const s = props.save
  const choseFlag = `chose-${props.sortie}-${who}`
  const alreadyChose = !!s.flags[choseFlag]
  const flags = { ...s.flags, [choseFlag]: true }
  if (c.flag) flags[c.flag] = true
  const bondDelta = alreadyChose ? 0 : (c.bond ?? 0)
  const updated = addBond({
    ...s,
    morale: Math.max(0, Math.min(1, s.morale + (alreadyChose ? 0 : (c.morale ?? 0)))),
    mood: Math.max(0, Math.min(1, s.mood + (alreadyChose ? 0 : (c.mood ?? 0)))),
    flags,
  }, bondDelta)
  emit('update', updated)
  play([{ who: 'you', text: c.label + '.' }, ...c.reply])
}

onMounted(() => {
  // The briefing first: Nonna at the counter.
  talkTo('nonna')
})
</script>
