/* Shell behaviour: once the viewport is scrolled down into a recipe, fold the
 * header and category tabs away so the marquee becomes the top edge. The full
 * header returns when the viewport is scrolled back to the top. */
const COLLAPSE_AT = 64
const REVEAL_AT = 24

export function initShell() {
  const viewport = document.querySelector(".viewport")

  if (!viewport) {
    return
  }

  let frame = 0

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

  viewport.addEventListener("scroll", schedule, { passive: true })
  sync()
}
