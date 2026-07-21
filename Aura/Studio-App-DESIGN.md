---
version: alpha
name: ØDE Atelier Architecture Studio Template
description: A high-end architecture portfolio characterized by extreme restraint, monochrome materiality, and cinematic pacing. The design utilizes brutalist foundations (concrete, lime, light) paired with sophisticated motion design and a Swiss-inspired layout.
colors:
  primary: "#16161A"
  secondary: "#E8E6E1"
  accent: "#6B7480"
  scrim: "rgba(22, 22, 26, 0.45)"
typography:
  headings:
    family: "Inter Tight"
    weight: 500
    letterSpacing: "-0.02em"
  serif:
    family: "Cormorant Garamond"
    weight: 200
  monospace:
    family: "IBM Plex Mono"
    weight: 400
    letterSpacing: "0.2em"
  ui:
    family: "Geist"
    weight: 400
spacing:
  headerHeight: "80px"
  containerPadding: "1.5rem"
  sectionGap: "10rem"
rounded:
  card: "16px"
  button: "999px"
components:
  glassHeader: "Frosted background (72% opacity) with 14px blur and subtle bottom border."
  tiltCard: "3D perspective cards with pointer-tracked glare effect and internal Z-axis shifts."
  marquee: "Velocity-sensitive text track that mirrors scroll speed and direction."
  loader: "Minimalist full-screen overlay featuring a large tabular-numeral counter."
---

## Overview
ØDE Atelier is defined by a visual language of "Architecture of Restraint." The personality is quiet, monumental, and precise. It avoids decorative fluff in favor of raw materials—specifically concrete and light. The layout is spaced with large vertical voids, giving content room to breathe. Motion is a core pillar: every scroll interaction feels weighted, using clip-path wipes, cinematic cross-dissolves, and velocity-based skews that suggest physical mass and inertia.

## Colors
The palette is strictly limited to an off-black background (`#16161A`), a bone-white text color (`#E8E6E1`), and a slate-grey accent (`#6B7480`). Translucency is used as a material, with frosted glass navbars and gradient scrims on imagery to maintain legibility while preserving the deep, moody atmosphere.

## Typography
- **Primary Brand (Inter Tight):** Used for titles and headers to provide a modern, architectural feel with tight tracking.
- **Secondary Serif (Cormorant Garamond):** Used in the hero/manifesto sections for a traditional, editorial touch.
- **Technical (IBM Plex Mono):** Used for metadata, counters, labels, and navigation. This font communicates precision, like blueprints or architectural documentation.
- **Functional (Geist):** Reserved for smaller UI elements and specific callouts.

## Layout
The layout follows a grid-heavy structure but breaks it with wide gutters and oversized typography. Most sections utilize a 12-column grid. Large images often span 7-8 columns, with captions or metadata occupying the remaining space to create asymmetrical balance. The "Process" section specifically breaks the vertical flow for a pinned horizontal scrub.

## Elevation & Depth
Depth is not achieved through drop shadows, but through layering and movement.
- **Glass Surfaces:** The header and hero window use `backdrop-filter: blur(14px)` to appear as floating glass layers.
- **3D Tilt:** Team cards use CSS `perspective` and `translateZ` to pull elements toward the user on hover.
- **Grain:** A persistent SVG noise overlay sits at 5% opacity across the entire viewport to give the digital surface a tactile, film-like texture.

## Shapes
Architecture is reflected in the sharp, rectilinear geometry of the layout. High-quality imagery uses a `clip-path: inset(100% 0 0 0)` to reveal itself as a vertical wipe, mimicking a blind or a rising wall. Buttons and specific UI elements use "Pill" shapes (`rounded-full`) to contrast against the hard edges of the grid.

## Components
- **Site Header:** Fixed glass navigation that transforms from transparent to frosted upon scroll.
- **Mac-Window Hero:** A centered card mimicking a studio application interface with macOS-style window controls and a gradient border.
- **Custom Cursor:** A crosshair ring with a center dot that uses `mix-blend-mode: difference` to remain visible across light and dark imagery.
- **Horizontal Track:** A pinned gallery component that scrolls sideways while the page remains locked in place.
- **Cinematic Plates:** A full-bleed image slider with synchronized cross-fading captions.

## Page Sections

### Navigation
A minimal fixed header. Left-aligned monogram "ØDE —". Centered monospace links for works and studio. Right-aligned "Enquire" CTA with a directional arrow icon. On mobile, this collapses into a full-screen menu with large, rising text links.

### Hero Manifesto
A "Studio.app" window floating over a dark radial gradient background. Features a mix of Serif and Mono fonts. A primary "Begin here" button with a 1px gradient border leads the user into the portfolio.

### Selected Work (Pinned)
A cinematic entry point where the image of "Monolith House" is pinned to the viewport. As the user scrolls, the image scales down from 1.08 to 1.0 while text lines rise sequentially from an invisible mask.

### The Practice (Numbers)
A four-column grid showing large tabular numbers. These count up on entry, echoing the loader animation. Each number is underlined by a 1px border that shifts color to the accent for the final item.

### Project Gallery
Large-scale project entries using asymmetrical grid placement. Images use a vertical wipe reveal. Metadata (project number, location, year) is presented in small-caps monospace.

### The Process (Horizontal Scrub)
A high-contrast section that pins the scroll. Horizontal motion reveals a sequence from "The Quarry" to "The Room," showing architectural stages with synchronized captions and shimmer-text headings.

### The Plates
An atmospheric, full-bleed section where multiple images cross-dissolve based on scroll position. A side-aligned counter (e.g., 01 / 04) tracks the active slide. Content is anchored to the bottom with a fixed height to prevent layout shifts during transitions.

### The Team
A grid of four portrait cards featuring 3D tilt effects. On hover, portraits shift from a muted tone to a high-contrast monochrome with a radial sheen following the mouse.

### Footer & Contact
Large-scale typography ("Build less. Build better."). A magnetic "Start an enquiry" button. The section includes a functional clock showing Oslo/Zürich time and a 3-column breakdown of physical studio locations and social links.

## Motion & Interaction
- **Velocity Skew:** Images subtly tilt (skewY) during fast scrolling to simulate physics.
- **Magnetic Buttons:** Primary CTAs pull toward the cursor when in proximity.
- **Shimmer Text:** Gradient headers that sweep light across the characters continuously.
- **Scroll Spy:** Navigation links underline themselves automatically as the corresponding section enters the viewport.

## Do's and Don'ts
- **Do** use high-contrast monochrome photography.
- **Do** maintain extreme vertical spacing between sections (10rem+).
- **Do** use tabular numbers for all counting elements.
- **Don't** use bright colors outside of the defined `#6B7480` accent.
- **Don't** use standard CSS transitions for scroll-driven animations; use GSAP/Lenis for precise scrubbing.
- **Don't** use borders for most containers; rely on spacing and subtle color changes for separation.

## Accessibility
- Focus-visible outlines are mapped to the accent color with a 4px offset.
- Reduced-motion fallbacks are implemented: horizontal scrubs become vertical, and 3D tilts are disabled.
- Aria-labels are applied to icon-only buttons like the mobile menu toggle.
- Fail-safe intro script: Loader is forcefully removed after 6 seconds if JavaScript fails to initialize.

## Assets
1. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/917d6f93-fb36-439a-8c48-884b67b35381_1600w.jpg` (Monolith House)
2. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/99ba349f-6119-4d26-b759-12862567fbc0_3840w.webp?w=800&q=80` (House Hein)
3. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/c543a9e1-f226-4ced-80b0-feb8445a75b9_1600w.jpg` (Tarn Chapel)
4. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/5bab247f-35d9-400d-a82b-fd87cfe913d2_1600w.webp` (The Quarry)
5. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/30104e3c-5eea-4b93-93e9-5313698a7156_1600w.webp` (Formwork)
6. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/4734259a-bad7-422f-981e-ce01e79184f2_1600w.jpg` (The Cure)
7. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/e723befe-bea7-48c6-bc18-fc7e1bf3de02_3840w.jpg` (Plate 1)
8. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/4a82ca5b-ffa7-4e34-81d1-7b20a0bbd06d_3840w.webp` (Plate 2)
9. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/7a057df0-bf92-44f7-8166-01c41876609d_3840w.jpg` (Plate 3)
10. `https://hoirqrkdgbmvpwutwuwj.supabase.co/storage/v1/object/public/assets/assets/e8f58e4b-4eb6-4d63-b766-a57b706412db_3840w.jpg` (Plate 4)
11. `https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap` (Typography Set 1)
12. `https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;500&family=Geist:wght@300;400;500&display=swap` (Typography Set 2)
13. `https://cdn.tailwindcss.com` (Framework)
14. `https://code.iconify.design/iconify-icon/2.1.0/iconify-icon.min.js` (Icons)
15. `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js` (Motion Engine)
16. `https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.min.js` (Smooth Scroll)

### Exported Codebase Asset Inventory
1. other: https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js
   Context: index.html: markup attribute; index.html: absolute url literal
2. other: https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/SplitText.min.js
   Context: index.html: markup attribute; index.html: absolute url literal
3. other: https://www.googletagmanager.com/gtag/js?id=G-2M6V79H761
   Context: index.html: markup attribute; index.html: absolute url literal
4. other: %23n
   Context: index.html: css url()
5. other: http://www.w3.org/2000/svg
   Context: index.html: absolute url literal
6. other: https://images.unsplash.com/photo-1529421308418-eab98863cee4?q=80&amp;w=1200&amp;h=630&amp;fit=crop&amp;auto=format&amp;sat=-100
   Context: index.html: absolute url literal
7. other: https://ode-atelier.com/
   Context: index.html: absolute url literal
