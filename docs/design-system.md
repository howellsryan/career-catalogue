# Design System

The living design spec. `verifier` judges screenshots against it. Values live in `assets/css/styles.scss`; decisions live in [`adr/`](adr/README.md).

## Idea

A catalogue you can see. Every post is a book on a shelf, coloured by subject. Bold colour belongs to the shelf, post covers, topic headings and the practice band; everything around it stays quiet.

## Subjects

| Subject | Token | Ground |
| :--- | :--- | :--- |
| Leading people | `--subject-people` | Cobalt |
| Delivery | `--subject-delivery` | Marigold |
| Applied AI | `--subject-ai` | Vermilion |
| Engineering craft | `--subject-craft` | Bottle green |
| Career and life | `--subject-life` | Lilac |

- A post's **first tag** picks its subject through `_data/subjects.yml` and `_includes/subject.html`.
- `data-subject` on an element sets `--cloth` and `--cloth-ink` for everything inside it.
- Subject colours are grounds and markers, never text colours, and are always paired with their `-ink`.
- They are the same in light and dark themes. Links and buttons use `--accent`, which changes with the theme.

## Type

| Use | Face | Setting |
| :--- | :--- | :--- |
| Page titles | Archivo | Weight 780, width 78 to 82%, line height about 1 |
| Section headings | Archivo | Weight 750, width 88% |
| Spines | Archivo | Weight 650, width 76%, set vertically |
| Interface and short copy | Archivo | Normal width |
| Posts, About, the daily fact | Literata | 1.125rem at 1.72 line height, 41rem measure |

No all-caps labels. Numbers that line up use tabular figures.

## Layout

- `--wrap` is 76rem; the shelf, post covers and the practice band run the full width of the window.
- Lists are ruled rows, not card grids: posts, practice tools, topics. Cards are for interactive panels and product plates.
- Corners are `--radius` for controls and `--radius-lg` for plates and panels.

## Components

- **Shelf** (`index.html`, `home.js`): spine height follows reading time, capped at 10 minutes. Titles over 24 characters get a wide spine, and only the part before `": "` is shown. It is one tab stop with arrow-key movement. Filtering slides books off the shelf.
- **Entry** (`_includes/post-row.html`): catalogue number, title, description, subject and date.
- **Post cover** (`_layouts/post.html`): subject ground, number, title, description. The contents list is built by `post.js` when a post has at least three headings: sticky beside the text from 1080px, a closed disclosure below that.
- **Product plate** (`products.html`): the product's own `ground` and `ink`, a real screenshot, three checkable facts and one action.
- **Navigation** (`_data/navigation.yml`): a bar from 860px, a popover sheet below it. The sheet needs no JavaScript.
- **Practice tools** (`practice.scss`): classes prefixed `px-`, on the site tokens.

## Motion

Books settle onto the shelf once when the home page loads, spines lift on hover, and filtered books slide away. Page changes use a cross-fade where the browser supports it. All of it stops under `prefers-reduced-motion`.

## Quality floor

320px wide with no sideways scrolling, controls around 44px tall, WCAG 2.2 AA contrast in both themes, visible focus, and readable content without JavaScript. `scripts/ui-check.mjs` checks what can be automated.
