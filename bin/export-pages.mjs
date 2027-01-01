#!/usr/bin/env node
/* Export the live Kitchen Archive theme homepage into a self-contained static
 * GitHub Pages demo under docs/. The exported page loads the same stylesheet
 * and bundled interactions as the Ghost theme, with recipe data inlined.
 *
 * Usage:
 *   node bin/export-pages.mjs
 *   GHOST_URL=http://localhost:2368/ node bin/export-pages.mjs */
import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const THEME_DIR = path.join(ROOT, "the-kitchen-archive")
const DOCS_DIR = path.join(ROOT, "docs")
const ASSETS_DIR = path.join(DOCS_DIR, "assets")
const IMAGES_DIR = path.join(ASSETS_DIR, "images")
const SITE_URL = process.env.GHOST_URL || "http://ghost.localhost/"
const DEFAULT_CATEGORIES = "aperitifs-drinks,savory-provisions,confections-sweets"
const DEFAULT_BACKGROUND = "#F4F1EA"
const BODY_TAG = /<body[^>]*>([\s\S]*?)<\/body>/
const SCRIPT_TAG = /<script[\s\S]*?<\/script>/g
const TAG_HREF = /href="\/tag\/([^"/]+)\/"/g
const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif|avif)$/i
const BACKGROUND_COLOR = /--bg-color:\s*([^;]+);/

function readAttribute(html, name) {
  const marker = `${name}="`
  const start = html.indexOf(marker)

  if (start === -1) {
    return ""
  }

  const from = start + marker.length
  return html.slice(from, html.indexOf("\"", from))
}

function sortBySlugs(items, slugs) {
  const order = new Map(slugs.map((slug, index) => [ slug, index ]))

  return items.toSorted((a, b) => {
    const aIndex = order.has(a.slug) ? order.get(a.slug) : slugs.length
    const bIndex = order.has(b.slug) ? order.get(b.slug) : slugs.length
    return aIndex - bIndex
  })
}

async function main() {
  const homeUrl = new URL("/", SITE_URL)
  const homeResponse = await fetch(homeUrl)

  if (!homeResponse.ok) {
    throw new Error(`Could not fetch ${homeUrl}: ${homeResponse.status}`)
  }

  const homeHtml = await homeResponse.text()
  const apiBase = readAttribute(homeHtml, "data-ghost-api") || new URL("/ghost/api/content/", SITE_URL).href
  const apiKey = readAttribute(homeHtml, "data-ghost-key")
  const configuredSlugs = readAttribute(homeHtml, "data-category-tags") || DEFAULT_CATEGORIES
  const volumeSlugs = readAttribute(homeHtml, "data-volume-tags").split(",").map((slug) => slug.trim()).filter(Boolean)
  const recipeSlugs = readAttribute(homeHtml, "data-recipe-tags").split(",").map((slug) => slug.trim()).filter(Boolean)
  const volumeSet = new Set(volumeSlugs)
  let pageHtml = homeHtml

  if (volumeSlugs.length > 0) {
    const archiveUrl = new URL(`/tag/${volumeSlugs[0]}/`, SITE_URL)
    const archiveResponse = await fetch(archiveUrl)

    if (archiveResponse.ok) {
      pageHtml = await archiveResponse.text()
    }
  }

  const bodyMatch = pageHtml.match(BODY_TAG)

  if (!bodyMatch) {
    throw new Error("No <body> found in the theme homepage or volume page")
  }
  const categorySlugs = configuredSlugs.split(",").map((slug) => slug.trim()).filter((slug) => slug && !volumeSet.has(slug))
  const categorySet = new Set(categorySlugs)
  const backgroundMatch = homeHtml.match(BACKGROUND_COLOR)
  const backgroundColor = backgroundMatch ? backgroundMatch[1].trim() : DEFAULT_BACKGROUND

  async function apiGet(endpoint, params) {
    const url = new URL(endpoint, apiBase)
    url.searchParams.set("key", apiKey)

    for (const [ key, value ] of Object.entries(params)) {
      url.searchParams.set(key, value)
    }

    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`Ghost Content API ${url.pathname} failed: ${response.status}`)
    }

    return response.json()
  }

  const tagsData = await apiGet("tags/", {
    filter: `slug:[${categorySlugs.join(",")}]`,
    limit: "all",
    include: "count.posts",
    order: "created_at asc"
  })

  const tags = (tagsData.tags || [])
    .filter((tag) => categorySlugs.includes(tag.slug))
    .sort((a, b) => categorySlugs.indexOf(a.slug) - categorySlugs.indexOf(b.slug))
  const tagsBySlug = new Map(tags.map((tag) => [ tag.slug, tag ]))

  let volumeTags = []

  if (volumeSlugs.length > 0) {
    const volumeTagsData = await apiGet("tags/", {
      filter: `slug:[${volumeSlugs.join(",")}]`,
      limit: "all"
    })

    volumeTags = sortBySlugs(volumeTagsData.tags || [], volumeSlugs).map((tag) => ({
      slug: tag.slug,
      name: tag.name,
      accent_color: tag.accent_color || ""
    }))
  }

  const collected = []
  const collectedBySlug = new Map()

  function categoryForPost(post) {
    if (post.primary_tag && categorySet.has(post.primary_tag.slug)) {
      return tagsBySlug.get(post.primary_tag.slug) || post.primary_tag
    }

    for (const slug of categorySlugs) {
      if ((post.tags || []).some((tag) => tag.slug === slug)) {
        return tagsBySlug.get(slug) || { slug, name: slug }
      }
    }

    return null
  }

  if (volumeTags.length > 0) {
    for (const volume of volumeTags) {
      const data = await apiGet("posts/", {
        filter: `tag:${volume.slug}`,
        limit: "all",
        include: "tags,authors",
        formats: "html",
        order: "published_at desc"
      })

      for (const post of data.posts || []) {
        if (!collectedBySlug.has(post.slug)) {
          const category = categoryForPost(post)

          if (category) {
            const entry = { post, category, volume }
            collectedBySlug.set(post.slug, entry)
            collected.push(entry)
          }
        }
      }
    }
  } else {
    for (const tag of tags) {
      const data = await apiGet("posts/", {
        filter: `tag:${tag.slug}`,
        limit: "all",
        include: "tags,authors",
        formats: "html",
        order: "published_at desc"
      })

      for (const post of data.posts || []) {
        if (!collectedBySlug.has(post.slug)) {
          const category = post.primary_tag || (post.tags || []).find((item) => categorySet.has(item.slug)) || tag
          const entry = { post, category }
          collectedBySlug.set(post.slug, entry)
          collected.push(entry)
        }
      }
    }
  }

  await fs.rm(DOCS_DIR, { recursive: true, force: true })
  await fs.mkdir(IMAGES_DIR, { recursive: true })

  async function downloadImage(post) {
    if (!post.feature_image) {
      return ""
    }

    const source = new URL(post.feature_image, SITE_URL)
    const response = await fetch(source)

    if (!response.ok) {
      throw new Error(`Could not fetch ${source}: ${response.status}`)
    }

    const extensionMatch = source.pathname.match(IMAGE_EXTENSION)
    const extension = extensionMatch ? extensionMatch[1].toLowerCase().replace("jpeg", "jpg") : "jpg"
    const filename = `${post.slug}.${extension}`
    await fs.writeFile(path.join(IMAGES_DIR, filename), Buffer.from(await response.arrayBuffer()))
    return `assets/images/${filename}`
  }

  const staticPosts = []
  const linkBySlug = new Map()

  for (const { post, category, volume } of collected) {
    const featureImage = await downloadImage(post)
    const isRecipe = recipeSlugs.length === 0
      ? true
      : (post.tags || []).some((tag) => recipeSlugs.includes(tag.slug))
    const queryParts = []

    if (volume) {
      queryParts.push(`volume=${volume.slug}`)
    }

    if (category) {
      queryParts.push(`category=${category.slug}`)
    }

    const tagQuery = queryParts.join("&")
    const primaryTag = category ? { slug: category.slug, name: category.name, url: `?${tagQuery}` } : null
    const url = `?${tagQuery}${isRecipe ? `&recipe=${post.slug}` : ""}`
    const postTags = (post.tags || [])
      .filter((tag) => tag.visibility !== "internal" && !recipeSlugs.includes(tag.slug))
      .map((tag) => ({ slug: tag.slug, name: tag.name }))

    if (category && !postTags.some((tag) => tag.slug === category.slug)) {
      postTags.push({ slug: category.slug, name: category.name })
    }

    if (volume && !postTags.some((tag) => tag.slug === volume.slug)) {
      postTags.push({ slug: volume.slug, name: volume.name })
    }

    staticPosts.push({
      slug: post.slug,
      title: post.title,
      url,
      html: post.html || "",
      custom_excerpt: post.custom_excerpt || "",
      feature_image: featureImage,
      feature_image_alt: post.feature_image_alt || "",
      tags: postTags,
      primary_tag: primaryTag,
      authors: (post.authors || []).map((author) => ({ name: author.name, url: author.url })),
      published_at: post.published_at || "",
      access: post.access !== false,
      recipe: isRecipe
    })

    linkBySlug.set(post.slug, url.replaceAll("&", "&amp;"))
  }

  const staticTags = tags.map((tag) => ({
    slug: tag.slug,
    name: tag.name,
    url: `?category=${tag.slug}`,
    count: { posts: tag.count ? tag.count.posts : 0 }
  }))

  const siteOrigin = new URL(SITE_URL).origin
  let body = bodyMatch[1].replace(SCRIPT_TAG, "")
  body = body.replaceAll(`href="${siteOrigin}/"`, 'href="./"')
  body = body.replace(TAG_HREF, (_match, slug) => `href="?category=${slug}"`)

  for (const [ slug, href ] of linkBySlug) {
    body = body.replaceAll(`href="/${slug}/"`, `href="${href}"`)
  }

  const builtDir = path.join(THEME_DIR, "assets", "built")
  const builtEntries = await fs.readdir(builtDir)

  for (const name of builtEntries) {
    if (name.endsWith(".woff2")) {
      await fs.copyFile(path.join(builtDir, name), path.join(ASSETS_DIR, name))
    }
  }

  const fontsCss = await fs.readFile(path.join(builtDir, "fonts.css"), "utf8")
  const themeCss = await fs.readFile(path.join(THEME_DIR, "assets", "css", "screen.css"), "utf8")
  await fs.writeFile(path.join(ASSETS_DIR, "theme.css"), `${fontsCss.trim()}\n\n${themeCss.trim()}\n`)
  await fs.copyFile(path.join(builtDir, "index.js"), path.join(ASSETS_DIR, "index.js"))
  await fs.writeFile(path.join(DOCS_DIR, ".nojekyll"), "")

  const dataJson = JSON.stringify({
    tags: staticTags,
    volumeTags,
    recipeTags: recipeSlugs,
    posts: staticPosts
  }).replaceAll("<", "\\u003c")
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light">
    <title>The Kitchen Archive</title>
    <meta name="description" content="The Kitchen Archive — a warm editorial recipe archive for Ghost.">
    <link rel="stylesheet" href="assets/theme.css?v=2">
    <style>
        :root {
            --bg-color: ${backgroundColor};
        }
    </style>
</head>
<body class="home-template">
${body.trim()}
<script>window.KITCHEN_ARCHIVE_DATA = ${dataJson};</script>
<script src="assets/index.js?v=2"></script>
</body>
</html>
`

  await fs.writeFile(path.join(DOCS_DIR, "index.html"), html)
  console.log(`exported ${staticTags.length} categories, ${volumeTags.length} volumes and ${staticPosts.length} recipes to docs/`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
