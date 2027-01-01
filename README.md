# The Kitchen Archive

A warm, editorial recipe archive theme for Ghost 6, ported directly from the Kitchen Archive recipe-book artifact.

[![Ghost 6](https://img.shields.io/badge/Ghost-6.x-15171a?logo=ghost&logoColor=white)](https://ghost.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-a65d46.svg)](LICENSE)
[![Theme checks](https://github.com/razodin137/the-kitchen-archive/actions/workflows/ci.yml/badge.svg)](https://github.com/razodin137/the-kitchen-archive/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-GitHub%20Pages-a65d46)](https://razodin137.github.io/the-kitchen-archive/)

**[Open the live demo →](https://razodin137.github.io/the-kitchen-archive/)**

| Cover homepage                                                      | Recipe view                                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Cover homepage](the-kitchen-archive/screenshots/home-desktop.png) | ![Recipe view](the-kitchen-archive/screenshots/recipe-desktop.png) |

| Volume archive                                                         | Mobile cover                                                     | Mobile recipe                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Volume archive](the-kitchen-archive/screenshots/chapter-desktop.png) | ![Mobile cover](the-kitchen-archive/screenshots/home-mobile.png) | ![Mobile recipe](the-kitchen-archive/screenshots/recipe-mobile.png) |

## The design

The theme is not an editorial reinterpretation of a recipe site. It keeps the artifact's exact shell:

- A fixed `100vh` bone-paper frame with a 24px gutter, hairline rules and a single bordered paper viewport.
- Playfair Display for display, Lora for reading, Courier New for the small meta labels.
- A terracotta accent (`#a65d46`), warm charcoal ink (`#2b2626`) and paper white (`#fffefc`).
- A 50px full-bleed scrolling marquee under the category tabs; the track runs edge to edge and clips at the screen edge instead of the paper frame.
- A recipe hero capped at 40% of the viewport height, followed by a 1fr / 2fr Ingredients + Preparation grid.
- Original Search and Index overlays, including the italic 3rem search field and slide-up results.

The archive shell is exactly one viewport tall; scrolling past the end of the recipe box slides the page up to a "Join the conversation" comments box and a small site footer. Switching recipes crossfades the incoming sheet over the outgoing one in place, resetting the viewport to the top first. There is no subscribe CTA, off-canvas menu, tab counts, reading-time metadata or dark theme. The page stays the artifact's warm light paper. The site root is a minimal cover page; scrolling down from the centered hero reveals the same site footer, and volume landing pages are the archive.

## Features

- **Cover homepage.** `/` is a minimal centered hero: **The Kitchen Archive** with `EST. 2025 // Volumes:` and the volume dropdown right below it. In the top-right, the magnifying glass opens the custom-styled Ghost full-site search and **Index** opens the full-site recipe index. Choosing a volume opens its landing page; the header and footer brand links return to this cover. Scrolling down past the hero reveals the site footer. Volume pages use the same top-right magnifier and **Index** controls; there **Index** opens the volume's own recipe index. With **Volume tags** empty, `/` falls back to the single archive.
- **Volumes are any tags, public or internal.** List volume tag slugs in the **Volume tags** theme setting (for example `vol1,vol2` or `hash-vol1,hash-vol2`). Public volume tags get a `/tag/<slug>/` landing page automatically; internal `#` tags stay out of post output and links and use the archive root with `?volume=<slug>` instead. The tag name becomes the dropdown label and the tag's **Accent color** becomes the page background for that volume; leaving the setting empty keeps the single-archive behaviour.
- **Tags are categories, scoped per volume.** The **Category tags** setting is the master allowlist. Every volume starts with an **All** tab (every post in that volume, including posts that slipped through categories) followed by the categories that both appear in the allowlist and have at least one post in the volume. Tabs only swap the marquee; they do not auto-open a recipe. If the setting is empty, all public tags except the volume tags are candidates.
- **Generic tag pages.** Every non-volume tag (`/tag/<slug>/`) gets its own simple view, including tags outside the **Category tags** allowlist: tag name, description, optional feature image and a card grid of every post carrying that tag across volumes. Cards link straight to the post; there are no archive tabs, marquee, recipe swap state or volume picker. Empty tags show a quiet empty note.
- **Archive pages open on an empty viewport.** Volume and category pages start on `Select a recipe from the menu above...`. Clicking a marquee item fades that recipe into the paper viewport after 300 ms and updates the URL to `/tag/<vol>/?category=<tag>&recipe=<slug>`.
- **Arrow key pagination.** While a category is active, `ArrowLeft` and `ArrowRight` step to the previous and next recipe in that category, wrapping at the ends. With **All** selected, they cycle through every post in the volume and keep **All** selected. From the empty viewport, `ArrowRight` opens the first recipe and `ArrowLeft` opens the last. Direct recipe pages follow the same keys to the neighbouring recipe page.
- **Ghost-native deep links.** Direct visits to `/<slug>/` render the recipe view (same header, tabs, marquee and viewport scoped to the post's volume) or the default-post view for posts outside the structure. `/tag/<vol>/` renders a volume landing page; `/tag/<category>/?volume=<vol>` renders that category inside a volume.
- **Recipes are tagged, not inferred.** A post renders as a recipe only when it carries one of the slugs in the **Recipe tags** setting (for example `recipe,hash-recipe`; public `recipe` and internal `#recipe` both work). Post pages and inline archive posts use that single signal. Recipes split Ghost post content at the `Ingredients` and `Preparation` headings into the artifact's columns.
- **Default post view.** Any post without a recipe tag gets a dedicated editorial layout inside the paper viewport: a full-bleed feature image, then a centered 65ch reading column with the title, an author byline under it, a small date/tag meta row and the body, without recipe split. This applies to direct post pages, and inside a volume archive the same default-post layout opens in the viewport instead of the recipe grid; gated posts with empty Content API HTML show a subscriber-only note. Author/page/error views keep the theme's default background color and accent, and hide the volume picker.
- **Optional author bylines.** The **Show authors** theme toggle (on by default) renders `by {author}` on the right beside the recipe title and under the title on default posts. Turn it off to hide authors from post content.
- **Optional published dates.** The **Show dates** theme toggle (on by default) prints the published date under the recipe title and in the default-post meta row. Turn it off to hide dates from post content while keeping tags and other meta.
- **Optional feature images.** The **Show feature images** theme toggle (on by default) renders recipe heroes and default-post feature images; turn it off for a text-only archive.
- **Per-post share card.** The **Show share buttons** theme toggle (on by default) adds Share and Copy link buttons to the head of recipes and default posts. Share opens a small menu for X / Twitter, Facebook, LinkedIn, Threads and Email; Copy link copies the post URL and confirms with `Copied`.
- **Footer reference links (temporary clutter).** The footer carries Home, John (`/author/john/`), Authors (`/authors/`), Posts (`/posts/`), About (`/about/`), Share and Styleguide (`/styleguide/`). Share uses Ghost's native `#/share` modal. Authors lists every site author and their post counts (`page-authors.hbs`); Posts lists every published post including posts outside categories/volumes (`page-posts.hbs`); About renders a Ghost page through the default page view; Styleguide shows headers, inline styles, controls, native Ghost cards and the theme's own components — volume menu, category tabs, marquee link, comments drawer and author card (`page-styleguide.hbs`); populated styleguide page content renders in place of the built-in reference. These links are deliberately temporary so everything is reachable while the structure settles.
- **Author pages separate recipes from other writings.** Author archives open with a compact author row (avatar, name, bio), an optional cover image, and the author's profile details — location, website, post count and social accounts. Below are a **Recipes** section for posts carrying a **Recipe tags** slug and a **Browse the author's writings** section for the author's other posts. Each section renders only when it has posts.
- **Search and Recipes Index.** Search uses Ghost's full-site search index for archives, categories and authors, rendered in the theme's modal with a visible `Search The Archives` heading and the placeholder `Search Archives, Categories, and Authors`; `/` or `⌘K` opens it and `Esc` closes it. Category results link to the tag's own page (`/tag/<category>/`), not a single volume. On the cover homepage, Recipes Index covers the full site, grouped by category then volume with `Volume // Tasting note` metadata. On volume pages it is scoped to the active volume, titled `Index - Vol. I`, and grouped under gentle category subheadings in allowlist order (newest first within each category) with `Tasting note` metadata. Both modals inherit the active page background color (the volume's Accent color on volume pages), and the search heading clarifies that search remains full-site even when tinted by a volume. Both use Ghost's Content API.
- **Native comments drawer.** Below the recipe box, a separate "Join the conversation" box shows the Ghost comment count and opens into Ghost's native comments UI for the active recipe when expanded. The script loads on first open; logged-out readers get the default Ghost sign-up CTA, signed-in members get the comment thread and composer. Inline recipe switches remount it for the new post, and the drawer hides when comments are off or the post is inaccessible.
- **Volume picker.** On the cover homepage the dropdown reads `Volumes:` by default with a small caret; on volume pages the meta line under the site title becomes `EST. 2025 // Vol. I`. Selecting a volume opens its landing page; the active volume's Accent color tints the page background and is server-rendered into the tag page's `<head>` so the volume color is present on first paint with no flash from the homepage color. The Index and Search overlays inherit that same background color. With **Volume tags** empty, the static archive issue line is shown instead.
- **Server-rendered first screen.** With volumes off, tabs, the first marquee and direct recipe pages are server-rendered before JavaScript loads. With volumes on, tabs and marquee are built from the active volume's posts; the bundle handles volume/category switching, inline recipes, history, volume backgrounds and modals.
- **Responsive artifact breakpoint.** Below 800px the gutter shrinks to 12px, the recipe body stacks to one column, the default-post column tightens its margins and the search field widens to 85%.
- **Self-hosted fonts.** Playfair Display and Lora are bundled under the SIL Open Font License in `the-kitchen-archive/assets/built/`.

## Live demo and GitHub Pages

The demo at **[razodin137.github.io/the-kitchen-archive](https://razodin137.github.io/the-kitchen-archive/)** is a self-contained static export of the theme:

- `docs/` is the published GitHub Pages site.
- It uses the same stylesheet and bundled JavaScript as the Ghost theme, with the eight seeded recipes inlined as `window.KITCHEN_ARCHIVE_DATA`.
- Recipe images, fonts and assets are local to `docs/assets/`.
- Tabs, marquee loading, Search, Recipes Index, deep links and browser history all work without a Ghost server.
- The deploy workflow is `.github/workflows/pages.yml`. Every push to `main` that changes `docs/` republishes the site.

Regenerate the export against a running Ghost instance with the theme active:

```sh
node bin/export-pages.mjs
# or point at another Ghost install
GHOST_URL=http://localhost:2368/ node bin/export-pages.mjs
```

## Install in Ghost

1. Download the packaged theme: [`dist/the-kitchen-archive.zip`](dist/the-kitchen-archive.zip), or clone this repo and run `bash bin/package-theme.sh`.
2. In Ghost Admin, open **Settings → Design & branding → Change theme → Upload theme**, choose the zip and activate it.
3. Set **Site title** to `The Kitchen Archive`.
4. Under **Theme settings**, set:
   - **Archive issue**: `EST. 2025`
   - **Volume tags**: `vol1,vol2` (or leave empty for the single-archive layout)
   - **Category tags**: `aperitifs-drinks,savory-provisions,confections-sweets`
   - **Recipe tags**: `recipe,hash-recipe` (public `recipe` and internal `#recipe` both work)
   - **Background color**: `#F4F1EA` (fallback when a volume tag has no Accent color)
   - **Show authors**: on (turn off to hide recipe and post bylines)
   - **Show dates**: on (turn off to hide published dates)
   - **Show feature images**: on (turn off for a text-only archive)
   - **Show share buttons**: on (turn off to hide the post share card)
5. Create the category tags and one post per recipe. Fill **Custom excerpt** with the tasting note (for example `BOURBON / SMOKE`) and set a **Feature image** for the hero.
6. To enable volumes, create one public tag per volume (for example `Vol. I` with slug `vol1`, `Vol. II` with slug `vol2`), optionally pick an **Accent color** in each tag's settings to set that volume's page background, and give every recipe exactly one volume tag with the category as its primary tag.

If **Category tags** is left empty, every public tag except the volume tags becomes a category tab. If **Volume tags** is empty, volumes are off and a single archive renders as before.

## Content model

| You want                    | Do this                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| a category tab              | a public tag; list its slug in **Category tags**, or leave that setting empty               |
| a volume                    | a public or internal (`#`) tag whose slug is listed in **Volume tags**; give each recipe exactly one |
| a volume background color   | the volume tag's **Accent color** in Ghost tag settings                                     |
| a recipe                    | a published post carrying a **Recipe tags** slug (public `recipe` or internal `#recipe`), with its category as primary tag and its volume tag |
| a default post              | any post without a recipe tag                                                               |
| the tasting note            | post **Custom excerpt** in caps, e.g. `BOURBON / SMOKE`                                     |
| the hero                    | post **Feature image**                                                                      |
| ingredients and preparation | post body: `<h2>Ingredients</h2>` + bulleted list, then `<h2>Preparation</h2>` + paragraphs |
| the order inside a category | publish date, newest first                                                                  |

Accepted preparation headings are `Preparation`, `Method`, `Directions` and `Instructions`.

## Theme settings

| Setting            | Type  | Default     | Notes                                                                                 |
| ------------------ | ----- | ----------- | ------------------------------------------------------------------------------------- |
| `archive_issue`    | text  | `EST. 2025` | Small meta prefix under the site title; the volume label follows after `//`           |
| `volume_tags`      | text  | empty       | Comma-separated public or internal volume tag slugs in dropdown order; empty = no volumes |
| `category_tags`    | text  | empty       | Comma-separated master tag slugs for tabs; empty = all public tags except volume tags |
| `recipe_tags`      | text  | `recipe,hash-recipe` | Comma-separated tag slugs that mark a post as a recipe; public and internal tags both work |
| `background_color` | color | `#F4F1EA`   | Fallback page background; a volume tag's Accent color overrides it while active       |
| `show_authors`     | boolean | `true`    | Show `by {author}` beside recipe titles and under default post titles                 |
| `show_date`        | boolean | `true`    | Show the published date under recipe titles and in the default-post meta row          |
| `show_feature_image` | boolean | `true`  | Show feature image heroes on recipes and default posts                                |
| `show_share`       | boolean | `true`    | Show Share and Copy link buttons in recipe and default-post heads                    |

## Repository layout

```text
the-kitchen-archive/        Ghost 6 theme source + packaged theme README and screenshots
  default.hbs               shell, shared header partial, comments drawer, site footer, bundled script
  home.hbs                  centered cover hero with the volume picker (or the archive when volumes are off)
  index.hbs                 archive template fallback
  post.hbs                  branches between the recipe view and the default-post view
  tag.hbs                   volume chapter view or cross-volume category archive inside the shell
  page.hbs                  static page inside the paper viewport
  author.hbs                author page inside the paper viewport
  error.hbs                 error page inside the paper viewport
  partials/                 tabs, marquee, modals, volume picker, site header, shared site tools, archive home, recipe/default post views, author list and server-rendered recipe skeleton
  page-authors.hbs          multi-author page (/authors/)
  page-posts.hbs            all-posts index (/posts/)
  page-styleguide.hbs       theme styleguide (/styleguide/)
  assets/css/screen.css     the artifact-faithful stylesheet
  assets/js/                api, render, comments, volumes, recipe, search, share, archive, shell, index modules
  assets/built/             compiled CSS bundle, fonts, font licenses and index.js
  screenshots/              README preview images
docs/                       generated GitHub Pages static demo
bin/bundle.mjs              concatenate assets/js/*.js into assets/built/index.js
bin/export-pages.mjs        export the live homepage + data into docs/
bin/package-theme.sh        zip the theme into dist/the-kitchen-archive.zip
scripts/sync-ghost-theme.sh rebuild, validate and rsync the theme into the local Ghost
dist/the-kitchen-archive.zip  ready-to-upload Ghost theme package
.github/workflows/         Pages deploy and theme validation workflows
```

## Development

The theme uses ES modules concatenated into one classic script (Ghost serves only `assets/built/`).

```sh
node bin/bundle.mjs                    # rebuild assets/built/index.js
bash bin/package-theme.sh              # rebuild dist/the-kitchen-archive.zip
./scripts/sync-ghost-theme.sh          # refresh the local Ghost (ghost.localhost)
node bin/export-pages.mjs              # rebuild docs/ from a running Ghost instance
node --check the-kitchen-archive/assets/built/index.js
npx --yes gscan@6.8.0 the-kitchen-archive
```

When editing `the-kitchen-archive/assets/css/screen.css`, bump the `?v=` query on the import in `the-kitchen-archive/assets/built/screen.css`. When editing any JS module, rerun `node bin/bundle.mjs` and bump the script version in `the-kitchen-archive/default.hbs`.

Bundle order is fixed in `bin/bundle.mjs`: `api → render → comments → volumes → recipe → search → share → archive → shell → index`.

## Checks

- `node --check the-kitchen-archive/assets/built/index.js` — bundle syntax.
- `npx --yes gscan@6.8.0 the-kitchen-archive` — Ghost 6 theme compatibility.
- GitHub Actions runs the same checks on every push and pull request.

## Credits

- Design source: the original Kitchen Archive recipe-book artifact.
- Fonts: Playfair Display and Lora under the SIL Open Font License; license files ship in `the-kitchen-archive/assets/built/`.
- Built for [Ghost](https://ghost.org).

## License

[MIT](LICENSE)
