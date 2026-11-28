/*! Adapted from Magic UI Morphing Text. Copyright (c) Magic UI. See public/licenses/Magic-UI.txt */
export function createMorphingTitle(current, next) {
  const fractions = Array.from({ length: 161 }, (_, index) => {
    const time = index / 40
    if (time < 0.5) return 0
    if (time < 2) return (time - 0.5) / 1.5
    if (time < 2.5) return 1
    return (4 - time) / 1.5
  })
  return [current, next].map((element, index) => {
    const frames = fractions.map(value => {
      const fraction = index === 0 ? 1 - value : value
      return {
        filter: `blur(${Math.min(8 / fraction - 8, 100)}px)`,
        opacity: Math.pow(fraction, 0.4),
      }
    })
    return element.animate(frames, { duration: 4000, iterations: Infinity })
  })
}
