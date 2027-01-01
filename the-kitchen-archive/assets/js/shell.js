/* Shell behaviour: the archive frame behaves like a page in a book.
 *
 * Scrolling down inside the recipe box folds the header and category tabs
 * away so the marquee becomes the top edge; scrolling back to the top of the
 * box restores them. Overscrolling past the end of the box moves the page
 * down to the footer, and scrolling up from the footer retracts the page
 * before the recipe scrolls again.
 *
 * The page is never scrolled from the header, tabs, marquee or paper frame —
 * the wheel and touch handlers forward movement to the page only from the
 * recipe box. */
const COLLAPSE_AT = 64
const REVEAL_AT = 24
const LINE_HEIGHT = 16

export function initShell() {
  const viewport = document.querySelector(".viewport")

  if (!viewport) {
    return
  }

  let frame = 0
  let touchY = 0

  function sync() {
    frame = 0
    const { scrollTop } = viewport

    if (scrollTop > COLLAPSE_AT) {
      document.body.classList.add("is-reading")
    } else if (scrollTop < REVEAL_AT) {
      document.body.classList.remove("is-reading")
    }
  }

  function schedule() {
    if (frame) {
      return
    }

    frame = window.requestAnimationFrame(sync)
  }

  function inViewport(target) {
    return target instanceof Element && target.closest(".viewport") !== null
  }

  function inModal(target) {
    return target instanceof Element && target.closest(".modal-overlay") !== null
  }

  function wheelPixels(event) {
    if (event.deltaMode === 1) {
      return event.deltaY * LINE_HEIGHT
    }

    if (event.deltaMode === 2) {
      return event.deltaY * window.innerHeight
    }

    return event.deltaY
  }

  function onWheel(event) {
    const target = event.target instanceof Element ? event.target : null

    if (!target || event.ctrlKey || inModal(target)) {
      return
    }

    const fromViewport = inViewport(target)

    if (window.scrollY <= 0) {
      if (!fromViewport) {
        event.preventDefault()
      }

      return
    }

    if (fromViewport && event.deltaY < 0) {
      event.preventDefault()
      window.scrollBy(0, wheelPixels(event))
    }
  }

  function onTouchStart(event) {
    const touch = event.touches[0]
    touchY = touch ? touch.clientY : 0
  }

  function onTouchMove(event) {
    const target = event.target instanceof Element ? event.target : null
    const touch = event.touches[0]

    if (!target || !touch || inModal(target)) {
      return
    }

    const delta = touchY - touch.clientY
    const fromViewport = inViewport(target)
    touchY = touch.clientY

    if (window.scrollY <= 0) {
      if (!fromViewport) {
        event.preventDefault()
      }

      return
    }

    if (fromViewport) {
      event.preventDefault()
      window.scrollBy(0, delta)
    }
  }

  viewport.addEventListener("scroll", schedule, { passive: true })
  window.addEventListener("wheel", onWheel, { passive: false })
  document.addEventListener("touchstart", onTouchStart, { passive: true })
  document.addEventListener("touchmove", onTouchMove, { passive: false })
  sync()
}
