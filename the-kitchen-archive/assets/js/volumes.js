import { fetchVolumeTags } from "./api.js"

/* Header volume picker: lists the configured volume tags and applies the
 * active volume tag's Accent color as the page background. */
let volumeTagList = []
let activeVolumeSlug = ""
let activeVolumeTag = null
let volumePicker = null
let volumeToggle = null
let volumeLabel = null
let volumeMenu = null
let volumeFooterLabel = null
let volumeFooterWrap = null

function volumeStaticArchive() {
  return window.KITCHEN_ARCHIVE_DATA || null
}

function volumeHref(volume) {
  const archive = volumeStaticArchive()

  if (archive) {
    const url = new URL(window.location.href)
    url.search = ""
    url.hash = ""
    url.searchParams.set("volume", volume.slug)
    return url.pathname + url.search
  }

  /* Public volume tags have a real /tag/<slug>/ archive. Internal tags keep a
   * URL that resolves but do not expose a public archive, so fall back to the
   * archive root with ?volume= for them. */
  const tagUrl = `/tag/${encodeURIComponent(volume.slug)}/`

  if (volume.visibility === "internal") {
    return `${window.location.pathname}?volume=${encodeURIComponent(volume.slug)}`
  }

  return volume.url || tagUrl
}

function applyVolumeBackground(volume) {
  const color = volume && volume.accent_color ? volume.accent_color.trim() : ""

  if (color) {
    document.documentElement.style.setProperty("--bg-color", color)
  } else {
    document.documentElement.style.removeProperty("--bg-color")
  }
}

function markSelectedVolume() {
  if (!volumeMenu) {
    return
  }

  for (const option of volumeMenu.querySelectorAll("[data-volume-option]")) {
    option.setAttribute("aria-selected", option.dataset.slug === activeVolumeSlug ? "true" : "false")
  }
}

function renderVolumeMenu() {
  const fragment = document.createDocumentFragment()

  for (const volume of volumeTagList) {
    const option = document.createElement("a")
    option.className = "volume-option"
    option.href = volumeHref(volume)
    option.dataset.volumeOption = ""
    option.dataset.slug = volume.slug
    option.setAttribute("role", "option")
    option.setAttribute("aria-selected", volume.slug === activeVolumeSlug ? "true" : "false")
    option.textContent = volume.name
    fragment.append(option)
  }

  volumeMenu.replaceChildren(fragment)
}

function positionVolumeMenu() {
  if (!volumeToggle || !volumeMenu) {
    return
  }

  const rect = volumeToggle.getBoundingClientRect()
  const menuWidth = volumeMenu.offsetWidth || 150
  let { left } = rect

  if (left + menuWidth > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - menuWidth - 8)
  }

  volumeMenu.style.top = `${Math.round(rect.bottom + 8)}px`
  volumeMenu.style.left = `${Math.round(left)}px`
}

function closeVolumeMenu(restoreFocus) {
  if (!volumeMenu || volumeMenu.hidden) {
    return
  }

  volumeMenu.hidden = true
  volumeToggle.setAttribute("aria-expanded", "false")

  if (restoreFocus) {
    volumeToggle.focus({ preventScroll: true })
  }
}

function openVolumeMenu() {
  if (!volumeMenu || !volumeToggle || volumeTagList.length === 0) {
    return
  }

  positionVolumeMenu()
  volumeMenu.hidden = false
  volumeToggle.setAttribute("aria-expanded", "true")

  const current = volumeMenu.querySelector('[aria-selected="true"]') || volumeMenu.querySelector("[data-volume-option]")

  if (current) {
    current.focus({ preventScroll: true })
  }
}

function chooseVolumeOption(option) {
  const { slug } = option.dataset
  const volume = volumeTagList.find((item) => item.slug === slug)

  closeVolumeMenu()

  const event = new CustomEvent("archive:select-volume", {
    detail: { slug, volume },
    bubbles: true,
    cancelable: true
  })

  document.dispatchEvent(event)

  if (!event.defaultPrevented && volume) {
    window.location.href = volumeHref(volume)
  }
}

export function getActiveVolume() {
  return activeVolumeTag
}

export function setActiveVolume(volume, options = {}) {
  activeVolumeTag = volume || null
  activeVolumeSlug = volume ? volume.slug : ""

  if (volumeLabel) {
    volumeLabel.textContent = options.label || (volume ? volume.name : "")
  }

  if (volumeFooterLabel) {
    volumeFooterLabel.textContent = volume ? volume.name : ""
  }

  if (volumePicker) {
    volumePicker.hidden = !volume && !options.label
  }

  if (volumeFooterWrap) {
    volumeFooterWrap.hidden = !volume
  }

  if (!volume) {
    closeVolumeMenu()
  }

  markSelectedVolume()

  if (options.background === false) {
    document.documentElement.style.removeProperty("--bg-color")
  } else {
    applyVolumeBackground(volume)
  }
}

export async function initVolumes() {
  volumePicker = document.querySelector("[data-volume-picker]")
  volumeToggle = volumePicker ? volumePicker.querySelector("[data-volume-toggle]") : null
  volumeLabel = volumePicker ? volumePicker.querySelector("[data-volume-label]") : null
  volumeMenu = document.querySelector("[data-volume-menu]")
  volumeFooterLabel = document.querySelector("[data-volume-footer]")
  volumeFooterWrap = document.querySelector("[data-volume-footer-wrap]")

  if (!volumePicker || !volumeToggle || !volumeLabel || !volumeMenu) {
    return
  }

  try {
    volumeTagList = await fetchVolumeTags()
  } catch (error) {
    console.error(error)
    return
  }

  if (volumeTagList.length === 0) {
    return
  }

  renderVolumeMenu()
  volumeToggle.addEventListener("click", () => {
    if (volumeMenu.hidden) {
      openVolumeMenu()
    } else {
      closeVolumeMenu()
    }
  })

  volumeMenu.addEventListener("click", (event) => {
    const option = event.target instanceof Element ? event.target.closest("[data-volume-option]") : null

    if (!option) {
      return
    }

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }

    event.preventDefault()
    chooseVolumeOption(option)
  })

  document.addEventListener("click", (event) => {
    if (volumeMenu.hidden) {
      return
    }

    const target = event.target instanceof Element ? event.target : null

    if (target && (target.closest("[data-volume-picker]") || target.closest("[data-volume-menu]"))) {
      return
    }

    closeVolumeMenu()
  })

  document.addEventListener("keydown", (event) => {
    if (volumeMenu.hidden) {
      return
    }

    if (event.key === "Escape") {
      event.preventDefault()
      closeVolumeMenu(true)
      return
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const options = [ ...volumeMenu.querySelectorAll("[data-volume-option]") ]

      if (options.length === 0) {
        return
      }

      const index = options.indexOf(document.activeElement)
      const next = event.key === "ArrowDown"
        ? (index + 1) % options.length
        : (index - 1 + options.length) % options.length

      event.preventDefault()
      options[next].focus()
    }
  })

  window.addEventListener("resize", () => closeVolumeMenu())
  document.addEventListener("scroll", () => closeVolumeMenu(), true)
}
