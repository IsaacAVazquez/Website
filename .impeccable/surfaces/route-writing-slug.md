---
version: 1
slug: "route-writing-slug"
primary_target: "route:/writing/[slug]"
related_targets: ["src/app/writing/[slug]/page.tsx","src/components/analytics/ArticleCodeCopy.tsx","src/components/ui/AuthorBio.tsx","scripts/data/articleCoverImages.ts"]
---

Updated on 2026-09-28 by the responsive pass. Inline code breaks anywhere, so a long path no longer pushes a phone sideways, and the previous and next links sit side by side from 640px with Next set right, but stack and set left on a phone.

# Article reading view surface brief
Checked against the code on 2026-11-02.

The `/writing/[slug]` route, rendered by `src/app/writing/[slug]/page.tsx`, with the code copy control in `src/components/analytics/ArticleCodeCopy.tsx`, the end bio in `src/components/ui/AuthorBio.tsx`, and the cover plan in `scripts/data/articleCoverImages.ts`.

## Mode and audience

Mode is Read, so structure for comprehension comes first. The audience is a Haas or product peer arriving from LinkedIn or an AI answer who wants to see how Isaac reasons, plus keyboard, screen reader and one-handed phone readers. The job is to reach the argument quickly and read it.

## Visual world

Articles are Catalog 97, as shipped. They render inside `Catalog97ToolShell` and their components read `--c97-*` tokens directly. `DESIGN.md` now describes Catalog 97 and governs them. Before the pre-2026-09-16 bridge, the header changed world on the click in from `/writing`, and the decision recorded below was about that change; the index and the article now share one shell, so that decision no longer has anything to decide. Contrast figures below were measured before the 2026-09-27 close-out and may need re-measuring.

## Decisions not to re-litigate (settled 2026-09-14)

The two-world header between Catalog 97 routes and articles stays, and only its labels changed, to Work and Résumé. Body type size and measure are unchanged, at 16px in muted ink. The article ending, Previous and Next across topics, and the hover-lift topic cards are unchanged.

Covers follow a decision Isaac made on 2026-09-14 after all 57 fetched covers were viewed. The 31 that showed the wrong subject were dropped, so the post shows no hero, its plan entry is `editorial-card`, and the file and credit are removed. The other 26 were kept with alts written from what is visible, and their plan entries are `manual`. A post without a real photo renders no hero at all, and the generated `/writing/<slug>/opengraph-image` stays as metadata only.

## Verified state, with measured evidence

A post-fix computed-value sweep on 2026-09-14 found that posts without a photo render no hero, with the body starting at y 635 at 1440 and y 745 at 390 on the investment platform post. Photo posts keep the hero and credit. Eight sampled dropped-cover posts returned 200 with no hero and `og:image` still set, and no deleted cover path is referenced or requested on those posts, `/writing` or `/`. Six sampled kept alts read as alts. The copy button reads 16.41:1 in light and 15.49:1 in dark, is 44px tall, clears the first code line by 11px, and announces "Code copied to clipboard". Nav and breadcrumb labels read Work and Résumé. Both headshots are 56 by 56 and round. A missing post returns 404 and every robots tag says noindex.

Across 56 combinations of four articles, two topic pages and `/investments` at 390, 768, 1024 and 1440 in light and dark, the regression sweep found one `main` and one `h1` everywhere, no overflow, 0 console errors, 0 failed requests and CLS 0.

## False positives worth not re-deriving

The in-page detector overlay is blocked by the enforcing CSP in `src/proxy.ts`. The detector reads nothing useful from Tailwind utility markup, and its broken-image warning in `src/app/writing/[slug]/__tests__/page-content.test.tsx` is a test fixture that never ships. Not-found pages carry two robots tags (`noindex` and `noindex, follow`), and both say noindex, so that is not an indexing bug. The regression sweep's console entries on articles are dev-server warnings about preloaded resources, not errors. `critique-storage latest` on a `route:` target closes the snapshot it reads, so read snapshots by filename or with `trend`. As of 2026-11-02, outside production the CSP in `src/proxy.ts` has allowed `http://localhost:8400` since 2026-09-24 so Impeccable live mode can load its picker, which means a dev server may now load the overlay. The snapshots under `.impeccable/critique/` were untracked on 2026-10-02 (c6ee4f4ed) and are gitignored, so the snapshot files named in this brief are not in the repository.

## Still open

[P2] The ending is five separate what-next blocks before the footer, and the related heading ("If this piece was useful, these should stack on top of it.") and the bio line ("I write to work through ideas, not to summarize them.") break WRITING_VOICE.md. [P2] Body type sits below DESIGN.md's body token, kept by decision. [P2] The article nav and the Catalog 97 nav still differ in set and order. [P2] Photo posts put the first paragraph below the first screen, at y 1183 on a 900px viewport for rb-vs-wr. [P3] A failed clipboard write shows nothing. [P3] The breadcrumb stacks at 390, tag chips look interactive and do nothing, and the global 404 page matches neither world. A screen reader, 200% zoom, hover states and the other 20 kept alts were not checked.

## Scores

Pre-fix snapshot `2026-09-14T19-48-31Z__route-writing-slug.md` scored 25/40 (62.5%, Acceptable) with 2 P1, and it is closed. Post-fix snapshot `2026-09-14T20-10-27Z__route-writing-slug.md` scores 27/40 (67.5%, Acceptable) with 0 P0 and 0 P1, all ten heuristics applied. The fixes landed in `312ee8fc`, `38f698ae` and `a3d3d633`.

## Commands worth running

`critique` and `audit` to find, then only what the findings name, then `polish` last. `distill` fits the ending if Isaac decides to change it, and `typeset` fits the body if the size decision is reopened. Never `document` from here.

## Status, 2026-09-22

This route moved off the bridge. It is composed from Catalog 97 bands inside `Catalog97ToolShell` and reads `--c97-*` directly, so the paragraphs above that describe `--home-*` names, hover-lift cards, radii, or the two-world header describe the state before this date. The contrast figures still need re-measuring against the surfaces the page now declares.

## Status, 2026-11-02

The body is `.c97-article` at `--c97-fs-body` (15px to 16px) in `--c97-ink`, inside the 720px `--c97-column`, so the "16px in muted ink" decision and the P2 about the body token describe the earlier page. The bio line "I write to work through ideas, not to summarize them." was replaced in the bio rewrite of 2026-09-28 (dff79715a), and the related heading "If this piece was useful, these should stack on top of it." is still on the page. A failed clipboard write has shown "Copy failed" and announced "Could not copy the code. Select it and copy it by hand." since 2026-10-02 (198e49312). The one headshot left is the `AuthorBio` portrait, a 64px square on a stone field, and the global 404 prints inside the tool shell as a Catalog 97 misprint sheet. Since 2026-10-21 the article ends on the "-30-" end mark (`ArticleEndMark`), or on an `ArticlePostscript` for the slugs in `ARTICLE_POSTSCRIPTS`, both listed in `docs/EASTER_EGGS.md`. Several tests pin parts of the page. `src/app/writing/[slug]/__tests__/page-content.test.tsx` holds the h1 and the body inside one `<article>` with the related rows outside it, and the topic linked twice, in the breadcrumb and in the kicker above the h1. `e2e/footer-cta.spec.ts` holds `/writing/2026-march-madness-bracket-analysis` to the Catalog 97 footer with its "Pages" nav and without the old "interested in learning more about product management or working together?" line, `e2e/print.spec.ts` prints that article in Firefox's engine with nothing under a filter or blend mode, and `e2e/project-routes.spec.ts` holds `/writing/complete-guide-qa-engineering` to the header's edges at 390, 1440 and 1920.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 26/36 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Wide article tables cannot be scrolled by a Safari keyboard user and give a phone reader no scroll cue (G2-C-001)
- The -30- end mark's name does not contain its visible text (G2-C-004)

Still open, with the options for each in the audit document:

- Desktop line length runs to about 100 characters (G2-C-002, my call)
- Desktop code blocks reserve a 57px empty band above the first line (G2-C-003, my call)
