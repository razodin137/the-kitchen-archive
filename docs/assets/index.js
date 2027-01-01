/* Bundled theme script (generated from assets/js/*.js). */

/* api.js */
/* Content API helpers shared by the archive, search and inline recipe loader. */
const LEADING_SLASH = /^\//

function readGhostConfig() {
  const root = document.documentElement
  const siteUrl = root.dataset.ghostSite || window.location.origin
  const apiUrl = root.dataset.ghostApi || new URL("/ghost/api/content/", siteUrl).href
  const apiKey = root.dataset.ghostKey || ""
  return { siteUrl, apiUrl, apiKey }
}

function apiEndpoint(path, params = {}) {
  const { apiUrl, apiKey } = readGhostConfig()
  const url = new URL(path.replace(LEADING_SLASH, ""), apiUrl)
  url.searchParams.set("key", apiKey)

  for (const [ key, value ] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, value)
    }
  }

  return url
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } })

  if (!response.ok) {
    throw new Error(`Ghost Content API request failed (${response.status})`)
  }

  return response.json()
}

function parseSlugList(raw) {
  return (raw || "").split(",").map((slug) => slug.trim()).filter(Boolean)
}

function sortBySlugs(tags, slugs) {
  if (slugs.length === 0) {
    return tags
  }

  const order = new Map(slugs.map((slug, index) => [ slug, index ]))

  return tags.toSorted((a, b) => {
    const aIndex = order.has(a.slug) ? order.get(a.slug) : slugs.length
    const bIndex = order.has(b.slug) ? order.get(b.slug) : slugs.length
    return aIndex - bIndex
  })
}

function staticArchive() {
  return window.KITCHEN_ARCHIVE_DATA || null
}

function volumeTagSlugs() {
  const archive = staticArchive()

  if (archive && Array.isArray(archive.volumeTags)) {
    return archive.volumeTags.map((tag) => tag.slug).filter(Boolean)
  }

  return parseSlugList(document.documentElement.dataset.volumeTags)
}

function categoryTagSlugs() {
  const volumes = new Set(volumeTagSlugs())
  return parseSlugList(document.documentElement.dataset.categoryTags)
    .filter((slug) => !volumes.has(slug))
}

function recipeTagSlugs() {
  const archive = staticArchive()

  if (archive && Array.isArray(archive.recipeTags)) {
    return archive.recipeTags.filter(Boolean)
  }

  return parseSlugList(document.documentElement.dataset.recipeTags)
}

function postTagSlugs(post) {
  return (post && post.tags ? post.tags : []).map((tag) => tag.slug).filter(Boolean)
}

function isRecipePost(post) {
  if (post && typeof post.recipe === "boolean") {
    return post.recipe
  }

  const recipeSlugs = recipeTagSlugs()
  const tagSlugs = postTagSlugs(post)

  return recipeSlugs.some((slug) => tagSlugs.includes(slug))
}

function volumeSlugsForPost(post, volumeSlugs) {
  const volumes = new Set(volumeSlugs)

  return postTagSlugs(post).filter((slug) => volumes.has(slug))
}

function isPostInVolume(post) {
  return volumeSlugsForPost(post, volumeTagSlugs()).length > 0
}

function categoryTagForPost(post) {
  const volumes = new Set(volumeTagSlugs())
  const recipeSlugs = new Set(recipeTagSlugs())
  const tags = (post && post.tags ? post.tags : []).filter((tag) => {
    return tag.visibility !== "internal" && !volumes.has(tag.slug) && !recipeSlugs.has(tag.slug)
  })

  if (post && post.primary_tag && tags.some((tag) => tag.slug === post.primary_tag.slug)) {
    return tags.find((tag) => tag.slug === post.primary_tag.slug)
  }

  return tags[0] || null
}

function categoryLabel(tag) {
  if (!tag) {
    return ""
  }

  return tag.name || ""
}

let categoryTagsCache = null
let volumeTagsCache = null

function fetchCategoryTags() {
  if (categoryTagsCache) {
    return categoryTagsCache
  }

  categoryTagsCache = (async () => {
    const archive = staticArchive()
    const volumeSlugs = new Set(volumeTagSlugs())
    const configured = categoryTagSlugs()

    if (archive) {
      const tags = (archive.tags || []).filter((tag) => !volumeSlugs.has(tag.slug))
      return sortBySlugs(tags, configured)
    }

    const params = { limit: "all", include: "count.posts", order: "created_at asc" }
    params.filter = configured.length > 0 ? `slug:[${configured.join(",")}]` : "visibility:public"
    const data = await fetchJson(apiEndpoint("tags/", params))
    const tags = (data.tags || []).filter((tag) => {
      return !volumeSlugs.has(tag.slug) && tag.visibility !== "internal"
    })

    return configured.length > 0 ? sortBySlugs(tags, configured) : tags
  })()

  return categoryTagsCache
}

function fetchVolumeTags() {
  if (volumeTagsCache) {
    return volumeTagsCache
  }

  volumeTagsCache = (async () => {
    const archive = staticArchive()
    const slugs = volumeTagSlugs()

    if (archive) {
      return sortBySlugs(archive.volumeTags || [], slugs)
    }

    if (slugs.length === 0) {
      return []
    }

    const data = await fetchJson(apiEndpoint("tags/", {
      filter: `slug:[${slugs.join(",")}]`,
      limit: "all",
      include: "count.posts"
    }))

    return sortBySlugs(data.tags || [], slugs)
  })()

  return volumeTagsCache
}

async function fetchVolumePosts(slug) {
  const archive = staticArchive()

  if (archive) {
    return (archive.posts || []).filter((post) => (post.tags || []).some((tag) => tag.slug === slug))
  }

  const data = await fetchJson(apiEndpoint("posts/", {
    filter: `tag:${slug}`,
    limit: "all",
    include: "tags,authors",
    formats: "html",
    order: "published_at desc"
  }))

  return data.posts || []
}

async function fetchVolumeArchivePosts(slug) {
  const posts = await fetchVolumePosts(slug)

  return posts.filter((post) => isPostInVolume(post))
}

async function fetchPostsForTag(slug) {
  const archive = staticArchive()

  if (archive) {
    return (archive.posts || []).filter((post) => (post.tags || []).some((tag) => tag.slug === slug))
  }

  const data = await fetchJson(apiEndpoint("posts/", {
    filter: `tag:${slug}`,
    limit: "all",
    include: "tags,authors",
    formats: "html",
    order: "published_at desc"
  }))
  return data.posts || []
}

async function fetchTagBySlug(slug) {
  const archive = staticArchive()

  if (archive) {
    return [ ...(archive.tags || []), ...(archive.volumeTags || []) ].find((tag) => tag.slug === slug) || null
  }

  const data = await fetchJson(apiEndpoint("tags/", {
    filter: `slug:${slug}`,
    limit: "1",
    include: "count.posts"
  }))

  return data.tags && data.tags[0] ? data.tags[0] : null
}

async function fetchSearchIndex() {
  const archive = staticArchive()

  if (archive) {
    const posts = (archive.posts || []).map((post) => ({
      id: post.id || post.slug,
      slug: post.slug,
      title: post.title,
      excerpt: post.custom_excerpt || stripHtml(post.html).slice(0, 160),
      url: post.url
    }))
    const tags = [ ...(archive.tags || []), ...(archive.volumeTags || []) ].map((tag) => ({
      id: tag.id || tag.slug,
      slug: tag.slug,
      name: tag.name,
      url: tag.url || `?volume=${encodeURIComponent(tag.slug)}`
    }))

    return { posts, tags, authors: [] }
  }

  const [ postsData, tagsData, authorsData ] = await Promise.all([
    fetchJson(apiEndpoint("search-index/posts/")),
    fetchJson(apiEndpoint("search-index/tags/")),
    fetchJson(apiEndpoint("search-index/authors/"))
  ])

  return {
    posts: postsData.posts || [],
    tags: tagsData.tags || [],
    authors: authorsData.authors || []
  }
}

async function fetchPostBySlug(slug) {
  const archive = staticArchive()

  if (archive) {
    return (archive.posts || []).find((post) => post.slug === slug) || null
  }

  const data = await fetchJson(apiEndpoint(`posts/slug/${slug}/`, {
    include: "tags,authors",
    formats: "html"
  }))
  return data.posts && data.posts[0] ? data.posts[0] : null
}

function stripHtml(html) {
  const template = document.createElement("template")
  template.innerHTML = html || ""
  return (template.content.textContent || "").replace(/\s+/g, " ").trim()
}

/* render.js */
/* DOM builders for the pieces rendered inline from Content API responses. */
function element(tag, className, text) {
  const node = document.createElement(tag)

  if (className) {
    node.className = className
  }

  if (text !== undefined && text !== null) {
    node.textContent = text
  }

  return node
}

function recipeCategory(post) {
  return categoryTagForPost(post) || (post.tags && post.tags[0] ? post.tags[0] : null)
}

/* The show_authors theme setting arrives as a data attribute; a missing
 * attribute (static export) keeps the default-on behaviour. */
function authorsEnabled() {
  return document.documentElement.dataset.showAuthors !== "false"
}

function datesEnabled() {
  return document.documentElement.dataset.showDate !== "false"
}

function featureImagesEnabled() {
  return document.documentElement.dataset.showFeatureImage !== "false"
}

function shareEnabled() {
  return document.documentElement.dataset.showShare !== "false"
}

function renderPostShare(post) {
  const share = element("div", "post-share")
  share.dataset.postShare = ""
  share.dataset.shareUrl = post.url || ""
  share.dataset.shareTitle = post.title || ""

  const toggle = element("button", "post-share-button", "Share")
  toggle.type = "button"
  toggle.dataset.shareToggle = ""
  toggle.setAttribute("aria-expanded", "false")
  toggle.setAttribute("aria-haspopup", "true")

  const copy = element("button", "post-share-button", "Copy link")
  copy.type = "button"
  copy.dataset.copyLink = ""

  const menu = element("div", "post-share-menu")
  menu.dataset.shareMenu = ""
  menu.hidden = true

  const networks = [
    [ "x", "X / Twitter", true ],
    [ "facebook", "Facebook", true ],
    [ "linkedin", "LinkedIn", true ],
    [ "threads", "Threads", true ],
    [ "email", "Email", false ]
  ]

  networks.forEach(([ network, label, external ]) => {
    const link = element("a", "", label)
    link.href = "#"
    link.dataset.shareNetwork = network

    if (external) {
      link.target = "_blank"
      link.rel = "noopener noreferrer"
    }

    menu.append(link)
  })

  share.append(toggle, copy, menu)
  return share
}

function renderRecipeMetaRow(post, category) {
  if (!category || category.visibility === "internal") {
    return null
  }

  const row = element("div", "default-post-meta recipe-meta-row")
  row.dataset.recipeCategoryRow = ""
  const link = element("a", "default-post-meta-item", category.name)
  const isStatic = !!window.KITCHEN_ARCHIVE_DATA

  link.href = isStatic
    ? `?category=${encodeURIComponent(category.slug)}`
    : (category.url || `/tag/${encodeURIComponent(category.slug)}/`)
  link.dataset.tagSlug = category.slug
  row.append(link)

  return row
}

function formatPublishedDate(value) {
  const date = new Date(value)

  if (!value || Number.isNaN(date.getTime())) {
    return ""
  }

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC"
  }).format(date)
}

function appendPostDate(container, post) {
  const label = formatPublishedDate(post.published_at)

  if (!datesEnabled() || !label) {
    return
  }

  const wrapper = element("p", "post-date recipe-date")
  const time = element("time", "", label)
  time.dateTime = new Date(post.published_at).toISOString().slice(0, 10)
  wrapper.append(time)
  container.append(wrapper)
}

function appendPostByline(container, post, className) {
  const authors = post.authors || []

  if (!authorsEnabled() || authors.length === 0) {
    return
  }

  const byline = element("p", className)
  byline.append(element("span", "post-byline-label", "by"), " ")

  authors.forEach((author, index) => {
    if (index > 0) {
      byline.append(", ")
    }

    if (author.url) {
      const link = element("a", "", author.name)
      link.href = author.url
      byline.append(link)
    } else {
      byline.append(author.name)
    }
  })

  container.append(byline)
}

/* Build the same markup as partials/recipe.hbs, then split the Ghost body
 * into the artifact's Ingredients and Preparation columns. */
function renderRecipeElement(post) {
  const article = element("article", "recipe-article")
  article.id = "recipe-view"
  article.dataset.recipe = ""
  article.dataset.recipeSlug = post.slug
  article.dataset.postId = post.id || ""
  article.dataset.commentId = post.comment_id || ""
  article.dataset.tagSlugs = (post.tags || []).map((tag) => tag.slug).join(" ")

  if (post.comments) {
    article.dataset.comments = "true"
  }

  const category = recipeCategory(post)

  if (category) {
    article.dataset.categorySlug = category.slug
  }

  if (featureImagesEnabled()) {
    if (post.feature_image) {
      const image = element("img", "recipe-hero")
      image.src = post.feature_image
      image.alt = post.feature_image_alt || post.title
      article.append(image)
    } else {
      const plate = element("div", "recipe-hero recipe-hero--plate", post.title)
      plate.setAttribute("aria-hidden", "true")
      article.append(plate)
    }
  }

  const body = element("div", "recipe-body")
  const left = element("div", "left-col")
  const meta = element("div", "recipe-meta")
  const title = element("div", "recipe-title")
  title.append(element("h2", "", post.title))
  appendPostDate(title, post)
  meta.append(title)
  appendPostByline(meta, post, "post-byline recipe-author")
  left.append(meta)

  const recipeMeta = renderRecipeMetaRow(post, category)

  if (recipeMeta) {
    left.append(recipeMeta)
  }

  if (shareEnabled()) {
    left.append(renderPostShare(post))
  }

  const ingredients = element("div")
  ingredients.dataset.recipeIngredients = ""
  left.append(ingredients)

  const method = element("div", "right-col method-box")
  method.dataset.recipeMethod = ""

  const content = element("div")
  content.dataset.recipeContent = ""
  content.innerHTML = post.html || ""
  method.append(content)

  body.append(left, method)
  article.append(body)
  splitRecipeContent(article)

  return article
}

function renderDefaultPostHeader(post) {
  const header = element("div", "default-post-header")
  const title = element("h1", "", post.title)
  header.append(title)

  if (authorsEnabled()) {
    const authors = post.authors || []

    if (authors.length > 0) {
      const byline = element("p", "post-byline default-post-byline")
      byline.append(element("span", "post-byline-label", "by"), " ")

      authors.forEach((author, index) => {
        if (index > 0) {
          byline.append(", ")
        }

        if (author.url) {
          const link = element("a", "", author.name)
          link.href = author.url
          byline.append(link)
        } else {
          byline.append(author.name)
        }
      })

      header.append(byline)
    }
  }

  const meta = element("div", "default-post-meta")

  if (datesEnabled()) {
    const label = formatPublishedDate(post.published_at)
    const time = element("time", "default-post-meta-item", label)

    time.dateTime = new Date(post.published_at).toISOString().slice(0, 10)
    meta.append(time)
  }

  const volumeSlugs = new Set(volumeTagSlugs())

  for (const tag of post.tags || []) {
    if (tag.visibility !== "internal" && !volumeSlugs.has(tag.slug)) {
      const link = element("a", "default-post-meta-item", tag.name)
      link.href = tag.url || `/tag/${encodeURIComponent(tag.slug)}/`
      meta.append(link)
    }
  }

  if (meta.childElementCount > 0) {
    header.append(meta)
  }

  if (shareEnabled()) {
    header.append(renderPostShare(post))
  }

  return header
}

function renderDefaultPostBody(post) {
  const body = element("div", "default-post-body")

  if (post.html) {
    body.innerHTML = post.html
  } else if (post.access === false) {
    const gate = element("p", "default-post-gate", "This post is for subscribers only.")
    body.append(gate)
  }

  return body
}

/* Build the same markup as partials/post-default.hbs inside the archive
 * viewport, so prose posts in a volume keep their editorial layout instead
 * of being squeezed into the recipe grid. */
function renderDefaultPostElement(post) {
  const article = element("article", "default-post")
  article.dataset.postView = ""
  article.dataset.postSlug = post.slug
  article.dataset.postId = post.id || ""
  article.dataset.commentId = post.comment_id || ""
  article.dataset.tagSlugs = (post.tags || []).map((tag) => tag.slug).join(" ")

  if (post.comments) {
    article.dataset.comments = "true"
  }

  if (featureImagesEnabled() && post.feature_image) {
    const figure = element("figure", "default-post-hero")
    const image = element("img")
    image.src = post.feature_image
    image.alt = post.feature_image_alt || post.title
    figure.append(image)
    article.append(figure)
  }

  article.append(renderDefaultPostHeader(post), renderDefaultPostBody(post))
  return article
}

function renderSearchResultElement({ title, meta, url }, index = 0) {
  const link = element("a", "result-item")
  link.href = url
  link.setAttribute("role", "listitem")
  link.style.animationDelay = `${index * 0.05}s`
  link.append(
    element("span", "title", title),
    element("span", "meta", meta)
  )

  return link
}

function renderResultElement(post, index = 0, options = {}) {
  const link = element("a", "result-item")
  link.href = post.url
  link.dataset.resultSlug = post.slug
  link.setAttribute("role", "listitem")
  link.style.animationDelay = `${index * 0.05}s`

  const category = post.categoryLabel || categoryLabel(recipeCategory(post))
  const volumeLabel = options.showVolume === false ? "" : post.volumeLabel
  const categoryMeta = options.showCategory === false ? "" : category
  const meta = [ volumeLabel, categoryMeta, post.custom_excerpt ].filter(Boolean).join(" // ")

  link.append(
    element("span", "title", post.title),
    element("span", "meta", meta)
  )

  return link
}

/* comments.js */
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

function initComments() {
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

function syncComments(article) {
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

function hideComments() {
  if (!commentsBox) {
    return
  }

  resetComments()
  commentsBox.hidden = true
}

/* volumes.js */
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

function getActiveVolume() {
  return activeVolumeTag
}

function setActiveVolume(volume, options = {}) {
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

async function initVolumes() {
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

/* recipe.js */
/* Split Ghost recipe content into the artifact's two columns:
 * Ingredients (a plain list) and Preparation (paragraphs). */
const INGREDIENTS_HEADING = /^ingredients?$/i
const METHOD_HEADING = /^(preparation|method|directions|instructions)$/i
const HEADING_TAG = /^H[1-6]$/

function headingText(node) {
  if (node && HEADING_TAG.test(node.tagName)) {
    return node.textContent.trim()
  }

  return ""
}

function ingredientItems(list) {
  const items = []

  if (!list) {
    return items
  }

  for (const source of list.querySelectorAll(":scope > li")) {
    const item = document.createElement("li")
    const paragraph = source.children.length === 1 && source.firstElementChild.tagName === "P" ? source.firstElementChild : null

    if (paragraph) {
      while (paragraph.firstChild) {
        item.append(paragraph.firstChild)
      }
    } else {
      while (source.firstChild) {
        item.append(source.firstChild)
      }
    }

    items.push(item)
  }

  return items
}

function splitRecipeContent(article) {
  if (article.dataset.enhanced === "true") {
    return
  }

  article.dataset.enhanced = "true"

  const content = article.querySelector("[data-recipe-content]")
  const ingredientsTarget = article.querySelector("[data-recipe-ingredients]")
  const methodBox = article.querySelector("[data-recipe-method]")

  if (!content || !ingredientsTarget || !methodBox) {
    return
  }

  const nodes = [ ...content.childNodes ]
  const methodIndex = nodes.findIndex((node) => METHOD_HEADING.test(headingText(node)))
  const ingredientIndex = nodes.findIndex((node) => INGREDIENTS_HEADING.test(headingText(node)))

  if (methodIndex === -1 || ingredientIndex === -1 || ingredientIndex > methodIndex) {
    article.classList.add("recipe--prose")
    return
  }

  const ingredientNodes = nodes.slice(ingredientIndex + 1, methodIndex)
  const methodNodes = nodes.slice(methodIndex + 1)
  const list = ingredientNodes.find((node) => node.nodeType === 1 && (node.tagName === "UL" || node.tagName === "OL"))

  const box = document.createElement("div")
  box.className = "ingredients-box"

  const ingredientsTitle = document.createElement("h3")
  ingredientsTitle.textContent = "Ingredients"

  const ingredientList = document.createElement("ul")
  ingredientList.className = "ing-list"
  ingredientList.append(...ingredientItems(list))

  box.append(ingredientsTitle, ingredientList)
  ingredientsTarget.replaceChildren(box)

  const methodTitle = document.createElement("h3")
  methodTitle.textContent = "Preparation"

  const methodText = document.createElement("div")
  methodText.className = "method-text"

  for (const node of methodNodes) {
    methodText.append(node.cloneNode(true))
  }

  methodBox.replaceChildren(methodTitle, methodText)
}

function filterRecipeCategoryRow(article) {
  const row = article.querySelector("[data-recipe-category-row]")

  if (!row) {
    return
  }

  const volumeSlugs = new Set(
    (document.documentElement.dataset.volumeTags || "")
      .split(",")
      .map((slug) => slug.trim())
      .filter(Boolean)
  )

  for (const link of [ ...row.querySelectorAll("[data-tag-slug]") ]) {
    if (volumeSlugs.has(link.dataset.tagSlug)) {
      link.remove()
    }
  }
}

function initRecipe() {
  document.querySelectorAll("[data-recipe]").forEach((article) => {
    splitRecipeContent(article)
    filterRecipeCategoryRow(article)
  })
}

/* search.js */
function searchCategory(post, categoryBySlug, volumeSlugs) {
  if (post.primary_tag && !volumeSlugs.has(post.primary_tag.slug)) {
    const primary = categoryBySlug.get(post.primary_tag.slug)

    if (primary) {
      return primary
    }
  }

  for (const tag of post.tags || []) {
    if (!volumeSlugs.has(tag.slug) && categoryBySlug.has(tag.slug)) {
      return categoryBySlug.get(tag.slug)
    }
  }

  return null
}

const SEARCH_DIACRITICS = /[\u0300-\u036F]/g
const SEARCH_WHITESPACE = /\s+/

function normalizeSearchText(value) {
  return (value || "").toLowerCase().normalize("NFKD").replace(SEARCH_DIACRITICS, "")
}

function searchScore(item, query) {
  const title = normalizeSearchText(item.title || item.name || "")

  if (title === query) {
    return 3
  }

  if (title.startsWith(query)) {
    return 2
  }

  return title.includes(query) ? 1 : 0
}

function matchSearchItems(items, terms, query) {
  return items
    .filter((item) => terms.every((term) => item.searchText.includes(term)))
    .toSorted((a, b) => searchScore(b, query) - searchScore(a, query))
    .slice(0, 40)
}

/* Search and Index modals, populated from the Ghost Content API. */
function initSearch() {
  const searchModal = document.getElementById("search-modal")
  const indexModal = document.getElementById("index-modal")

  if (!searchModal || !indexModal) {
    return
  }

  const searchInput = document.getElementById("search-input")
  const searchResults = document.getElementById("search-results")
  const indexResults = document.getElementById("index-results")
  const indexModalTitle = document.getElementById("index-modal-title")
  const state = { posts: [], categoryTags: [], volumes: [], loaded: false, loading: null, search: null, searchLoading: null, returnFocus: null }
  let activeModal = null

  async function ensureIndex() {
    if (state.loaded) {
      return state.posts
    }

    if (state.loading) {
      return state.loading
    }

    state.loading = (async () => {
      const tags = await fetchCategoryTags()
      const volumes = await fetchVolumeTags()
      const posts = []
      const seen = new Set()
      state.categoryTags = tags
      state.volumes = volumes

      if (volumes.length > 0) {
        const categoryBySlug = new Map(tags.map((tag) => [ tag.slug, tag ]))
        const volumeSlugs = new Set(volumes.map((volume) => volume.slug))

        for (const volume of volumes) {
          const volumePosts = await fetchVolumePosts(volume.slug)

          for (const post of volumePosts) {
            if (!seen.has(post.slug)) {
              const category = searchCategory(post, categoryBySlug, volumeSlugs)

              seen.add(post.slug)
              post.categoryLabel = category ? categoryLabel(category) : "Uncategorized"
              post.categorySlug = category ? category.slug : ""
              post.volumeLabel = volume.name
              post.volumeSlug = volume.slug
              post.searchText = `${post.title} ${post.custom_excerpt || ""} ${volume.name} ${post.categoryLabel} ${stripHtml(post.html)}`.toLowerCase()
              posts.push(post)
            }
          }
        }
      } else {
        for (const tag of tags) {
          const tagPosts = await fetchPostsForTag(tag.slug)

          for (const post of tagPosts) {
            if (!seen.has(post.slug)) {
              seen.add(post.slug)
              post.categoryLabel = categoryLabel(tag)
              post.categorySlug = tag.slug
              post.searchText = `${post.title} ${post.custom_excerpt || ""} ${tag.name} ${stripHtml(post.html)}`.toLowerCase()
              posts.push(post)
            }
          }
        }
      }

      state.posts = posts
      state.loaded = true
      state.loading = null
      return posts
    })().catch((error) => {
      state.loading = null
      throw error
    })

    return state.loading
  }

  async function ensureSearchIndex() {
    if (state.search) {
      return state.search
    }

    if (state.searchLoading) {
      return state.searchLoading
    }

    state.searchLoading = ensureIndex().then(() => fetchSearchIndex()).then((index) => {
      const volumeSlugs = new Set(state.volumes.map((volume) => volume.slug))
      const search = {
        posts: index.posts.map((post) => ({
          ...post,
          searchText: normalizeSearchText(`${post.title} ${post.excerpt || ""}`)
        })),
        tags: index.tags
          .filter((tag) => !volumeSlugs.has(tag.slug))
          .map((tag) => ({
            ...tag,
            searchText: normalizeSearchText(tag.name)
          })),
        authors: index.authors.map((author) => ({
          ...author,
          searchText: normalizeSearchText(author.name)
        }))
      }

      state.search = search
      state.searchLoading = null
      return search
    }).catch((error) => {
      state.searchLoading = null
      throw error
    })

    return state.searchLoading
  }

  function appendSearchGroup(heading, items, renderItem, startIndex) {
    if (items.length === 0) {
      return startIndex
    }

    const group = element("section", "index-group")
    const list = element("div", "index-group-list")
    list.setAttribute("role", "list")
    group.append(element("h3", "index-group-heading", heading), list)
    let nextIndex = startIndex

    for (const item of items) {
      list.append(renderItem(item, nextIndex))
      nextIndex += 1
    }

    searchResults.append(group)
    return nextIndex
  }

  function renderSearchResults(query) {
    searchResults.replaceChildren()

    const normalized = normalizeSearchText(query.trim())
    const terms = normalized.split(SEARCH_WHITESPACE).filter(Boolean)

    if (normalized.length < 2 || !state.search || terms.length === 0) {
      return
    }

    let itemIndex = 0
    const posts = matchSearchItems(state.search.posts, terms, normalized)
    const tags = matchSearchItems(state.search.tags, terms, normalized)
    const authors = matchSearchItems(state.search.authors, terms, normalized)

    itemIndex = appendSearchGroup("Archives", posts, (post, index) => {
      return renderSearchResultElement({
        title: post.title,
        meta: post.excerpt || "Archive",
        url: post.url
      }, index)
    }, itemIndex)

    itemIndex = appendSearchGroup("Categories", tags, (tag, index) => {
      return renderSearchResultElement({
        title: tag.name,
        meta: "Category",
        url: categoryUrl(tag)
      }, index)
    }, itemIndex)

    appendSearchGroup("Authors", authors, (author, index) => {
      return renderSearchResultElement({
        title: author.name,
        meta: "Author",
        url: author.url
      }, index)
    }, itemIndex)
  }

  function orderedIndexPosts(volume) {
    const categoryOrder = new Map(state.categoryTags.map((tag, index) => [ tag.slug, index ]))
    const volumeOrder = new Map(state.volumes.map((tag, index) => [ tag.slug, index ]))
    const posts = volume
      ? state.posts.filter((post) => post.volumeSlug === volume.slug)
      : state.posts

    return posts.toSorted((a, b) => {
      const aCategory = categoryOrder.has(a.categorySlug) ? categoryOrder.get(a.categorySlug) : state.categoryTags.length
      const bCategory = categoryOrder.has(b.categorySlug) ? categoryOrder.get(b.categorySlug) : state.categoryTags.length

      if (aCategory !== bCategory) {
        return aCategory - bCategory
      }

      if (!volume) {
        const aVolume = volumeOrder.has(a.volumeSlug) ? volumeOrder.get(a.volumeSlug) : state.volumes.length
        const bVolume = volumeOrder.has(b.volumeSlug) ? volumeOrder.get(b.volumeSlug) : state.volumes.length

        return aVolume - bVolume
      }

      return 0
    })
  }

  function renderIndex(volume) {
    indexResults.replaceChildren()

    const posts = orderedIndexPosts(volume)
    let categorySlug = null
    let lastVolumeSlug = null
    let groupList = null
    let itemIndex = 0

    posts.forEach((post) => {
      if (post.categorySlug !== categorySlug || post.volumeSlug !== lastVolumeSlug) {
        categorySlug = post.categorySlug
        lastVolumeSlug = post.volumeSlug
        const group = element("section", "index-group")
        groupList = element("div", "index-group-list")
        groupList.setAttribute("role", "list")
        const heading = volume
          ? post.categoryLabel
          : [ post.categoryLabel, post.volumeLabel ].filter(Boolean).join(" // ")
        group.append(element("h3", "index-group-heading", heading), groupList)
        indexResults.append(group)
      }

      groupList.append(renderResultElement(post, itemIndex, { showVolume: !volume, showCategory: false }))
      itemIndex += 1
    })
  }

  function openModal(modal) {
    state.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null

    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
      overlay.classList.remove("open")
      overlay.setAttribute("aria-hidden", "true")
    })

    modal.classList.add("open")
    modal.setAttribute("aria-hidden", "false")
    activeModal = modal
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
      overlay.classList.remove("open")
      overlay.setAttribute("aria-hidden", "true")
    })

    activeModal = null

    if (state.returnFocus && document.contains(state.returnFocus)) {
      state.returnFocus.focus({ preventScroll: true })
    }

    state.returnFocus = null
  }

  function categoryUrl(tag) {
    if (!tag.slug) {
      return tag.url
    }

    if (window.KITCHEN_ARCHIVE_DATA) {
      return `?category=${encodeURIComponent(tag.slug)}`
    }

    return `/tag/${encodeURIComponent(tag.slug)}/`
  }

  async function openSearch() {
    openModal(searchModal)
    searchInput?.focus()

    try {
      await ensureSearchIndex()

      if (searchInput && searchInput.value.trim().length >= 2) {
        renderSearchResults(searchInput.value)
      }
    } catch (error) {
      console.error(error)
    }
  }

  async function openFullIndex() {
    openModal(indexModal)
    indexModal.querySelector("[data-close-modals]")?.focus()

    const volume = document.querySelector("[data-home-hero]") ? null : getActiveVolume()

    if (indexModalTitle) {
      indexModalTitle.textContent = volume ? `Index - ${volume.name}` : "Recipes Index"
    }

    try {
      await ensureIndex()
      renderIndex(volume)
    } catch (error) {
      console.error(error)
    }
  }

  searchInput?.addEventListener("input", async () => {
    if (!state.search) {
      try {
        await ensureSearchIndex()
      } catch (error) {
        console.error(error)
        return
      }
    }

    renderSearchResults(searchInput.value)
  })

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null

    if (!target) {
      return
    }

    if (target.closest("[data-open-search]")) {
      event.preventDefault()
      openSearch()
      return
    }

    if (target.closest("[data-open-index]")) {
      event.preventDefault()
      openFullIndex()
      return
    }

    if (target.closest("[data-close-modals]")) {
      closeAllModals()
      return
    }

    const result = target.closest(".modal-overlay .result-item")

    if (!result) {
      return
    }

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }

    const slug = result.dataset.resultSlug

    if (!slug) {
      return
    }

    if (!document.querySelector("[data-archive]")) {
      return
    }

    event.preventDefault()
    closeAllModals()
    document.dispatchEvent(new CustomEvent("archive:open-recipe", { detail: { slug } }))
  })

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeModal) {
      closeAllModals()
      return
    }

    if (event.key === "Tab" && activeModal) {
      const items = [ ...activeModal.querySelectorAll("a[href], button:not([disabled]), input:not([disabled])") ]
        .filter((node) => node.offsetParent !== null || node === document.activeElement)

      if (items.length === 0) {
        return
      }

      const first = items[0]
      const last = items.at(-1)

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }

      return
    }

    const { target } = event
    const typing = target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)

    if (typing) {
      return
    }

    if (event.key === "/" || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k")) {
      event.preventDefault()
      openSearch()
    }
  })
}

/* share.js */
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

function initShare() {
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

/* archive.js */
/* Artifact behaviour: category tabs swap the marquee and, when a volume is
 * active, both the tabs and marquee are scoped to that volume's posts;
 * clicking a marquee item opens that recipe in the paper viewport after a
 * short fade. */
const LOAD_DELAY = 300
const CROSSFADE_MS = 360
const TAG_PATH = /^\/tag\/([^/]+)\/?$/
const WHITESPACE = /\s+/

function markLeaving(article) {
  if (!article) {
    return
  }

  article.classList.remove("active")
  article.classList.add("is-leaving")
  window.setTimeout(() => {
    article.remove()
  }, CROSSFADE_MS)
}

function swapRecipe(viewport, article) {
  const previous = [ ...viewport.querySelectorAll(".recipe-article:not(.is-leaving), .default-post:not(.is-leaving)") ]

  article.classList.add("is-entering")
  viewport.append(article)

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      article.classList.add("active")
      article.classList.remove("is-entering")

      for (const item of previous) {
        if (item !== article) {
          markLeaving(item)
        }
      }
    })
  })
}

function renderPostElement(post) {
  return isRecipePost(post) ? renderRecipeElement(post) : renderDefaultPostElement(post)
}

function markTabs(tabs, slug) {
  for (const tab of tabs) {
    const isActive = tab.dataset.slug === slug
    tab.classList.toggle("active", isActive)

    if (isActive) {
      tab.setAttribute("aria-current", "true")
    } else {
      tab.removeAttribute("aria-current")
    }
  }
}

function postViewArticle(root = document) {
  return root.querySelector("[data-recipe], [data-post-view]")
}

function articleSlug(article) {
  return article ? article.dataset.recipeSlug || article.dataset.postSlug || "" : ""
}

function staticTabSlug() {
  const page = document.querySelector("[data-recipe-page]")
  const article = postViewArticle()

  if (page && page.dataset.activeCategory) {
    return page.dataset.activeCategory
  }

  if (article && article.dataset.categorySlug) {
    return article.dataset.categorySlug
  }

  const match = window.location.pathname.match(TAG_PATH)
  return match ? decodeURIComponent(match[1]) : ""
}

function archiveUrl({ category, recipe }) {
  const url = new URL(window.location.href)
  url.search = ""
  url.hash = ""

  if (category) {
    url.searchParams.set("category", category)
  }

  if (recipe) {
    url.searchParams.set("recipe", recipe)
  }

  return url.pathname + url.search
}

function tagSlugFromPath() {
  const match = window.location.pathname.match(TAG_PATH)
  return match ? decodeURIComponent(match[1]) : ""
}

function isStaticSite() {
  return !!window.KITCHEN_ARCHIVE_DATA
}

function queryString(values) {
  const params = new URLSearchParams()

  for (const [ key, value ] of Object.entries(values)) {
    if (value) {
      params.set(key, value)
    }
  }

  const search = params.toString()
  return search ? `?${search}` : ""
}

function tagUrlPath(tag, fallbackSlug) {
  if (tag && tag.url) {
    try {
      return new URL(tag.url, window.location.origin).pathname
    } catch (error) {
      console.warn(error)
    }
  }

  return `/tag/${encodeURIComponent((tag && tag.slug) || fallbackSlug || "")}/`
}

function volumeForPost(post, volumeBySlug) {
  for (const tag of (post && post.tags) || []) {
    if (volumeBySlug.has(tag.slug)) {
      return volumeBySlug.get(tag.slug)
    }
  }

  return null
}

function categoryForPost(post, categoryBySlug, volumeBySlug) {
  if (post && post.primary_tag && !volumeBySlug.has(post.primary_tag.slug)) {
    const primary = categoryBySlug.get(post.primary_tag.slug)

    if (primary) {
      return primary
    }
  }

  for (const tag of (post && post.tags) || []) {
    if (!volumeBySlug.has(tag.slug) && categoryBySlug.has(tag.slug)) {
      return categoryBySlug.get(tag.slug)
    }
  }

  return null
}

const ALL_TAB = { slug: "all", name: "All" }

function presentCategoryTags(categoryTags, posts) {
  const present = new Set()

  for (const post of posts) {
    for (const tag of post.tags || []) {
      present.add(tag.slug)
    }
  }

  return categoryTags.filter((tag) => present.has(tag.slug))
}

function volumeTabs(presentTags) {
  return [ ALL_TAB, ...presentTags ]
}

function postsForCategory(posts, slug) {
  if (slug === ALL_TAB.slug) {
    return posts
  }

  return posts.filter((post) => (post.tags || []).some((tag) => tag.slug === slug))
}

function effectiveCategoryForPost(post, categoryBySlug, volumeBySlug) {
  const category = categoryForPost(post, categoryBySlug, volumeBySlug)
  return category ? category.slug : ""
}

function buildTabs(tabsNav, tags, hrefFor) {
  if (!tabsNav) {
    return []
  }

  const fragment = document.createDocumentFragment()

  for (const tag of tags) {
    const link = element("a", "tab-btn", tag.name)
    link.href = hrefFor(tag)
    link.dataset.categoryTab = ""
    link.dataset.slug = tag.slug
    link.dataset.name = tag.name
    fragment.append(link)
  }

  tabsNav.replaceChildren(fragment)
  tabsNav.hidden = tags.length === 0
  return [ ...tabsNav.querySelectorAll("[data-category-tab]") ]
}

function makeMarqueeLink(post) {
  const link = element("a", "marquee-link", post.title)
  link.href = post.url
  link.dataset.recipeLink = ""
  link.dataset.slug = post.slug
  return link
}

function fillMarquee(viewportTrack, posts) {
  if (!viewportTrack) {
    return
  }

  const fragment = document.createDocumentFragment()

  for (let copy = 0; copy < 3; copy += 1) {
    for (const post of posts) {
      fragment.append(makeMarqueeLink(post))
    }
  }

  viewportTrack.replaceChildren(fragment)
}

function recipeNeighbor(posts, slug, step) {
  if (posts.length === 0) {
    return null
  }

  const index = posts.findIndex((post) => post.slug === slug)

  if (index === -1) {
    return step > 0 ? posts[0] : posts.at(-1)
  }

  if (posts.length === 1) {
    return null
  }

  return posts[(index + step + posts.length) % posts.length]
}

function onArrowNavigation(navigate) {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return
    }

    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return
    }

    const target = event.target instanceof Element ? event.target : null

    if (!target) {
      return
    }

    if (target.isContentEditable || target.closest("input, textarea, select, [contenteditable]")) {
      return
    }

    if (document.querySelector(".modal-overlay.open")) {
      return
    }

    const volumeMenuElement = document.querySelector("[data-volume-menu]")

    if (volumeMenuElement && !volumeMenuElement.hidden) {
      return
    }

    const step = event.key === "ArrowRight" ? 1 : -1

    if (navigate(step)) {
      event.preventDefault()
    }
  })
}

function marqueeRecipeLinks(viewportTrack) {
  if (!viewportTrack) {
    return []
  }

  const posts = []
  const seen = new Set()

  for (const link of viewportTrack.querySelectorAll("[data-recipe-link]")) {
    const { slug } = link.dataset

    if (slug && !seen.has(slug)) {
      seen.add(slug)
      posts.push({ slug, url: link.href })
    }
  }

  return posts
}

function openRecipe(slug) {
  document.dispatchEvent(new CustomEvent("archive:open-recipe", { detail: { slug } }))
}

function initPostPageArrows(posts, slug) {
  if (!slug) {
    return
  }

  onArrowNavigation((step) => {
    const next = recipeNeighbor(posts, slug, step)

    if (!next || !next.url) {
      return false
    }

    window.location.assign(next.url)
    return true
  })
}

function initLegacyPostPage(recipePage, tabs, viewportTrack) {
  const article = postViewArticle(recipePage)

  markTabs(tabs, staticTabSlug())
  initPostPageArrows(marqueeRecipeLinks(viewportTrack), articleSlug(article))
}

function initArchive() {
  const archive = document.querySelector("[data-archive]")
  const recipePage = document.querySelector("[data-recipe-page]")
  const tabsNav = document.querySelector(".category-tabs")
  const viewportTrack = document.querySelector("[data-marquee-track]")
  const tabs = [ ...document.querySelectorAll("[data-category-tab]") ]

  if (!archive && !recipePage) {
    if (document.querySelector("[data-home-hero]")) {
      fetchVolumeTags()
        .then((volumes) => {
          if (volumes[0]) {
            setActiveVolume(null, { background: false, label: "Volumes:" })
          }
        })
        .catch((error) => console.error(error))
    } else {
      setActiveVolume(null)
    }

    return
  }

  fetchVolumeTags()
    .then((volumes) => {
      if (volumes.length === 0) {
        if (archive) {
          initLegacyArchive(archive, tabs)
        } else {
          initLegacyPostPage(recipePage, tabs, viewportTrack)
        }

        return
      }

      if (archive) {
        initVolumeArchiveOrTag(archive, tabsNav, viewportTrack, volumes).catch((error) => console.error(error))
        return
      }

      initVolumePostPage(recipePage, tabsNav, viewportTrack, volumes).catch((error) => console.error(error))
    })
    .catch((error) => console.error(error))
}

function initLegacyArchive(archive, tabs) {
  const viewport = archive
  const viewportTrack = document.querySelector("[data-marquee-track]")
  const emptyView = archive.querySelector("[data-empty]")
  const initialCategory = archive.dataset.category || (tabs[0] ? tabs[0].dataset.slug : "")
  const state = {
    active: initialCategory,
    categoryPosts: new Map(),
    categoryLoads: new Map(),
    postCache: new Map(),
    visibleRecipe: null
  }
  let loadTimer = 0

  function findTab(slug) {
    return tabs.find((tab) => tab.dataset.slug === slug)
  }

  function setActiveTab(tab) {
    if (!tab) {
      return
    }

    state.active = tab.dataset.slug
    archive.dataset.category = tab.dataset.slug
    archive.dataset.categoryName = tab.dataset.name || ""
    markTabs(tabs, tab.dataset.slug)
  }

  function pushState({ category, recipe }) {
    window.history.pushState(
      { view: "archive", category, recipe },
      "",
      archiveUrl({ category, recipe })
    )
  }

  function renderMarquee(posts) {
    fillMarquee(viewportTrack, posts)
  }

  function cachePosts(posts) {
    for (const post of posts) {
      state.postCache.set(post.slug, post)
    }
  }

  async function loadCategory(tab) {
    const { slug } = tab.dataset

    if (state.categoryPosts.has(slug)) {
      return state.categoryPosts.get(slug)
    }

    if (state.categoryLoads.has(slug)) {
      return state.categoryLoads.get(slug)
    }

    const load = fetchPostsForTag(slug)
      .then((posts) => {
        state.categoryPosts.set(slug, posts)
        cachePosts(posts)
        return posts
      })
      .finally(() => state.categoryLoads.delete(slug))

    state.categoryLoads.set(slug, load)
    return load
  }

  async function activateTab(tab, options = {}) {
    setActiveTab(tab)

    let posts

    try {
      posts = await loadCategory(tab)
    } catch (error) {
      console.error(error)
      renderMarquee([])
      return
    }

    renderMarquee(posts)

    if (options.history === "push") {
      pushState({ category: tab.dataset.slug, recipe: state.visibleRecipe })
    }
  }

  function showEmptyState() {
    const current = viewport.querySelector(".recipe-article, .default-post")

    if (current) {
      markLeaving(current)
    }

    if (emptyView) {
      emptyView.hidden = false
    }

    state.visibleRecipe = null
    hideComments()
  }

  async function loadRecipe(slug, options = {}) {
    let post = state.postCache.get(slug)

    if (!post) {
      try {
        post = await fetchPostBySlug(slug)
      } catch (error) {
        console.error(error)
        return
      }
    }

    if (!post) {
      return
    }

    state.postCache.set(post.slug, post)
    state.visibleRecipe = post.slug

    if (emptyView) {
      emptyView.hidden = true
    }

    if (options.history === "push") {
      pushState({ category: state.active, recipe: post.slug })
    }

    window.clearTimeout(loadTimer)
    loadTimer = window.setTimeout(() => {
      const article = renderPostElement(post)

      swapRecipe(viewport, article)
      syncComments(article)
    }, LOAD_DELAY)
  }

  function navigateRecipes(step) {
    const tab = findTab(state.active)

    if (!tab) {
      return false
    }

    const cached = state.categoryPosts.get(tab.dataset.slug)

    if (cached) {
      const next = recipeNeighbor(cached, state.visibleRecipe, step)

      if (next) {
        openRecipe(next.slug)
      }

      return true
    }

    loadCategory(tab)
      .then((posts) => {
        if (state.active !== tab.dataset.slug) {
          return
        }

        const next = recipeNeighbor(posts, state.visibleRecipe, step)

        if (next) {
          openRecipe(next.slug)
        }
      })
      .catch((error) => console.error(error))

    return true
  }

  async function syncFromLocation() {
    const params = new URLSearchParams(window.location.search)
    const requestedCategory = params.get("category")
    const requestedRecipe = params.get("recipe")
    const tab = findTab(requestedCategory) || findTab(initialCategory) || tabs[0]

    if (tab) {
      if (tab.dataset.slug !== state.active) {
        await activateTab(tab, { history: "none" })
      } else {
        setActiveTab(tab)
      }
    }

    if (requestedRecipe) {
      await loadRecipe(requestedRecipe, { history: "none" })
    } else {
      showEmptyState()
    }
  }

  for (const tab of tabs) {
    tab.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return
      }

      event.preventDefault()
      activateTab(tab, { history: "push" })
    })
  }

  viewportTrack?.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("[data-recipe-link]") : null

    if (!link) {
      return
    }

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }

    event.preventDefault()
    document.dispatchEvent(new CustomEvent("archive:open-recipe", { detail: { slug: link.dataset.slug } }))
  })

  viewportTrack?.addEventListener("mouseenter", () => {
    viewportTrack.style.animationPlayState = "paused"
  })

  viewportTrack?.addEventListener("mouseleave", () => {
    viewportTrack.style.animationPlayState = "running"
  })

  document.addEventListener("archive:open-recipe", (event) => {
    const slug = event.detail && event.detail.slug

    if (slug) {
      loadRecipe(slug, { history: "push" })
    }
  })

  window.addEventListener("popstate", () => {
    syncFromLocation().catch((error) => console.error(error))
  })

  onArrowNavigation(navigateRecipes)
  markTabs(tabs, initialCategory)
  syncFromLocation().catch((error) => console.error(error))
}

async function initVolumePostPage(recipePage, tabsNav, viewportTrack, volumes) {
  const categoryTags = await fetchCategoryTags()
  const categoryBySlug = new Map(categoryTags.map((tag) => [ tag.slug, tag ]))
  const volumeBySlug = new Map(volumes.map((volume) => [ volume.slug, volume ]))
  const article = postViewArticle(recipePage)
  const tagSlugs = article ? (article.dataset.tagSlugs || "").split(WHITESPACE).filter(Boolean) : []
  let activeVolume = volumeBySlug.get(tagSlugs.find((slug) => volumeBySlug.has(slug)) || "")
  let activeCategory = tagSlugs.find((slug) => categoryBySlug.has(slug) && !volumeBySlug.has(slug)) || ""

  if (!activeVolume && articleSlug(article)) {
    try {
      const post = await fetchPostBySlug(articleSlug(article))
      const postVolume = volumeForPost(post, volumeBySlug)
      const postCategory = categoryForPost(post, categoryBySlug, volumeBySlug)

      if (postVolume) {
        activeVolume = postVolume
      }

      if (!activeCategory && postCategory) {
        activeCategory = postCategory.slug
      }
    } catch (error) {
      console.error(error)
    }
  }

  if (!activeVolume) {
    [ activeVolume ] = volumes
  }

  setActiveVolume(activeVolume)

  const posts = await fetchVolumeArchivePosts(activeVolume.slug)
  const availableTags = volumeTabs(presentCategoryTags(categoryTags, posts))
  const tabs = buildTabs(tabsNav, availableTags, (tag) => {
    const category = tag.slug === ALL_TAB.slug ? "" : tag.slug

    if (isStaticSite()) {
      return `${window.location.pathname}${queryString({ volume: activeVolume.slug, category: tag.slug })}`
    }

    return `${tagUrlPath(activeVolume, activeVolume.slug)}${queryString({ category })}`
  })

  const categoryPosts = postsForCategory(posts, activeCategory)
  const currentSlug = articleSlug(article)

  markTabs(tabs, activeCategory)
  fillMarquee(viewportTrack, categoryPosts)
  initPostPageArrows(categoryPosts, currentSlug)
}

async function initVolumeArchiveOrTag(archive, tabsNav, viewportTrack, volumes) {
  const pathTag = tagSlugFromPath()
  const isVolumeSlug = volumes.some((volume) => volume.slug === pathTag)

  if (pathTag && !isVolumeSlug) {
    await initTagPage(archive, tabsNav, viewportTrack, volumes, pathTag)
    return
  }

  await initVolumeArchive(archive, tabsNav, viewportTrack, volumes)
}

function collectionMeta(post, activeSlug, volumeBySlug) {
  const volumeNames = []
  const tagNames = []

  for (const tag of post.tags || []) {
    if (tag.slug !== activeSlug) {
      if (volumeBySlug.has(tag.slug)) {
        volumeNames.push(volumeBySlug.get(tag.slug).name)
      } else {
        tagNames.push(tag.name)
      }
    }
  }

  return [ ...volumeNames, ...tagNames ].join(" // ")
}

function renderTagCard(post, activeSlug, volumeBySlug) {
  const card = element("a", "tag-card")
  card.href = post.url

  const frame = element("div", "tag-card-frame")

  if (post.feature_image) {
    const image = element("img")
    image.src = post.feature_image
    image.alt = post.feature_image_alt || post.title
    image.loading = "lazy"
    frame.append(image)
  } else {
    frame.classList.add("tag-card-frame--plate")
    frame.setAttribute("aria-hidden", "true")
    frame.textContent = post.title
  }

  const body = element("div", "tag-card-body")
  body.append(element("h2", "tag-card-title", post.title))

  const meta = collectionMeta(post, activeSlug, volumeBySlug)

  if (meta) {
    body.append(element("p", "tag-card-meta", meta))
  }

  const excerpt = post.excerpt || post.custom_excerpt || stripHtml(post.html).slice(0, 140)

  if (excerpt) {
    body.append(element("p", "tag-card-excerpt", excerpt))
  }

  card.append(frame, body)
  return card
}

async function initTagPage(archive, tabsNav, viewportTrack, volumes, slug) {
  const viewport = archive
  const volumeBySlug = new Map(volumes.map((volume) => [ volume.slug, volume ]))
  const fallbackName = archive.dataset.tagName || slug
  const page = element("article", "tag-page")
  page.dataset.tagPage = slug
  viewport.replaceChildren(page)
  archive.removeAttribute("data-archive")
  tabsNav?.setAttribute("hidden", "")
  viewportTrack?.closest(".marquee-container")?.remove()
  setActiveVolume(null)

  const [ tag, posts ] = await Promise.all([
    fetchTagBySlug(slug).catch((error) => {
      console.error(error)
      return null
    }),
    fetchPostsForTag(slug).catch((error) => {
      console.error(error)
      return []
    })
  ])
  const name = tag && tag.name ? tag.name : fallbackName

  if (tag && tag.feature_image) {
    const banner = element("figure", "tag-page-banner")
    const image = element("img")
    image.src = tag.feature_image
    image.alt = tag.feature_image_alt || name
    banner.append(image)
    page.append(banner)
  }

  const header = element("section", "tag-page-header")
  const countLabel = posts.length === 1 ? "1 entry" : `${posts.length} entries`
  header.append(
    element("p", "tag-page-kicker", `Collection // ${countLabel}`),
    element("h1", "tag-page-title", name)
  )

  if (tag && tag.description) {
    header.append(element("p", "tag-page-description", tag.description))
  }

  page.append(header)

  if (posts.length === 0) {
    page.append(element("p", "tag-page-empty", "Nothing has been filed under this tag yet."))
    return
  }

  const grid = element("div", "tag-page-grid")

  for (const post of posts) {
    grid.append(renderTagCard(post, slug, volumeBySlug))
  }

  page.append(grid)
}

async function initVolumeArchive(archive, tabsNav, viewportTrack, volumes) {
  const viewport = archive
  const emptyView = archive.querySelector("[data-empty]")
  const categoryTags = await fetchCategoryTags()
  const categoryBySlug = new Map(categoryTags.map((tag) => [ tag.slug, tag ]))
  const volumeBySlug = new Map(volumes.map((volume) => [ volume.slug, volume ]))
  const volumePostsCache = new Map()
  const state = {
    volume: null,
    category: ALL_TAB.slug,
    posts: [],
    availableTags: [],
    postCache: new Map(),
    visibleRecipe: null
  }
  let tabs = []
  let loadTimer = 0

  function loadVolumePosts(slug) {
    if (volumePostsCache.has(slug)) {
      return Promise.resolve(volumePostsCache.get(slug))
    }

    return fetchVolumeArchivePosts(slug).then((posts) => {
      volumePostsCache.set(slug, posts)

      for (const post of posts) {
        state.postCache.set(post.slug, post)
      }

      return posts
    })
  }

  function volumeLandingUrl(volume, categorySlug) {
    if (isStaticSite()) {
      return `${window.location.pathname}${queryString({ volume: volume.slug, category: categorySlug })}`
    }

    return `${tagUrlPath(volume, volume.slug)}${queryString({ category: categorySlug })}`
  }

  function stateUrl(recipeSlug) {
    if (isStaticSite()) {
      return `${window.location.pathname}${queryString({
        volume: state.volume ? state.volume.slug : "",
        category: state.category,
        recipe: recipeSlug
      })}`
    }

    const pathTag = tagSlugFromPath()

    if (pathTag && volumeBySlug.has(pathTag)) {
      const path = state.volume ? tagUrlPath(state.volume, pathTag) : window.location.pathname
      return `${path}${queryString({ category: state.category, recipe: recipeSlug })}`
    }

    if (pathTag) {
      const categoryTag = categoryBySlug.get(state.category)
      const path = state.category && state.category !== pathTag && categoryTag
        ? tagUrlPath(categoryTag, state.category)
        : window.location.pathname
      return `${path}${queryString({
        volume: state.volume ? state.volume.slug : "",
        recipe: recipeSlug
      })}`
    }

    return `${window.location.pathname}${queryString({
      volume: state.volume ? state.volume.slug : "",
      category: state.category,
      recipe: recipeSlug
    })}`
  }

  function pushState(recipeSlug) {
    window.history.pushState(
      {
        view: "archive",
        volume: state.volume ? state.volume.slug : "",
        category: state.category,
        recipe: recipeSlug || null
      },
      "",
      stateUrl(recipeSlug)
    )
  }

  function setMeta() {
    archive.dataset.category = state.category
    archive.dataset.categoryName = (state.availableTags.find((tag) => tag.slug === state.category) || {}).name || ""
  }

  function tabHref(tag) {
    const category = tag.slug === ALL_TAB.slug ? "" : tag.slug

    if (isStaticSite()) {
      return `${window.location.pathname}${queryString({
        volume: state.volume ? state.volume.slug : "",
        category: tag.slug
      })}`
    }

    return `${tagUrlPath(state.volume, state.volume ? state.volume.slug : "")}${queryString({ category })}`
  }

  function showEmptyState() {
    const current = viewport.querySelector(".recipe-article, .default-post")

    if (current) {
      markLeaving(current)
    }

    if (emptyView) {
      emptyView.hidden = false
    }

    state.visibleRecipe = null
    hideComments()
  }

  function applyState(volume, posts, available, category, options = {}) {
    state.volume = volume
    state.posts = posts
    state.availableTags = available
    state.category = category
    tabs = buildTabs(tabsNav, available, tabHref)
    markTabs(tabs, category)
    setMeta()
    fillMarquee(viewportTrack, postsForCategory(posts, category))
    setActiveVolume(volume)

    if (options.closeRecipe !== false) {
      showEmptyState()
    }
  }

  function availableTabs(posts) {
    return volumeTabs(presentCategoryTags(categoryTags, posts))
  }

  async function applyVolume(volume, options = {}) {
    const posts = await loadVolumePosts(volume.slug)
    const available = availableTabs(posts)
    let category = options.category !== undefined ? options.category : state.category

    if (!available.some((tag) => tag.slug === category)) {
      category = ALL_TAB.slug
    }

    applyState(volume, posts, available, category, { closeRecipe: options.closeRecipe })
  }

  async function activateCategory(slug, options = {}) {
    const tag = state.availableTags.find((item) => item.slug === slug)

    if (!tag) {
      return
    }

    state.category = slug
    markTabs(tabs, slug)
    setMeta()
    fillMarquee(viewportTrack, postsForCategory(state.posts, slug))

    if (options.history === "push") {
      pushState(state.visibleRecipe)
    }
  }

  async function loadRecipe(slug, options = {}) {
    let post = state.postCache.get(slug)

    if (!post) {
      try {
        post = await fetchPostBySlug(slug)
      } catch (error) {
        console.error(error)
        return
      }
    }

    if (!post) {
      return
    }

    state.postCache.set(post.slug, post)

    const postVolume = volumeForPost(post, volumeBySlug)
    const postCategory = effectiveCategoryForPost(post, categoryBySlug, volumeBySlug)
    const keepAll = state.category === ALL_TAB.slug

    if (postVolume && postVolume.slug !== state.volume.slug) {
      await applyVolume(postVolume, {
        category: keepAll ? ALL_TAB.slug : postCategory,
        closeRecipe: false
      })
    } else if (
      !keepAll &&
      postCategory &&
      postCategory !== state.category &&
      state.availableTags.some((tag) => tag.slug === postCategory)
    ) {
      state.category = postCategory
      markTabs(tabs, state.category)
      setMeta()
      fillMarquee(viewportTrack, postsForCategory(state.posts, state.category))
    }

    state.visibleRecipe = post.slug

    if (emptyView) {
      emptyView.hidden = true
    }

    if (options.history === "push") {
      pushState(post.slug)
    }

    window.clearTimeout(loadTimer)
    loadTimer = window.setTimeout(() => {
      const article = renderPostElement(post)

      swapRecipe(viewport, article)
      syncComments(article)
    }, LOAD_DELAY)
  }

  function navigateRecipes(step) {
    const posts = postsForCategory(state.posts, state.category)
    const next = recipeNeighbor(posts, state.visibleRecipe, step)

    if (next) {
      openRecipe(next.slug)
    }

    return true
  }

  async function syncFromLocation() {
    window.clearTimeout(loadTimer)

    const params = new URLSearchParams(window.location.search)
    const pathTag = tagSlugFromPath()
    const isVolumePath = pathTag && volumeBySlug.has(pathTag)
    const isCategoryPath = pathTag && !volumeBySlug.has(pathTag)
    const requestedVolume = params.get("volume") || ""
    const requestedCategory = params.get("category") || ""
    const requestedRecipe = params.get("recipe") || ""
    let volume = isVolumePath ? volumeBySlug.get(pathTag) : (volumeBySlug.get(requestedVolume) || volumes[0])
    let posts = await loadVolumePosts(volume.slug)
    let available = availableTabs(posts)
    const wantedCategory = isCategoryPath ? pathTag : requestedCategory

    if (isCategoryPath && !available.some((tag) => tag.slug === wantedCategory) && !requestedVolume) {
      const candidates = volumes.filter((candidate) => candidate.slug !== volume.slug)

      for (const candidate of candidates) {
        const candidatePosts = await loadVolumePosts(candidate.slug)
        const candidateAvailable = availableTabs(candidatePosts)

        if (candidateAvailable.some((tag) => tag.slug === wantedCategory)) {
          volume = candidate
          posts = candidatePosts
          available = candidateAvailable
          break
        }
      }
    }

    let category = ALL_TAB.slug

    if (wantedCategory && available.some((tag) => tag.slug === wantedCategory)) {
      category = wantedCategory
    }

    applyState(volume, posts, available, category, { closeRecipe: false })

    if (requestedRecipe) {
      await loadRecipe(requestedRecipe, { history: "none" })
    } else {
      showEmptyState()
    }
  }

  tabsNav?.addEventListener("click", (event) => {
    const tab = event.target instanceof Element ? event.target.closest("[data-category-tab]") : null

    if (!tab) {
      return
    }

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }

    event.preventDefault()
    activateCategory(tab.dataset.slug, { history: "push" })
  })

  viewportTrack?.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("[data-recipe-link]") : null

    if (!link) {
      return
    }

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }

    event.preventDefault()
    document.dispatchEvent(new CustomEvent("archive:open-recipe", { detail: { slug: link.dataset.slug } }))
  })

  viewportTrack?.addEventListener("mouseenter", () => {
    viewportTrack.style.animationPlayState = "paused"
  })

  viewportTrack?.addEventListener("mouseleave", () => {
    viewportTrack.style.animationPlayState = "running"
  })

  document.addEventListener("archive:open-recipe", (event) => {
    const slug = event.detail && event.detail.slug

    if (slug) {
      loadRecipe(slug, { history: "push" }).catch((error) => console.error(error))
    }
  })

  document.addEventListener("archive:select-volume", (event) => {
    const slug = event.detail && event.detail.slug

    if (!slug) {
      return
    }

    event.preventDefault()
    selectVolume(slug).catch((error) => console.error(error))
  })

  async function selectVolume(slug) {
    const volume = volumeBySlug.get(slug)

    if (!volume || volume.slug === state.volume.slug) {
      return
    }

    await applyVolume(volume, { closeRecipe: true })
    window.history.pushState(
      {
        view: "archive",
        volume: state.volume.slug,
        category: state.category,
        recipe: null
      },
      "",
      volumeLandingUrl(volume, state.category)
    )
  }

  window.addEventListener("popstate", () => {
    syncFromLocation().catch((error) => console.error(error))
  })

  onArrowNavigation(navigateRecipes)
  await syncFromLocation()
}

/* shell.js */
/* Shell behaviour: the archive frame behaves like a page in a book.
 *
 * Scrolling down inside the viewport folds the header and category tabs
 * away; scrolling back to the top restores them. Once the viewport reaches
 * its end, the next downward scroll slides the book up to the comments box
 * and footer, and scrolling back up slides it back. Pages with too little
 * overflow to survive the fold keep the chrome in place. */
const COLLAPSE_AT = 64
const REVEAL_AT = 24
const SETTLE_MS = 320
const FOLD_MARGIN = 16
const EDGE = 1
const LINE_HEIGHT = 16

function initShell() {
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

  function activeSheet() {
    const sheet = viewport.querySelector(".recipe-article.active, .tag-page")

    return sheet && sheet.scrollHeight > sheet.clientHeight ? sheet : null
  }

  function scroller() {
    return activeSheet() || viewport
  }

  function scrollOffset() {
    return scroller().scrollTop
  }

  function sync() {
    frame = 0
    const scrollTop = scrollOffset()

    if (isReading()) {
      if (scrollTop < REVEAL_AT) {
        setReading(false)
      }

      return
    }

    if (scrollTop > COLLAPSE_AT && canFold()) {
      setReading(true)
    }
  }

  function schedule() {
    if (frame) {
      return
    }

    frame = window.requestAnimationFrame(sync)
  }

  function canFold() {
    const shell = viewport.closest(".shell")
    const header = document.querySelector(".shell > header")
    const tabs = document.querySelector(".shell > nav.category-tabs")
    const shellPadding = shell ? Number.parseFloat(getComputedStyle(shell).paddingTop) || 0 : 0
    const chrome = (header ? header.offsetHeight : 0) + (tabs ? tabs.offsetHeight : 0) + shellPadding
    const overflow = scroller().scrollHeight - viewport.clientHeight

    return overflow > chrome + REVEAL_AT + FOLD_MARGIN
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
    const target = scroller()

    return target.scrollTop + viewport.clientHeight >= target.scrollHeight - EDGE
  }

  function canOpenFooter() {
    if (!atEnd() || window.performance.now() - lastToggle < SETTLE_MS) {
      return false
    }

    return isReading() || !canFold()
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

    const down = event.key === "ArrowDown" || event.key === "PageDown" || event.key === "End" || (event.key === " " && !event.shiftKey)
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
  viewport.addEventListener("scroll", schedule, { capture: true, passive: true })
  document.addEventListener("archive:open-recipe", () => setFooter(false))
  window.addEventListener("wheel", onWheel, { passive: false })
  window.addEventListener("keydown", onKeyDown)
  window.addEventListener("resize", () => {
    measurePageEnd()
    schedule()
  })

  if (pageEnd && window.ResizeObserver) {
    new window.ResizeObserver(measurePageEnd).observe(pageEnd)
  }
  document.addEventListener("touchstart", onTouchStart, { passive: true })
  document.addEventListener("touchmove", onTouchMove, { passive: false })
  measurePageEnd()
  sync()
}

/* index.js */
initRecipe()
initComments()
initVolumes()
initSearch()
initShare()
initArchive()
initShell()
