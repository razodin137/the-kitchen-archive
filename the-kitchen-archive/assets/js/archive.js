import { fetchPostBySlug, fetchPostsForTag } from "./api.js"
import { hideComments, syncComments } from "./comments.js"
import { element, renderRecipeElement } from "./render.js"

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

export function initArchive() {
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
