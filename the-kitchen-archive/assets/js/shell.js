/* Shell behaviour: the archive frame behaves like a page in a book.
 *
 * Scrolling down inside the recipe box folds the header and category tabs
 * away so the marquee becomes the top edge; scrolling back to the top of the
 * box restores them. When a folded recipe is scrolled past its end, the book
 * slides up to the comments box and footer; scrolling up slides it back before
 * the recipe scrolls again. */
const COLLAPSE_AT = 64
const REVEAL_AT = 24
const SETTLE_MS = 320
const EDGE = 1
const LINE_HEIGHT = 16

export function initShell() {
  const viewport = document.querySelector(".viewport")
  const pageEnd = document.querySelector("[data-page-end]")

  if (!viewport) {
    return
  }

  let frame = 0
  let touchY = 0
  let lastToggle = -SETTLE_MS

  function isReading() {
    return document.body.classList.contains("is-reading")
  }

  function atFooter() {
    return document.body.classList.contains("at-footer")
  }

  function setReading(reading) {
    if (reading === isReading()) {
      return
    }

    document.body.classList.toggle("is-reading", reading)
    lastToggle = window.performance.now()

    if (!reading) {
      setFooter(false)
    }
  }

  function measurePageEnd() {
    if (!pageEnd) {
      return
    }

    const { height } = pageEnd.getBoundingClientRect()
    document.documentElement.style.setProperty("--page-end-height", `${height}px`)
  }

  function setFooter(shown) {
    if (shown === atFooter()) {
      return
    }

    if (shown) {
      measurePageEnd()
    }

    if (pageEnd) {
      pageEnd.scrollTop = 0
    }

    document.body.classList.toggle("at-footer", shown)
  }

  function sync() {
    frame = 0
    const { scrollTop } = viewport

    if (scrollTop > COLLAPSE_AT) {
      setReading(true)
    } else if (scrollTop < REVEAL_AT) {
      setReading(false)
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

  function pageEndCanScrollUp(target) {
    const end = target instanceof Element ? target.closest("[data-page-end]") : null
    return !!end && end.scrollTop > 0
  }

  function atEnd() {
    return viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - EDGE
  }

  function canOpenFooter() {
    if (!atEnd() || window.performance.now() - lastToggle < SETTLE_MS) {
      return false
    }

    if (viewport.scrollHeight <= viewport.clientHeight) {
      return true
    }

    // The viewport is scrolled to its end; on long reading pages the fold may
    // not have fired yet, so allow the footer if a recipe/archive page is folded
    // or if the page has no foldable archive chrome.
    return isReading() || document.querySelector("[data-post-view], [data-post-page]") !== null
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

    const pixels = wheelPixels(event)

    if (atFooter()) {
      if (pixels < 0 && !pageEndCanScrollUp(target)) {
        event.preventDefault()
        setFooter(false)
      }

      return
    }

    if (pixels > 0 && inViewport(target) && canOpenFooter()) {
      event.preventDefault()
      setFooter(true)
    }
  }

  function onKeyDown(event) {
    const target = event.target instanceof Element ? event.target : null

    if (!target || event.altKey || event.ctrlKey || event.metaKey || inModal(target)) {
      return
    }

    if (target.closest("button, a, input, textarea, select")) {
      return
    }

    const down = event.key === "ArrowDown" || event.key === "PageDown" || (event.key === " " && !event.shiftKey)
    const up = event.key === "ArrowUp" || event.key === "PageUp" || (event.key === " " && event.shiftKey)

    if (atFooter()) {
      if (up && !pageEndCanScrollUp(target)) {
        event.preventDefault()
        setFooter(false)
      }

      return
    }

    if (down && canOpenFooter()) {
      event.preventDefault()
      setFooter(true)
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
    touchY = touch.clientY

    if (atFooter()) {
      if (delta < 0 && !pageEndCanScrollUp(target)) {
        event.preventDefault()
        setFooter(false)
      }

      return
    }

    if (delta > 0 && inViewport(target) && canOpenFooter()) {
      event.preventDefault()
      setFooter(true)
    }
  }

  viewport.addEventListener("scroll", schedule, { passive: true })
  document.addEventListener("archive:open-recipe", () => setFooter(false))
  window.addEventListener("wheel", onWheel, { passive: false })
  window.addEventListener("keydown", onKeyDown)
  window.addEventListener("resize", measurePageEnd)

  if (pageEnd && window.ResizeObserver) {
    new window.ResizeObserver(measurePageEnd).observe(pageEnd)
  }
  document.addEventListener("touchstart", onTouchStart, { passive: true })
  document.addEventListener("touchmove", onTouchMove, { passive: false })
  measurePageEnd()
  sync()
}
