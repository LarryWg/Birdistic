import { createMorphingTitle } from '../components/morphing-title.js'

export function mountLanding(createStudio) {
  const landing = document.getElementById('landing')
  const workspace = document.getElementById('studio')
  const title = createMorphingTitle(
    document.getElementById('landing-title-text'),
    document.getElementById('landing-title-next'),
  )
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const syncTitle = () => {
    for (const animation of title) {
      if (reducedMotion.matches || landing.hidden || document.hidden || landing.classList.contains('is-still')) animation.pause()
      else animation.play()
      if (reducedMotion.matches) animation.currentTime = 0
    }
  }
  reducedMotion.addEventListener('change', syncTitle)
  document.addEventListener('visibilitychange', syncTitle)
  let studio
  let showingStudio = false

  function showView() {
    const enter = window.location.hash === '#studio'
    landing.hidden = enter
    workspace.hidden = !enter
    document.body.classList.toggle('is-home', !enter)
    document.querySelector('meta[name="theme-color"]').content = enter ? '#cedee8' : '#f7f5ec'
    document.title = enter ? 'Birdistic - Birdsong studio' : 'Birdistic - Your music, with wings'

    if (enter) {
      studio ??= createStudio()
      studio.resize()
    } else if (studio) {
      studio.song.pause()
      studio.implant.finish(false)
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close()
    }
    if (enter !== showingStudio) {
      const heading = enter ? workspace.querySelector('h1') : document.getElementById('landing-enter')
      heading.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
    showingStudio = enter
    syncTitle()
  }

  window.addEventListener('hashchange', showView)
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !landing.hidden) {
      landing.classList.toggle('is-still')
      syncTitle()
    }
  })
  showView()
}
