import { SITE, CAMPUSES, PROGRAMS, PROGRAM_PAGES, TRACKS, TESTIMONIALS, HIRING_PARTNERS, HOME_FAQS, TOOLS_MARQUEE, STATS, PLACED, ACCREDITATIONS, VIDEOS, TRAINERS, DAY, ADMISSIONS } from "./data.mjs";
import { page, esc, ICON, leadForm, faqBlock, ctaBand, marquee, crumbs, crumbSchema, faqSchema, courseSchema, campusSchema, WA_DEFAULT, wa, logoMarquee, heroVideo, videoSchema, quickBar } from "./layout.mjs";

const ART = {
  marketing: `<svg class="art" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="ga" x1="0" x2="1"><stop offset="0" stop-color="#a8e6ee"/><stop offset="1" stop-color="#86c9d7"/></linearGradient></defs><path d="M20 160 L70 110 L105 135 L180 40" fill="none" stroke="url(#ga)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><circle cx="180" cy="40" r="14" fill="#a8e6ee"/><circle cx="100" cy="100" r="90" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2"/></svg>`,
  design: `<svg class="art" viewBox="0 0 200 200" aria-hidden="true"><circle cx="80" cy="90" r="55" fill="rgba(255,255,255,.14)"/><rect x="95" y="70" width="80" height="80" rx="18" fill="#a8e6ee" opacity=".85"/><path d="M40 170 Q100 100 170 170" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/></svg>`,
  tech: `<svg class="art" viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="#a8e6ee" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><path d="M70 60 L30 100 L70 140"/><path d="M130 60 L170 100 L130 140"/><path d="M115 45 L85 155" stroke="#fff"/></g></svg>`,
};

const fmt = (n) => n % 1 ? String(n) : n.toLocaleString("en-IN");
const stat = (n, suf, label) => `<div><strong data-count="${n}" data-suffix="${suf}">${fmt(n)}${suf}</strong><span>${label}</span></div>`;
const statsRow = (cls = "") => `<div class="trust-row reveal ${cls}">${STATS.map((x) => stat(x.n, x.suffix, x.label)).join("")}</div>`;

/* Real proof blocks */
const assocStrip = () => `<div class="assoc reveal"><span class="assoc-label">In association with</span>${ACCREDITATIONS.map((a) => `<img src="/assets/img/logos/${a.logo}.png" alt="${esc(a.note)}" height="46" loading="lazy">`).join("")}<span class="assoc-pill">ISO certified</span><span class="assoc-pill">IBMI Berlin certification</span><span class="assoc-pill">Google certifications</span></div>`;
const placedWall = (title = "Real students. <span class=\"serif grad-text\">Real offers.</span>", dark = false) => `<section class="section ${dark ? "dark" : ""}" id="placed"><div class="wrap">
  <div class="section-head split"><div><span class="eyebrow">Placed at</span><h2>${title}</h2><p class="lead">Digifine graduates now work at agencies, media houses and brands across India. Here are a few of them.</p></div><div style="display:flex;gap:10px"><button class="scroller-btn" data-scroll="-1" aria-label="Previous">←</button><button class="scroller-btn" data-scroll="1" aria-label="Next">→</button></div></div>
  <div class="placed" data-scroller tabindex="0" aria-label="Students placed by Digifine">${PLACED.map((x) => `<figure class="placed-card"><img src="/assets/img/placed/${x.img}.webp" alt="${esc(x.name)}, Digifine Digital Marketing graduate, placed at ${esc(x.company)}" width="432" height="768" loading="lazy"><figcaption class="sr-only">${esc(x.name)} — placed at ${esc(x.company)}</figcaption></figure>`).join("")}</div>
  <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:30px"><a class="btn btn-primary" href="#" data-open-modal="placed" data-title="Talk to a counsellor about placements">Start your success story ${ICON.arrow}</a><a class="btn btn-ghost" href="/placements.html">How placement works</a></div>
</div></section>`;
const projectsBlock = (P) => P.projects ? `<h2 style="margin-top:56px">Learn by doing: projects</h2><div class="projects">${P.projects.map(([h, d, sk], i) => `<article class="project"><span class="pn">${String(i + 1).padStart(2, "0")}</span><h3>${esc(h)}</h3><p>${esc(d)}</p><div class="chips">${sk.map((k) => `<span class="chip">${esc(k)}</span>`).join("")}</div></article>`).join("")}</div>` : "";
const compareBlock = (P, name) => P.compare ? `<section class="section cream"><div class="wrap">
  <div class="section-head"><span class="eyebrow">How we compare</span><h2>Why Digifine's ${esc(name)} <span class="serif">stands apart</span></h2></div>
  <div class="compare reveal"><div class="compare-head"><span>Digifine</span><span>Typical courses</span></div>${P.compare.map(([a, b]) => `<div class="compare-row"><span class="yes">${esc(a)}</span><span class="no">${esc(b)}</span></div>`).join("")}</div>
  <div class="certs reveal">
    <img src="/assets/img/certificate.webp" alt="Sample Digifine Academy (D.A.D.E) certificate" width="596" height="842" loading="lazy">
    <div><span class="eyebrow">Certifications</span><h3>Graduate with credentials that count</h3><ul class="checks">${(P.certs || []).map((c) => `<li>${esc(c)}</li>`).join("")}</ul><button class="btn btn-dark" type="button" data-open-modal="syllabus" data-title="Get the syllabus & certification details">Get syllabus & certification details ${ICON.arrow}</button></div>
  </div>
</div></section>` : "";
const programCard = (p) => `<article class="card${p.flagship ? " flag" : ""}" data-track="${p.track}">
  <span class="tag ${p.track}">${esc(TRACKS[p.track].name)}</span>
  <h3>${esc(p.title)}</h3>
  <p>${esc(p.blurb)}</p>
  <div class="meta"><span>⏱ ${esc(p.duration || "Duration: ask us")}</span><span>👤 ${esc(p.level)}</span></div>
  <div class="actions"><a class="btn btn-dark" href="/programs/${p.page}.html">Details</a><button class="btn btn-ghost" type="button" data-open-modal="brochure" data-course="${esc(p.crm)}" data-title="Brochure: ${esc(p.title)}">Brochure</button></div>
</article>`;

const assocBand = () => `<section class="section tight cream"><div class="wrap">${assocStrip()}</div></section>`;
const testimonialsOrDemo = () => TESTIMONIALS.length
  ? `<section class="section cream"><div class="wrap"><div class="section-head"><span class="eyebrow">Student stories</span><h2>Don't take our word for it.</h2></div><div class="quotes">${TESTIMONIALS.map((t) => `<figure class="quote reveal"><blockquote>“${esc(t.quote)}”</blockquote><figcaption class="who"><span class="av">${esc(t.name[0])}</span><span><b>${esc(t.name)}</b><br><span class="muted">${esc(t.role)}${t.program ? " · " + esc(t.program) : ""}</span></span></figcaption></figure>`).join("")}</div></div></section>`
  : `<section class="section cream"><div class="wrap"><div class="spotlight">
      <div class="reveal"><span class="eyebrow">See it before you decide</span><h2>Sit in a real class. <span class="serif grad-text">Free.</span></h2><p class="lead">The best way to judge an institute is to experience it. Book a free demo class at Andheri, Vashi or Hyderabad — meet the trainers, see the labs, talk to current students and ask anything.</p>
        <ul class="checks" style="margin-top:24px"><li>Meet your trainers and the placement team</li><li>See student projects and live campaigns</li><li>Get a personalised learning plan and fee breakdown</li></ul>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:28px"><a class="btn btn-primary" href="#" data-open-modal="demo" data-title="Book your free demo class">Book a free demo class ${ICON.arrow}</a><a class="btn btn-ghost" href="/campuses/">Find a campus</a></div>
      </div>
      <div class="bento reveal d1" style="grid-template-columns:1fr 1fr">
        <div class="tile ink"><div class="ico">${ICON.calendar}</div><h3>Weekday & weekend batches</h3><p>Fit learning around college or work.</p></div>
        <div class="tile lime"><div class="ico">${ICON.users}</div><h3>Classroom first</h3><p>Real trainers, real feedback, real peers.</p></div>
        <div class="tile"><div class="ico">${ICON.doc}</div><h3>EMI available</h3><p>Spread the fee over easy instalments.</p></div>
        <div class="tile grad"><div class="ico">${ICON.infinity}</div><h3>Support after the course</h3><p>Keep getting placement help when you finish.</p></div>
      </div>
    </div></div></section>`;


/* ===================== Reference-inspired blocks (Mesa / Zenith patterns, Digifine content) ===================== */
const SVG = {
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  mode: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
};
const sampleTag = (on) => (on ? '<span class="sample-tag" title="Sample content — replace before launch">Sample</span>' : "");
const nextBatchLabel = () => SITE.nextBatchDate ? new Date(SITE.nextBatchDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
const countdown = (label = "Next batch starts in") => SITE.nextBatchDate ? `<div class="countdown" data-countdown="${SITE.nextBatchDate}" hidden><span class="cd-l">${SVG.clock}${esc(label)}</span><span class="cd-v"><b data-d>00</b>d <b data-h>00</b>h <b data-m>00</b>m <b data-s>00</b>s</span></div>` : "";

// Mesa-style hero facts: chips with icons + promise tags + countdown
const heroFacts = (P) => P.meta ? `<div class="hero-meta">${P.meta.map(([i, t]) => `<span>${SVG[i] || ""}${esc(t)}</span>`).join("")}${SITE.nextBatchDate ? `<span>${SVG.cal}Next batch: ${nextBatchLabel()}</span>` : ""}</div>
  ${P.tags ? `<div class="hero-tags">${P.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}` : "";
const trustStrip = () => `<div class="trust-strip"><span>Certified &amp; recognised by</span>${ACCREDITATIONS.map((a) => `<img src="/assets/img/logos/${a.logo}.png" alt="${esc(a.note)}" height="34" loading="lazy">`).join("")}<em>ISO certified</em><em>IBMI Berlin</em><em>Google</em></div>`;

// Outcomes panel: quote + numbers + gated placement report (lead magnet)
const outcomesPanel = () => `<section class="section tight"><div class="wrap"><div class="outcomes reveal">
  <div class="oc-text">
    <span class="eyebrow">Career outcomes</span>
    <blockquote>“We bridge the academia–industry divide through simulation-based learning — real projects instead of rote theory.”<cite>Siddharth Mehta, CEO</cite></blockquote>
    <div class="oc-stats">${STATS.map((x) => `<div><strong data-count="${x.n}" data-suffix="${x.suffix}">${fmt(x.n)}${x.suffix}</strong><span>${esc(x.label)}</span></div>`).join("")}</div>
    <div class="hero-ctas"><a class="btn btn-lime" href="#" data-open-modal="placement_report" data-title="Get the Digifine placement report">${SVG.dl} Download placement report</a><a class="btn btn-ghost" href="/placements.html" style="color:#fff">See where students work ${ICON.arrow}</a></div>
  </div>
  <div class="oc-fan" aria-hidden="true">${PLACED.slice(0, 3).map((p) => `<img src="/assets/img/placed/${p.img}.webp" alt="" loading="lazy" width="216" height="384">`).join("")}</div>
</div></div></section>`;

// Full-width photo banner with 4 glass fact tiles (Mesa pattern)
const photoBanner = ({ img, eyebrow, title, tiles, cta, modal = "brochure", course = "" }) => `<section class="section tight"><div class="wrap"><div class="pbanner reveal" style="--img:url('/assets/img/${img}')">
  <div class="pb-inner">
    <span class="pb-eyebrow">${esc(eyebrow)}</span>
    <h2>${title}</h2>
    <div class="pb-tiles">${tiles.map(([b, sm]) => `<div><b>${esc(b)}</b><span>${esc(sm)}</span></div>`).join("")}</div>
    <a class="btn btn-lime" href="#" data-open-modal="${modal}" data-course="${esc(course)}" data-title="${esc(cta)}">${esc(cta)} ${ICON.arrow}</a>
  </div>
</div></div></section>`;

// Zenith-style scroll-stacking curriculum: sticky stage list + stacked cards
const stageStack = (P, flagship) => P.stages ? `<section class="section dark stages-sec" id="curriculum"><div class="wrap">
  <div class="section-head center"><span class="eyebrow">The curriculum</span><h2>${P.modules.length} modules. 4 stages. <span class="serif grad-text">One job-ready you.</span></h2><p class="lead">Every stage ends with something real you can show an employer.</p></div>
  <div class="stages">
    <ol class="stage-nav">${P.stages.map((st, i) => `<li><a href="#stage-${i + 1}" data-stage="${i}"><small>Stage ${i + 1}</small>${esc(st.title)}</a></li>`).join("")}</ol>
    <div class="stage-cards">${P.stages.map((st, i) => {
      const mods = st.mods.map((m) => P.modules[m]);
      const topics = mods.reduce((n, [, t]) => n + t.length, 0);
      return `<article class="stage" id="stage-${i + 1}" style="--k:${i}">
        <header><span class="st-n">${i + 1}</span><div><h3>${esc(st.title)}</h3><p>${esc(st.line)}</p></div>
          <div class="st-count"><div><b>${mods.length}</b><span>Modules</span></div><div><b>${topics}</b><span>Topics</span></div><div><b>${st.tools.length}</b><span>Tools</span></div></div></header>
        <div class="st-mods">${mods.map(([m, items]) => `<div class="st-mod"><h4><i></i>${esc(m)}</h4><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div>
        <footer><div class="st-tools"><span>Tools</span>${st.tools.map((t) => `<em>${esc(t)}</em>`).join("")}</div><div class="st-out">${st.cert ? `<img src="/assets/img/${st.cert}" alt="" width="42" height="59" loading="lazy">` : ""}<span><small>Stage outcome</small>${esc(st.outcome)}</span></div></footer>
      </article>`;
    }).join("")}</div>
  </div>
  <p class="center" style="margin-top:34px"><button class="btn btn-lime" type="button" data-open-modal="syllabus" data-course="${esc(flagship.crm)}" data-title="Get the detailed syllabus PDF">Get the detailed syllabus ${ICON.arrow}</button></p>
</div></section>` : "";

// Brand project case cards
const caseCards = (P) => P.cases ? `<section class="section"><div class="wrap">
  <div class="section-head split"><div><span class="eyebrow">${P.track === "marketing" ? "Live brand projects" : "Portfolio projects"}</span><h2>Real briefs. <span class="serif grad-text">${P.track === "marketing" ? "Real brands." : "Real work."}</span></h2></div><p class="lead" style="max-width:420px">${P.track === "tech" ? "You learn the way tech teams work: a problem, a sprint and a demo." : P.track === "design" ? "You learn the way studios work: a brief, a deadline and a client presentation." : "You learn the way agencies work: a brief, a deadline and a presentation."}</p></div>
  <div class="cases">${P.cases.map((c) => `<article class="case reveal" style="--tone:${c.tone}">${sampleTag(c.sample)}<div class="case-top"><span>${esc(c.kind)}</span><h3>${esc(c.brand)}</h3></div><div class="case-body"><small>The brief</small><p class="case-brief">${esc(c.brief)}</p><small>What you do</small><p>${esc(c.you)}</p><div class="chips">${c.skills.map((k) => `<span class="chip">${esc(k)}</span>`).join("")}</div></div></article>`).join("")}</div>
</div></section>` : "";

// Home shows a mix across tracks; program pages show their own track's trainers
const trainerList = (track) => track ? TRAINERS[track] : [TRAINERS.marketing[0], TRAINERS.design[0], TRAINERS.tech[0], TRAINERS.marketing[3]];
const trainersBlock = (track) => `<section class="section cream"><div class="wrap">
  <div class="section-head split"><div><span class="eyebrow">Your trainers</span><h2>Taught by people who <span class="serif grad-text">do the work.</span></h2></div><a class="link-arrow" href="#" data-open-modal="demo" data-title="Meet a trainer in a free demo class">Meet them in a demo class ${ICON.arrow}</a></div>
  <div class="trainers">${trainerList(track).map((t) => `<article class="trainer reveal">${sampleTag(t.sample)}<img src="/assets/img/${t.photo}" alt="" loading="lazy" width="300" height="300"><div class="tr-body"><h3>${esc(t.name)}</h3><p class="tr-role">${esc(t.role)}</p><ul>${t.creds.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div></article>`).join("")}</div>
</div></section>`;

const dayBlock = (track = "marketing") => `<section class="section"><div class="wrap">
  <div class="section-head center"><span class="eyebrow">A glimpse inside</span><h2>A day at <span class="serif grad-text">Digifine.</span></h2><p class="lead">This isn't a lecture hall. Here's what a typical classroom day looks like.</p></div>
  <div class="day">${DAY[track].map(([t, h, d, img], i) => `<article class="day-item reveal" style="--i:${i}"><div class="day-img" style="--img:url('/assets/img/${img}')"></div><div class="day-txt"><span class="day-t">${esc(t)}</span><h3>${esc(h)}</h3><p>${esc(d)}</p></div></article>`).join("")}</div>
</div></section>`;

// Admissions: eligibility, steps, batches (each row is a lead), financing
const admissionsBlock = (flagship, P) => `<section class="section dark" id="admissions"><div class="wrap">
  <div class="section-head split"><div><span class="eyebrow">Admissions</span><h2>How to join <span class="serif grad-text">the next batch.</span></h2></div>${countdown()}</div>
  <div class="adm-grid">
    <div class="adm-card"><h3>Who can apply</h3><ul class="adm-req">${(P.eligibility || ADMISSIONS.required).map(([h, d]) => `<li><b>${esc(h)}</b><span>${esc(d)}</span></li>`).join("")}</ul><p class="adm-note">${ADMISSIONS.note[P.slug] || ADMISSIONS.note[P.track]}</p></div>
    <div class="adm-card"><h3>Bonus points for</h3><ul class="adm-bonus">${ADMISSIONS.bonus[P.track].map((b) => `<li>${esc(b)}</li>`).join("")}</ul></div>
  </div>
  <ol class="adm-steps">${ADMISSIONS.steps.map(([h, d, t], i) => `<li><span class="as-n">${i + 1}</span><h4>${esc(h)}</h4><p>${esc(d)}</p><small>${esc(t)}</small></li>`).join("")}</ol>
  <div class="batches">${sampleTag(true)}
    <div class="b-head"><h3>Upcoming batches</h3><p>Seats are limited per batch so every student gets trainer time.</p></div>
    <table><thead><tr><th>Campus</th><th>Batch</th><th>Days</th><th>Starts</th><th></th></tr></thead><tbody>${ADMISSIONS.batches.map(([c, b, d, campus]) => `<tr><td>${esc(c)}</td><td>${esc(b)}</td><td>${esc(d)}</td><td>${nextBatchLabel() || "Ask us"}</td><td><a class="btn btn-lime btn-sm" href="#" data-open-modal="batch" data-course="${esc(flagship.crm)}" data-title="Reserve a seat — ${esc(c)} ${esc(b.toLowerCase())} batch">Reserve a seat</a></td></tr>`).join("")}</tbody></table>
  </div>
  <div class="finance">${ADMISSIONS.finance.map((f) => `<div class="fin">${sampleTag(f.sample)}<h4>${esc(f.title)}</h4><p>${esc(f.text)}</p></div>`).join("")}<div class="fin fin-cta"><h4>Know your fee in one call</h4><p>Fees depend on the program, campus and batch.</p><a class="btn btn-light btn-sm" href="#" data-open-modal="fees" data-course="${esc(flagship.crm)}" data-title="Get the current fee & EMI plans">Get fee &amp; EMI details ${ICON.arrow}</a></div></div>
</div></section>`;

const partners = () => HIRING_PARTNERS.length ? logoMarquee(HIRING_PARTNERS, "Our alumni work with brands like") : "";

const campusCards = (light = false) => `<div class="campuses${light ? " light" : ""}">${CAMPUSES.map((c, i) => `<article class="campus reveal d${i}">
  <span class="city">${esc(c.city)}</span><h3>${esc(c.area)}</h3>
  <address>${c.street ? esc(c.street) + ", " + esc(c.locality) + (c.postal ? " " + esc(c.postal) : "") : "Call us for the centre address and to book a visit."}</address>
  ${c.near ? `<p style="font-size:.88rem;margin:0;color:${light ? "var(--muted)" : "var(--muted-on-dark)"}">🚉 ${esc(c.near)}</p>` : ""}
  <div class="row"><a class="btn btn-sm ${light ? "btn-dark" : "btn-light"}" href="/campuses/${c.slug}.html">Campus details</a><a class="btn btn-sm btn-ghost" href="${c.map}" target="_blank" rel="noopener">Directions</a><a class="btn btn-sm btn-ghost" href="tel:${c.phone}" data-loc="campus-card">${ICON.phone.replace("<svg", '<svg width="16" height="16"')}</a></div>
</article>`).join("")}</div>`;

/* ================================ HOME ================================ */
export function home() {
  const tracks = Object.entries(TRACKS).map(([k, t]) => {
    const ps = PROGRAMS.filter((p) => p.track === k);
    const pages = [...new Set(ps.map((p) => p.page))];
    const desc = { marketing: "SEO, Google & Meta Ads, social, content, analytics and the new frontier — getting brands recommended by AI.", design: "Graphic design, video editing, motion, AI animation and UI/UX — finish with a portfolio that opens doors.", tech: "Data analytics, data science, machine learning, generative AI and full stack development." }[k];
    const tags = { marketing: ["Google Ads", "SEO & GEO", "Meta Ads", "AI tools"], design: ["Photoshop", "Premiere Pro", "Figma", "AI design"], tech: ["Python", "SQL", "Power BI", "React"] }[k];
    return `<a class="track t-${k} reveal" href="/programs/${pages[0]}.html">${ART[k]}<span class="count">${ps.length} programs · ${esc(t.name)}</span><h3>${esc(t.school)}</h3><p>${desc}</p><ul>${tags.map((x) => `<li>${x}</li>`).join("")}</ul><span class="go">Explore the ${esc(t.school.replace("School of ", "school of "))} <i>→</i></span></a>`;
  }).join("");

  const body = `
<section class="hero">
  <div class="grain"></div><div class="grid-lines"></div>
  <div class="wrap">
    <div class="hero-grid">
      <div>
        <div class="pill-row"><span class="pill">${ICON.pin} Andheri · Vashi · Hyderabad</span><span class="pill">${ICON.spark} AI in every program</span></div>
        <h1>Learn the skills <br>companies <span class="serif grad-text">are hiring for</span> <br>right now.</h1>
        <p class="lead">Digifine Academy runs classroom career programs in <b style="color:#fff">digital marketing, design, data and tech</b> — powered by AI, built on live projects and corporate simulation, and backed by 100% placement assistance.</p>
        <div class="hero-ctas">
          <a class="btn btn-primary" href="#" data-open-modal="hero" data-title="Book your free career counselling">Book free counselling ${ICON.arrow}</a>
          <a class="btn btn-ghost" href="#program-finder" style="color:#fff">Find my program in 60 sec</a>
        </div>
      </div>
      ${heroVideo(VIDEOS.home, { cta: "Get fees & brochure" })}
    </div>
    ${statsRow()}
    ${assocStrip()}
  </div>
</section>
${quickBar({ form: "home_bar" })}
${partners()}

<section class="section" id="tracks"><div class="wrap">
  <div class="section-head split"><div><span class="eyebrow">Choose your path</span><h2>Three tracks. <span class="serif">One goal:</span> your career.</h2></div><a class="link-arrow" href="/programs/">Compare all ${PROGRAMS.length} programs ${ICON.arrow}</a></div>
  <div class="tracks">${tracks}</div>
</div></section>

<section class="section cream"><div class="wrap">
  <div class="section-head"><span class="eyebrow">Why Digifine</span><h2>We don't just teach. <br><span class="serif grad-text">We make you employable.</span></h2><p class="lead">Certificates are easy to get. Skills, a portfolio and the confidence to perform on day one are what get you hired — so that is what we build.</p></div>
  <div class="bento">
    <div class="tile ink span-4 reveal"><div class="ico">${ICON.brief}</div><h3>Corporate Simulation Programs</h3><p>Our signature format. You work as if you're already employed — real-style client briefs, team stand-ups, deadlines, reviews and presentations. You graduate with experience, not just notes.</p></div>
    <div class="tile lime span-2 reveal d1"><div class="big">40+</div><h3>modules</h3><p>in the AI-Powered PG in Digital Marketing.</p></div>
    <div class="tile span-2 reveal"><div class="ico">${ICON.spark}</div><h3>AI in every program</h3><p>ChatGPT, Gemini, generative design and AI automation — taught as everyday work tools, not a bonus chapter.</p></div>
    <div class="tile span-2 reveal d1"><div class="ico">${ICON.target}</div><h3>Live projects</h3><p>Run real campaigns, ship real apps and design for real briefs. Your portfolio is built in class.</p></div>
    <div class="tile grad span-2 reveal d2"><div class="ico">${ICON.infinity}</div><h3>Support after you finish</h3><p>Placement help doesn't end on your last day of class.</p></div>
    <div class="tile span-3 reveal"><div class="ico">${ICON.users}</div><h3>100% placement assistance</h3><p>Resume and LinkedIn makeovers, portfolio reviews, mock interviews and interview opportunities through our placement cell.</p></div>
    <div class="tile span-3 reveal d1"><div class="ico">${ICON.award}</div><h3>Recognised certification</h3><p>Digifine certificate on completion, an IBMI international certificate for the Strategic Management module, and preparation for Google & Meta certifications.</p></div>
  </div>
</div></section>

${outcomesPanel()}
${placedWall()}
${photoBanner({ img: "stock/students.webp", eyebrow: "How we teach", title: "20% theory. 80% practical. <span class=\"serif\">100% job-focused.</span>", tiles: [["Live projects", "real brand briefs"], ["Corporate simulation", "work like an agency"], ["AI in every program", "tools employers use"], ["Small batches", "trainer time for everyone"]], cta: "Book a free demo class", modal: "demo" })}

<section class="section dark" style="overflow:hidden"><div class="wrap">
  <div class="section-head"><span class="eyebrow">How it works</span><h2>From first call to <span class="serif">first offer.</span></h2></div>
  <ol class="journey" style="list-style:none;padding:0;margin:0">
    ${[["Free counselling", "Tell us your goals. We map you to the right program — honestly."], ["Demo class", "Sit in a real class at your nearest campus before you decide."], ["Enrol", "Choose weekday or weekend batches. EMI available."], ["Learn by doing", "Live projects, corporate simulation and AI tools from week one."], ["Build your portfolio", "Graduate with work you can show, not just a certificate."], ["Placement", "Resume, mock interviews and interview opportunities."]].map(([h, p], i) => `<li class="step reveal d${i % 3}"><div class="num">${String(i + 1).padStart(2, "0")}</div><h3>${h}</h3><p>${p}</p></li>`).join("")}
  </ol>
  <div style="margin-top:56px;display:flex;gap:12px;flex-wrap:wrap"><a class="btn btn-lime" href="#" data-open-modal="journey" data-title="Start with a free counselling session">Start with step 1 — it's free ${ICON.arrow}</a><a class="btn btn-wa" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="journey">${ICON.wa.replace("<svg", '<svg width="18" height="18"')} Ask on WhatsApp</a></div>
</div></section>

<section class="section" id="program-finder"><div class="wrap">
  <div class="quiz reveal" id="quiz">
    <div class="quiz-side"><span class="eyebrow">Program finder</span><h2 style="font-size:clamp(1.8rem,3vw,2.6rem)">Not sure where to start? <span class="serif">Let's figure it out.</span></h2><p>Three quick questions and we'll recommend the program that fits your interests and where you are in your career.</p><p style="font-size:.9rem;margin-top:30px">Takes about 60 seconds · No sign-up to see your result</p></div>
    <div class="quiz-main">
      <div class="quiz-progress"><i></i></div>
      <div class="q" data-key="interest"><h3>What sounds most like you?</h3><div class="opts">
        <button class="opt" data-v="marketing"><span class="e">📈</span>I love ideas, brands and growing businesses</button>
        <button class="opt" data-v="design"><span class="e">🎨</span>I think visually — design, video, content</button>
        <button class="opt" data-v="ux"><span class="e">📱</span>I want to design apps and websites people love</button>
        <button class="opt" data-v="data"><span class="e">📊</span>I like numbers, patterns and solving puzzles</button>
        <button class="opt" data-v="code"><span class="e">💻</span>I want to build software and products</button>
        <button class="opt" data-v="marketing"><span class="e">🤔</span>Honestly, I'm not sure yet</button>
      </div></div>
      <div class="q" data-key="stage"><h3>Where are you right now?</h3><div class="opts">
        <button class="opt" data-v="student"><span class="e">🎓</span>Studying / just graduated</button>
        <button class="opt" data-v="working"><span class="e">💼</span>Working — want to switch or grow</button>
        <button class="opt" data-v="business"><span class="e">🏪</span>I run a business</button>
        <button class="opt" data-v="break"><span class="e">🔄</span>Restarting after a career break</button>
      </div></div>
      <div class="q" data-key="goal"><h3>What matters most to you?</h3><div class="opts">
        <button class="opt" data-v="job"><span class="e">🚀</span>Getting a job quickly</button>
        <button class="opt" data-v="salary"><span class="e">💰</span>Higher salary / promotion</button>
        <button class="opt" data-v="freelance"><span class="e">🌍</span>Freelancing & flexibility</button>
        <button class="opt" data-v="own"><span class="e">🏗️</span>Growing my own venture</button>
      </div></div>
      <div class="q quiz-result" data-key="result">
        <div class="rec"><small>Our recommendation</small><h4 data-r-title></h4><p class="muted" data-r-why style="margin:0"></p><a data-r-link class="link-arrow" href="#" style="margin-top:12px;font-size:.92rem">See the program</a></div>
        <form class="enquiry" data-form="quiz" novalidate>
          <p style="font-weight:800;margin-bottom:10px">Get the brochure & fees for this program</p>
          <div class="field-row"><div class="field"><label class="sr-only" for="qn">Name</label><input id="qn" name="name" placeholder="Your name" autocomplete="name"></div><div class="field"><label class="sr-only" for="qp">Mobile</label><input id="qp" name="phone" type="tel" inputmode="numeric" placeholder="10-digit mobile" autocomplete="tel-national"></div></div>
          <select name="course" hidden>${PROGRAMS.map((p) => `<option value="${esc(p.crm)}">${esc(p.title)}</option>`).join("")}</select>
          <label class="consent"><input type="checkbox" name="consent" value="true" checked> <span>I agree to be contacted by Digifine Academy by call, SMS, email and WhatsApp.</span></label>
          <button class="btn btn-primary btn-block" type="submit">Send me the details ${ICON.arrow}</button>
          <div class="form-msg" role="alert"></div>
        </form>
        <button class="btn btn-sm" data-quiz-back style="margin-top:12px;background:none;color:var(--muted)">↺ Start over</button>
      </div>
    </div>
  </div>
</div></section>

<section class="section dark"><div class="wrap spotlight">
  <div class="reveal">
    <span class="eyebrow">Flagship program</span>
    <h2>AI-Powered PG Program in <span class="serif grad-text">Digital Marketing</span></h2>
    <p class="lead">Our most complete program — built for the way marketing works now, from Google and Meta Ads to getting brands recommended by ChatGPT and Google AI Overviews.</p>
    <dl class="glance">${PROGRAM_PAGES["digital-marketing"].glance.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    <div style="display:flex;gap:12px;flex-wrap:wrap"><a class="btn btn-primary" href="#" data-open-modal="brochure" data-course="Ai Powered Digital Marketing Post Graduate Program" data-title="Download the AI-Powered PG brochure">Download brochure ${ICON.arrow}</a><a class="btn btn-ghost" href="/programs/digital-marketing.html" style="color:#fff">Full curriculum</a></div>
  </div>
  <div class="acc reveal d1">${PROGRAM_PAGES["digital-marketing"].modules.slice(0, 7).map(([m, items], i) => `<details${i === 0 ? " open" : ""}><summary><span class="n">${String(i + 1).padStart(2, "0")}</span>${esc(m)}</summary><div class="body"><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></details>`).join("")}
    <p style="margin-top:18px"><a class="link-arrow" href="/programs/digital-marketing.html#curriculum" style="color:var(--lime)">+ ${PROGRAM_PAGES["digital-marketing"].modules.length - 7} more modules ${ICON.arrow}</a></p>
  </div>
</div></section>

${trainersBlock()}
${dayBlock()}
${testimonialsOrDemo()}
${marquee(TOOLS_MARQUEE, "Tools you'll master")}

<section class="section"><div class="wrap">
  <div class="section-head"><span class="eyebrow">Careers</span><h2>Roles our programs <span class="serif">prepare you for.</span></h2><p class="lead">Every program ends with portfolio reviews, mock interviews and interview opportunities through our placement cell.</p></div>
  <div class="chips reveal">${[...new Set(Object.values(PROGRAM_PAGES).flatMap((p) => p.roles))].map((r) => `<span class="chip">${esc(r)}</span>`).join("")}</div>
  <p style="margin-top:30px"><a class="link-arrow" href="/placements.html">How placement assistance works ${ICON.arrow}</a></p>
</div></section>

<section class="section dark"><div class="wrap">
  <div class="section-head split"><div><span class="eyebrow">Campuses</span><h2>Learn in a classroom, <span class="serif">near you.</span></h2></div><p class="lead" style="max-width:44ch">Open ${esc(SITE.hours)}. Walk in, or book a visit and we'll have a counsellor ready for you.</p></div>
  ${campusCards()}
</div></section>

${faqBlock(HOME_FAQS, "Questions students ask us", "Straight answers about programs, fees, placement and campuses.")}
${ctaBand()}
`;
  return page({
    path: "/index.html",
    title: "Digifine Academy | AI-Powered Digital Marketing, Design & Data Courses in Mumbai",
    description: "Classroom career programs in digital marketing, graphic design, UI/UX, data science and full stack at Andheri, Vashi & Hyderabad. AI in every program, live projects, 100% placement assistance. Book a free demo.",
    body,
    schema: [videoSchema(VIDEOS.home, "/"), faqSchema(HOME_FAQS), ...CAMPUSES.map(campusSchema), { "@type": "ItemList", name: "Digifine Academy programs", itemListElement: PROGRAMS.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/programs/${p.page}.html`, name: p.title })) }],
  });
}

/* ============================ PROGRAMS INDEX ============================ */
export function programsIndex() {
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid">
  <div>
  ${crumbs([["Home", "/"], ["Programs", "/programs/"]])}
  <span class="eyebrow">All programs</span>
  <h1>${PROGRAMS.length} career programs. <br><span class="serif grad-text">Pick your future.</span></h1>
  <p class="lead">Classroom programs in digital marketing, design & video, and data & tech — at Andheri, Vashi and Hyderabad. Every program includes AI tools, live projects and placement assistance.</p>
  </div>
  ${heroVideo(VIDEOS.programs, { cta: "Help me choose a program" })}
</div></section>
${quickBar({ form: "programs_bar", title: "Not sure which program? Get free advice" })}
<section class="section"><div class="wrap">
  <div class="answer"><span class="label">Quick answer</span><p>Digifine Academy offers ${PROGRAMS.filter((p) => p.track === "marketing").length} digital marketing programs, ${PROGRAMS.filter((p) => p.track === "design").length} design & video programs (including UI/UX) and ${PROGRAMS.filter((p) => p.track === "tech").length} data & tech programs. The flagship is the AI-Powered PG Program in Digital Marketing (about 12 months, 40+ modules). Corporate Simulation versions let you train as if you're already on the job.</p></div>
  <div class="filters" data-filter-group="program-list" role="group" aria-label="Filter programs">
    <button class="filter on" data-f="all" aria-pressed="true">All (${PROGRAMS.length})</button>
    ${Object.entries(TRACKS).map(([k, t]) => `<button class="filter" data-f="${k}" aria-pressed="false">${esc(t.name)} (${PROGRAMS.filter((p) => p.track === k).length})</button>`).join("")}
  </div>
  <div class="cards" id="program-list">${PROGRAMS.map(programCard).join("")}</div>
</div></section>
${ctaBand("Can't decide between two programs?", "A counsellor will compare them for your background and goals — and share fees and batch dates. Free, no pressure.")}`;
  return page({
    path: "/programs/index.html", active: "programs",
    title: "All Courses: Digital Marketing, Graphic Design, UI/UX, Data Science & Full Stack | Digifine",
    description: `Compare all ${PROGRAMS.length} Digifine Academy career programs in digital marketing, graphic design, video editing, UI/UX, data analytics, data science, AI and full stack. Classroom batches in Mumbai, Navi Mumbai & Hyderabad.`,
    body,
    schema: [crumbSchema([["Home", "/"], ["Programs", "/programs/"]]), { "@type": "ItemList", itemListElement: PROGRAMS.map((p, i) => ({ "@type": "ListItem", position: i + 1, item: courseSchema(p, `/programs/${p.page}.html`) })) }],
  });
}

/* ============================ PROGRAM PAGE ============================ */
export function programPage(slug) {
  const P = PROGRAM_PAGES[slug];
  const path = `/programs/${slug}.html`;
  const list = PROGRAMS.filter((p) => p.page === slug);
  const flagship = list.find((p) => p.crm === P.flagshipCrm) || list[0];
  const name = P.title.replace(/ in Mumbai.*$/, "");
  const trail = [["Home", "/"], ["Programs", "/programs/"], [name, path]];
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid">
  <div>
    ${crumbs(trail)}
    <span class="eyebrow">${esc(TRACKS[P.track].name)}</span>
    <h1>${P.h1[0]} <br>${P.h1[1]} <span class="serif grad-text">${P.h1[2]}</span></h1>
    <p class="lead">${esc(P.title)} — classroom batches at Andheri, Vashi and Hyderabad, with AI tools, live projects and 100% placement assistance.</p>
    ${heroFacts(P)}
    <div class="hero-ctas" style="margin-top:28px"><a class="btn btn-primary" href="#" data-open-modal="brochure" data-course="${esc(flagship.crm)}" data-title="Download the ${esc(name)} brochure">Download brochure ${ICON.arrow}</a><a class="btn btn-wa" href="${wa(`Hi Digifine! I'm interested in ${flagship.title}. Please share fees and next batch dates.`)}" target="_blank" rel="noopener" data-loc="program-hero">${ICON.wa.replace("<svg", '<svg width="18" height="18"')} WhatsApp for fees</a></div>
    ${P.meta ? trustStrip() : ""}
    <p class="updated">Updated ${new Date(SITE.updated).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
  </div>
  ${heroVideo(VIDEOS[slug], { reel: P.glance.slice(0, 4).map(([k, v]) => [v, k]), course: flagship.crm, cta: "Get the brochure & fees", waText: `Hi Digifine! I watched the ${name} video. Please share fees and next batch dates.` })}
</div></section>
${quickBar({ course: flagship.crm, form: "program_bar", title: `Get ${name} fees & batch dates` })}

<section class="section"><div class="wrap two">
  <div>
    <div class="answer reveal"><span class="label">In short</span><p>${esc(P.answer)}</p></div>
    <h2>Program at a glance</h2>
    <dl class="glance">${P.glance.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <h2 style="margin-top:56px">Who it's for</h2>
    <ul class="checks">${P.who.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>
    ${P.unique ? `<h2 style="margin-top:56px">What makes it different</h2><div class="chips unique">${P.unique.map((u) => `<span class="chip">✦ ${esc(u)}</span>`).join("")}</div>` : ""}

    ${P.stages ? "" : `
    <h2 style="margin-top:56px" id="curriculum">Curriculum</h2>
    <p class="muted">The full module list for the ${esc(flagship.title)}. Other programs on this page cover a focused subset — ask a counsellor for the exact syllabus of each.</p>
    <div class="acc">${P.modules.map(([m, items], i) => `<details${i === 0 ? " open" : ""}><summary><span class="n">${String(i + 1).padStart(2, "0")}</span>${esc(m)}</summary><div class="body"><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></details>`).join("")}</div>
    <p style="margin-top:22px"><button class="btn btn-dark" type="button" data-open-modal="syllabus" data-course="${esc(flagship.crm)}" data-title="Get the detailed syllabus PDF">Get the detailed syllabus ${ICON.arrow}</button></p>

    ${projectsBlock(P)}
    `}

    <h2 style="margin-top:56px">Tools you'll learn</h2>
    <div class="chips">${P.tools.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>

    <h2 style="margin-top:56px">Career roles</h2>
    <div class="chips">${P.roles.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>
  </div>
  <aside class="sticky">
    <div class="tile ink" style="padding:28px">
      <h3 style="color:#fff">Talk to a ${esc(TRACKS[P.track].school)} counsellor</h3>
      <p>Fees, EMI, batch dates and which program suits you — answered in one call.</p>
      <div class="cta-quick" style="margin-top:18px">
        <a class="contact-tile" href="tel:${SITE.phone}" data-loc="program-aside"><span class="i" style="background:var(--grad)">${ICON.phone}</span><span><b>${esc(SITE.phoneDisplay)}</b><small>Tap to call</small></span></a>
        <a class="contact-tile" href="${wa(`Hi Digifine! I'd like details about ${name}.`)}" target="_blank" rel="noopener" data-loc="program-aside"><span class="i" style="background:#25d366">${ICON.wa}</span><span><b>WhatsApp</b><small>Fees & syllabus on chat</small></span></a>
      </div>
      <button class="btn btn-lime btn-block" style="margin-top:16px" type="button" data-open-modal="demo" data-course="${esc(flagship.crm)}" data-title="Book a free demo class">Book a free demo class</button>
    </div>
  </aside>
</div></section>

${P.stages ? `
${outcomesPanel()}
${photoBanner({ img: { marketing: "stock/class.webp", design: "stock/design.webp", tech: "stock/tech.webp" }[P.track], eyebrow: "Learn by doing", title: "80% practical. Every class <span class=\"serif\">ends with work you can show.</span>", tiles: P.banner, cta: "Download the brochure", course: flagship.crm })}
${stageStack(P, flagship)}
${caseCards(P.cases ? P : { ...P, cases: PROGRAM_PAGES["digital-marketing"].cases })}
${trainersBlock(P.track)}
${photoBanner({ img: "stock/hire.webp", eyebrow: "Career prep", title: "We don't stop at the certificate. <span class=\"serif\">We get you hired.</span>", tiles: [["Portfolio", "resume & LinkedIn makeover"], ["Mock interviews", "with industry panels"], ["Internship", "assistance before completion"], ["Placement drives", "96% placement rate"]], cta: "Talk to the placement team", modal: "placement", course: flagship.crm })}
${P.track === "marketing" ? placedWall("Our digital marketing graduates, <span class=\"serif grad-text\">placed.</span>", true) : testimonialsOrDemo()}
${dayBlock(P.track)}
${compareBlock(P, name)}
${admissionsBlock(flagship, { ...P, slug })}` : `
${compareBlock(P, name)}
${P.track === "marketing" ? placedWall("Our digital marketing graduates, <span class=\"serif grad-text\">placed.</span>", true) : ""}`}
${partners()}

<section class="section"><div class="wrap">
  <div class="section-head"><span class="eyebrow">${esc(TRACKS[P.track].school)}</span><h2>All programs in the ${esc(TRACKS[P.track].school)}</h2><p class="lead">Different depth, duration and pace — a counsellor will help you pick the right one.</p></div>
  <div class="cards">${PROGRAMS.filter((p) => p.track === P.track).map(programCard).join("")}</div>
</div></section>

${P.track === "marketing" || P.stages ? "" : testimonialsOrDemo()}
${faqBlock(P.faqs, `${name}: your questions answered`)}
${ctaBand(`Start your ${TRACKS[P.track].name === "Digital Marketing" ? "digital marketing" : TRACKS[P.track].name === "Design & Video" ? "creative" : "tech"} career.`, "Get the brochure, current fees, EMI options and the next batch date at your nearest campus.", flagship.crm)}
`;
  return page({
    path, active: "programs", title: P.metaTitle, description: P.metaDesc, body,
    schema: [videoSchema(VIDEOS[slug], path), crumbSchema(trail), faqSchema(P.faqs), ...list.map((p) => courseSchema(p, path)), { "@type": "WebPage", "@id": `${SITE.url}${path}#page`, url: `${SITE.url}${path}`, name: P.title, dateModified: SITE.updated, about: { "@id": `${SITE.url}${path}#${flagship.crm.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` }, speakable: { "@type": "SpeakableSpecification", cssSelector: [".answer p"] } }],
  });
}

/* ============================== PLACEMENTS ============================== */
export function placements() {
  const faqs = [
    ["Does Digifine guarantee a job?", "No institute can honestly guarantee a job. Digifine provides 100% placement assistance: every eligible student gets resume and portfolio support, mock interviews and interview opportunities through the placement cell until they are placed or choose to stop."],
    ["Who is eligible for placement assistance?", "Students who complete their program, its projects and assessments, and maintain the attendance requirement are eligible. A counsellor will explain the exact criteria for your program."],
    ["Do you help with internships?", "Yes. Longer programs such as the AI-Powered PG in Digital Marketing include an internship component, and the placement cell also shares internship opportunities."],
    ["Do you help freelancers and business owners?", "Yes. We cover pitching, pricing and client management, and many programs include freelancing modules."],
  ];
  const trail = [["Home", "/"], ["Placements", "/placements.html"]];
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid">
  <div>
  ${crumbs(trail)}
  <span class="eyebrow">Placements & careers</span>
  <h1>A course ends. <br><span class="serif grad-text">Your career doesn't.</span></h1>
  <p class="lead">100% placement assistance from a dedicated placement cell — and support that continues after your last class.</p>
  <div class="hero-ctas" style="margin-top:28px"><a class="btn btn-primary" href="#" data-open-modal="placement" data-title="Talk to our placement team">Talk to the placement team ${ICON.arrow}</a></div>
  </div>
  ${heroVideo(VIDEOS.placements, { cta: "Talk to the placement team" })}
</div></section>
${quickBar({ form: "placements_bar", title: "Ask about placements for your program", cta: "Get a call back" })}
<section class="section tight dark" style="padding-top:0"><div class="wrap">${statsRow()}</div></section>
${placedWall()}
${partners()}
<section class="section"><div class="wrap">
  <div class="answer"><span class="label">Quick answer</span><p>Digifine Academy reports a 96% placement rate, a highest package of 12 LPA and an average package of 4.9 LPA, with alumni at companies such as Viacom18, Kinnect, Mob Avenue, GroupM and Publicis. It offers 100% placement assistance on its career programs: resume and LinkedIn building, portfolio reviews, mock interviews, interview opportunities with hiring companies, and internships on longer programs. Support continues after the course ends.</p></div>
  <div class="section-head"><span class="eyebrow">How it works</span><h2>Your placement journey</h2></div>
  <div class="bento">
    ${[["01", "Career mapping", "In your first weeks, we map your strengths to target roles and companies.", ""], ["02", "Portfolio from day one", "Every live project and simulation goes into a portfolio employers can see.", "lime"], ["03", "Resume & LinkedIn makeover", "ATS-friendly resume, a LinkedIn profile that recruiters find, and a personal pitch.", ""], ["04", "Mock interviews", "Technical and HR rounds with feedback until you're confident.", "ink"], ["05", "Interview opportunities", "The placement cell shares openings and schedules interviews with hiring companies.", "grad"], ["06", "Support after the course", "Not placed yet, or want to switch later? Keep using the placement cell.", ""]].map(([n, h, p, c], i) => `<div class="tile span-2 ${c} reveal d${i % 3}"><div class="big" style="font-size:2.4rem">${n}</div><h3>${h}</h3><p>${p}</p></div>`).join("")}
  </div>
</div></section>
<section class="section dark"><div class="wrap">
  <div class="section-head"><span class="eyebrow">Career outcomes</span><h2>Roles you can target</h2></div>
  ${Object.entries(PROGRAM_PAGES).map(([slug, p]) => `<div style="margin-bottom:34px"><h3 style="margin-bottom:14px"><a href="/programs/${slug}.html">${esc(p.nav)} →</a></h3><div class="chips">${p.roles.map((r) => `<span class="chip">${esc(r)}</span>`).join("")}</div></div>`).join("")}
</div></section>
${testimonialsOrDemo()}
${faqBlock(faqs, "Placement FAQs")}
${ctaBand("Ready to get hired?", "Tell us your background and target role — we'll show you the fastest realistic path.")}
`;
  return page({ path: "/placements.html", active: "placements", title: "Placements & Career Support | Digifine Academy Mumbai, Navi Mumbai & Hyderabad", description: "How Digifine Academy's 100% placement assistance works: portfolio, resume & LinkedIn, mock interviews, interview opportunities, internships and support after the course.", body, schema: [crumbSchema(trail), faqSchema(faqs)] });
}

/* ================================= ABOUT ================================= */
export function about() {
  const trail = [["Home", "/"], ["Why Digifine", "/about.html"]];
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid">
  <div>
  ${crumbs(trail)}
  <span class="eyebrow">Why Digifine</span>
  <h1>Built for the job, <br><span class="serif grad-text">not the exam.</span></h1>
  <p class="lead">${esc(SITE.legalName)} trains students and professionals for careers in digital marketing, design, data and technology — in classrooms in Mumbai, Navi Mumbai and Hyderabad.</p>
  </div>
  ${heroVideo(VIDEOS.about, { cta: "Book a campus visit" })}
</div></section>
${quickBar({ form: "about_bar", title: "Visit a campus & sit in a free demo class", cta: "Book my visit" })}
<section class="section"><div class="wrap two">
  <div class="prose">
    <div class="answer"><span class="label">About Digifine Academy</span><p>Digifine Academy is a career-training institute with campuses in Andheri (Mumbai), Vashi (Navi Mumbai) and Hyderabad. It has trained 10,000+ students across its School of Marketing, School of Design and School of Tech, reports a 96% placement rate, and is known for its AI-powered curriculum, simulation-based learning and 100% placement assistance.</p></div>
    <h2>What we believe</h2>
    <p>Most courses stop at teaching tools. Employers hire people who can take a brief, make decisions, work in a team and show results. So our programs are designed backwards from the job: what will you be asked to do in your first 90 days, and how do we make sure you've already done it?</p>
    <h2>How we teach</h2>
    <ul class="checks">
      <li><b>Classroom first.</b> Trainers who work in the industry, peers who push you, and feedback in the room.</li>
      <li><b>Corporate simulation.</b> Train like you're employed — briefs, stand-ups, deadlines, client-style reviews.</li>
      <li><b>AI everywhere.</b> AI is a daily tool in every program, from ChatGPT-assisted research to generative design and ML.</li>
      <li><b>Portfolio over paper.</b> Every project counts toward work you can show an employer.</li>
      <li><b>Support after the course.</b> Placement assistance continues after your last class.</li>
    </ul>
    <h2>Recognition & certification</h2>
    <p>Digifine Academy is ISO certified and works in association with NSDC and Skill India. Students earn a Digifine Academy certificate plus module certificates, Google certifications on marketing programs, and an international certificate from the IBMI Institute in Berlin, Germany.</p>
  </div>
  <aside class="sticky">${leadForm({ form: "about", title: "Visit a campus", sub: "Meet the team, see the classrooms and sit in a free demo class.", cta: "Book my visit", heading: "h3", compact: true })}</aside>
</div></section>
<section class="section dark"><div class="wrap founder">
  <img class="reveal" src="/assets/img/ceo-siddharth-mehta.webp" alt="Siddharth Mehta, Chief Executive Officer, Digifine Academy" width="720" height="720" loading="lazy">
  <div class="reveal d1"><span class="eyebrow">Our vision</span>
    <blockquote>“To ignite a digital revolution that empowers millions with cutting-edge skills in AI-powered digital marketing, creative design and technology — transforming them into industry leaders who drive growth and innovation across India and beyond.”</blockquote>
    <p>We bridge the academia–industry divide through simulation-based learning: real-world projects instead of rote theory, placement assistance and global certifications — so every student secures a thriving career and contributes to a digitally inclusive society.</p>
    <p class="who"><b>Siddharth Mehta</b><br>Chief Executive Officer, Digifine Academy</p>
  </div>
</div></section>
<section class="section tight"><div class="wrap">${statsRow("light")}</div></section>
<section class="section" style="padding-top:0"><div class="wrap spotlight">
  <div><span class="eyebrow">Our classrooms</span><h2>20% theory. <span class="serif grad-text">80% practical.</span></h2><p class="lead">Every program follows the same principle: learn the concept, then do the work — with industry tools, live projects and trainers who work in the field.</p><a class="btn btn-primary" href="/campuses/">Visit a campus ${ICON.arrow}</a></div>
  <img class="campus-photo reveal" src="/assets/img/campus.webp" alt="Digifine Academy classroom" width="700" height="400" loading="lazy">
</div></section>
${assocBand()}
<section class="section dark"><div class="wrap"><div class="section-head"><span class="eyebrow">Campuses</span><h2>Where we teach</h2></div>${campusCards()}</div></section>
${ctaBand()}
`;
  return page({ path: "/about.html", active: "about", title: "About Digifine Academy | Career Programs with AI, Live Projects & Placement", description: "Why students choose Digifine Academy: classroom training, Corporate Simulation Programs, AI in every program, portfolio-first learning and 100% placement assistance in Mumbai, Navi Mumbai & Hyderabad.", body, schema: [crumbSchema(trail), { "@type": "AboutPage", url: `${SITE.url}/about.html`, mainEntity: { "@id": SITE.url + "/#org" } }] });
}

/* =============================== CAMPUSES =============================== */
export function campusesIndex() {
  const trail = [["Home", "/"], ["Campuses", "/campuses/"]];
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid">
  <div>
  ${crumbs(trail)}
  <span class="eyebrow">Campuses</span>
  <h1>Find your <span class="serif grad-text">nearest campus.</span></h1>
  <p class="lead">Classroom training in Andheri, Vashi and Hyderabad. Open ${esc(SITE.hours)}.</p>
  </div>
  ${heroVideo(VIDEOS.campuses, { cta: "Book a campus visit" })}
</div></section>
${quickBar({ form: "campuses_bar", title: "Book a free campus visit", cta: "Book my visit" })}
<section class="section"><div class="wrap">${campusCards(true)}</div></section>
${ctaBand("Book a campus visit", "We'll have a counsellor ready, show you around and let you sit in a demo class.")}`;
  return page({ path: "/campuses/index.html", active: "campuses", title: "Digifine Academy Campuses: Andheri (Mumbai), Vashi (Navi Mumbai) & Hyderabad", description: "Addresses, timings and directions for Digifine Academy's classroom campuses in Andheri East, Vashi and Hyderabad. Book a visit and a free demo class.", body, schema: [crumbSchema(trail), ...CAMPUSES.map(campusSchema)] });
}

export function campusPage(c) {
  const path = `/campuses/${c.slug}.html`;
  const label = c.area === c.city ? c.city : `${c.area}, ${c.city}`;
  const trail = [["Home", "/"], ["Campuses", "/campuses/"], [label, path]];
  const faqs = [
    [`Where is Digifine Academy in ${c.area}?`, c.street ? `Digifine Academy's ${c.area} campus is at ${c.street}, ${c.locality}${c.postal ? " " + c.postal : ""}.${c.near ? " " + c.near + "." : ""}` : `Call ${c.phoneDisplay} for the ${c.city} centre address and to book a visit.`],
    [`Which courses are available at the ${c.area} campus?`, "Digital marketing (including the AI-Powered PG Program), graphic design, video editing, UI/UX design, data analytics, data science with AI and full stack development. Batch availability varies by campus, so check with a counsellor."],
    [`What are the timings of the ${c.area} centre?`, `The centre is open ${SITE.hours}. Weekday and weekend batches are available.`],
    ["Can I visit before enrolling?", "Yes. Book a free counselling session and demo class — or simply walk in during opening hours."],
  ];
  const body = `
<section class="page-hero"><div class="wrap hero-grid">
  <div>
    ${crumbs(trail)}
    <span class="eyebrow">${esc(c.city)} campus</span>
    <h1>Digital marketing, design & data courses in <span class="serif grad-text">${esc(c.area)}.</span></h1>
    <p class="lead">Classroom career programs with AI tools, live projects and 100% placement assistance — ${c.near ? esc(c.near.charAt(0).toLowerCase() + c.near.slice(1)) : "in " + esc(c.city)}.</p>
    <div class="hero-ctas" style="margin-top:28px"><a class="btn btn-primary" href="tel:${c.phone}" data-loc="campus-hero">${ICON.phone} Call ${esc(c.phoneDisplay)}</a><a class="btn btn-ghost" style="color:#fff" href="${c.map}" target="_blank" rel="noopener">${ICON.pin.replace("<svg", '<svg width="18" height="18"')} Get directions</a></div>
  </div>
  ${heroVideo({ ...VIDEOS.campuses, title: `Tour our ${c.area} campus`, ...(c.video || {}) }, { reel: [[c.area, c.street ? c.street.split(",").slice(0, 2).join(",") : "call us for directions"], ["Open", SITE.hours], ["All 3 schools", "marketing, design and tech programs"], ["Free demo class", "walk in or book a visit"]], cta: "Book a campus visit", waText: `Hi Digifine! I'd like to visit your ${c.area} campus.` })}
</div></section>
${quickBar({ campus: c.city + (c.area !== c.city ? " — " + c.area : ""), form: "campus_bar_" + c.slug, title: `Book a free visit to our ${c.area} campus`, cta: "Book my visit" })}
<section class="section"><div class="wrap two">
  <div class="prose">
    <div class="answer"><span class="label">Campus details</span><p><b>${esc(c.name)}</b><br>${c.street ? esc(c.street) + ", " + esc(c.locality) + ", " + esc(c.city) + (c.postal ? " " + esc(c.postal) : "") : "Call for the full address."}<br>Phone: <a href="tel:${c.phone}">${esc(c.phoneDisplay)}</a> · ${esc(SITE.hours)}</p></div>
    <h2>Programs at ${esc(c.area)}</h2>
    <div class="cards" style="grid-template-columns:1fr 1fr">${Object.entries(PROGRAM_PAGES).map(([slug, p]) => `<a class="card" href="/programs/${slug}.html"><span class="tag ${p.track}">${esc(TRACKS[p.track].name)}</span><h3>${esc(p.title.replace(/ Courses?.*$/, "").replace(/ in Mumbai.*$/, ""))}</h3><span class="link-arrow" style="margin-top:auto;align-self:flex-start">View program ${ICON.arrow}</span></a>`).join("")}</div>
    <h2>Students come to us from</h2>
    <div class="chips">${c.serves.map((s) => `<span class="chip">${esc(s)}</span>`).join("")}</div>
  </div>
  <aside class="sticky"><div class="tile ink"><h3 style="color:#fff">Getting here</h3><p>${esc(c.near || "Call us and we'll send directions on WhatsApp.")}</p><div style="display:grid;gap:10px;margin-top:18px"><a class="btn btn-light" href="${c.map}" target="_blank" rel="noopener">Open in Google Maps</a><a class="btn btn-wa" href="${wa(`Hi Digifine! Please share directions to the ${c.area} campus.`)}" target="_blank" rel="noopener" data-loc="campus-aside">${ICON.wa.replace("<svg", '<svg width="18" height="18"')} Directions on WhatsApp</a></div></div></aside>
</div></section>
${faqBlock(faqs, `${c.area} campus FAQs`)}
${ctaBand()}`;
  return page({ path, active: "campuses", title: `Digital Marketing, Graphic Design & Data Courses in ${c.area}${c.area !== c.city ? ", " + c.city : ""} | Digifine Academy`, description: `Digifine Academy ${c.area}: classroom courses in digital marketing, graphic design, UI/UX, data science and full stack with placement assistance. ${c.street ? "Address: " + c.street.split(",").slice(-2).join(",").trim() + ", " + c.locality + "." : ""} Book a free demo.`.slice(0, 300), body, schema: [crumbSchema(trail), campusSchema(c), faqSchema(faqs)] });
}

/* ================================ CONTACT ================================ */
export function contact() {
  const trail = [["Home", "/"], ["Contact", "/contact.html"]];
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid">
  <div>
  ${crumbs(trail)}
  <span class="eyebrow">Contact</span>
  <h1>Let's talk about <span class="serif grad-text">your career.</span></h1>
  <p class="lead">Call, WhatsApp, or leave your number — a counsellor will get back to you within working hours.</p>
  </div>
  ${heroVideo(VIDEOS.contact, { cta: "Request a call back" })}
</div></section>
<section class="section"><div class="wrap two">
  <div>
    <div class="cta-quick">
      <a class="contact-tile" style="background:var(--ink);color:#fff" href="tel:${SITE.phone}" data-loc="contact"><span class="i" style="background:var(--grad)">${ICON.phone}</span><span><b>Call ${esc(SITE.phoneDisplay)}</b><small>${esc(SITE.hours)}</small></span></a>
      <a class="contact-tile" style="background:var(--ink);color:#fff" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="contact"><span class="i" style="background:#25d366">${ICON.wa}</span><span><b>WhatsApp us</b><small>Fees, brochure & batch dates on chat</small></span></a>
      <a class="contact-tile" style="background:var(--ink);color:#fff" href="mailto:${SITE.email}"><span class="i" style="background:var(--violet)">${ICON.doc}</span><span><b>${esc(SITE.email)}</b><small>For partnerships and corporate training too</small></span></a>
    </div>
    <h2 style="margin-top:56px">Campuses</h2>
    ${campusCards(true).replace('class="campuses light"', 'class="campuses light" style="grid-template-columns:1fr"')}
  </div>
  <aside class="sticky">${leadForm({ form: "contact", title: "Request a call back", cta: "Request call back" })}</aside>
</div></section>`;
  return page({ path: "/contact.html", active: "contact", title: "Contact Digifine Academy | Call, WhatsApp or Visit — Andheri, Vashi, Hyderabad", description: `Contact Digifine Academy: call ${SITE.phoneDisplay}, WhatsApp us or visit our campuses in Andheri East (Mumbai), Vashi (Navi Mumbai) and Hyderabad. ${SITE.hours}.`, body, schema: [crumbSchema(trail), { "@type": "ContactPage", url: `${SITE.url}/contact.html` }, ...CAMPUSES.map(campusSchema)] });
}

/* =============================== RESOURCES =============================== */
export const GUIDES = [
  {
    slug: "digital-marketing-course-mumbai-guide",
    title: "Digital Marketing Course in Mumbai: Fees, Duration, Syllabus & Careers (2027 Guide)",
    short: "How to choose a digital marketing course in Mumbai — what to look for, typical durations, syllabus and careers.",
    desc: "Everything you need to choose a digital marketing course in Mumbai in 2027: course types, duration, syllabus, fees, certifications, placement and career paths.",
    answer: "A good digital marketing course in Mumbai should take 6–12 months, be taught in a classroom or live format, include hands-on Google and Meta ad campaigns, SEO, social media, analytics and AI tools, and offer an internship and placement assistance. Short certificate courses suit professionals; 8–12 month graduate or PG programs suit freshers aiming for a job.",
    faqs: [
      ["How long does a digital marketing course take?", "Short certificate courses take 2–3 months. Job-focused graduate programs take around 6–8 months, and comprehensive PG programs with internships take about 12 months."],
      ["Can I learn digital marketing after 12th?", "Yes. Many students start after 12th or during graduation. A program that starts with fundamentals and includes live projects is best for beginners."],
      ["Which certification is valuable in digital marketing?", "Employers value demonstrable results most. Google Ads, Google Analytics and Meta Blueprint certifications are widely recognised, alongside the institute certificate and a portfolio of live campaigns."],
      ["Is AI replacing digital marketers?", "AI is changing the job, not removing it. Marketers who use AI for research, content and automation — and who understand how to appear in AI answers (AEO/GEO) — are in higher demand."],
    ],
    html: `
<h2>What a digital marketing course should cover in 2027</h2>
<p>Digital marketing has changed more in the last three years than in the previous ten. Search now includes AI answers from Google AI Overviews, ChatGPT, Gemini and Perplexity; ads are increasingly automated; and content is produced with AI assistance. A course that still teaches only 2019-style SEO and Facebook boosting will leave you behind. Look for these modules:</p>
<table><thead><tr><th>Area</th><th>What you should learn</th></tr></thead><tbody>
<tr><td>SEO</td><td>Keyword research, on-page, technical and local SEO, Google Business Profile</td></tr>
<tr><td>AEO / GEO</td><td>How AI engines choose sources; structured data; answer-first content</td></tr>
<tr><td>Google Ads</td><td>Search, Performance Max, YouTube, conversion tracking</td></tr>
<tr><td>Meta Ads</td><td>Audiences, lead campaigns, pixel & Conversions API, creative testing</td></tr>
<tr><td>Social & content</td><td>Reels strategy, LinkedIn, copywriting, content calendars</td></tr>
<tr><td>Analytics</td><td>GA4, Tag Manager, Looker Studio, attribution</td></tr>
<tr><td>AI for marketers</td><td>ChatGPT/Gemini/Claude workflows, AI creatives, automation</td></tr>
</tbody></table>
<h2>Course types and durations</h2>
<ul>
<li><b>Certificate (2–3 months):</b> good for professionals and business owners who need one or two skills.</li>
<li><b>Graduate / diploma (6–8 months):</b> job-ready foundation for freshers.</li>
<li><b>PG / master (≈12 months):</b> full coverage plus internship and specialisation — best for a serious career start.</li>
<li><b>Executive (weekend):</b> for working professionals switching roles.</li>
</ul>
<h2>Fees: what affects the price</h2>
<p>Fees vary with duration, classroom vs online delivery, the amount of live ad spend and tools included, and placement support. Instead of comparing fee alone, compare cost per hour of <i>hands-on</i> training and whether you'll have a portfolio of real campaigns at the end. Ask every institute for a written syllabus, batch size and EMI options.</p>
<h2>Seven questions to ask before you enrol</h2>
<ol>
<li>Will I run campaigns with real budgets, or only watch demos?</li>
<li>Is AI taught as a tool across modules, or as one lecture?</li>
<li>Who are the trainers, and do they currently work in the industry?</li>
<li>What does placement assistance include — and does it continue after the course?</li>
<li>Can I attend a demo class first?</li>
<li>Are there weekday and weekend batches?</li>
<li>What will be in my portfolio at the end?</li>
</ol>
<h2>Careers after a digital marketing course</h2>
<p>Common first roles are digital marketing executive, SEO executive, social media executive and performance marketing (paid ads) executive. With experience, people move into specialist, manager and growth roles — or freelance and consult for businesses.</p>
<h2>Where Digifine fits</h2>
<p>Digifine Academy's <a href="/programs/digital-marketing.html">AI-Powered PG Program in Digital Marketing</a> is a classroom program of about 12 months with 40+ modules, live campaigns, an internship and 100% placement assistance, taught at <a href="/campuses/mumbai-andheri.html">Andheri</a> and <a href="/campuses/navi-mumbai-vashi.html">Vashi</a>. Shorter graduate (8 months) and executive tracks are also available.</p>`,
  },
  {
    slug: "what-is-geo-aeo",
    title: "What Is GEO and AEO? How Brands Get Recommended by ChatGPT, Gemini & Google AI Overviews",
    short: "A plain-English guide to Answer Engine Optimisation and Generative Engine Optimisation.",
    desc: "A plain-English guide to Answer Engine Optimisation (AEO) and Generative Engine Optimisation (GEO): how AI assistants pick sources and what marketers should do about it.",
    answer: "AEO (Answer Engine Optimisation) is optimising content so it is chosen as the direct answer in featured snippets, voice assistants and AI answers. GEO (Generative Engine Optimisation) is optimising your brand and content so generative AI tools such as ChatGPT, Gemini, Perplexity and Google AI Overviews mention, cite and recommend you. Both build on SEO and reward clear, factual, well-structured content from trusted, consistently described entities.",
    faqs: [
      ["Is GEO replacing SEO?", "No. AI answers still draw heavily on pages that rank well and are crawlable. GEO adds a layer on top of SEO: entity clarity, citations, structured data and answer-first content."],
      ["How do I know if AI tools mention my brand?", "Ask the questions your customers ask in ChatGPT, Gemini, Perplexity and Google, track whether and how your brand appears, and monitor referral traffic from AI tools in analytics."],
      ["What is llms.txt?", "llms.txt is a proposed plain-text file at the root of a website that summarises the site and links to its key pages for AI tools. It is not an official standard, but it is cheap to add."],
    ],
    html: `
<h2>Why this matters now</h2>
<p>People increasingly ask AI assistants instead of typing keywords. “Which is the best digital marketing institute near Andheri?” gets a written answer that names a few options. If your brand isn't in that answer, you are invisible to that customer — even if you rank on page one.</p>
<h2>SEO vs AEO vs GEO</h2>
<table><thead><tr><th></th><th>Goal</th><th>Where it shows</th></tr></thead><tbody>
<tr><td>SEO</td><td>Rank pages in search results</td><td>Google / Bing results</td></tr>
<tr><td>AEO</td><td>Be the direct answer</td><td>Featured snippets, People Also Ask, voice assistants</td></tr>
<tr><td>GEO</td><td>Be mentioned, cited and recommended</td><td>ChatGPT, Gemini, Perplexity, Copilot, Google AI Overviews / AI Mode</td></tr>
</tbody></table>
<h2>What actually helps</h2>
<ul>
<li><b>Answer first.</b> Put a 40–60 word direct answer at the top of each page, then expand.</li>
<li><b>Be a clear entity.</b> Same name, address, phone and description everywhere — website, Google Business Profile, directories and social profiles.</li>
<li><b>Structured data.</b> Organization, LocalBusiness, Course, FAQPage and BreadcrumbList schema help machines understand your pages.</li>
<li><b>Specific facts.</b> Durations, locations, tools, eligibility and dates are easier to quote than vague claims.</li>
<li><b>Earn mentions.</b> Reviews, press, directories and community discussions are what AI tools read about you.</li>
<li><b>Keep it fresh.</b> Show “last updated” dates and keep facts current.</li>
<li><b>Let AI crawlers in.</b> Don't block reputable AI crawlers in robots.txt if you want to be cited.</li>
</ul>
<h2>Learn it properly</h2>
<p>AEO and GEO are part of the <a href="/programs/digital-marketing.html">AI-Powered PG Program in Digital Marketing</a> at Digifine Academy, alongside SEO, Google Ads, Meta Ads and analytics.</p>`,
  },
  {
    slug: "data-analytics-vs-data-science",
    title: "Data Analytics vs Data Science: Which Course Should You Choose?",
    short: "Differences in skills, tools, roles and learning path — and how to choose.",
    desc: "Data analytics vs data science explained: skills, tools, job roles, learning time and how to choose the right course for your background.",
    answer: "Data analytics focuses on explaining what happened and why, using Excel, SQL and dashboards in Power BI or Tableau — it is the faster route to a first job. Data science goes further, using Python, statistics and machine learning to predict what will happen and build AI models. Choose analytics for a quicker, business-facing role; choose data science if you enjoy maths and programming and want to build models.",
    faqs: [
      ["Which is easier to learn?", "Data analytics is usually easier to start with because it relies on Excel, SQL and dashboard tools before programming. Data science requires more Python, statistics and maths."],
      ["Can I move from data analytics to data science later?", "Yes. Many data scientists started as analysts. SQL, data cleaning and business understanding carry over directly."],
      ["Do I need a computer science degree?", "No. Graduates from commerce, science, engineering and other streams move into both fields with the right training and projects."],
    ],
    html: `
<h2>The short version</h2>
<table><thead><tr><th></th><th>Data analytics</th><th>Data science</th></tr></thead><tbody>
<tr><td>Main question</td><td>What happened and why?</td><td>What will happen, and what should we do?</td></tr>
<tr><td>Core tools</td><td>Excel, SQL, Power BI, Tableau, some Python</td><td>Python, pandas, scikit-learn, statistics, ML/AI frameworks</td></tr>
<tr><td>Typical first roles</td><td>Data analyst, business analyst, MIS analyst</td><td>Junior data scientist, ML engineer, AI engineer</td></tr>
<tr><td>Maths needed</td><td>Basic statistics</td><td>Statistics, probability, linear algebra basics</td></tr>
<tr><td>Best for</td><td>Faster entry, business-facing work</td><td>Building predictive models and AI products</td></tr>
</tbody></table>
<h2>How to choose</h2>
<ul>
<li>Choose <b>data analytics</b> if you want a job quickly, enjoy business problems and prefer visual tools.</li>
<li>Choose <b>data science</b> if you enjoy programming and maths and want to work on ML and AI.</li>
<li>Not sure? Start with analytics fundamentals — they are the first part of every data science path anyway.</li>
</ul>
<h2>Where generative AI fits</h2>
<p>Generative AI now sits on top of both paths: analysts use AI copilots to query and summarise data, and data scientists build applications on large language models. Digifine's <a href="/programs/data-science-ai.html">data programs</a> include both.</p>`,
  },
];

export function resourcesIndex() {
  const trail = [["Home", "/"], ["Guides", "/resources/"]];
  const body = `
<section class="page-hero"><div class="grain"></div><div class="wrap hero-grid"><div>${crumbs(trail)}<span class="eyebrow">Career guides</span><h1>Make a smarter <span class="serif grad-text">career decision.</span></h1><p class="lead">Honest, practical guides on courses, skills and careers in marketing, design, data and tech.</p></div>${heroVideo(VIDEOS.resources, { cta: "Get free career advice" })}</div></section>
${quickBar({ form: "guides_bar", title: "Get free one-to-one career advice" })}
<section class="section"><div class="wrap"><div class="cards">${GUIDES.map((g) => `<a class="card reveal" href="/resources/${g.slug}.html"><span class="tag marketing">Guide</span><h3>${esc(g.title)}</h3><p>${esc(g.short)}</p><span class="link-arrow" style="margin-top:auto;align-self:flex-start">Read guide ${ICON.arrow}</span></a>`).join("")}</div></div></section>
${ctaBand()}`;
  return page({ path: "/resources/index.html", active: "resources", title: "Career Guides: Digital Marketing, Design, Data & Tech | Digifine Academy", description: "Practical guides on choosing a course and building a career in digital marketing, design, data analytics, data science and AI.", body, schema: [crumbSchema(trail)] });
}

export function guidePage(g) {
  const path = `/resources/${g.slug}.html`;
  const trail = [["Home", "/"], ["Guides", "/resources/"], [g.title.split(":")[0], path]];
  const body = `
<section class="page-hero"><div class="wrap">${crumbs(trail)}<span class="eyebrow">Guide</span><h1 style="font-size:clamp(2.2rem,4.6vw,4rem)">${esc(g.title)}</h1><p class="updated">By the Digifine Academy team · Updated ${new Date(SITE.updated).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p></div></section>
<section class="section"><div class="wrap two">
  <article class="prose">
    <div class="answer"><span class="label">Short answer</span><p>${esc(g.answer)}</p></div>
    ${g.html}
  </article>
  <aside class="sticky">${leadForm({ form: "guide_" + g.slug, title: "Get personalised advice", sub: "A counsellor will help you choose — free.", heading: "h3", compact: true })}</aside>
</div></section>
${faqBlock(g.faqs, "Related questions")}
${ctaBand()}`;
  return page({ path, active: "resources", title: `${g.title} | Digifine Academy`, description: g.desc, ogType: "article", body, schema: [crumbSchema(trail), faqSchema(g.faqs), { "@type": "Article", headline: g.title, description: g.desc, url: `${SITE.url}${path}`, datePublished: SITE.updated, dateModified: SITE.updated, author: { "@id": SITE.url + "/#org" }, publisher: { "@id": SITE.url + "/#org" }, mainEntityOfPage: `${SITE.url}${path}`, speakable: { "@type": "SpeakableSpecification", cssSelector: [".answer p"] } }] });
}

/* ============================== UTILITY ============================== */
export function thankYou() {
  const body = `<section class="page-hero" style="min-height:70vh;display:grid;align-items:center"><div class="wrap" style="text-align:center;max-width:760px">
  <div class="form-done"><div class="tick" style="width:84px;height:84px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5L20 7"/></svg></div></div>
  <h1 style="font-size:clamp(2.4rem,5vw,4rem)">Thank you<span data-thanks-name></span>!</h1>
  <p class="lead" style="margin:0 auto 30px">Your request is with our admissions team. A counsellor will call you shortly${SITE.hours ? " (" + esc(SITE.hours) + ")" : ""}. Can't wait? Message us now.</p>
  <div class="hero-ctas" style="justify-content:center"><a class="btn btn-wa" href="${WA_DEFAULT}" target="_blank" rel="noopener" data-loc="thank-you">${ICON.wa.replace("<svg", '<svg width="18" height="18"')} Chat on WhatsApp</a><a class="btn btn-light" href="tel:${SITE.phone}" data-loc="thank-you">${ICON.phone.replace("<svg", '<svg width="18" height="18"')} Call ${esc(SITE.phoneDisplay)}</a></div>
  <p style="margin-top:40px"><a class="link-arrow" href="/resources/" style="color:var(--lime)">Meanwhile, read our career guides ${ICON.arrow}</a></p>
</div></section>`;
  return page({ path: "/thank-you.html", title: "Thank you | Digifine Academy", description: "Thank you for contacting Digifine Academy.", body, robots: "noindex,follow", noPopup: true });
}
export function legal(kind) {
  const isP = kind === "privacy";
  const body = `<section class="page-hero"><div class="wrap"><h1>${isP ? "Privacy policy" : "Terms of use"}</h1></div></section><section class="section"><div class="wrap prose" style="max-width:780px">
${isP ? `<p>${esc(SITE.legalName)} ("Digifine", "we") collects the details you submit in enquiry forms — name, mobile number, email, program and campus of interest — together with the page you came from and advertising identifiers (such as UTM parameters and ad click IDs).</p>
<h2>How we use it</h2><ul><li>To call, message (including WhatsApp) or email you about the programs you asked about.</li><li>To measure which advertising works; with your consent, hashed contact details may be shared with advertising platforms such as Google and Meta for this purpose.</li><li>To improve our website and services.</li></ul>
<h2>Your choices</h2><p>You can ask us to stop contacting you, or to access or delete your details, by writing to <a href="mailto:${SITE.email}">${esc(SITE.email)}</a> or calling ${esc(SITE.phoneDisplay)}. We process personal data in line with India's Digital Personal Data Protection Act, 2023.</p>
<p class="muted">This is a summary for the website redesign draft — have it reviewed by your legal adviser before publishing.</p>`
: `<p>By using this website you agree to these terms. Program content, durations, fees and batch dates may change; the details confirmed in writing at enrolment apply. Placement assistance is support to help you find a job and is not a guarantee of employment. All content on this site belongs to ${esc(SITE.legalName)}.</p><p class="muted">Draft — have it reviewed by your legal adviser before publishing.</p>`}
</div></section>`;
  return page({ path: `/${kind}.html`, title: `${isP ? "Privacy Policy" : "Terms of Use"} | Digifine Academy`, description: `${isP ? "Privacy policy" : "Terms of use"} for Digifine Academy's website.`, body, noPopup: true });
}
export function notFound() {
  const body = `<section class="page-hero" style="min-height:70vh;display:grid;align-items:center"><div class="wrap" style="text-align:center"><span class="eyebrow">404</span><h1>This page took a <span class="serif grad-text">career break.</span></h1><p class="lead" style="margin:0 auto 30px">The page you're looking for has moved. Try one of these instead.</p><div class="hero-ctas" style="justify-content:center"><a class="btn btn-primary" href="/programs/">Browse programs</a><a class="btn btn-ghost" style="color:#fff" href="/">Go home</a></div></div></section>`;
  return page({ path: "/404.html", title: "Page not found | Digifine Academy", description: "Page not found.", body, robots: "noindex,follow" });
}
