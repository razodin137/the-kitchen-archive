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

export function volumeTagSlugs() {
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

export function recipeTagSlugs() {
  const archive = staticArchive()

  if (archive && Array.isArray(archive.recipeTags)) {
    return archive.recipeTags.filter(Boolean)
  }

  return parseSlugList(document.documentElement.dataset.recipeTags)
}

export function postTagSlugs(post) {
  return (post && post.tags ? post.tags : []).map((tag) => tag.slug).filter(Boolean)
}

export function isRecipePost(post) {
  if (post && typeof post.recipe === "boolean") {
    return post.recipe
  }

  const recipeSlugs = recipeTagSlugs()
  const tagSlugs = postTagSlugs(post)

  return recipeSlugs.some((slug) => tagSlugs.includes(slug))
}

export function volumeSlugsForPost(post, volumeSlugs) {
  const volumes = new Set(volumeSlugs)

  return postTagSlugs(post).filter((slug) => volumes.has(slug))
}

export function isPostInVolume(post) {
  return volumeSlugsForPost(post, volumeTagSlugs()).length > 0
}

export function categoryTagForPost(post) {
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

export function categoryLabel(tag) {
  if (!tag) {
    return ""
  }

  return tag.name || ""
}

let categoryTagsCache = null
let volumeTagsCache = null

export function fetchCategoryTags() {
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

export function fetchVolumeTags() {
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

export async function fetchVolumePosts(slug) {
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

export async function fetchVolumeArchivePosts(slug) {
  const posts = await fetchVolumePosts(slug)

  return posts.filter((post) => isPostInVolume(post))
}

export async function fetchPostsForTag(slug) {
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

export async function fetchTagBySlug(slug) {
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

export async function fetchSearchIndex() {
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

export async function fetchPostBySlug(slug) {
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

export function stripHtml(html) {
  const template = document.createElement("template")
  template.innerHTML = html || ""
  return (template.content.textContent || "").replace(/\s+/g, " ").trim()
}
