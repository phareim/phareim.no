import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TRACKS as GALAGA_TRACKS, TRACK_NAMES as GALAGA_NAMES } from '../themes/galaga/audio.ts'
import { TRACKS as OUTRUN_TRACKS, TRACK_NAMES as OUTRUN_NAMES } from '../themes/outrun/audio.ts'
import {
  ARCADE_TRACKS, ARCADE_TRACK_NAMES, STATION_PROFILES, parseLead,
} from '../themes/radio/tracks.ts'
import {
  STATIONS, STATION_NAMES, OUTRUN_OFFSET, ARCADE_OFFSET,
  globalIndex, nextStation, prevStation, clampStation, migrateStation,
} from '../themes/radio/catalog.ts'

test('ten stations: three Galaga, three OutRun, four Neon Coast Arcade', () => {
  assert.equal(STATIONS.length, 10)
  assert.equal(OUTRUN_OFFSET, 3)
  assert.equal(ARCADE_OFFSET, 6)
  assert.deepEqual([...STATION_NAMES].slice(0, 3), [...GALAGA_NAMES])
  assert.deepEqual([...STATION_NAMES].slice(3, 6), [...OUTRUN_NAMES])
  assert.deepEqual([...STATION_NAMES].slice(6), [...ARCADE_TRACK_NAMES])
  assert.deepEqual(STATIONS.map(s => s.origin), [
    'galaga', 'galaga', 'galaga',
    'outrun', 'outrun', 'outrun',
    'arcade', 'arcade', 'arcade', 'arcade',
  ])
  assert.deepEqual(STATIONS.map(s => s.track), [0, 1, 2, 0, 1, 2, 0, 1, 2, 3])
  // Station names are unique and fit OutRun's 5x7 HUD + RadioWidget cleanly.
  assert.equal(new Set(STATION_NAMES).size, 10)
  for (const name of STATION_NAMES) {
    assert.match(name, /^[A-Z0-9 ]{4,16}$/, `station name fits pixel HUDs: ${name}`)
  }
})

test('every station has a matching synth profile and valid 8-bar score data', () => {
  const allTracks = [...GALAGA_TRACKS, ...OUTRUN_TRACKS, ...ARCADE_TRACKS]
  assert.equal(allTracks.length, STATIONS.length)
  assert.equal(STATION_PROFILES.length, STATIONS.length)

  for (let i = 0; i < allTracks.length; i++) {
    const tr = allTracks[i]
    const name = STATION_NAMES[i]
    assert.ok(tr.bpm >= 80 && tr.bpm <= 160, `${name} bpm out of range: ${tr.bpm}`)
    assert.equal(tr.bars.length, 8, `${name} has 8 bars`)
    assert.equal(tr.bass.length, 16, `${name} bass has 16 steps`)
    assert.equal(tr.kick.length, 16, `${name} kick has 16 steps`)
    assert.equal(tr.snare.length, 16, `${name} snare has 16 steps`)
    assert.equal(tr.hat.length, 16, `${name} hat has 16 steps`)
    assert.equal(tr.lead.length, 8, `${name} lead has 8 bars`)
    const parsed = parseLead(tr.lead)
    assert.equal(parsed.length, 128, `${name} parsed lead has 128 sixteenth steps`)
    // Every bar has non-empty chord and sane MIDI register.
    for (const bar of tr.bars) {
      assert.ok(bar.root >= 28 && bar.root <= 60, `${name} root register`)
      assert.ok(bar.chord.length >= 3, `${name} triad`)
      for (const n of bar.chord) assert.ok(n >= 40 && n <= 84, `${name} chord note`)
    }
    // Every note token in the lead parsed to a valid MIDI pitch (not accidental -1 from bad note spelling).
    for (const bar of tr.lead) {
      for (const tok of bar.trim().split(/\s+/)) {
        if (tok === '-' || tok === '.') continue
        const steps = parseLead([tok])
        assert.ok(steps[0] >= 48 && steps[0] <= 96, `${name} bad lead token: ${tok}`)
      }
    }
    const p = STATION_PROFILES[i]
    assert.ok(p.bassOctave === -12 || p.bassOctave === 12, `${name} bassOctave`)
    assert.ok(p.sidechain >= 0 && p.sidechain <= 0.45, `${name} sidechain`)
    assert.ok(p.swing >= 0 && p.swing <= 0.08, `${name} swing`)
  }
})

test('globalIndex maps local tracks, junk falls back to the block start', () => {
  assert.equal(globalIndex('galaga', 0), 0)
  assert.equal(globalIndex('galaga', 2), 2)
  assert.equal(globalIndex('outrun', 0), 3)
  assert.equal(globalIndex('outrun', 2), 5)
  assert.equal(globalIndex('arcade', 0), 6)
  assert.equal(globalIndex('arcade', 3), 9)
  assert.equal(globalIndex('galaga', 9), 0)
  assert.equal(globalIndex('outrun', -1), 3)
  assert.equal(globalIndex('arcade', 9), 6)
})

test('next/prev wrap around the full station dial', () => {
  assert.equal(nextStation(0), 1)
  assert.equal(nextStation(5), 6)
  assert.equal(nextStation(STATIONS.length - 1), 0)
  assert.equal(prevStation(0), STATIONS.length - 1)
  assert.equal(prevStation(3), 2)
  assert.equal(prevStation(6), 5)
})

test('clampStation turns junk into station 0', () => {
  assert.equal(clampStation(2), 2)
  assert.equal(clampStation(0), 0)
  assert.equal(clampStation(9), 9)
  assert.equal(clampStation(STATIONS.length), 0)
  assert.equal(clampStation(-1), 0)
  assert.equal(clampStation(NaN), 0)
  assert.equal(clampStation('1'), 0)
  assert.equal(clampStation(undefined), 0)
})

test('migrateStation prefers the unified key, then old game keys', () => {
  const store = (obj) => (k) => (k in obj ? obj[k] : null)
  assert.deepEqual(
    migrateStation(store({ 'phareim.radioStation': '4', 'phareim.radioMuted': '1' })),
    { station: 4, muted: true },
  )
  assert.deepEqual(
    migrateStation(store({ 'phareim.radioStation': '8', 'phareim.radioMuted': '0' })),
    { station: 8, muted: false },
  )
  // A stale unified key falls through to the game keys.
  assert.deepEqual(
    migrateStation(store({ 'phareim.radioStation': 'nope', galagaRadio: GALAGA_NAMES[1] })),
    { station: 1, muted: false },
  )
  assert.deepEqual(
    migrateStation(store({ galagaRadio: GALAGA_NAMES[2] })),
    { station: 2, muted: false },
  )
  assert.deepEqual(
    migrateStation(store({ outrunRadio: '1' })),
    { station: 4, muted: false },
  )
  // OutRun OFF (-1) becomes muted rather than silent.
  assert.deepEqual(
    migrateStation(store({ outrunRadio: '-1' })),
    { station: 0, muted: true },
  )
  assert.deepEqual(migrateStation(store({})), { station: 0, muted: false })
})
