import type { Look } from './base'

/** The Understory (`look: 'understory'`): the wood from behind, nearly black card lit through its own cuts. First inks. */
export const UNDERSTORY: Look = {
  rooms: {
    floor: '#1d1836', floorL: '#241e44', grout: '#141028', crack: '#0e0b1e',
    top: '#120e24', topL: '#1e1838', topD: '#0b0818', face: '#2a2450', faceL: '#3a3268', faceD: '#181330', neon: '#ffb45c', neonD: '#6a3f22', neonC: '#7dffb8',
    moss: '#7dffb8',
  },
  wallCap: '#120e24',
  key: { color: '#b8a0ff', k: 0.3 },
}
