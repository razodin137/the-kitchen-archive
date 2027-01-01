/* Content API helpers shared by the archive, search and inline recipe loader. */
const LEADING_SLASH = /^\//
const CATEGORY_LABELS = {
  "aperitifs-drinks": "Drinks",
  "savory-provisions": "Savory",
  "confections-sweets": "Sweets"
}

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

export function categoryLabel(tag) {
  if (!tag) {
    return ""
  }

  return CATEGORY_LABELS[tag.slug] || tag.name || ""
}

export async function fetchCategoryTags() {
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
