import { SITE, CAMPUSES, PROGRAMS, PROGRAM_PAGES, QUIZ, TRACKS } from "./data.mjs";

export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const abs = (p) => SITE.url + p.replace(/index\.html$/, "");
const waLink = (text) => `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}`;
export const WA_DEFAULT = waLink("Hi Digifine Academy! I'd like to know about your courses, fees and next batch.");
export const wa = waLink;

export const ICON = {
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  wa: '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.9S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.7l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.4 10.4 0 0 1-1.6-5.6C5.2 10 10 5.3 16 5.3s10.8 4.7 10.8 10.5S22 26.4 16 26.4zm5.9-7.8c-.3-.2-1.9-1-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6.3-.5c.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1.1-1.1 2.7s1.2 3.2 1.3 3.4c.2.2 2.3 3.5 5.6 4.9 2.8 1.1 3.3.9 3.9.8.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.1-.3-.2-.6-.4z"/></svg>',
  arrow: '<svg class="arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></svg>',
  brief: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
  award: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/></svg>',
  infinity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18.2 16c2.1 0 3.8-1.8 3.8-4s-1.7-4-3.8-4C14 8 10 16 5.8 16 3.7 16 2 14.2 2 12s1.7-4 3.8-4C10 8 14 16 18.2 16z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
};

/* ------------------------------ Schema.org ------------------------------ */
const sameAs = () => Object.values(SITE.social).filter(Boolean);
export const orgSchema = () => ({
  "@type": ["EducationalOrganization", "Organization"],
  "@id": SITE.url + "/#org",
  name: SITE.name,
  alternateName: [SITE.legalName, "Digifine", "DADE"],
  url: SITE.url + "/",
  logo: SITE.url + "/assets/img/icon-512.png",
  image: SITE.url + "/assets/img/og.png",
  description: "Digifine Academy is a career-training institute in Mumbai, Navi Mumbai and Hyderabad offering AI-powered programs in digital marketing, graphic design, video editing, UI/UX, data science, data analytics and full stack development, with live projects, corporate simulation and 100% placement assistance.",
  telephone: SITE.phone,
  email: SITE.email,
  ...(SITE.founded ? { foundingDate: String(SITE.founded) } : {}),
  ...(sameAs().length ? { sameAs: sameAs() } : {}),
  areaServed: ["Mumbai", "Navi Mumbai", "Thane", "Hyderabad", "India"],
  knowsAbout: ["Digital marketing", "Search engine optimisation", "Generative engine optimisation", "Google Ads", "Meta Ads", "Graphic design", "Video editing", "UI/UX design", "Data science", "Data analytics", "Machine learning", "Artificial intelligence", "Full stack development"],
  department: CAMPUSES.map((c) => ({ "@id": `${SITE.url}/campuses/${c.slug}.html#place` })),
  contactPoint: [{ "@type": "ContactPoint", telephone: SITE.phone, contactType: "admissions", areaServed: "IN", availableLanguage: ["English", "Hindi", "Marathi"] }],
});
export const campusSchema = (c) => ({
  "@type": ["EducationalOrganization", "LocalBusiness"],
  "@id": `${SITE.url}/campuses/${c.slug}.html#place`,
  name: c.name,
  parentOrganization: { "@id": SITE.url + "/#org" },
  url: `${SITE.url}/campuses/${c.slug}.html`,
  telephone: c.phone,
  image: SITE.url + "/assets/img/og.png",
  priceRange: "₹₹",
  address: { "@type": "PostalAddress", ...(c.street ? { streetAddress: c.street } : {}), addressLocality: c.locality === c.city ? c.city : `${c.locality}, ${c.city}`, addressRegion: c.region, ...(c.postal ? { postalCode: c.postal } : {}), addressCountry: "IN" },
  ...(c.geo ? { geo: { "@type": "GeoCoordinates", latitude: c.geo.lat, longitude: c.geo.lng } } : {}),
  hasMap: c.map,
  areaServed: c.serves,
  openingHoursSpecification: SITE.hoursSpec.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
});
export const faqSchema = (faqs) => ({ "@type": "FAQPage", mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
export const crumbSchema = (items) => ({ "@type": "BreadcrumbList", itemListElement: items.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(url) })) });
export const courseSchema = (p, pageUrl) => ({
  "@type": "Course",
  "@id": abs(pageUrl) + "#" + p.crm.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name: p.title,
  description: p.blurb,
  url: abs(pageUrl),
  provider: { "@id": SITE.url + "/#org" },
  inLanguage: "en-IN",
  educationalCredentialAwarded: "Digifine Academy Certificate",
  ...(p.duration ? { timeRequired: p.duration.includes("12") ? "P12M" : p.duration.includes("8") ? "P8M" : undefined } : {}),
  hasCourseInstance: CAMPUSES.map((c) => ({ "@type": "CourseInstance", courseMode: "Onsite", location: { "@id": `${SITE.url}/campuses/${c.slug}.html#place` } })),
  offers: { "@type": "Offer", category: "Paid", availability: "https://schema.org/InStock", url: abs(pageUrl) },
});
export const ldjson = (graph) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": [orgSchema(), { "@type": "WebSite", "@id": SITE.url + "/#site", url: SITE.url + "/", name: SITE.name, publisher: { "@id": SITE.url + "/#org" }, inLanguage: "en-IN" }, ...graph.filter(Boolean)] }).replace(/</g, "\\u003c")}</script>`;

/* ------------------------------ Partials ------------------------------ */
export const courseOptions = (selected = "") => {
  const groups = Object.entries(TRACKS).map(([k, t]) => `<optgroup label="${esc(t.name)}">${PROGRAMS.filter((p) => p.track === k).map((p) => `<option value="${esc(p.crm)}"${p.crm === selected ? " selected" : ""}>${esc(p.title)}</option>`).join("")}</optgroup>`).join("");
  return `<option value="">Which program interests you?</option>${groups}<option value="">Not sure yet — help me choose</option>`;
};
const campusOptions = (sel = "") => `<option value="">Preferred campus</option>${CAMPUSES.map((c) => `<option${c.city + (c.area !== c.city ? " — " + c.area : "") === sel ? " selected" : ""}>${esc(c.city + (c.area !== c.city ? " — " + c.area : ""))}</option>`).join("")}<option>Online / not sure</option>`;
let formN = 0;
export function leadForm({ title = "Book a free career counselling session", sub = "Talk to a senior counsellor. Get the brochure, fees, batch dates and a free demo class.", course = "", campus = "", form = "enquiry", badge = "Free · No obligation", cta = "Get a call back", heading = "h2", compact = false } = {}) {
  const n = ++formN;
  return `<div class="form-card">
  ${badge ? `<span class="badge-free">${esc(badge)}</span>` : ""}
  <${heading}>${esc(title)}</${heading}>
  <p class="sub">${esc(sub)}</p>
  <form class="enquiry" data-form="${esc(form)}" novalidate>
    <div class="field"><label for="n${n}">Full name</label><input id="n${n}" name="name" autocomplete="name" placeholder="Your name" required></div>
    <div class="field"><label for="p${n}">Mobile number</label><div class="phone-in"><span>+91</span><input id="p${n}" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="14" placeholder="10-digit mobile" required></div></div>
    ${compact ? "" : `<div class="field"><label for="e${n}">Email <span class="muted">(optional)</span></label><input id="e${n}" name="email" type="email" autocomplete="email" placeholder="you@example.com"></div>`}
    <div class="field"><label for="c${n}">Program</label><select id="c${n}" name="course">${courseOptions(course)}</select></div>
    <div class="field"><label for="k${n}">Campus</label><select id="k${n}" name="campus">${campusOptions(campus)}</select></div>
    <input type="hidden" name="form_type" value="${esc(form)}">
    <label class="consent"><input type="checkbox" name="consent" value="true" checked required> <span>I agree to be contacted by Digifine Academy by call, SMS, email and WhatsApp, and to my details being shared in hashed form with ad platforms to measure advertising. <a href="/privacy.html" style="text-decoration:underline">Privacy</a></span></label>
    <button class="btn btn-primary btn-block" type="submit">${esc(cta)} ${ICON.arrow}</button>
    <div class="form-msg" role="alert"></div>
    <div class="form-foot">${ICON.lock} Your details are safe. No spam, ever.</div>
  </form>
</div>`;
}

const megaMenu = () => {
  const col = (k) => `<div><h4>${esc(TRACKS[k].school)}</h4>${Object.entries(PROGRAM_PAGES).filter(([, v]) => v.track === k).map(([slug, v]) => `<a href="/programs/${slug}.html">${esc(v.nav)}</a>`).join("")}</div>`;
  return `<div class="mega" role="region" aria-label="Programs">
    ${col("marketing")}${col("design")}${col("tech")}
    <div class="mega-card"><b>Not sure which program?</b><p>Answer 3 quick questions and we'll recommend a program for you.</p><a class="btn btn-lime btn-sm" href="/#program-finder">Take the 60-sec quiz</a><a href="/programs/" style="color:#fff;font-size:.88rem">See all ${PROGRAMS.length} programs →</a></div>
  </div>`;
};

const tickerItems = () => {
  const d = SITE.nextBatchDate ? new Date(SITE.nextBatchDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : "";
  return [
    d ? `<b>Next batch starts ${esc(d)}</b> — limited seats` : "<b>Admissions open</b> for the next batch",
    "Andheri · Vashi · Hyderabad · Online",
    "Free demo class every week",
    "96% placement rate · 12 LPA highest package",
    "IBMI Berlin international certification",
    "EMI options available",
  ];
};

export function header(active) {
  const a = (href, label, key) => `<a href="${href}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
<div class="announce ticker" role="region" aria-label="Announcements"><div class="ticker-track">${[0, 1].map((k) => `<div class="ticker-set"${k ? ' aria-hidden="true"' : ""}>${tickerItems().map((t) => `<span>${t}</span>`).join("")}</div>`).join("")}</div><a class="ticker-cta" href="#" data-open-modal="announce" data-title="Reserve your seat in the next batch">Reserve a seat →</a></div>
<header class="header">
  <div class="wrap">
    <a class="logo" href="/" aria-label="${esc(SITE.name)} — home"><img src="/assets/img/logo-dark.png" alt="D.A.D.E — Digifine Academy of Digital Education" width="196" height="54"></a>
    <nav class="nav" aria-label="Main">
      <div class="has-mega"><button type="button" aria-expanded="false">Programs <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="m6 9 6 6 6-6"/></svg></button>${megaMenu()}</div>
      ${a("/placements.html", "Placements", "placements")}
      ${a("/campuses/", "Campuses", "campuses")}
      ${a("/about.html", "Why Digifine", "about")}
      ${a("/resources/", "Guides", "resources")}
      ${a("/contact.html", "Contact", "contact")}
      <div class="nav-mobile-cta"><a class="btn btn-primary" href="#" data-open-modal="nav">Book free counselling</a><a class="btn btn-dark" href="tel:${SITE.phone}" data-loc="nav">${ICON.phone} Call ${esc(SITE.phoneDisplay)}</a></div>
    </nav>
    <div class="header-cta">
      <a class="header-phone" href="tel:${SITE.phone}" data-loc="header">${ICON.phone} ${esc(SITE.phoneDisplay)}</a>
      <a class="btn btn-primary btn-sm" href="#" data-open-modal="header">Free counselling</a>
    </div>
    <button class="burger" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>
  </div>
</header>`;
}

export function footer() {
  const progLinks = Object.entries(PROGRAM_PAGES).map(([slug, v]) => `<li><a href="/programs/${slug}.html">${esc(v.nav)}</a></li>`).join("");
  return `<footer class="footer">
  <div class="wrap">
    <div class="footer-top">
      <div class="about">
        <a class="logo" href="/"><img src="/assets/img/logo-light.png" alt="D.A.D.E — Digifine Academy of Digital Education" width="210" height="58" loading="lazy"></a>
        <p>Career programs in digital marketing, design, data and tech — taught in classrooms in Mumbai, Navi Mumbai and Hyderabad, powered by AI and backed by placement assistance.</p>
        <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap">
          <a class="btn btn-wa btn-sm" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="footer">${ICON.wa.replace("<svg", '<svg width="18" height="18"')} WhatsApp us</a>
          <a class="btn btn-light btn-sm" href="tel:${SITE.phone}" data-loc="footer">Call ${esc(SITE.phoneDisplay)}</a>
        </div>
      </div>
      <div><h4>Programs</h4><ul>${progLinks}<li><a href="/programs/">All programs</a></li></ul></div>
      <div><h4>Academy</h4><ul><li><a href="/about.html">Why Digifine</a></li><li><a href="/placements.html">Placements & careers</a></li><li><a href="/campuses/">Campuses</a></li><li><a href="/resources/">Career guides</a></li><li><a href="/contact.html">Contact</a></li></ul></div>
      <div><h4>Talk to us</h4><ul><li><a href="tel:${SITE.phone}">${esc(SITE.phoneDisplay)}</a></li><li><a href="tel:${SITE.phone2}">${esc(SITE.phone2Display)}</a></li><li><a href="${WA_DEFAULT}" target="_blank" rel="noopener">WhatsApp ${esc(SITE.whatsappDisplay)}</a></li><li><a href="mailto:${SITE.email}">${esc(SITE.email)}</a></li><li style="color:var(--muted-on-dark);font-size:.9rem">${esc(SITE.hours)}</li>${Object.entries(SITE.social).filter(([, v]) => v).map(([k, v]) => `<li><a href="${esc(v)}" rel="noopener" target="_blank">${k[0].toUpperCase() + k.slice(1)}</a></li>`).join("")}</ul></div>
    </div>
    <div class="footer-nap">
      ${CAMPUSES.map((c) => `<address><b><a href="/campuses/${c.slug}.html">${esc(c.name)}</a></b>${c.street ? esc(c.street) + ", " : ""}${esc(c.locality === c.city ? c.city : c.locality + ", " + c.city)}${c.postal ? " " + esc(c.postal) : ""}<br><a href="tel:${c.phone}">${esc(c.phoneDisplay)}</a></address>`).join("")}
    </div>
    <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${esc(SITE.legalName)}. All rights reserved.</span><span><a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · <a href="/sitemap.xml">Sitemap</a></span></div>
  </div>
  <div class="footer-giant" aria-hidden="true">digifine</div>
</footer>`;
}

function floating() {
  return `<a class="fab-call" href="tel:${SITE.phone}" aria-label="Call Digifine Academy" data-loc="fab">${ICON.phone}</a>
<a class="fab-wa" href="${WA_DEFAULT}" target="_blank" rel="noopener" aria-label="Chat with Digifine Academy on WhatsApp" data-loc="fab">${ICON.wa}</a>
<div class="fab-tip" aria-hidden="true">👋 Questions? Chat with a counsellor</div>
<nav class="mobile-bar" aria-label="Quick contact">
  <a class="mb-call" href="tel:${SITE.phone}" data-loc="mobile-bar">${ICON.phone} Call</a>
  <a class="mb-wa" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="mobile-bar">${ICON.wa} WhatsApp</a>
  <button class="mb-enq" type="button" data-open-modal="mobile-bar">Enquire now</button>
</nav>
<div class="modal" id="lead-modal" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="modal-title">
  <div class="modal-box">
    <button class="modal-x" type="button" aria-label="Close">×</button>
    <div class="modal-side">
      <span class="eyebrow">Free for you</span>
      <h3 id="modal-title" data-modal-title>Talk to a counsellor — free.</h3>
      <ul><li>Program brochure & curriculum</li><li>Current fees, EMI & scholarships</li><li>Next batch dates at your campus</li><li>A free demo class</li></ul>
      <p style="margin-top:28px;color:var(--muted-on-dark);font-size:.9rem">Prefer to talk now?<br><a href="tel:${SITE.phone}" style="color:#fff;font-weight:800">${esc(SITE.phoneDisplay)}</a></p>
    </div>
    ${leadForm({ title: "Get the brochure & a call back", sub: "Takes 20 seconds. A counsellor calls you within working hours.", form: "modal", badge: "", heading: "h3", compact: true })}
  </div>
</div>`;
}

export function page({ path, title, description, active = "", body, schema = [], ogType = "website", noPopup = false, robots = "index,follow" }) {
  const url = abs(path);
  const quiz = Object.fromEntries(Object.entries(QUIZ).map(([k, v]) => [k, v]));
  const cfg = { endpoint: SITE.endpoint, whatsapp: SITE.whatsapp, thankYou: "/thank-you.html", campuses: Object.fromEntries([...CAMPUSES.map((c) => [c.city + (c.area !== c.city ? " — " + c.area : ""), { org: c.org, branch: c.branch }]), ["Online / not sure", { org: "MUM-NM" }]]), quiz };
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${robots},max-image-preview:large,max-snippet:-1">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en-IN" href="${url}">
<meta name="theme-color" content="#3a3859">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE.url}/assets/img/og.png">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">
<meta name="geo.region" content="IN-MH">
<meta name="geo.placename" content="Mumbai">
<link rel="icon" href="/assets/img/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@500;700;800&display=swap">
<link rel="stylesheet" href="/assets/css/site.css">
${ldjson(schema)}
<script>window.DIGIFINE=${JSON.stringify(cfg)};</script>
<script src="/assets/js/site.js" defer></script>
</head>
<body${noPopup ? ' data-no-popup="1"' : ""}>
${header(active)}
<main id="main">
${body}
</main>
${footer()}
${floating()}
</body>
</html>`;
}

/* Reusable blocks */
export const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([n, u], i) => (i < items.length - 1 ? `<a href="${u}">${esc(n)}</a><span aria-hidden="true">/</span>` : `<span aria-current="page">${esc(n)}</span>`)).join("")}</nav>`;
export const faqBlock = (faqs, title = "Frequently asked questions", intro = "") => `<section class="section faq" id="faq"><div class="wrap two">
  <div class="sticky"><span class="eyebrow">FAQ</span><h2>${esc(title)}</h2>${intro ? `<p class="lead">${intro}</p>` : ""}<p class="muted" style="margin-top:20px">Still have a question?</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-wa btn-sm" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="faq">${ICON.wa.replace("<svg", '<svg width="18" height="18"')} Ask on WhatsApp</a><a class="btn btn-ghost btn-sm" href="tel:${SITE.phone}" data-loc="faq">Call us</a></div></div>
  <div class="acc">${faqs.map(([q, a], i) => `<details${i === 0 ? " open" : ""}><summary>${esc(q)}</summary><div class="body"><p>${esc(a)}</p></div></details>`).join("")}</div>
</div></section>`;

export const ctaBand = (title = "Your next career move starts with one conversation.", text = "Get honest advice on which program fits you, the current fees and batch dates — free, with no pressure to enrol.", course = "") => `<section class="section tight"><div class="wrap"><div class="cta-band reveal">
  <div><span class="eyebrow">Talk to a human</span><h2>${esc(title)}</h2><p class="lead">${esc(text)}</p>
    <div class="cta-quick" style="margin-top:28px">
      <a class="contact-tile" href="tel:${SITE.phone}" data-loc="cta-band"><span class="i" style="background:var(--grad)">${ICON.phone}</span><span><b>Call ${esc(SITE.phoneDisplay)}</b><small>${esc(SITE.hours)}</small></span></a>
      <a class="contact-tile" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="cta-band"><span class="i" style="background:#25d366">${ICON.wa}</span><span><b>WhatsApp a counsellor</b><small>Usually replies within minutes in working hours</small></span></a>
    </div>
  </div>
  ${leadForm({ course, form: "cta_band", title: "Or request a call back", sub: "Share your number — we'll call you with fees, batches and a free demo slot.", badge: "", heading: "h3", compact: true })}
</div></div></section>`;

export const marquee = (items, label = "") => `<div class="marquee" aria-label="${esc(label || "Tools")}">${label ? `<div class="marquee-label">${esc(label)}</div>` : ""}<div class="marquee-track">${[...items, ...items].map((t, i) => `<span class="marquee-item"${i >= items.length ? ' aria-hidden="true"' : ""}>${esc(t)}</span>`).join("")}</div></div>`;

/* Hiring-partner logos, greyscale until hovered */
export const logoMarquee = (items, label = "") => `<div class="marquee logos" aria-label="${esc(label)}">${label ? `<div class="marquee-label">${esc(label)}</div>` : ""}<div class="marquee-track">${[...items, ...items].map(([name, file], i) => `<span class="logo-item"${i >= items.length ? ' aria-hidden="true"' : ""}><img src="/assets/img/logos/${file}.png" alt="${i >= items.length ? "" : esc(name)}" loading="lazy" height="44"></span>`).join("")}</div></div>`;

/* ---------- Hero video (right side of every page hero) ----------
   A click-to-play "facade": nothing heavy loads until the visitor presses play.
   With a YouTube ID or mp4 it plays the real video; without one it plays a
   short animated highlights reel built from the page's own facts, ending in a CTA. */
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>';
export function heroVideo(v, { reel = v.reel || [], course = "", cta = "Get the brochure & fees", waText = "" } = {}) {
  if (!v) return "";
  const img = v.poster || (v.photo ? `/assets/img/${v.photo}` : "");
  /* Vertical 9:16 reel: film on a phone, post the same cut on Instagram, YouTube Shorts and the website. */
  const slides = reel.slice(0, 4).map(([big, small], i) => `<div class="reel-slide" style="--i:${i}"><b>${esc(big)}</b><span>${esc(small)}</span></div>`).join("");
  return `<figure class="hvid reveal d1" data-video data-yt="${esc(v.youtube || "")}" data-mp4="${esc(v.mp4 || "")}" data-title="${esc(v.title)}">
  <div class="hvid-frame">
    <div class="hvid-poster${img ? " has-img" : ""}"${img ? ` style="--img:url('${img}')${v.pos ? `;--pos:${v.pos}` : ""}"` : ""}>
      <span class="hvid-chip"><i></i> Reel · ${esc(v.duration)}</span>
      ${v.hook ? `<div class="hvid-hook" aria-hidden="true">${v.hook.map((l) => `<span>${esc(l)}</span>`).join("")}</div>` : ""}
      <button class="hvid-play" type="button" aria-label="Play video: ${esc(v.title)} (${esc(v.duration)})">${PLAY}</button>
      <div class="hvid-cap"><b>${esc(v.title)}</b><span>${esc(v.speaker || "")}</span></div>
    </div>
    <div class="hvid-reel" aria-live="polite">
      ${slides}
      <div class="reel-end"><b>Want the full picture?</b><span>Fees, syllabus and batch dates — free.</span><div class="reel-btns"><a class="btn btn-lime btn-sm" href="#" data-open-modal="video_end" data-course="${esc(course)}" data-title="${esc(cta)}">${esc(cta)}</a><button class="btn btn-ghost btn-sm" type="button" data-replay>↺ Replay</button></div></div>
      <div class="reel-bar">${reel.slice(0, 4).map((_, i) => `<i style="--i:${i}"></i>`).join("")}</div>
    </div>
  </div>
  <figcaption class="hvid-meta">
    ${(v.chapters || []).length ? `<div class="hvid-chapters"><span>In this video</span>${v.chapters.map((c) => `<em>${esc(c)}</em>`).join("")}</div>` : ""}
    <div class="hvid-actions"><a class="btn btn-light btn-sm" href="#" data-open-modal="video" data-course="${esc(course)}" data-title="${esc(cta)}">${esc(cta)} ${ICON.arrow}</a><a class="btn btn-wa btn-sm" href="${wa(waText || `Hi Digifine! I just watched "${v.title}" on your website. Please share details.`)}" target="_blank" rel="noopener" data-loc="hero-video">${ICON.wa.replace("<svg", '<svg width="16" height="16"')} Ask on WhatsApp</a></div>
  </figcaption>
</figure>`;
}

/* VideoObject schema — only once a real video exists (Google ignores it otherwise). */
export function videoSchema(v, path) {
  if (!v || !(v.youtube || v.mp4) || !v.uploadDate) return null;
  const [m, s] = String(v.duration).split(":").map(Number);
  return { "@type": "VideoObject", name: v.title, description: `${v.title} — ${SITE.name}`, uploadDate: v.uploadDate, duration: `PT${m || 0}M${s || 0}S`,
    thumbnailUrl: v.youtube ? `https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg` : SITE.url + (v.poster || "/assets/img/og.png"),
    ...(v.youtube ? { embedUrl: `https://www.youtube-nocookie.com/embed/${v.youtube}` } : { contentUrl: SITE.url + v.mp4 }), publisher: { "@id": SITE.url + "/#org" }, url: SITE.url + path };
}

/* ---------- Quick enquiry bar (sits under every hero) ---------- */
export function quickBar({ course = "", campus = "", form = "quick_bar", title = "Get fees, brochure & batch dates", sub = "Free counselling · we usually call back within the hour", cta = "Get a call back" } = {}) {
  const n = ++formN;
  return `<div class="qbar-wrap"><div class="wrap"><form class="enquiry qbar" data-form="${esc(form)}" novalidate>
  <div class="qbar-title"><b>${esc(title)}</b><span>${esc(sub)}</span></div>
  <div class="qbar-fields">
    <label class="sr-only" for="qn${n}">Full name</label><input id="qn${n}" name="name" autocomplete="name" placeholder="Your name" required>
    <label class="sr-only" for="qp${n}">Mobile number</label><div class="phone-in"><span>+91</span><input id="qp${n}" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="14" placeholder="10-digit mobile" required></div>
    <label class="sr-only" for="qc${n}">Program</label><select id="qc${n}" name="course">${courseOptions(course)}</select>
    <label class="sr-only" for="qk${n}">Campus</label><select id="qk${n}" name="campus">${campusOptions(campus)}</select>
    <button class="btn btn-primary" type="submit">${esc(cta)} ${ICON.arrow}</button>
  </div>
  <input type="hidden" name="form_type" value="${esc(form)}">
  <label class="consent"><input type="checkbox" name="consent" value="true" checked required> <span>I agree to be contacted by call, SMS, email and WhatsApp. <a href="/privacy.html" style="text-decoration:underline">Privacy</a></span></label>
  <div class="form-msg" role="alert"></div>
</form></div></div>`;
}
