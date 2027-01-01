import { categoryLabel } from "./api.js"
import { splitRecipeContent } from "./recipe.js"

/* DOM builders for the pieces rendered inline from Content API responses. */
export function element(tag, className, text) {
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

/* The show_authors theme setting arrives as a data attribute; a missing
 * attribute (static export) keeps the default-on behaviour. */
function authorsEnabled() {
  return document.documentElement.dataset.showAuthors !== "false"
}

function datesEnabled() {
  return document.documentElement.dataset.showDate !== "false"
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
export function renderRecipeElement(post) {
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
  const title = element("div", "recipe-title")
  title.append(element("h2", "", post.title))
  appendPostDate(title, post)
  meta.append(title)
  appendPostByline(meta, post, "post-byline recipe-author")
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

export function renderSearchResultElement({ title, meta, url }, index = 0) {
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

export function renderResultElement(post, index = 0, options = {}) {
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
