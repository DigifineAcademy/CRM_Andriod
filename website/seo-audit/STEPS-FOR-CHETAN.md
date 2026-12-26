# Pending website changes: step-by-step

Repository: `DigifineAcademy/digifine_next`, branch `main`.
This file covers two small changes that are not live yet. Everything else from the
SEO audit is already live (checked on 26 Dec 2026: 87 pages, all 200, real 404s,
no duplicate titles).

These changes do **not** touch any course page, course title or course section, so
they do not undo Kaushik's edits, and his edits do not affect them.

Files touched (only these):

| File | Change |
|---|---|
| `next.config.ts` | delete 2 redirects, change 1 redirect target |
| `app/payment/page.js` | add 1 line (hide from Google) |
| `app/register/page.js` | add 1 line (hide from Google) |
| `components/Footer/Footer.jsx` | remove city list and campus course block |
| `components/Header/Header.jsx` | keep the Courses menu in the page while closed |
| `components/Header/MegaMenu.jsx` | render every campus's links, show only the active one |
| `components/Header/MegaMenuWrapper.jsx` | don't remove the menu from the page when closed |
| `components/Header/data/headerdata/megaMenuData.js` | spelling: "Tehcnology" → "Technology" |

---

## Step 0. Backup (always first)

```bash
cd digifine_next
git checkout main
git pull
git branch backup-before-pending-seo-$(date +%Y%m%d-%H%M)
```

Vercel also keeps the current production deployment; "Promote to Production" on it
switches back in one click.

## Option A: apply the patch (2 minutes)

1. Download `website/seo-audit/patches/all-pending-changes.patch` from the
   `DigifineAcademy/CRM_Andriod` repo, branch `claude/funny-bohr-u1dwqf`.
2. Run:
   ```bash
   git am /path/to/all-pending-changes.patch
   npm run build
   ```
3. If `git am` says a patch "does not apply", run `git am --abort` and use Option B
   for that file only.
4. `git push origin main`. Vercel deploys it.

## Option B: make the changes by hand

### B1. `next.config.ts`: unhide two live blog posts

Delete these two blocks completely:

```js
{
  source: "/blog/how-to-become-an-seo-expert-in-2026",
  destination: "/masters-in-digital-marketing-in-mumbai",
  permanent: true,
},
```
```js
{
  source: "/blog/how-to-learn-graphic-design-in-2026",
  destination: "/multimedia-graphic-design-course-in-mumbai",
  permanent: true,
},
```

In this block, change only the destination:

```js
{
  source: "/blog/digital-marketing/how-to-become-an-seo-expert-in-2026",
  destination: "/blog/how-to-become-an-seo-expert-in-2026",   // was /ai-powered-pg-in-digital-marketing-in-mumbai
  permanent: true,
},
```

Do not touch any other redirect: they keep old backlinks working.

### B2. `app/payment/page.js` and `app/register/page.js`: hide from Google

Inside `export const metadata = { ... }` add this line in both files:

```js
  robots: { index: false, follow: true },
```

### B3. `components/Footer/Footer.jsx`: remove both footer sections

1. Delete the whole block that starts with the comment
   `{/* Courses by campus:` and ends just before `{/* Footer Menus */}`.
2. Delete the import line `import campusCourses from "./data/footermobilenav";`.
3. In the bottom bar, delete the `<button ...>` that toggles
   "View Programs Across India" / "Hide Locations" (from
   `{/* Left side: Button with suppressHydrationWarning */}` to just before
   `{/* Right side: Links */}`).
4. Delete the `{showLocations && ( ... )}` block (the city list "Pune | Thane | ...").
5. Delete `const [showLocations, setShowLocations] = useState(false);`.
6. On the bottom bar's `<div className="border-t mt-8 pt-6 flex ...">`, replace
   `justify-between` with `sm:justify-end` so "Enroll Now" stays on the right.

### B4. `components/Header/MegaMenuWrapper.jsx`: keep menu in the page

Replace the whole file with:

```jsx
"use client"
import { useRef, useState, useEffect } from "react";

const MegaMenuWrapper = ({ isOpen, children, duration = 500 }) => {
  const contentRef = useRef(null);
  const [maxHeight, setMaxHeight] = useState(0);

  // Update maxHeight whenever content changes
  useEffect(() => {
    if (contentRef.current && isOpen) {
      setMaxHeight(contentRef.current.scrollHeight);
    }
  }, [children, isOpen]);

  // The menu stays in the page while closed (collapsed and inert), so its course links are
  // in the HTML that search engines and AI crawlers read. It used to be unmounted when closed.
  useEffect(() => {
    if (isOpen) {
      if (contentRef.current) {
        setMaxHeight(contentRef.current.scrollHeight);
      }
    } else {
      setMaxHeight(0);
    }
  }, [isOpen, duration]);

  return (
    <div
      ref={contentRef}
      className="overflow-hidden transition-all ease-out"
      aria-hidden={!isOpen}
      inert={!isOpen}
      style={{
        visibility: isOpen ? "visible" : "hidden",
        maxHeight: `${maxHeight}px`,
        opacity: isOpen ? 1 : 0,
        transition: `max-height ${duration}ms ease, opacity ${duration}ms ease, visibility 0s linear ${isOpen ? "0s" : duration + "ms"}`,
      }}
    >
      {children}
    </div>
  );
};

export default MegaMenuWrapper;
```

### B5. `components/Header/MegaMenu.jsx`: all campuses in the page

In the "RIGHT SIDE DETAILS" part, change

```jsx
{data.map((category) =>
  category.name === activeCategory ? (
    <div key={category.name} className="flex flex-col ">
```
to
```jsx
{data.map((category) =>
  (
    <div key={category.name} className={category.name === activeCategory ? "flex flex-col " : "hidden"}>
```

and at the end of that map change `) : null` to `)`.

### B6. `components/Header/Header.jsx`: render the Courses panel always

Find (desktop nav):

```jsx
{activeDropdown === item.name && (
  item.name === "Courses" ? (
    <>
    <div
      className="fixed left-0 right-0 bottom-0 top-28 bg-black/20 backdrop-blur-sm z-30"
      onClick={() => setActiveDropdown(null)} // click outside to close
    ></div>
```
Change to:
```jsx
{(item.name === "Courses" || activeDropdown === item.name) && (
  item.name === "Courses" ? (
    <>
    {activeDropdown === "Courses" && (
    <div
      className="fixed left-0 right-0 bottom-0 top-28 bg-black/20 backdrop-blur-sm z-30"
      onClick={() => setActiveDropdown(null)} // click outside to close
    ></div>
    )}
```

A few lines below, change `: "max-h-0 opacity-0"` to
`: "max-h-0 opacity-0 pointer-events-none"`.

### B7. `components/Header/data/headerdata/megaMenuData.js`

Replace `TEHCNOLOGY` with `TECHNOLOGY` (3 places).

## Step 2. Check before pushing

```bash
npm run build          # must finish with no errors
npm start              # then open http://localhost:3000
```

- Click "Courses": the menu opens, hovering a campus switches the list, clicking
  outside closes it, and nothing invisible blocks clicks on the page when closed.
- Footer ends with Careers / Privacy Policy / Terms / Enroll Now / ©.
- `http://localhost:3000/blog/how-to-learn-graphic-design-in-2026` opens the post.
- View source of `/payment`: it contains `<meta name="robots" content="noindex, follow"`.
- View source of any course page and search for `full-stack-developer-course-hyderabad`:
  it must be found (that proves the menu links are crawlable).

Then `git push origin main` and say so, so the live site can be re-crawled.

---

## Rules for future edits (so content changes don't undo SEO)

1. **Page content must not load in `useEffect` or with `import()`.** Import data
   files at the top of the file and use them directly. Content loaded after the page
   opens is invisible to Google and AI bots.
2. **Exactly one `<h1>` per page** (the hero title). Card and section titles use
   `<h2>`/`<h3>` or `<p>`.
3. **Page titles in `seo`/metadata: no " | Digifine Academy" at the end.** The layout
   adds it automatically. A title that already contains "Digifine" is shown as is.
4. **Keep titles under ~60 characters** and don't promise "100% placement guarantee"
   where the page says "placement assistance".
5. **New page = add it to `app/sitemap.js`** and link it from the menu or another page.
6. **Never delete a redirect in `next.config.ts`** without checking it isn't an old
   backlinked URL. Link internally to the final URL, not the old one.
7. **Hidden/tabbed content (FAQs, curriculum tabs) must be rendered and hidden with
   CSS/`hidden`**, not rendered only when clicked.
