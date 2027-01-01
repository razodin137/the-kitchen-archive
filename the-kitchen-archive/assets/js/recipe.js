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

export function splitRecipeContent(article) {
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

export function initRecipe() {
  document.querySelectorAll("[data-recipe]").forEach((article) => {
    splitRecipeContent(article)
    filterRecipeCategoryRow(article)
  })
}
