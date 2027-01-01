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

function categoryTagSlugs() {
  const raw = document.documentElement.dataset.categoryTags || ""
  return raw.split(",").map((slug) => slug.trim()).filter(Boolean)
}

function staticArchive() {
  return window.KITCHEN_ARCHIVE_DATA || null
}

function categoryLabel(tag) {
  if (!tag) {
    return ""
  }

  return tag.name || ""
}

async function fetchCategoryTags() {
  const archive = staticArchive()

  if (archive) {
    return archive.tags || []
  }

  const slugs = categoryTagSlugs()
  const params = { limit: "all", include: "count.posts", order: "created_at asc" }
  params.filter = slugs.length > 0 ? `slug:[${slugs.join(",")}]` : "visibility:public"
  const data = await fetchJson(apiEndpoint("tags/", params))
  return data.tags || []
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
  if (post.primary_tag) {
    return post.primary_tag
  }

  return post.tags && post.tags[0] ? post.tags[0] : null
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

  if (post.comments) {
    article.dataset.comments = "true"
  }

  const category = recipeCategory(post)

  if (category) {
    article.dataset.categorySlug = category.slug
  }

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

  const body = element("div", "recipe-body")
  const left = element("div", "left-col")
  const meta = element("div", "recipe-meta")
  meta.append(element("h2", "", post.title))
  left.append(meta)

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

function renderResultElement(post, index = 0) {
  const link = element("a", "result-item")
  link.href = post.url
  link.dataset.resultSlug = post.slug
  link.setAttribute("role", "listitem")
  link.style.animationDelay = `${index * 0.05}s`

  const category = post.categoryLabel || categoryLabel(recipeCategory(post))
  const meta = [ category, post.custom_excerpt ].filter(Boolean).join(" // ")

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

  const article = document.querySelector("[data-recipe]")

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

function initRecipe() {
  document.querySelectorAll("[data-recipe]").forEach((article) => {
    splitRecipeContent(article)
  })
}

/* search.js */
/* Search and Full Index modals, populated from the Ghost Content API. */
function initSearch() {
  const searchModal = document.getElementById("search-modal")
  const indexModal = document.getElementById("index-modal")

  if (!searchModal || !indexModal) {
    return
  }

  const searchInput = document.getElementById("search-input")
  const searchResults = document.getElementById("search-results")
  const indexResults = document.getElementById("index-results")
  const state = { posts: [], loaded: false, loading: null, returnFocus: null }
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
      const posts = []
      const seen = new Set()

      for (const tag of tags) {
        const tagPosts = await fetchPostsForTag(tag.slug)

        for (const post of tagPosts) {
          if (!seen.has(post.slug)) {
            seen.add(post.slug)
            post.categoryLabel = categoryLabel(tag)
            post.searchText = `${post.title} ${post.custom_excerpt || ""} ${tag.name} ${stripHtml(post.html)}`.toLowerCase()
            posts.push(post)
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

  function renderSearchResults(query) {
    const trimmed = query.trim().toLowerCase()
    searchResults.replaceChildren()

    if (trimmed.length < 2) {
      return
    }

    const matches = state.posts
      .filter((post) => post.searchText.includes(trimmed))
      .slice(0, 60)

    matches.forEach((post, index) => {
      searchResults.append(renderResultElement(post, index))
    })
  }

  function renderIndex() {
    indexResults.replaceChildren()

    state.posts.forEach((post, index) => {
      indexResults.append(renderResultElement(post, index))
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

  async function openSearch() {
    openModal(searchModal)
    searchInput?.focus()

    try {
      await ensureIndex()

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

    try {
      await ensureIndex()
      renderIndex()
    } catch (error) {
      console.error(error)
    }
  }

  searchInput?.addEventListener("input", async () => {
    if (!state.loaded) {
      try {
        await ensureIndex()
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

    if (!document.querySelector("[data-archive]")) {
      return
    }

    event.preventDefault()
    const slug = result.dataset.resultSlug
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

/* archive.js */
/* Artifact behaviour: category tabs only swap the marquee; clicking a marquee
 * item opens that recipe in the paper viewport after a short fade. */
const LOAD_DELAY = 300
const TAG_PATH = /^\/tag\/([^/]+)\/?$/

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

function staticTabSlug() {
  const page = document.querySelector("[data-recipe-page]")
  const recipe = document.querySelector("[data-recipe]")

  if (page && page.dataset.activeCategory) {
    return page.dataset.activeCategory
  }

  if (recipe && recipe.dataset.categorySlug) {
    return recipe.dataset.categorySlug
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

function initArchive() {
  const archive = document.querySelector("[data-archive]")
  const tabs = [ ...document.querySelectorAll("[data-category-tab]") ]

  if (!archive) {
    markTabs(tabs, staticTabSlug())
    return
  }

  const viewport = archive
  const viewportTrack = document.querySelector("[data-marquee-track]")
  const emptyView = archive.querySelector("[data-empty]")
  const initialCategory = archive.dataset.category || (tabs[0] ? tabs[0].dataset.slug : "")
  const state = {
    active: initialCategory,
    categoryPosts: new Map(),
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

  function marqueeLink(post) {
    const link = element("a", "marquee-link", post.title)
    link.href = post.url
    link.dataset.recipeLink = ""
    link.dataset.slug = post.slug
    return link
  }

  function renderMarquee(posts) {
    if (!viewportTrack) {
      return
    }

    const fragment = document.createDocumentFragment()

    for (let copy = 0; copy < 3; copy += 1) {
      for (const post of posts) {
        fragment.append(marqueeLink(post))
      }
    }

    viewportTrack.replaceChildren(fragment)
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

    const posts = await fetchPostsForTag(slug)
    state.categoryPosts.set(slug, posts)
    cachePosts(posts)
    return posts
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
    const current = viewport.querySelector(".recipe-article")

    if (current) {
      current.remove()
    }

    if (emptyView) {
      emptyView.style.display = ""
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

    const current = viewport.querySelector(".recipe-article")

    if (current) {
      current.classList.remove("active")
    }

    if (emptyView) {
      emptyView.style.display = "none"
    }

    if (options.history === "push") {
      pushState({ category: state.active, recipe: post.slug })
    }

    window.clearTimeout(loadTimer)
    loadTimer = window.setTimeout(() => {
      const article = renderRecipeElement(post)
      article.classList.add("active")

      const previous = viewport.querySelector(".recipe-article")

      if (previous) {
        previous.remove()
      }

      viewport.append(article)
      viewport.scrollTop = 0
      syncComments(article)
    }, LOAD_DELAY)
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

  markTabs(tabs, initialCategory)
  syncFromLocation().catch((error) => console.error(error))
}

/* shell.js */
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

    return isReading() || viewport.scrollHeight <= viewport.clientHeight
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

/* index.js */
initRecipe()
initComments()
initSearch()
initArchive()
initShell()
