/* Comments drawer: the "Join the conversation" box below the recipe viewport.
 * It shows the Ghost comment count and lazily mounts Ghost's native comments
 * UI for the active recipe when the drawer is opened. */
const COMMENTS_UI_URL = "https://cdn.jsdelivr.net/ghost/comments-ui@~1.6/umd/comments-ui.min.js"
const TRAILING_SLASH = /\/$/

let commentsBox = null
let commentsToggle = null
let commentsPanel = null
let commentsMount = null
let commentsCountTarget = null
let commentsConfig = null
let commentsActivePostId = ""
let commentsMountedPostId = ""
let commentsCountRequest = 0

function readCommentsConfig() {
  const root = document.documentElement.dataset
  const siteUrl = (root.ghostSite || window.location.origin).replace(TRAILING_SLASH, "")

  return {
    siteUrl,
    apiUrl: root.ghostApi || `${siteUrl}/ghost/api/content/`,
    apiKey: root.ghostKey || "",
    adminUrl: root.ghostAdmin || `${siteUrl}/ghost/`,
    accentColor: root.ghostAccent || "#a65d46",
    commentsAccess: root.commentsAccess || "all",
    siteTitle: root.ghostTitle || document.title,
    locale: document.documentElement.lang || "en"
  }
}

function commentsCountEndpoint() {
  const script = document.querySelector("[data-ghost-comments-counts-api]")

  if (script && script.dataset.ghostCommentsCountsApi) {
    return script.dataset.ghostCommentsCountsApi
  }

  return `${readCommentsConfig().siteUrl}/members/api/comments/counts/`
}

function commentCountLabel(count) {
  return `${count} ${count === 1 ? "comment" : "comments"}`
}

function clearMount() {
  if (commentsMount) {
    commentsMount.replaceChildren()
  }

  commentsMountedPostId = ""
}

function setExpanded(expanded) {
  if (!commentsToggle || !commentsPanel) {
    return
  }

  commentsToggle.setAttribute("aria-expanded", expanded ? "true" : "false")
  commentsPanel.hidden = !expanded

  if (expanded) {
    mountComments()
  }
}

function mountComments() {
  if (!commentsMount || !commentsConfig || !commentsActivePostId || commentsMountedPostId === commentsActivePostId) {
    return
  }

  clearMount()

  const root = document.createElement("div")
  root.id = "ghost-comments-root"

  const script = document.createElement("script")
  script.src = COMMENTS_UI_URL
  script.crossOrigin = "anonymous"
  script.dataset.ghostComments = commentsConfig.siteUrl
  script.dataset.key = commentsConfig.apiKey
  script.dataset.api = commentsConfig.apiUrl
  script.dataset.admin = commentsConfig.adminUrl
  script.dataset.postId = commentsActivePostId
  script.dataset.title = ""
  script.dataset.count = "false"
  script.dataset.colorScheme = "light"
  script.dataset.avatarSaturation = "60"
  script.dataset.accentColor = commentsConfig.accentColor
  script.dataset.commentsEnabled = commentsConfig.commentsAccess
  script.dataset.publication = commentsConfig.siteTitle
  script.dataset.locale = commentsConfig.locale

  commentsMount.append(root, script)
  commentsMountedPostId = commentsActivePostId
}

async function loadCount(postId) {
  commentsCountRequest += 1
  const request = commentsCountRequest

  try {
    const url = new URL(commentsCountEndpoint())
    url.searchParams.set("ids", postId)

    const response = await fetch(url, { headers: { Accept: "application/json" } })

    if (!response.ok) {
      throw new Error(`Comments count request failed (${response.status})`)
    }

    const counts = await response.json()

    if (request !== commentsCountRequest) {
      return
    }

    commentsCountTarget.textContent = commentCountLabel(Number(counts[postId] || 0))
  } catch (error) {
    console.error(error)

    if (request === commentsCountRequest) {
      commentsCountTarget.textContent = ""
    }
  }
}

function resetComments() {
  commentsActivePostId = ""
  commentsCountRequest += 1
  setExpanded(false)
  clearMount()

  if (commentsCountTarget) {
    commentsCountTarget.textContent = ""
  }
}

function availablePostId(article) {
  if (!article || article.dataset.comments !== "true" || !commentsConfig.apiKey) {
    return ""
  }

  return article.dataset.commentId || article.dataset.postId || ""
}

export function initComments() {
  commentsBox = document.querySelector("[data-comments-box]")
  commentsToggle = commentsBox ? commentsBox.querySelector("[data-comments-toggle]") : null
  commentsPanel = commentsBox ? commentsBox.querySelector("[data-comments-panel]") : null
  commentsMount = commentsBox ? commentsBox.querySelector("[data-comments-mount]") : null
  commentsCountTarget = commentsBox ? commentsBox.querySelector("[data-comments-count]") : null

  if (!commentsBox || !commentsToggle || !commentsPanel || !commentsMount || !commentsCountTarget) {
    return
  }

  commentsConfig = readCommentsConfig()

  commentsToggle.addEventListener("click", () => {
    setExpanded(commentsPanel.hidden)
  })

  const article = document.querySelector("[data-recipe], [data-post-view]")

  if (article) {
    syncComments(article)
  }
}

export function syncComments(article) {
  if (!commentsBox) {
    return
  }

  const postId = availablePostId(article)

  if (!postId) {
    hideComments()
    return
  }

  if (postId !== commentsActivePostId) {
    resetComments()
    commentsActivePostId = postId
  }

  commentsBox.hidden = false
  loadCount(postId)
}

export function hideComments() {
  if (!commentsBox) {
    return
  }

  resetComments()
  commentsBox.hidden = true
}
