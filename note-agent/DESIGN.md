# Design System: High-End Editorial Markdown

## 1. Overview & Creative North Star: "The Digital Vellum"
This design system moves beyond the utility of a standard markdown editor and into the realm of high-end editorial tools. Our Creative North Star is **"The Digital Vellum."** Just as premium stationery provides a tactile, intentional surface for writing, this system prioritizes the "canvas" over the "chrome."

We break the "template" look by rejecting rigid, boxed-in grids. Instead, we use **intentional asymmetry** and **breathable white space** to guide the eye. Layouts should feel organic—documents shouldn't feel like they are trapped in a browser, but rather resting on a well-lit desk. Clarity is achieved through tonal depth and typographic authority, not through structural lines.

---

## 2. Colors: Tonal Atmosphere
Our palette is a sophisticated range of "non-whites" and "warm grays." It is designed to reduce eye strain while maintaining a crisp, professional energy.

*   **The "No-Line" Rule:** 1px solid borders are strictly prohibited for sectioning or containment. Boundaries are defined solely through background shifts. For example, a sidebar should use `surface-container-low` against a `surface` editor area. 
*   **Surface Hierarchy & Nesting:** Use the `surface-container` tiers to create "nested" depth.
    *   **Level 0 (Base):** `surface` (#f9f9f9) for the primary writing environment.
    *   **Level 1 (Inlay):** `surface-container-low` (#f2f4f4) for secondary utility panels.
    *   **Level 2 (Active):** `surface-container-highest` (#dde4e5) for active states or floating menus.
*   **The Glass & Gradient Rule:** To ensure CTAs don't feel "flat," use a subtle linear gradient on primary buttons (transitioning from `primary` to `primary_dim`). For floating toolbars (like a formatting bar), use a **Glassmorphic effect**: `surface_container_lowest` with 80% opacity and a `20px` backdrop-blur.

---

## 3. Typography: The Editorial Voice
We use **Inter** for its neutral, high-legibility architecture. The hierarchy is designed to make the user’s content feel like a published manuscript.

*   **Authority in Scale:** Use `display-md` for document titles to establish immediate hierarchy.
*   **The Reading Flow:** `body-lg` is the standard for the editor. We use a generous line-height (1.6) and a max-width of `65ch` to ensure optimal readability.
*   **Contrast as Navigation:** Use `primary` (#5f5e5e) for active text and `on_surface_variant` (#5a6061) for secondary metadata. Labels (`label-md`) should always be in uppercase with `0.05em` letter spacing to provide a "technical" contrast to the fluid body text.

---

## 4. Elevation & Depth: Tonal Layering
Traditional shadows and borders are replaced by a "Layering Principle" that mimics physical sheets of paper.

*   **Ambient Shadows:** For floating elements like modals or pop-overs, use a "Cloud Shadow." 
    *   *Spec:* `0px 12px 32px rgba(45, 52, 53, 0.06)`. 
    *   The shadow color is derived from `on-surface` at a very low opacity to feel like natural ambient light.
*   **The "Ghost Border" Fallback:** If accessibility requires a container edge, use a Ghost Border: `outline-variant` at **15% opacity**. It should be felt, not seen.
*   **Soft Transitions:** Transitions between surfaces (e.g., from a list item to a selected state) should use a `200ms ease-out` curve to mimic the way light shifts on a surface.

---

## 5. Components: Minimalist Primitives

### Editor Canvas
The central writing area. No borders. The "margin" is defined by a large padding (e.g., `64px` or `80px`) that creates a focused, immersive experience.

### Buttons (The "Soft-Tactile" Variant)
*   **Primary:** Background `primary`, text `on_primary`. No border. A subtle `lg` (0.5rem) corner radius.
*   **Tertiary (Ghost):** No background. Use `primary` for text. On hover, shift the background to `surface-container-high`.

### Inputs & Search
Fields should not have a bottom line or a full border. Use `surface-container-low` as a solid background block with `md` roundedness. The focus state is indicated by a subtle shift to `surface-container-highest`.

### Cards & Lists (The Divider-Free Approach)
Forbid the use of divider lines. Separate list items (like a file browser) using `8px` of vertical white space. The "Selected" item is indicated by a `surface-container-high` background and a small `4px` "pill" of `primary` color at the leading edge.

### Floating Format Bar (Specialty Component)
A signature element for this editor. A floating pill-shaped container (`full` roundedness) using the **Glassmorphism** rule. This keeps the focus on the text while keeping tools accessible.

---

## 6. Do’s and Don'ts

### Do:
*   **Do** use `surface-container-lowest` (#ffffff) to highlight the most important interactive element on a page (the "Paper" effect).
*   **Do** embrace asymmetry. A sidebar on the left and a meta-data panel on the right should have different widths to create a dynamic, editorial feel.
*   **Do** use `tertiary` (#486272) for subtle accents like "Saved" indicators or word counts.

### Don't:
*   **Don't** use black (#000000). Always use `on_surface` (#2d3435) for text to maintain the soft aesthetic.
*   **Don't** use standard "drop shadows" with high opacity. If the shadow is obvious, it's too dark.
*   **Don't** cram elements. If a layout feels "busy," increase the padding of the parent container by `16px`.