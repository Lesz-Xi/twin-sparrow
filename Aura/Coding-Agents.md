---
version: alpha
name: Relace AI Developer Landing Page
description: A futuristic, technical developer landing page characterized by editorial typography, high-density mono-spaced details, and a dark, high-contrast aesthetic. It emphasizes agentic coding models and high-performance metrics.
colors:
  primary: "#FCAA2D"
  background: "#171717"
  surface: "#191918"
  surface-light: "#262626"
  text-primary: "#F5F5F5"
  text-secondary: "rgba(245, 245, 245, 0.6)"
  text-muted: "rgba(245, 245, 245, 0.4)"
  accent-white: "#FFFFFF"
typography:
  display:
    family: "Parabole Trial"
    weights: [400, 500, 700]
    size: "48px - 64px"
    lineHeight: "1.05"
  body:
    family: "Inter"
    weights: [400, 700]
    size: "18px"
  mono:
    family: "Decima Mono Pro"
    size: "10px - 12px"
    letterSpacing: "0.03em"
    case: "uppercase"
spacing:
  section-padding: "6rem"
  container-max: "1400px"
rounded:
  sm: "2px"
components:
  button:
    bg: "{colors.accent-white}"
    text: "#171717"
    radius: "2px"
    font: "{typography.mono}"
  card:
    bg: "rgba(38, 38, 38, 0.4)"
    border: "rgba(255, 255, 255, 0.06)"
    radius: "2px"
---

## Overview
Relace AI is designed with a "Technical Editorial" aesthetic. It combines a stark dark-mode foundation with high-precision typographic elements typical of technical documentation and high-end design journals. The layout is spacious but dense with information, utilizing fine lines (1px) and ruler-style dividers to evoke a sense of engineering precision. The tone is authoritative, clean, and forward-looking, using motion to reinforce stability rather than decoration.

## Colors
The palette is primarily monochromatic, using `neutral-900` (#171717) for the background and `neutral-100` (#F5F5F5) for primary text. The sole accent color is a warm amber-orange (#FCAA2D), used sparingly for numbering, highlights, and secondary icons. Background images are treated with a grayscale and sepia filter (0.2 - 0.3) to maintain visual cohesion with the dark theme.

## Typography
- **Display Sans**: Parabole Trial is used for large headings, featuring tight leading (1.05) and a mix of weights (Normal for context, Medium for emphasis).
- **Functional Mono**: Decima Mono Pro is the workhorse for labels, navigation, and technical metadata. It is almost always uppercase with wide tracking.
- **Interface Text**: Inter is used for body copy and paragraph text, set at 1.125rem for readability against the dark background.

## Layout
The design follows a 1400px maximum width container. Sections are separated by `neutral-800` borders and 6rem vertical padding. Content frequently utilizes a 2-column asymmetric grid (e.g., 50/50 or 60/40) for hero and feature highlights, while secondary features use a standard 3-column grid.

## Elevation & Depth
- **Surfaces**: Most surfaces are flat or slightly translucent (`bg-neutral-800/40`).
- **Shadows**: Large components like terminal windows use a `shadow-2xl` for depth.
- **Overlays**: Interactive elements (like the cookie banner) use solid `neutral-800` backgrounds to sit atop the page content.

## Shapes
Shapes are strictly geometric and sharp. The primary radius is `rounded-sm` (approx 2px), creating a "tool-like" feel. Circles are used only as decorative markers on grid lines or for terminal control buttons.

## Components
- **Futuristic Buttons**: Rectangular with sharp corners. On hover, they feature a light-sweep effect (skewed gradient) and a subtle amber glow.
- **Futuristic Cards**: Low-opacity dark backgrounds with a 1px border. Hovering triggers a translateY(-4px) lift and an amber border glow.
- **Ruler/Timeline**: A custom component consisting of 1px vertical ticks of varying heights (full, 50%, 25%) creating a measurement scale.
- **GitHub Row**: A horizontal list item that dims siblings on hover (`opacity: 0.35`) and slides the title right while changing color to amber.
- **Terminal Window**: A dark slate (#151515) container with three dot controls and mono-spaced content.

## Page Sections

### Navigation
A transparent header with the Relace logo (left), mono-spaced uppercase navigation links (center), and a call-to-action button (right). The nav uses 60% opacity for links, becoming white on hover.

### Hero Section
Features a split layout. The left side contains a large display heading across two lines. The right side contains a lead paragraph and two "futuristic" buttons (White Primary and Dark Secondary).

### Logo Ticker
A horizontal belt bounded by 1px borders. It features a labels-first approach (mono text on the left) followed by a scrolling list of high-contrast partner logos (Lovable, Orchids, Magic Patterns, a0.dev).

### Visual Map / Figure 001
A technical visualization area. It uses an Unsplash landscape image under a heavy sepia/grayscale filter and a 30% opacity grid overlay. A terminal window sits at the center, surrounded by circular connection lines and floating "Fig" labels. It is capped by a functional ruler-tick divider.

### Feature Blocks (SwiftUI, Metrics, Testimonials)
These sections follow a standardized header format: numbering (e.g., 01 — Native), followed by a Display H2. Content is arranged in 3-column grids of `card-futur` components. Metrics use large amber display numbers.

### GitHub Projects List
A catalogue-style section. Instead of cards, it uses full-width rows with numbering on the left and an arrow icon on the right. Hover interactions are highly dynamic, emphasizing the specific project selected.

### FAQ
A vertical stack of accordion elements (`details/summary`). Questions use 1px borders and a plus icon that rotates 45 degrees when opened.

### Bottom CTA
A large-scale repetition of the hero typography style, transitioning the user toward the conversion goal. It ends with a 128px high "Landscape Strip" that anchors the page visually.

## Motion & Interaction
- **Entrance Animations**: Sections fade and slide up (y: 40-60) using GSAP's Power3 ease when scrolled into view.
- **Clip Reveal**: Code terminal windows use an `inset` clip-path animation to reveal from bottom to top.
- **Button Sweep**: A gradient light-sweep effect triggered on button hover.
- **Hover Dimming**: In the GitHub list, non-hovered items drop to 35% opacity to focus user attention.

## Do's and Don'ts
- **Do**: Use 1px borders for all dividers.
- **Do**: Maintain strict uppercase for all mono-spaced text.
- **Do**: Use amber (#FCAA2D) only as a functional accent or highlight color.
- **Don't**: Use rounded corners larger than 4px.
- **Don't**: Use vibrant or high-saturation colors in imagery; always apply the grayscale/sepia filter.

## Accessibility
- **Selection Color**: High-contrast white background with neutral-900 text for selected content.
- **Focus States**: Implemented via Tailwind's default focus rings, though primarily visible on interactive elements.
- **Reduced Motion**: All GSAP animations are wrapped in a check for `prefers-reduced-motion`.

## Assets
1. `Relace Logo`: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/917d6f93-fb36-439a-8c48-884b67b35381_1600w.jpg
2. `Landscape Background`: https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=2400&auto=format&fit=crop
3. `SaaS Template Preview`: https://images.unsplash.com/photo-1461749280684-dccba630e2f6?q=80&w=1200&auto=format&fit=crop
4. `Portfolio Template Preview`: https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&w=1200&auto=format&fit=crop
5. `Docs Template Preview`: https://images.unsplash.com/photo-1558655146-9f40138edfeb?q=80&w=1200&auto=format&fit=crop
6. `Font - Parabole Regular`: https://framerusercontent.com/assets/0y4e2dnjbvXv2rIsO8uj8iBVs.woff2
7. `Font - Parabole Medium`: https://framerusercontent.com/assets/dQxMUUKNHsT2SlXtsq1ClLU9uiA.woff2
8. `Font - Parabole Bold`: https://framerusercontent.com/assets/PX9JSONDIAO3ZJodmW6Qu6ujDc.woff2
9. `Font - Inter Regular`: https://framerusercontent.com/assets/5vvr9Vy74if2I6bQbJvbw7SY1pQ.woff2
10. `Font - Inter Bold`: https://framerusercontent.com/assets/1K3W8DizY3v4emK8Mb08YHxTbs.woff2
11. `Font - Decima Mono`: https://framerusercontent.com/assets/EsB0jFgJKAyzoh1vb6s3GNYOF4Q.woff2

### Exported Codebase Asset Inventory
1. other: https://cdn.tailwindcss.com
   Context: index.html: markup attribute; index.html: absolute url literal
2. other: https://unpkg.com/lucide@latest
   Context: index.html: markup attribute; index.html: absolute url literal
3. other: https://www.googletagmanager.com/gtag/js?id=G-2M6V79H761
   Context: index.html: markup attribute; index.html: absolute url literal
4. other: https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js
   Context: index.html: markup attribute; index.html: absolute url literal
5. other: https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js
   Context: index.html: markup attribute; index.html: absolute url literal
6. other: https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&amp;w=2400&amp;auto=format&amp;fit=crop
   Context: index.html: markup attribute; index.html: absolute url literal
7. other: https://images.unsplash.com/photo-1461749280684-dccba630e2f6?q=80&amp;w=1200&amp;auto=format&amp;fit=crop
   Context: index.html: markup attribute; index.html: absolute url literal
8. other: https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&amp;w=1200&amp;auto=format&amp;fit=crop
   Context: index.html: markup attribute; index.html: absolute url literal
9. other: https://images.unsplash.com/photo-1558655146-9f40138edfeb?q=80&amp;w=1200&amp;auto=format&amp;fit=crop
   Context: index.html: markup attribute; index.html: absolute url literal
