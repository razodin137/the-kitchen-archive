/* Per-post share card: toggles the small share menu and copies the post link
 * with brief in-button feedback. */
const shareCopyTimers = new WeakMap()

function resolveShareUrl(container) {
  const raw = container.dataset.shareUrl || ""

  try {
    return new URL(raw, window.location.href).href
  } catch (error) {
    return window.location.href.split("#")[0]
  }
}

function setShareLinks(menu, title, url) {
  const encodedTitle = encodeURIComponent(title)
  const encodedUrl = encodeURIComponent(url)
  const encodedPost = encodeURIComponent(title ? `${title} ${url}` : url)
  const targets = {
    x: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    threads: `https://www.threads.net/intent/post?text=${encodedPost}`,
    email: `mailto:?subject=${encodedTitle}&body=${encodedUrl}`
  }

  menu.querySelectorAll("[data-share-network]").forEach((link) => {
    const target = targets[link.dataset.shareNetwork]

    if (target) {
      link.href = target
    }
  })
}

async function copyShareLink(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch (error) {
      // Fall back to the legacy selection copy below.
    }
  }

  const field = document.createElement("textarea")
  field.value = text
  field.setAttribute("readonly", "")
  field.style.position = "fixed"
  field.style.opacity = "0"
  document.body.append(field)
  field.select()

  try {
    return document.execCommand("copy")
  } catch (error) {
    return false
  } finally {
    field.remove()
  }
}

function closeShareMenus(except) {
  document.querySelectorAll("[data-post-share]").forEach((share) => {
    if (share === except) {
      return
    }

    const menu = share.querySelector("[data-share-menu]")
    const toggle = share.querySelector("[data-share-toggle]")

    if (menu) {
      menu.hidden = true
    }

    if (toggle) {
      toggle.setAttribute("aria-expanded", "false")
    }
  })
}

export function initShare() {
  document.addEventListener("click", async (event) => {
    const target = event.target instanceof Element ? event.target : null

    if (!target) {
      return
    }

    const copyButton = target.closest("[data-copy-link]")

    if (copyButton) {
      const share = copyButton.closest("[data-post-share]")

      if (!share) {
        return
      }

      const copied = await copyShareLink(resolveShareUrl(share))
      copyButton.textContent = copied ? "Copied" : "Copy failed"
      window.clearTimeout(shareCopyTimers.get(copyButton))
      shareCopyTimers.set(copyButton, window.setTimeout(() => {
        copyButton.textContent = "Copy link"
      }, 1600))
      return
    }

    const toggle = target.closest("[data-share-toggle]")

    if (toggle) {
      const share = toggle.closest("[data-post-share]")
      const menu = share ? share.querySelector("[data-share-menu]") : null

      if (!share || !menu) {
        return
      }

      const opening = menu.hidden

      closeShareMenus(share)
      menu.hidden = !opening
      toggle.setAttribute("aria-expanded", String(opening))

      if (opening) {
        setShareLinks(menu, share.dataset.shareTitle || "", resolveShareUrl(share))
      }

      return
    }

    if (target.closest("[data-share-network]")) {
      closeShareMenus()
      return
    }

    if (!target.closest("[data-post-share]")) {
      closeShareMenus()
    }
  })

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeShareMenus()
    }
  })
}
