import { categoryLabel, fetchCategoryTags, fetchPostsForTag, fetchSearchIndex, fetchVolumePosts, fetchVolumeTags, stripHtml } from "./api.js"
import { element, renderResultElement, renderSearchResultElement } from "./render.js"
import { getActiveVolume } from "./volumes.js"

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
export function initSearch() {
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
