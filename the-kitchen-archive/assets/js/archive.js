import { fetchCategoryTags, fetchPostBySlug, fetchPostsForTag, fetchTagBySlug, fetchVolumeArchivePosts, fetchVolumeTags, isRecipePost, stripHtml } from "./api.js"
import { hideComments, syncComments } from "./comments.js"
import { element, renderDefaultPostElement, renderRecipeElement } from "./render.js"
import { setActiveVolume } from "./volumes.js"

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

export function initArchive() {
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
