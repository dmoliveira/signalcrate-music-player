// Use the stable path, not tags loaded after playback begins. Mix the high
// bits so similarly named tracks can be distinguished in a long playlist.
export function jacketSlot(path: string) {
  let value = 2166136261
  for (let i = 0; i < path.length; i++) value = Math.imul(value ^ path.charCodeAt(i), 16777619)
  return (value ^ (value >>> 16)) & 15
}

export function spriteCenter(cell: number) {
  // 3% inset to keep adjacent cells out of the bilinear filter at small sizes.
  return ((cell + .5) * 1.06 - .5) / (4 * 1.06 - 1) * 100 + '%'
}
