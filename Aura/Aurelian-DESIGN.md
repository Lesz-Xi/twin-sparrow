---
version: alpha
name: Aurelian High-End SaaS Template
description: A sophisticated, high-contrast generative design system rooted in Japanese aesthetic principles (Ma, Shibui, Wabi-Sabi) featuring a monochromatic palette, deep textures, and kinetic card interactions.
colors:
  primary: "#AFB9A7" # Off Green / Accent
  background: "#F8F5EC" # Off Beige / Light Mode
  surface: "#2C2B2B" # Off Black / Dark Mode
  muted: "#B1AB99" # Off Brown
  border: "rgba(44, 43, 43, 0.1)"
typography:
  heading: "Gloock / Parabole Trial"
  body: "Manrope / Inter"
  accent: "Decima Mono Pro"
  baseSize: "16px"
  tracking: "widest"
spacing:
  headerHeight: "4.5rem"
  sectionPadding: "24px 32px"
rounded:
  default: "0px"
  cards: "12px"
  buttons: "9999px"
components:
  header: "fixed backdrop-blur-md border-b text-xs font-decima"
  button-primary: "rounded-full border px-5 py-2.5 transition-all overflow-hidden uppercase"
  card-stack: "perspective-distant transform-style-preserve-3d absolute-positioning"
  accordion: "border-b details-summary group animation-sweep"
---

## Overview
Aurelian is a high-end, editorial-style SaaS platform that prioritizes visual hierarchy and "Quiet Elegance" (Shibui). The interface is characterized by generous negative space (Ma), a sophisticated desaturated color palette, and a blend of classic serif headings with technical monospaced accents. The motion language is deliberate and physics-based, utilizing draggable card stacks and scroll-triggered blur reveals to create a sense of "Kinetic Framework."

## Colors
- **Off Beige (#F8F5EC)**: Primary background color for light sections; soft and parchment-like.
- **Off Black (#2C2B2B)**: Deep text and dark-mode background; utilized for high-contrast storytelling.
- **Off Green (#AFB9A7)**: The primary accent color for icons, highlights, and specialized UI elements.
- **Off Brown (#B1AB99)**: Muted secondary surface color.
- **Translucency**: Extensive use of 70% opacity backgrounds for headers and overlays to maintain depth.

## Typography
- **Headings**: Gloock (or Parabole Trial fallback). High-contrast serif used for large, impactful statements. Characterized by tight tracking and lowercase descriptors.
- **Body**: Manrope (or Inter fallback). Modern sans-serif with medium weight for readability.
- **Technical Accent**: Decima Mono Pro. Used for navigation items, labels, numbering, and metadata to reinforce a structured, system-driven aesthetic.
- **Styles**: Text is predominantly uppercase with tracking-widest (approx 0.1em - 0.5em) for labels.

## Layout
- **Structure**: A single-column vertical flow with high-density detail areas and low-density "breathing" zones.
- **Grid**: 4-column asymmetric grid for blog/studio notes; horizontal 3-column grid for pricing and feature cards.
- **Header**: Fixed top navigation at 4.5rem height with a 1/3-1/3-1/3 split for logo, nav, and CTA.
- **Constraints**: 100% width with internal max-widths of 5xl (approx 1280px) for centered content blocks.

## Elevation & Depth
- **Noise Overlay**: A persistent 2% opacity fractal noise filter (`#noiseFilter`) is applied globally to add tactile grain.
- **Shadows**: Large, soft multi-layered shadows on floating elements (e.g., `rgba(15,15,15,0.5) 0px 25px 50px -12px`).
- **3D Perspective**: Use of `perspective: 1200px` on container surfaces to facilitate Z-axis card transformations.

## Shapes
- **Cards**: 12px border radius (`rounded-xl`).
- **UI Elements**: Buttons are either strictly rectangular (0px radius) for technical look or fully rounded (pill-shaped) for interactive CTAs.
- **Media**: Rectangular images with strict overflow-hidden constraints to maintain sharp edges.

## Components
- **Kinetic Cards**: Draggable Z-stack elements using GSAP. Each card features a 1px white border (`outline`) and a gradient overlay for depth.
- **Accordion (Workflow)**: Minimalist `details` rows with `solar:add-circle-linear` icons. Content expands with a 0.3s sweep animation.
- **Status Labels**: Monospaced text wrapped in `(parentheses)` used for section numbering and principle labeling.
- **Interactive Buttons**: Hover states involve "fill-up" animations where a background layer translates from the bottom to the top.

## Page Sections
### Navigation
Fixed height header. Left: Aurelian logo (SVG). Center: Monospaced uppercase links with slash delimiters. Right: Pill button with sliding arrow interaction.

### Hero Section
Full-screen height. Central feature is a 3D perspective "Cards Stage." Background is a muted `#6c6b67` with vertical Japanese text labels on the right edge. Interactive hint at the bottom center: "Drag the cards — they remember."

### Philosophy (Context) Block
Background: `#B3B3B3` (Gray/Beige). Features an overlay grid (4rem x 4rem squares). High-impact serif text "Context Before Canvas" aligned to the right. Left side contains vertical monospaced descriptions.

### Product (Build) Block
Clean off-beige background with a vertical dividing border. Left: Large serif title. Right: High-contrast image with a central play button (Watch Demo).

### Gallery (Parallax Panels)
Sticky scroll panels. Each panel contains a massive background text label (25vw size, 30% opacity) and a central focused product image. Content transitions using GSAP blur and Y-axis transforms.

### Studio Notes (Asymmetric Grid)
A 4-column, 2-row grid. Top-left occupies 2x2 space with a gradient-labeled image. Remaining slots are filled with text blocks featuring horizontal accent lines and desaturated avatars.

## Motion & Interaction
- **Scroll Reveals**: Headings use GSAP to split text into words, which then translate up from `y: 100` with `blur(12px)` to `blur(0px)`.
- **Parallax Images**: Background images use a scrubbed parallax effect shifting from `y: -15%` to `15%`.
- **Lenis Smooth Scroll**: Implementation of Lenis for normalized inertial scrolling across all browsers.
- **Hover Effects**: Buttons utilize a `translate-y` fill effect for the background and arrow icons that transition from `opacity-0` to `opacity-100` while moving into view.

## Do's and Don'ts
- **Do**: Use generous white space between sections. Stick to a monochromatic palette with only one accent color. Use monospaced fonts for all technical/meta information.
- **Don't**: Use vibrant gradients or multiple accent colors. Do not use border-radii on buttons except for specific pill-shaped CTAs. Avoid standard sans-serif for headings.

## Accessibility
- **Contrast**: High contrast ratios (Off Black on Off Beige).
- **Screen Readers**: Aria-hidden attributes applied to decorative icons and redundant labels in interactive buttons.
- **Motion**: Reduced motion fallback via the `aura-preview-performance-controller` script which can pause transitions and animations.

## Assets
1. GSAP: https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js
2. Lenis: https://cdn.jsdelivr.net/gh/studio-freight/lenis@1.0.29/bundled/lenis.min.js
3. Font Gloock: https://fonts.googleapis.com/css2?family=Gloock&display=swap
4. Font Manrope: https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700;800&display=swap
5. Asset 1: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/c9151d42-d755-4ed2-8f34-097ecfd4320e_800w.webp
6. Asset 2: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/cf7ca9cf-c49c-434f-b5cb-119b06114144_800w.webp
7. Asset 3: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/d3dbc0b1-906a-4f37-a104-3f45e190cd8e_800w.jpg
8. Asset 4: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/e8434c85-a821-467d-8899-e9f0d5e32184_1600w.webp
9. Asset 5: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/9b92df11-f573-47bf-8456-b9b5e804e02d_3840w.webp
10. Asset 6: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/ad086340-d0f8-4ac6-a4f6-7feb37c07aa3_1600w.jpg
11. Asset 7: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/variants/7d64f359-68e3-476b-aa9c-20a08cde8a4e/3840w.jpg
12. Asset 8: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/4285ade0-de31-4951-a125-665bacf4a361_1600w.webp
13. Asset 9: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/b80cf7d6-8613-4129-8a39-56fd799192ed_3840w.webp
14. Asset 10: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/6d879cd0-1dee-4ebf-8c05-b72233478939_1600w.jpg
15. Asset 11: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/279445b3-fbf4-488d-aca5-8e458970dd1a_3840w.png
16. Asset 12: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/de911960-07fc-46a3-9586-c22c5f61971e_3840w.png
17. Asset 13: https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/f3e744c3-ea42-4a7d-9224-d98162aee099_1600w.png

### Exported Codebase Asset Inventory
1. other: https://cdn.tailwindcss.com
   Context: index.html: markup attribute; index.html: absolute url literal
2. other: https://code.iconify.design/iconify-icon/1.0.7/iconify-icon.min.js
   Context: index.html: markup attribute; index.html: absolute url literal
3. other: https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/ScrollTrigger.min.js
   Context: index.html: markup attribute; index.html: absolute url literal
4. other: https://www.googletagmanager.com/gtag/js?id=G-2M6V79H761
   Context: index.html: markup attribute; index.html: absolute url literal
5. other: https://github.com
   Context: index.html: markup attribute; index.html: absolute url literal
6. other: https://images.unsplash.com/photo-1438761681033-6461ffad8d80?q=80&w=100&auto=format&fit=crop&sat=-100
   Context: index.html: markup attribute; index.html: absolute url literal
7. other: %23noiseFilter
   Context: index.html: css url()
8. font: https://framerusercontent.com/assets/0y4e2dnjbvXv2rIsO8uj8iBVs.woff2
   Context: index.html: css url(); index.html: absolute url literal; index.html: asset string literal
9. font: https://framerusercontent.com/assets/dQxMUUKNHsT2SlXtsq1ClLU9uiA.woff2
   Context: index.html: css url(); index.html: absolute url literal; index.html: asset string literal
10. font: https://framerusercontent.com/assets/5vvr9Vy74if2I6bQbJvbw7SY1pQ.woff2
   Context: index.html: css url(); index.html: absolute url literal; index.html: asset string literal
11. font: https://framerusercontent.com/assets/EsB0jFgJKAyzoh1vb6s3GNYOF4Q.woff2
   Context: index.html: css url(); index.html: absolute url literal; index.html: asset string literal
12. other: http://www.w3.org/2000/svg
   Context: index.html: absolute url literal
