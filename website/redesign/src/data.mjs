/**
 * Everything editable about the site lives here. Change a phone number or a program once and every page,
 * schema block, sitemap and llms.txt picks it up on the next `node build.mjs`.
 *
 * Items marked VERIFY came from Digifine's public pages or the CRM and should be confirmed before going live.
 */
export const SITE = {
  name: "Digifine Academy",
  legalName: "Digifine Academy of Digital Education", // brand name on the logo: D.A.D.E
  url: "https://digifine.in",
  founded: null, // VERIFY: year, e.g. 2016 — shown in schema and the About page when set
  phone: "+918879025425",              // primary admissions line (Andheri)
  phoneDisplay: "+91 88790 25425",
  whatsapp: "917977808489",            // the WhatsApp number on the current digifine.in
  whatsappDisplay: "+91 79778 08489",
  phone2: "+918169004863", phone2Display: "+91 81690 04863",
  email: "info@adbizit.com",           // as shown in the current digifine.in footer
  hours: "Mon–Sat 10:00 am – 8:00 pm · Sun 10:00 am – 7:00 pm",
  hoursSpec: [
    { days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "10:00", closes: "20:00" },
    { days: ["Sunday"], opens: "10:00", closes: "19:00" },
  ],
  // Fill in to add sameAs links (big signal for AI engines & Knowledge Panel). Empty ones are skipped.
  social: {
    instagram: "https://www.instagram.com/digifine/",
    linkedin: "",
    youtube: "",
    facebook: "",
    google: "", // Google Business Profile URL
  },
  // The website backend route that forwards to the CRM's /public/leads with the x-api-key header.
  endpoint: "/api/enquiry",
  nextBatch: "", // e.g. "6 January 2027" — shown in the announcement bar when set
  // VERIFY — SAMPLE DATE so the design shows the countdown. Set the real start date of the next batch (YYYY-MM-DD),
  // or "" to hide every countdown on the site. The countdown hides itself once the date has passed.
  nextBatchDate: "2027-01-11",
  updated: "2026-12-17",
};

export const CAMPUSES = [
  {
    slug: "mumbai-andheri", city: "Mumbai", area: "Andheri East", name: "Digifine Academy — Andheri, Mumbai",
    street: "A Wing, 303, 3rd Floor, Vertex Vikas Building, Court Lane, above A2Z Xerox, opposite Andheri Railway Station",
    locality: "Andheri East", region: "Maharashtra", postal: "400069",
    phone: "+918879025425", phoneDisplay: "+91 88790 25425",
    geo: { lat: 19.1199119, lng: 72.8490324 }, // from the current site's map
    map: "https://www.google.com/maps/search/?api=1&query=Digifine+Academy+Vertex+Vikas+Andheri+East",
    org: "MUM-NM", branch: "Mumbai",
    near: "2 minutes' walk from Andheri station (Western line & Metro Line 1)",
    serves: ["Andheri", "Jogeshwari", "Vile Parle", "Santacruz", "Bandra", "Goregaon", "Malad", "Borivali", "Powai"],
  },
  {
    slug: "navi-mumbai-vashi", city: "Navi Mumbai", area: "Vashi", name: "Digifine Academy — Vashi, Navi Mumbai",
    street: "6th Floor, Vashi Infotech Park, Office 610–611, Sector 30A",
    locality: "Vashi", region: "Maharashtra", postal: "400703",
    phone: "+918169004863", phoneDisplay: "+91 81690 04863",
    geo: null,
    map: "https://www.google.com/maps/search/?api=1&query=Digifine+Academy+Vashi+Infotech+Park",
    org: "MUM-NM", branch: "Vashi",
    near: "Next to Vashi railway station (Harbour & Trans-Harbour lines)",
    serves: ["Vashi", "Sanpada", "Nerul", "Belapur", "Kharghar", "Panvel", "Airoli", "Ghansoli", "Koparkhairane", "Chembur", "Thane"],
  },
  {
    slug: "hyderabad", city: "Hyderabad", area: "Hyderabad", name: "Digifine Academy — Hyderabad",
    street: "", // VERIFY: full street address — page shows "call for directions" until set
    locality: "Hyderabad", region: "Telangana", postal: "",
    phone: "+918879025425", phoneDisplay: "+91 88790 25425", // VERIFY: Hyderabad number
    geo: { lat: 17.4894082, lng: 78.3926605 }, // from the current site's map embed
    map: "https://www.google.com/maps/search/?api=1&query=Digifine+Academy+Digital+Marketing+I.T.+Graphic+Design+Video+Editing+Institute+in+Hyderabad",
    org: "HYD", branch: "Hyderabad",
    near: "",
    serves: ["Ameerpet", "Hitech City", "Madhapur", "Kukatpally", "Gachibowli", "Secunderabad", "Begumpet"],
  },
];

/* Course names below match the CRM exactly, so leads land on the right course. */
export const TRACKS = {
  marketing: { name: "Digital Marketing", school: "School of Marketing", color: "marketing" },
  design: { name: "Design & Video", school: "School of Design", color: "design" },
  tech: { name: "Data & Tech", school: "School of Tech", color: "tech" },
};

/* Headline numbers, as published on the current digifine.in. VERIFY: keep records that substantiate them (ASCI). */
export const STATS = [
  { n: 10000, suffix: "+", label: "students trained" },
  { n: 96, suffix: "%", label: "placement rate" },
  { n: 12, suffix: " LPA", label: "highest package" },
  { n: 4.9, suffix: " LPA", label: "average package" },
];

/* Real "Placed at" cards from the current site (all Digifine Digital Marketing graduates). */
export const PLACED = [
  { name: "Dhruv Narwani", company: "Kinnect", img: "dhruv-narwani-kinnect" },
  { name: "Mohit Bhagnani", company: "Viacom18", img: "mohit-bhagnani-viacom18" },
  { name: "Heer Shah", company: "Viacom18", img: "heer-shah-viacom18" },
  { name: "Ayushi Mehta", company: "Mob Avenue", img: "ayushi-mehta-mob-avenue" },
  { name: "Sahil Darji", company: "Viacom18", img: "sahil-darji-viacom18" },
  { name: "Piyush Gurav", company: "Anvis Digital", img: "piyush-gurav-anvis-digital" },
  { name: "Danish Sharif", company: "Zribble", img: "danish-sharif-zribble" },
  { name: "Santhana Pandian", company: "Mob Avenue", img: "santhana-pandian-mob-avenue" },
];

/* Accreditations & associations shown on the current site. */
export const ACCREDITATIONS = [
  { name: "NSDC", logo: "nsdc", note: "In association with the National Skill Development Corporation" },
  { name: "Skill India", logo: "skill-india", note: "In association with Skill India" },
];

export const PROGRAMS = [
  // ---- Digital marketing
  { crm: "Ai Powered Digital Marketing Post Graduate Program", title: "AI-Powered PG Program in Digital Marketing", track: "marketing", page: "digital-marketing", flagship: true,
    duration: "≈ 12 months", level: "Freshers & graduates", blurb: "300+ hours, 35+ tools, 50+ live projects and 10+ certifications — including IBMI (Berlin). Internship assistance before you finish." },
  { crm: "Ai Powered Digital Marketing Master Program", title: "AI-Powered Master Program in Digital Marketing", track: "marketing", page: "digital-marketing",
    duration: null, level: "Graduates & career switchers", blurb: "Deep specialisation in performance marketing, SEO and AI automation for people who want to lead campaigns." },
  { crm: "Digital Marketing Graduate Program", title: "Digital Marketing Graduate Program", track: "marketing", page: "digital-marketing",
    duration: "8 months", level: "Students & freshers", blurb: "Job-ready foundation in SEO, social, Google & Meta Ads, content and analytics." },
  { crm: "Digital Marketing Advance Executive Program", title: "Advanced Executive Program in Digital Marketing", track: "marketing", page: "digital-marketing",
    duration: null, level: "Working professionals & founders", blurb: "Weekend-friendly track for professionals and business owners who need results fast." },
  { crm: "MBA Level Ai Powered Marketing & Analytics Program", title: "MBA-Level Digital Marketing, Data Analytics & AI Program", track: "marketing", page: "mba-digital-marketing", flagship: true,
    duration: "6 months + 6-month residency", level: "Graduates aiming for leadership", blurb: "600+ hours of daily classroom training, a 6-month industry residency and an international visit to Dubai for luxury brand management." },
  { crm: "Digifine Digital Marketing Corporate Simulation Program", title: "Digital Marketing Corporate Simulation Program", track: "marketing", page: "digital-marketing",
    duration: null, level: "Anyone who wants agency experience", blurb: "Work like you're inside an agency: real briefs, client calls, deadlines and reviews." },
  // ---- Design & video
  { crm: "Graphic Design Master's Program", title: "Graphic Design Master's Program", track: "design", page: "graphic-design-video", flagship: true,
    duration: null, level: "Beginners to intermediates", blurb: "Branding, typography, layout, social creatives and AI-assisted design — with a portfolio that gets interviews." },
  { crm: "Graphic Design Graduate Program", title: "Graphic Design Graduate Program", track: "design", page: "graphic-design-video",
    duration: null, level: "Students & freshers", blurb: "Core design principles plus Photoshop, Illustrator, InDesign and Canva, built project by project." },
  { crm: "Video Editing Master's Program", title: "Master Program in AI-Powered Video Editing & Animation Direction", track: "design", page: "graphic-design-video",
    duration: null, level: "Creators & aspiring editors", blurb: "Premiere Pro, After Effects and DaVinci Resolve for reels, ads, YouTube and motion graphics." },
  { crm: "Graphic Design with Ai Animation Program", title: "Graphic Design with AI Animation", track: "design", page: "graphic-design-video",
    duration: null, level: "Designers who want motion", blurb: "Design plus AI-powered animation and motion for social-first brands." },
  { crm: "Multi-Media Program in Graphic Design", title: "Multimedia & Animation Program", track: "design", page: "multimedia-animation", flagship: true,
    duration: "1.5 years", level: "Open to everyone", blurb: "Graphic design, UI/UX, video editing, motion graphics, VFX, 2D and 3D animation — 10 software, 600+ hours, one portfolio." },
  { crm: "Digifine Graphic Design Corporate Simulation Program", title: "Graphic Design Corporate Simulation Program", track: "design", page: "graphic-design-video",
    duration: null, level: "Portfolio builders", blurb: "Studio-style simulation with real briefs, art-director reviews and client feedback loops." },
  { crm: "UI/UX Designing Graduate Program", title: "UI/UX Design Graduate Program", track: "design", page: "ui-ux-design", flagship: true,
    duration: null, level: "Beginners & graphic designers", blurb: "Research, wireframes, Figma, design systems and prototyping — finish with 3 case studies." },
  // ---- Data & tech
  { crm: "Data Science with Ai", title: "Data Science with AI", track: "tech", page: "data-science-ai", flagship: true,
    duration: null, level: "Graduates (any stream)", blurb: "Python, statistics, machine learning and generative AI applied to real business datasets." },
  { crm: "Data Analytics", title: "Master Program in Data Analytics with Gen AI", track: "tech", page: "data-science-ai",
    duration: null, level: "Beginners", blurb: "Excel, SQL, Power BI, Tableau and Python for analyst roles in every industry." },
  { crm: "Data Science, Machine Learning Program & Ai", title: "Master Program in Data Science, Machine Learning & AI", track: "tech", page: "data-science-ai",
    duration: null, level: "Graduates & engineers", blurb: "End-to-end: analytics, ML, deep learning and LLM apps, with deployment." },
  { crm: "Data Science & Machine Learning Program", title: "Master Program in Data Science & Machine Learning", track: "tech", page: "data-science-ai",
    duration: null, level: "Graduates", blurb: "Statistics, Python and core machine learning with portfolio projects." },
  { crm: "Digifine Data Analytics with Gen Ai Corporate Simulation Program", title: "Data Analytics with GenAI — Corporate Simulation", track: "tech", page: "data-science-ai",
    duration: null, level: "Job-seekers", blurb: "Analyst work simulated end-to-end: stakeholder briefs, dashboards and GenAI copilots." },
  { crm: "Digifine Data Science, Machine Learning & Ai Corporate Simulation Program", title: "Data Science, ML & AI — Corporate Simulation", track: "tech", page: "data-science-ai",
    duration: null, level: "Job-seekers", blurb: "Ship ML projects the way data teams do: sprints, code reviews and demos." },
  { crm: "Full Stack Development", title: "Master Certification in Full Stack Developer Program", track: "tech", page: "full-stack-development", flagship: true,
    duration: null, level: "Beginners & graduates", blurb: "HTML, CSS, JavaScript, React, Node.js, MongoDB and deployment — build and ship real apps." },
  { crm: "Full Stack Development with Python", title: "Master Certification in Full Stack Developer Program with Python", track: "tech", page: "full-stack-development",
    duration: null, level: "Beginners & graduates", blurb: "Python, Django, REST APIs, React and SQL for full-stack roles." },
  { crm: "Digifine Full Stack Development Corporate Simulation Program", title: "Full Stack Development — Corporate Simulation", track: "tech", page: "full-stack-development",
    duration: null, level: "Job-seekers", blurb: "Agile sprints, Git workflows and code reviews on a product built as a team." },
];

/* Long-form content for each program page. */
export const PROGRAM_PAGES = {
  "digital-marketing": {
    track: "marketing", nav: "AI-Powered PG in Digital Marketing",
    title: "AI-Powered PG in Digital Marketing in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Digital marketing,", "rebuilt for the", "AI era."],
    metaTitle: "AI-Powered PG in Digital Marketing in Mumbai with Placement | Digifine Academy",
    metaDesc: "PG in Digital Marketing at Andheri, Vashi & Hyderabad (and online): 300+ hours, 35+ tools, 50+ live projects, 10+ certifications incl. IBMI Berlin, internship & 100% placement assistance.",
    answer: "Digifine Academy's AI-Powered PG Program in Digital Marketing is taught in classrooms at Andheri (Mumbai), Vashi (Navi Mumbai) and Hyderabad, and online. It offers 300+ hours of training on 35+ industry tools, 50+ live projects, unique modules such as Programmatic Media Buying, OTT Advertising, Data Analytics and Strategic Management, 10+ certifications including an international certificate from IBMI Berlin, internship assistance before completion and 100% placement assistance.",
    flagshipCrm: "Ai Powered Digital Marketing Post Graduate Program",
    banner: [["300+ hours", "of classroom training"], ["35+ tools", "used hands-on"], ["50+ projects", "live & case-based"], ["10+ certificates", "incl. IBMI Berlin"]],
    // Hero facts (Mesa-style chips) and promise tags
    meta: [["clock", "~12 months incl. internship"], ["mode", "Classroom & online"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["AI in every module", "50+ live brand projects", "IBMI Berlin certified"],
    // Curriculum grouped into 4 stages (scroll-stacking cards). Module numbers refer to `modules` below (0-based).
    stages: [
      { title: "Foundations & your first website", line: "Think like a marketer, build your own website and put AI to work from week one.", mods: [0, 1, 6], tools: ["WordPress", "ChatGPT", "Gemini", "Canva"], outcome: "Your own live website", cert: "cert-website-development.webp" },
      { title: "Get found & drive paid growth", line: "Rank on Google, get recommended by AI answers, and run real Google and Meta campaigns.", mods: [2, 7, 3, 4], tools: ["Search Console", "SEMrush", "Ahrefs", "Google Ads", "Meta Ads Manager"], outcome: "Live SEO + ad campaigns" },
      { title: "Audiences, media & advanced advertising", line: "Content, social, email and WhatsApp — then programmatic and OTT with industry guest trainers.", mods: [5, 8, 9, 10], tools: ["Meta Business Suite", "Mailchimp", "WhatsApp Business", "DSPs"], outcome: "A full media plan for a brand" },
      { title: "Data, brand strategy & career launch", line: "Dashboards, brand and strategic management, then your portfolio, mock interviews and placement drives.", mods: [11, 12, 13], tools: ["Advanced Excel", "Power BI", "Tableau", "GA4", "Looker Studio"], outcome: "Portfolio + IBMI Berlin certificate", cert: "cert-brand-management.webp" },
    ],
    // Brand projects as case cards
    cases: [
      { brand: "Tata Motors", kind: "SEO case study", brief: "Why do some automobile pages rank on page one and others don't?", you: "Audit on-page, off-page and technical SEO from the brand's case study, then rank a live website of your own.", skills: ["Keyword research", "Technical SEO", "Content"], tone: "#1f4e8c" },
      { brand: "Citroën", kind: "Media planning", brief: "Plan a launch for a car brand entering a crowded Indian market.", you: "Build a complete media plan — audiences, channels, budget split and KPIs — with a trainer reviewing every step.", skills: ["Strategy", "Budgeting", "Media mix"], tone: "#8c2a2a" },
      { brand: "Cadbury & Netflix", kind: "Programmatic", brief: "How do big brands buy the right audience at the right moment, automatically?", you: "Work through programmatic and OTT projects with guest trainers from the programmatic industry.", skills: ["DSPs", "Audience strategy", "OTT"], tone: "#4b2a7a" },
    ],
    glance: [["Training", "300+ hours"], ["Tools", "35+ industry tools"], ["Live projects", "50+"], ["Certifications", "10+ incl. Google & IBMI Berlin"], ["Placement", "100% assistance · 96% placed"], ["Format", "Classroom & online"]],
    who: ["Graduates and final-year students who want a high-growth career", "Students who want an early start right after 12th", "Working professionals switching into marketing", "Business owners and freelancers who want to grow online"],
    unique: ["Programmatic Media Buying", "OTT Advertising", "Data Analytics", "Strategic Management", "Website Development", "E-commerce & Brand Management", "AEO & GEO (AI search)"],
    modules: [
      ["Marketing foundations & consumer psychology", ["The modern marketing funnel", "Customer personas and journeys", "Positioning, offers and messaging", "How Indian buyers research online"]],
      ["Website development — with and without code", ["WordPress websites", "HTML & CSS basics", "Landing pages that convert", "Speed, Core Web Vitals and CRO"]],
      ["Search Engine Optimisation (SEO)", ["Keyword research and search intent", "On-page, off-page and technical SEO", "Local SEO and Google Business Profile", "Case study: ranking a brand website"]],
      ["Google Ads", ["Search, Display and Video networks", "App and Shopping ads", "Performance Max and Demand Gen", "Google Ads Editor and advanced optimisation"]],
      ["Meta Ads (Facebook & Instagram)", ["Campaign structure and audiences", "Lead-generation campaigns", "Pixel and Conversions API", "Creative testing and scaling"]],
      ["Social media marketing & optimisation", ["Content strategy and reels", "Social media optimisation", "Influencer marketing", "Community and LinkedIn growth"]],
      ["AI for marketers", ["ChatGPT, Gemini and Claude for research and copy", "AI images and video for ads", "Automation workflows", "Prompt playbooks for teams"]],
      ["AEO & GEO — getting recommended by AI", ["How Google AI Overviews, ChatGPT and Perplexity choose sources", "Structured data and entities", "Answer-first content", "Measuring AI visibility"]],
      ["Email & WhatsApp marketing", ["Email campaigns and deliverability", "WhatsApp marketing", "Lead nurturing journeys", "CRM basics"]],
      ["Programmatic media buying", ["How programmatic works: DSPs, exchanges, data", "Audience and inventory strategy", "Brand projects with guest trainers", "Measuring programmatic campaigns"]],
      ["OTT advertising", ["The OTT and CTV landscape in India", "Buying OTT inventory", "Creative for streaming audiences", "Reach and frequency planning"]],
      ["Data analytics for marketers", ["Advanced Microsoft Excel", "Tableau and Power BI dashboards", "GA4 and Microsoft Clarity", "Turning data into decisions"]],
      ["E-commerce, brand & strategic management", ["E-commerce brand management", "Media planning for brands", "Strategic management (IBMI certification)", "Online reputation management"]],
      ["Career launch", ["Resume, LinkedIn and portfolio", "Mock interviews", "Internship assistance before completion", "Placement drives"]],
    ],
    projects: [
      ["SEO", "Learn on-page, off-page and technical SEO from case studies of brands like Tata Motors — then rank a live website.", ["SEO", "Keyword research", "Technical audits"]],
      ["Media planning", "Apply strategic management by building a complete media plan for a brand like Citroën, with guidance at every step.", ["Media planning", "Budgeting", "Strategy"]],
      ["Programmatic advertising", "Guest trainers from the programmatic industry take you through projects for brands like Cadbury and Netflix.", ["Programmatic", "Audience strategy", "Data"]],
    ],
    compare: [
      ["100% placement assistance at top companies & agencies", "No placement assistance"],
      ["Internship assistance before the course is completed", "No internship help"],
      ["Google & professional certifications + IBMI Berlin international certificate", "No recognised certification"],
      ["Highly experienced in-house trainers + industry guest lectures", "Trainers without recent industry experience"],
      ["Unique modules: programmatic, OTT, data analytics, strategic & brand management", "Basic modules only"],
      ["Live projects, case studies and regular assignments", "Mostly theory"],
      ["300+ hours of intensive training", "Short, shallow courses"],
      ["Post-course support after you finish", "Support ends on the last day"],
    ],
    certs: ["Post Graduate Digital Marketing Programme certificate — Digifine Academy", "Module certificates (e.g. Website Development, Brand Management)", "Google certifications for key modules", "International certificate — IBMI Institute, Berlin, Germany"],
    tools: ["Google Ads", "Google Ads Editor", "Meta Ads Manager", "GA4", "Google Tag Manager", "Search Console", "Microsoft Clarity", "Looker Studio", "Advanced Excel", "Tableau", "Power BI", "SEMrush", "Ahrefs", "WordPress", "Shopify", "ChatGPT", "Gemini", "Canva", "Mailchimp", "WhatsApp Business", "LinkedIn Ads"],
    roles: ["Digital Marketing Executive", "Performance Marketer", "SEO Specialist", "Social Media Manager", "Media Planner", "Programmatic Specialist", "Content Marketer", "Marketing Analyst", "Freelance Consultant"],
    faqs: [
      ["Which is the best digital marketing course in Mumbai with placement?", "Look for a course that combines live ad spend, an internship and a dedicated placement cell rather than only recorded videos. Digifine's AI-Powered PG Program in Digital Marketing is classroom-based in Andheri, Vashi and Hyderabad, with 300+ hours of training, 35+ tools, 50+ live projects, internship assistance before completion and 100% placement assistance. Digifine reports a 96% placement rate, with alumni at companies such as Viacom18, Kinnect and Mob Avenue. Visit a campus or attend a free demo class to compare for yourself."],
      ["What is the duration of the digital marketing course at Digifine?", "The AI-Powered PG Program includes 300+ hours of training and runs for about 12 months including the internship. The Digital Marketing Graduate Program is 8 months and the MBA-Level Program is 6 months of classroom training plus a 6-month industry residency. A counsellor will match you to the right one."],
      ["What is the fee for the digital marketing course?", "Fees depend on the program, campus and batch, and EMI options are available. Call or WhatsApp us, or request the brochure, and a counsellor will share the current fee and scholarship details."],
      ["Do I need a technical or marketing background?", "No. The programs start from fundamentals. Students from commerce, arts, science, engineering and management backgrounds all join, as do working professionals and business owners."],
      ["Will I get a certificate?", "Yes — 10+ certifications: the Digifine Academy Post Graduate Digital Marketing certificate, module certificates, Google certifications, and an international certificate from the IBMI Institute in Berlin, Germany."],
      ["Is digital marketing a good career in India in 2027?", "Yes. Almost every business now buys ads and attention online, and AI has increased demand for marketers who can plan, measure and automate. Entry roles include digital marketing executive, SEO specialist and performance marketer, with fast growth for people who can show results."],
      ["Do you teach AI tools?", "Yes. AI runs through the curriculum: using ChatGPT, Gemini and Claude for research and copy, AI images and video for ads, automation, and how to get brands recommended in AI answers (AEO/GEO)."],
      ["Are classes online or offline?", "Both. Classroom batches run at Andheri, Vashi and Hyderabad (weekday and weekend), and the program is also available online."],
    ],
  },
  "mba-digital-marketing": {
    track: "marketing", nav: "MBA-Level Digital Marketing Program",
    title: "MBA-Level Digital Marketing, Data Analytics & AI Program in Mumbai",
    h1: ["The MBA-level", "program for", "marketing leaders."],
    metaTitle: "MBA in Digital Marketing (MBA-Level Program) in Mumbai with Residency | Digifine",
    metaDesc: "MBA-level digital marketing, data analytics & AI program in Mumbai: 6 months of daily classroom training + 6-month industry residency, Dubai visit for luxury brand management, 600+ hours, IBMI Berlin certificate.",
    answer: "Digifine Academy's MBA-Level Digital Marketing, Data Analytics & AI Program combines 6 months of daily classroom training (600+ hours, 50+ tools, 100+ live projects) with a 6-month industry residency at top agencies. It includes an international visit to Dubai for luxury brand management, unique modules such as TV planning (BARC), experiential marketing, programmatic and OTT advertising, 10+ certifications including IBMI Berlin, and 100% placement assistance.",
    flagshipCrm: "MBA Level Ai Powered Marketing & Analytics Program",
    meta: [["clock", "6 months classroom + 6-month residency"], ["mode", "Daily classroom training"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["Dubai international visit", "6-month industry residency", "IBMI Berlin certified"],
    stages: [{"title": "Digital marketing core", "line": "Ads, SEO, social, websites and analytics — the full performance toolkit, with AI.", "mods": [0, 1, 5], "tools": ["Google Ads", "Meta Ads Manager", "GA4", "WordPress", "Power BI"], "outcome": "Live campaigns + your website", "cert": "cert-website-development.webp"}, {"title": "Brand, strategy & luxury", "line": "Brand and strategic management, then luxury brand marketing with an international visit to Dubai.", "mods": [2, 8], "tools": ["Shopify", "ChatGPT", "Gemini"], "outcome": "A luxury brand case study"}, {"title": "Programmatic, OTT, TV & experiential", "line": "Plan media the way big brands do — programmatic, OTT, television (BARC) and on-ground.", "mods": [3, 4, 6, 7], "tools": ["DSPs", "BARC data", "Advanced Excel", "Tableau"], "outcome": "An integrated media plan"}, {"title": "Industry residency & career", "line": "Six months working at an agency, plus portfolio, mock interviews and placement support.", "mods": [9], "tools": ["Your agency's stack"], "outcome": "Residency + IBMI Berlin certificate", "cert": "cert-brand-management.webp"}],
    banner: [["600+ hours", "daily classroom training"], ["50+ tools", "used hands-on"], ["100+ projects", "live & case-based"], ["10+ certificates", "incl. IBMI Berlin"]],
    eligibility: [["Graduates", "Final-year students can talk to a counsellor about joining."], ["Working professionals", "Marketing, sales and business owners moving into digital leadership."]],
    glance: [["Structure", "6 months classroom + 6-month residency"], ["Training", "600+ hours, daily classes"], ["Tools · projects", "50+ tools · 100+ live projects"], ["International", "Dubai visit — luxury brand management"], ["Certifications", "10+ incl. IBMI Berlin · ISO & NSDC certified"], ["Placement", "100% assistance"]],
    who: ["Graduates who want a leadership track in marketing without a 2-year MBA", "Marketing and sales professionals moving into digital leadership", "Entrepreneurs building brands", "Students targeting top agencies and brand teams"],
    unique: ["Industry residency (6 months)", "International visit — Dubai", "Luxury Brand Management", "Television Planning (BARC)", "Experiential Marketing", "Programmatic & OTT", "Data Analytics with AI"],
    modules: [
      ["Digital marketing core", ["Google Ads (Search, Display, Video, App, Shopping, PMax)", "Meta and social media marketing", "SEO, SMO and influencer marketing", "Email and WhatsApp marketing"]],
      ["Website development", ["WordPress websites", "HTML & CSS", "Landing pages and CRO", "Analytics setup"]],
      ["E-commerce, brand & strategic management", ["E-commerce brand management", "Brand strategy", "Strategic management (IBMI certification)", "Business communication"]],
      ["Programmatic media buying", ["DSPs, exchanges and data", "Audience and inventory strategy", "Brand projects", "Measurement"]],
      ["OTT advertising", ["OTT and CTV landscape", "Buying OTT inventory", "Creative for streaming", "Planning reach and frequency"]],
      ["Data analytics & AI", ["Advanced Excel", "Tableau and Power BI", "GA4 and Microsoft Clarity", "AI tools for marketing decisions"]],
      ["Television planning (BARC)", ["How TV is bought and measured", "BARC data and ratings", "TV + digital media planning", "Integrated campaigns"]],
      ["Experiential marketing", ["Events and activations", "Retail and on-ground experiences", "Measuring experiential ROI", "Integrating with digital"]],
      ["Luxury brand management", ["How luxury brands market", "International visit to Dubai", "Customer experience in luxury", "Case studies"]],
      ["Industry residency & career", ["6-month residency at top agencies", "Mock interviews and portfolio", "Placement assistance", "Post-course support"]],
    ],
    projects: [
      ["SEO", "On-page, off-page and technical SEO from brand case studies like Tata Motors.", ["SEO", "Audits"]],
      ["Media planning", "Build a full media plan for a brand like Citroën using strategic management concepts.", ["Media planning", "Strategy"]],
      ["Programmatic advertising", "Projects for brands like Cadbury and Netflix with guest trainers from programmatic media.", ["Programmatic", "Data"]],
    ],
    compare: [
      ["Placement assistance with a 6-month industry residency at top companies & agencies", "No residency or industry exposure"],
      ["International visit to Dubai for luxury brand management", "No international exposure"],
      ["Unique modules: TV planning (BARC), experiential marketing, programmatic, OTT, data analytics", "Basic digital marketing only"],
      ["Google & professional certifications + IBMI Berlin international certificate", "No recognised certification"],
      ["600+ hours of daily classroom training", "A few hours a week"],
      ["Experienced in-house trainers + industry guest lectures", "Generic faculty"],
      ["Post-course support after you finish", "Support ends on the last day"],
    ],
    certs: ["MBA-Level Digital Marketing Program certificate — Digifine Academy", "Module certificates (e.g. Website Development, Brand Management)", "Google certifications", "International certificate — IBMI Institute, Berlin, Germany"],
    tools: ["Google Ads", "Meta Ads Manager", "GA4", "Tag Manager", "Microsoft Clarity", "Advanced Excel", "Tableau", "Power BI", "SEMrush", "WordPress", "Shopify", "ChatGPT", "Gemini", "BARC data"],
    roles: ["Digital Marketing Manager", "Media Planner", "Brand Manager", "Performance Marketing Manager", "Account Manager (Agency)", "Marketing Analyst", "Programmatic Specialist"],
    faqs: [
      ["Is this a university MBA degree?", "No. It is an MBA-level professional program from Digifine Academy — the depth and leadership focus of an MBA in marketing, delivered in 6 months of classroom training plus a 6-month industry residency, with professional and international certifications rather than a university degree."],
      ["What is the industry residency?", "After 6 months of daily classroom training, you spend 6 months working at a top agency or company, applying what you learned on real accounts with placement assistance from Digifine."],
      ["What happens on the Dubai visit?", "The international visit focuses on luxury brand management — how premium brands market, sell and create customer experiences."],
      ["What are the fees and is EMI available?", "Fees depend on the batch and campus, and EMI options are available. Request the brochure or WhatsApp us for current fees."],
      ["Who is eligible?", "Graduates and working professionals. A counsellor will discuss your background and goals in a free session."],
    ],
  },
  "multimedia-animation": {
    track: "design", nav: "Multimedia & Animation",
    title: "Multimedia & Animation Course in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["One program.", "Every creative", "skill."],
    metaTitle: "Multimedia & Animation Course in Mumbai with Placement Assistance | Digifine",
    metaDesc: "1.5-year multimedia & animation course: graphic design, UI/UX, video editing, motion graphics, VFX, 2D & 3D animation. 10 software, 600+ hours, 50+ live projects, Behance portfolio, placement assistance.",
    answer: "Digifine Academy's Multimedia & Animation Program is a 1.5-year course that teaches graphic design (Illustrator, Photoshop, InDesign), UI/UX (Figma), video editing and motion graphics (Premiere Pro, After Effects, DaVinci Resolve), audio editing (Audition), 2D animation (Animate) and 3D animation (Blender). It includes 600+ hours of training, 50+ live projects, a Behance portfolio, 10+ certifications and 100% placement assistance, and is open to everyone.",
    flagshipCrm: "Multi-Media Program in Graphic Design",
    meta: [["clock", "1.5 years"], ["mode", "Classroom training"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["10 industry software", "2D, 3D & VFX", "Behance portfolio"],
    stages: [{"title": "Graphic design & AI for creatives", "line": "Illustrator, Photoshop and InDesign for branding and print — plus generative AI tools.", "mods": [0, 6], "tools": ["Illustrator", "Photoshop", "InDesign", "Adobe Firefly"], "outcome": "A brand identity & print portfolio"}, {"title": "UI/UX design", "line": "Design websites and apps in Figma, from wireframes to clickable prototypes.", "mods": [1], "tools": ["Figma"], "outcome": "Website & app prototypes"}, {"title": "Video, audio & motion", "line": "Edit reels, ads and YouTube videos, clean up audio and add motion graphics.", "mods": [2, 3], "tools": ["Premiere Pro", "DaVinci Resolve", "After Effects", "Audition"], "outcome": "Reels, ads & a showreel"}, {"title": "Animation, 3D & career", "line": "2D animation, VFX and 3D in Blender — then your Behance portfolio and interviews.", "mods": [4, 5, 7], "tools": ["Animate", "After Effects", "Blender", "Behance"], "outcome": "Behance portfolio + 10 certificates"}],
    cases: [{"brand": "Branding", "kind": "Design project", "brief": "A company needs a complete identity — from its logo to its packaging.", "you": "Create logos, stationery, labels, packaging and mock-ups with Illustrator, Photoshop and InDesign.", "skills": ["Brand strategy", "Logo design", "Packaging"], "tone": "#7a2f5c"}, {"brand": "Print & publication", "kind": "Design project", "brief": "Design a magazine, a brochure and visiting cards that are ready for the press.", "you": "Lay out newspapers, magazines, brochures and visiting cards in InDesign, print-ready.", "skills": ["Layout", "Typography", "Pre-press"], "tone": "#1f5c6b"}, {"brand": "Website & app design", "kind": "UI/UX project", "brief": "An online store needs a landing page and app that people enjoy using.", "you": "Design wireframes and prototypes for e-commerce landing pages and apps in Figma.", "skills": ["UI/UX", "Prototyping", "Figma"], "tone": "#4b2a7a"}],
    banner: [["600+ hours", "of training"], ["10 software", "one certificate each"], ["50+ projects", "live & portfolio-ready"], ["Behance", "portfolio you graduate with"]],
    eligibility: [["Open to everyone", "No rigid eligibility criteria — beginners learn from scratch."], ["A love of design", "Commerce, arts and science students, creators and Canva users all join."]],
    glance: [["Duration", "1.5 years"], ["Training", "600+ hours"], ["Software", "10 industry software"], ["Live projects", "50+ · portfolio on Behance"], ["Certifications", "10+ (one per software)"], ["Eligibility", "Open to everyone"]],
    who: ["Creative beginners with no design background", "Commerce, arts and science students who love design", "Canva users who want to go professional", "Content creators who want video, motion and 3D skills"],
    unique: ["10 software in one program", "2D & 3D animation", "VFX & motion graphics", "UI/UX with Figma", "Audio editing", "Behance portfolio"],
    modules: [
      ["Graphic design", ["Adobe Illustrator", "Adobe Photoshop", "Adobe InDesign", "Branding, print and publication"]],
      ["UI/UX design", ["Figma", "Wireframes and prototypes", "Website and app design", "Design systems"]],
      ["Video editing & motion graphics", ["Adobe Premiere Pro", "DaVinci Resolve", "After Effects", "Reels, ads and YouTube"]],
      ["Audio editing", ["Adobe Audition", "Voice-over clean-up", "Music and sound design", "Mixing for video"]],
      ["2D animation, motion graphics & VFX", ["Adobe Animate", "After Effects motion graphics", "VFX compositing", "Explainer animations"]],
      ["3D animation", ["Blender basics", "Modelling and texturing", "Lighting and rendering", "3D animation"]],
      ["AI for creatives", ["Generative fill and Firefly", "AI video and animation tools", "Prompting for brand-consistent visuals", "Usage rights"]],
      ["Portfolio & career", ["Behance portfolio", "Client briefs and presentations", "Freelancing", "Interview preparation"]],
    ],
    projects: [
      ["Branding", "Create logos, stationery, labels, packaging and mock-ups for a company with Illustrator, Photoshop and InDesign.", ["Brand strategy", "Logo design", "Packaging"]],
      ["Printing & publication", "Design newspapers, magazines, brochures and visiting cards in InDesign — ready for print.", ["Layout design", "Typography", "Pre-press"]],
      ["Website & app design", "Design wireframes and prototypes for e-commerce landing pages and apps in Figma.", ["UI/UX principles", "Prototyping", "Figma"]],
    ],
    compare: [
      ["10 software in one course — design, UI/UX, video, audio, 2D & 3D", "Separate courses for each skill"],
      ["Internship assistance before the course is completed", "No internship help"],
      ["Professional certification for each software", "No recognised certification"],
      ["Live projects, assignments and a Behance portfolio", "No portfolio support"],
      ["600+ hours of intensive training", "Short courses"],
      ["Open to everyone — no rigid eligibility", "Strict entry criteria"],
      ["Post-course support after you finish", "Support ends on the last day"],
    ],
    certs: ["Multimedia & Animation Program certificate — Digifine Academy", "Adobe Photoshop, Illustrator & InDesign certificates", "Figma, Premiere Pro, After Effects & DaVinci certificates", "Audition, Animate & Blender certificates"],
    tools: ["Illustrator", "Photoshop", "InDesign", "Figma", "Premiere Pro", "After Effects", "DaVinci Resolve", "Audition", "Animate", "Blender", "Adobe Firefly", "Behance"],
    roles: ["Graphic Designer", "Multimedia Designer", "Video Editor", "Motion Graphics Artist", "2D Animator", "3D Artist", "UI/UX Designer", "VFX Artist"],
    faqs: [
      ["What is a multimedia & animation course?", "It is a single program that covers several creative disciplines — graphic design, UI/UX, video editing, motion graphics, VFX, audio editing, and 2D and 3D animation — so you graduate as a versatile creative professional."],
      ["How long is the course?", "1.5 years, with 600+ hours of training."],
      ["Who can join?", "Anyone. There are no rigid eligibility criteria — beginners with no creative background join and learn from scratch."],
      ["How is it different from a graphic design course?", "A graphic design course focuses on design for print and digital. The multimedia program adds UI/UX, video, motion graphics, VFX, audio, and 2D and 3D animation."],
      ["What are the fees?", "Fees depend on the batch and campus, with EMI options. Request the brochure or WhatsApp us for current details."],
    ],
  },
  "graphic-design-video": {
    nav: "Graphic Design & Video Editing", track: "design",
    title: "Graphic Design & Video Editing Courses in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Design that", "gets you", "hired."],
    metaTitle: "Graphic Design & Video Editing Course in Mumbai with Placement | Digifine",
    metaDesc: "Graphic design, video editing and AI animation courses in Andheri, Vashi & Hyderabad. Photoshop, Illustrator, Premiere Pro, After Effects, Figma & AI tools. Portfolio + placement assistance.",
    answer: "Digifine Academy teaches graphic design, video editing and AI-assisted animation in classroom batches at Andheri (Mumbai), Vashi (Navi Mumbai) and Hyderabad. Students learn Photoshop, Illustrator, InDesign, Premiere Pro, After Effects and AI design tools by working on real briefs, graduate with a professional portfolio and get placement assistance.",
    flagshipCrm: "Graphic Design Master's Program",
    meta: [["mode", "Classroom, project-based"], ["clock", "Weekday & weekend batches"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["Design + video in one track", "AI design & animation", "Pro portfolio"],
    stages: [{"title": "Design fundamentals & Photoshop", "line": "Colour, type and layout — then social creatives, ad banners and mock-ups in Photoshop.", "mods": [0, 1], "tools": ["Photoshop", "Canva"], "outcome": "Social & ad creatives"}, {"title": "Branding & print", "line": "Logos and brand identity in Illustrator, brochures and decks in InDesign.", "mods": [2, 3], "tools": ["Illustrator", "InDesign"], "outcome": "A brand identity & brochure"}, {"title": "Video editing & motion", "line": "Edit reels, ads and YouTube videos, then animate logos and type in After Effects.", "mods": [5, 6], "tools": ["Premiere Pro", "DaVinci Resolve", "After Effects", "CapCut"], "outcome": "Reels, ads & motion pieces"}, {"title": "AI for designers & career", "line": "Generative AI for faster, on-brand visuals — then your portfolio and interviews.", "mods": [4, 7], "tools": ["Adobe Firefly", "Midjourney", "Behance"], "outcome": "Behance & Instagram portfolio"}],
    cases: [{"brand": "Brand identity", "kind": "Design project", "brief": "A new café needs a logo, colours and everything printed with its name.", "you": "Build a logo, brand guidelines and packaging in Illustrator, then mock it up in Photoshop.", "skills": ["Logo design", "Brand guidelines", "Mock-ups"], "tone": "#7a2f5c", "sample": true}, {"brand": "Social ad campaign", "kind": "Design project", "brief": "A brand is launching a sale and needs scroll-stopping creatives this week.", "you": "Design a set of social posts and ad banners in every size, with AI-assisted variations.", "skills": ["Photoshop", "Ad creatives", "AI tools"], "tone": "#1f5c6b", "sample": true}, {"brand": "Product reel", "kind": "Video project", "brief": "Turn raw product footage into a 30-second reel that sells.", "you": "Edit, colour-grade and add sound and motion graphics in Premiere Pro and After Effects.", "skills": ["Editing", "Colour grading", "Motion"], "tone": "#4b2a7a", "sample": true}],
    banner: [["Design", "Photoshop · Illustrator · InDesign"], ["Video", "Premiere Pro · DaVinci Resolve"], ["Motion", "After Effects & AI animation"], ["Portfolio", "Behance & Instagram"]],
    eligibility: [["Creative students & creators", "Social media and content creators, marketers and DTP designers join too."], ["No drawing needed", "Design is about layout, type, colour and ideas — drawing is a bonus, not a requirement."]],
    glance: [["Programs", "Graduate · Master's · Multimedia"], ["Format", "Classroom, project-based"], ["Outcome", "Pro portfolio"], ["Placement", "100% assistance"], ["Includes", "AI design & animation"], ["Batches", "Weekday & weekend"]],
    who: ["Creative students who want a design career", "Social media and content creators", "Marketers who want to make their own creatives", "Print and DTP designers moving to digital and motion"],
    modules: [
      ["Design fundamentals", ["Colour theory, composition and hierarchy", "Typography and grids", "Visual storytelling", "Design thinking"]],
      ["Adobe Photoshop", ["Retouching and compositing", "Social media creatives", "Ad banners and mock-ups", "Non-destructive workflows"]],
      ["Adobe Illustrator & branding", ["Logo design and brand identity", "Icons and illustration", "Brand guidelines", "Packaging basics"]],
      ["Adobe InDesign & print", ["Brochures, magazines and catalogues", "Print production and pre-press", "Interactive PDFs", "Pitch decks"]],
      ["AI for designers", ["Midjourney, Firefly and generative fill", "AI upscaling and background tools", "Prompting for consistent brand visuals", "Ethics and usage rights"]],
      ["Video editing — Premiere Pro & DaVinci Resolve", ["Editing for reels, ads and YouTube", "Colour correction and grading", "Sound design", "Export and delivery specs"]],
      ["Motion graphics — After Effects & AI animation", ["Kinetic typography", "Logo animation", "Explainers and 2D animation", "AI-assisted animation workflows"]],
      ["Portfolio & career", ["Behance and Instagram portfolio", "Client briefs and presentations", "Freelance pricing", "Interview preparation"]],
    ],
    tools: ["Photoshop", "Illustrator", "InDesign", "Premiere Pro", "After Effects", "DaVinci Resolve", "Figma", "Canva", "Adobe Firefly", "Midjourney", "CapCut", "Behance"],
    roles: ["Graphic Designer", "Visual Designer", "Video Editor", "Motion Graphics Artist", "Social Media Designer", "Brand Designer", "Content Creator", "Freelance Designer"],
    faqs: [
      ["Which graphic design course is best for beginners in Mumbai?", "A beginner course should cover fundamentals before software, and finish with a portfolio. Digifine's Graphic Design Graduate and Master's programs start from basics, teach Adobe tools and AI design, and are taught in classroom batches at Andheri and Vashi with placement assistance."],
      ["Do I need to know drawing?", "No. Graphic design is about layout, typography, colour and ideas. Drawing helps with illustration, but it is not required."],
      ["Will I learn video editing too?", "Yes, in the Video Editing Master's, Multimedia and AI Animation programs. Graphic design programs also include short-form video for social media."],
      ["Do I need my own laptop?", "Lab systems are available at the centre. A laptop helps you practise at home — ask a counsellor for recommended specifications."],
      ["What will my portfolio include?", "Brand identities, social campaigns, print collateral, ad creatives and — on video programs — reels, ads and motion pieces, all from realistic briefs."],
      ["What is the fee for graphic design courses?", "Fees vary by program and batch, with EMI options. Request the brochure or WhatsApp us for current fees."],
    ],
  },
  "ui-ux-design": {
    nav: "UI/UX Design", track: "design",
    title: "UI/UX Design Course in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Design products", "people", "love to use."],
    metaTitle: "UI/UX Design Course in Mumbai with Placement & Figma | Digifine Academy",
    metaDesc: "UI/UX design course in Andheri, Vashi & Hyderabad: user research, wireframing, Figma, prototyping and design systems. Graduate with 3 case studies and placement assistance.",
    answer: "Digifine Academy's UI/UX Design Graduate Program teaches user research, information architecture, wireframing, visual UI design, Figma prototyping and design systems in classroom batches at Andheri, Vashi and Hyderabad. Students finish with portfolio case studies and get placement assistance for UI/UX designer roles.",
    flagshipCrm: "UI/UX Designing Graduate Program",
    meta: [["mode", "Studio-style classroom"], ["clock", "Main tool: Figma"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["Figma mastery", "3 case studies", "AI for UX"],
    stages: [{"title": "UX foundations & research", "line": "Design thinking, usability and accessibility — then real user research.", "mods": [0, 1], "tools": ["FigJam", "Miro", "Notion"], "outcome": "Personas & a research report"}, {"title": "Structure & wireframes", "line": "User flows, site maps and low-fidelity wireframes that make products easy to use.", "mods": [2], "tools": ["Figma", "Miro"], "outcome": "User flows & wireframes"}, {"title": "Visual UI, Figma & design systems", "line": "Screens that look great, interactive prototypes and a component library.", "mods": [3, 4, 5], "tools": ["Figma", "Framer", "Illustrator"], "outcome": "A hi-fi prototype + design system"}, {"title": "AI for UX & career", "line": "Use AI in research and design, then build your portfolio and practise design challenges.", "mods": [6, 7], "tools": ["ChatGPT", "Maze", "Framer"], "outcome": "Portfolio with 3 case studies"}],
    cases: [{"brand": "Food delivery app", "kind": "Case study 1", "brief": "Users drop off before paying. Find out why and fix the flow.", "you": "Interview users, map the journey, then redesign and test the checkout in Figma.", "skills": ["Research", "User flows", "Usability testing"], "tone": "#1f4e8c", "sample": true}, {"brand": "Website redesign", "kind": "Case study 2", "brief": "A college website is hard to use on phones. Make it simple.", "you": "Restructure the information, wireframe it and design a responsive UI with a small design system.", "skills": ["Information architecture", "Responsive UI", "Design systems"], "tone": "#1f5c6b", "sample": true}, {"brand": "AI chat experience", "kind": "Case study 3", "brief": "Design an AI assistant that people actually trust.", "you": "Design conversation flows, error states and a clickable prototype for an AI chat product.", "skills": ["Conversation design", "Prototyping", "AI for UX"], "tone": "#4b2a7a", "sample": true}],
    banner: [["Figma", "from basics to design systems"], ["3 case studies", "for your portfolio"], ["Research", "real users, real testing"], ["AI for UX", "tools teams use now"]],
    eligibility: [["Problem-solvers from any background", "Graphic designers, engineering and design students, developers and career switchers."], ["No coding required", "We cover developer hand-off, but you won't need to write code."]],
    glance: [["Program", "UI/UX Graduate"], ["Format", "Classroom, studio-style"], ["Main tool", "Figma"], ["Outcome", "3 case studies"], ["Placement", "100% assistance"], ["Includes", "AI for UX"]],
    who: ["Graphic designers moving into product design", "Engineering and design students", "Developers who want to design better", "Career switchers with a problem-solving mindset"],
    modules: [
      ["UX foundations", ["Design thinking and double diamond", "Usability heuristics", "Accessibility basics", "UX writing"]],
      ["User research", ["Interviews and surveys", "Personas and journey maps", "Competitor analysis", "Usability testing"]],
      ["Information architecture & wireframes", ["User flows and site maps", "Low-fidelity wireframes", "Card sorting", "Navigation patterns"]],
      ["Visual UI design", ["Layout, grids and spacing", "Typography and colour for screens", "Iconography", "Mobile vs web patterns"]],
      ["Figma mastery", ["Auto layout and components", "Variants and variables", "Interactive prototypes", "Developer hand-off"]],
      ["Design systems", ["Tokens and component libraries", "Documentation", "Material and iOS guidelines", "Scaling design in teams"]],
      ["AI for UX", ["AI-assisted research synthesis", "Generating UI ideas responsibly", "Designing AI and chat experiences", "Prototyping with AI tools"]],
      ["Portfolio & career", ["Case study writing", "Portfolio site", "Design challenges and whiteboard rounds", "Interview preparation"]],
    ],
    tools: ["Figma", "FigJam", "Adobe XD", "Miro", "Maze", "Framer", "Photoshop", "Illustrator", "Notion", "ChatGPT"],
    roles: ["UI Designer", "UX Designer", "Product Designer", "Interaction Designer", "UX Researcher", "Visual Designer"],
    faqs: [
      ["Can a beginner learn UI/UX design?", "Yes. The program starts with design thinking and visual fundamentals before moving to Figma and case studies. No coding is required."],
      ["Is coding required for UI/UX?", "No. Understanding how websites and apps are built helps, and we cover developer hand-off, but you will not need to write code."],
      ["What is the difference between UI and UX?", "UX (user experience) is about how a product works for people — research, flows and usability. UI (user interface) is how it looks — layout, type, colour and components. Most jobs expect both."],
      ["What jobs can I get after a UI/UX course?", "UI designer, UX designer, product designer and visual designer roles at agencies, start-ups and product companies, plus freelance work."],
    ],
  },
  "data-science-ai": {
    nav: "Data Science, Analytics & AI", track: "tech",
    title: "Data Science, Data Analytics & AI Courses in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Turn data into", "decisions —", "and a career."],
    metaTitle: "Data Science & Data Analytics Course with AI in Mumbai & Hyderabad | Digifine",
    metaDesc: "Data analytics, data science, machine learning and generative AI courses in Andheri, Vashi & Hyderabad. Python, SQL, Power BI, ML and LLM projects with placement assistance.",
    answer: "Digifine Academy offers Data Analytics, Data Science with AI, and Data Science, Machine Learning & AI programs in classroom batches at Andheri, Vashi and Hyderabad. Students learn Excel, SQL, Python, Power BI/Tableau, statistics, machine learning and generative AI through business projects, and receive placement assistance for analyst and data science roles.",
    flagshipCrm: "Data Science with Ai",
    meta: [["mode", "Classroom + projects"], ["clock", "Python, SQL & Generative AI"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["Python & SQL", "Generative AI & LLMs", "Industry capstone"],
    stages: [{"title": "Analytics foundations", "line": "Excel, SQL and dashboards — the skills every analyst uses every day.", "mods": [0, 1, 2], "tools": ["Excel", "SQL", "MySQL", "Power BI", "Tableau"], "outcome": "Business dashboards"}, {"title": "Python & statistics", "line": "Clean, analyse and visualise data in Python, and test ideas with statistics.", "mods": [3, 4], "tools": ["Python", "pandas", "NumPy", "Jupyter"], "outcome": "Analysis notebooks + an A/B test"}, {"title": "Machine learning & generative AI", "line": "Train and evaluate models, then build with LLMs, prompting and RAG.", "mods": [5, 6], "tools": ["scikit-learn", "TensorFlow", "LangChain", "ChatGPT"], "outcome": "An ML model + an AI app"}, {"title": "Capstone & career", "line": "An industry capstone, a GitHub portfolio and technical interview practice.", "mods": [7], "tools": ["Git", "Jupyter"], "outcome": "Capstone on GitHub"}],
    cases: [{"brand": "Sales dashboard", "kind": "Analytics project", "brief": "A retailer can't see which stores and products are slowing down.", "you": "Clean the data in SQL and build an interactive Power BI dashboard with clear recommendations.", "skills": ["SQL", "Power BI", "Storytelling"], "tone": "#1f4e8c", "sample": true}, {"brand": "Customer churn", "kind": "ML project", "brief": "A subscription app is losing customers. Predict who will leave next.", "you": "Explore the data in Python, engineer features and train and evaluate a churn model.", "skills": ["pandas", "scikit-learn", "Model evaluation"], "tone": "#1f5c6b", "sample": true}, {"brand": "Document chatbot", "kind": "GenAI project", "brief": "Staff waste hours searching policy PDFs for answers.", "you": "Build a RAG chatbot that answers questions from the documents, with sources.", "skills": ["LLMs", "RAG", "LangChain"], "tone": "#4b2a7a", "sample": true}],
    banner: [["Python & SQL", "the core languages"], ["Power BI · Tableau", "dashboards that decide"], ["ML & GenAI", "incl. LLMs and RAG"], ["Capstone", "an industry project"]],
    eligibility: [["Any graduate", "From any stream — with an analytical mindset."], ["Professionals welcome", "Engineers, IT, finance, sales and operations people moving into data."]],
    glance: [["Programs", "Analytics · DS · ML & AI"], ["Format", "Classroom + projects"], ["Languages", "Python, SQL"], ["Includes", "Generative AI & LLMs"], ["Placement", "100% assistance"], ["Eligibility", "Any graduate"]],
    who: ["Graduates from any stream with an analytical mindset", "Engineers and IT professionals moving into data", "Finance, sales and operations professionals who work with numbers", "Freshers targeting analyst roles"],
    modules: [
      ["Excel & business analytics", ["Formulas, pivots and lookups", "Dashboards in Excel", "Business metrics and KPIs", "Data cleaning"]],
      ["SQL & databases", ["Queries, joins and aggregations", "Window functions", "Database design basics", "SQL for reporting"]],
      ["Power BI & Tableau", ["Data modelling and DAX", "Interactive dashboards", "Storytelling with data", "Publishing and sharing"]],
      ["Python for data", ["Python fundamentals", "NumPy and pandas", "Visualisation with Matplotlib and Seaborn", "Automation scripts"]],
      ["Statistics & probability", ["Descriptive and inferential statistics", "Hypothesis testing", "A/B testing", "Regression"]],
      ["Machine learning", ["Supervised and unsupervised learning", "scikit-learn pipelines", "Model evaluation and tuning", "Feature engineering"]],
      ["Deep learning & generative AI", ["Neural networks", "NLP and computer vision basics", "LLMs, prompting and RAG", "Building AI apps"]],
      ["Capstone & career", ["Industry capstone project", "GitHub and portfolio", "Resume and LinkedIn", "Technical interview practice"]],
    ],
    tools: ["Excel", "SQL", "MySQL", "Python", "pandas", "NumPy", "scikit-learn", "TensorFlow", "Power BI", "Tableau", "Jupyter", "Git", "ChatGPT", "LangChain"],
    roles: ["Data Analyst", "Business Analyst", "MIS Analyst", "Data Scientist", "ML Engineer", "BI Developer", "AI Engineer"],
    faqs: [
      ["Data analytics or data science — which should I choose?", "Choose Data Analytics if you want to get job-ready quickly for analyst roles using Excel, SQL and Power BI. Choose Data Science with AI or Data Science, ML & AI if you want to build predictive models and AI applications. A counsellor can map it to your background."],
      ["Can a non-IT graduate learn data science?", "Yes. Programs start with Excel, SQL and Python fundamentals. Comfort with basic maths and logical thinking is what matters most."],
      ["Do you teach generative AI?", "Yes. The AI programs cover LLMs, prompting, retrieval-augmented generation (RAG) and building simple AI applications."],
      ["What is the fee for data science courses?", "Fees depend on the program and batch, with EMI options. Request the brochure or WhatsApp us for current details."],
    ],
  },
  "full-stack-development": {
    nav: "Full Stack Development", track: "tech",
    title: "Full Stack Development Course in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Build it.", "Ship it.", "Get hired for it."],
    metaTitle: "Full Stack Development Course (MERN & Python) in Mumbai | Digifine Academy",
    metaDesc: "Full stack development course in Andheri, Vashi & Hyderabad: HTML, CSS, JavaScript, React, Node.js, MongoDB or Python/Django, Git and deployment. Real projects + placement assistance.",
    answer: "Digifine Academy's Full Stack Development programs teach front-end (HTML, CSS, JavaScript, React) and back-end development (Node.js and MongoDB, or Python and Django) with Git, APIs and cloud deployment, in classroom batches at Andheri, Vashi and Hyderabad. Students build and deploy real applications and receive placement assistance for developer roles.",
    flagshipCrm: "Full Stack Development",
    meta: [["mode", "Classroom + projects"], ["clock", "MERN or Python/Django"], ["pin", "Andheri · Vashi · Hyderabad"]],
    tags: ["Deployed apps + GitHub", "AI coding tools", "Team capstone"],
    stages: [{"title": "Web fundamentals & JavaScript", "line": "HTML, CSS and modern JavaScript — build responsive pages that work everywhere.", "mods": [0, 1], "tools": ["HTML", "CSS", "JavaScript", "VS Code"], "outcome": "Responsive websites"}, {"title": "React front end", "line": "Components, hooks, routing and state — build real interfaces in React.", "mods": [2], "tools": ["React", "Vercel"], "outcome": "A React app"}, {"title": "Back end & databases", "line": "APIs, authentication and payments with Node.js or Django, on MongoDB or SQL.", "mods": [3, 4], "tools": ["Node.js", "Express", "Django", "MongoDB", "MySQL", "Postman"], "outcome": "A full-stack app with login"}, {"title": "DevOps, AI & career", "line": "Git, deployment and AI coding tools — then a team capstone and mock interviews.", "mods": [5, 6, 7], "tools": ["Git", "GitHub", "Vercel"], "outcome": "Deployed capstone + GitHub profile"}],
    cases: [{"brand": "Online store", "kind": "Full-stack project", "brief": "A small brand wants to sell online without a marketplace.", "you": "Build a store with product pages, cart, login and payments, then deploy it.", "skills": ["React", "Node.js", "Payments"], "tone": "#1f4e8c", "sample": true}, {"brand": "Booking app", "kind": "Team project", "brief": "A clinic takes appointments over the phone and double-books.", "you": "Build a booking app in sprints with your team — calendar, reminders and an admin panel.", "skills": ["APIs", "Databases", "Teamwork"], "tone": "#1f5c6b", "sample": true}, {"brand": "AI feature", "kind": "AI project", "brief": "Add a smart assistant to an existing app.", "you": "Call an LLM API to summarise, search or answer questions inside your app — and review the AI's code.", "skills": ["LLM APIs", "Prompting", "Code review"], "tone": "#4b2a7a", "sample": true}],
    banner: [["MERN or Django", "choose your stack"], ["Deployed apps", "live on the web"], ["GitHub", "the portfolio employers check"], ["AI coding", "assistants & LLM APIs"]],
    eligibility: [["Any graduate", "Engineering, BSc and BCA students and freshers targeting developer jobs."], ["Career switchers welcome", "Professionals moving into tech and founders building their own product."]],
    glance: [["Stacks", "MERN or Python/Django"], ["Format", "Classroom + projects"], ["Outcome", "Deployed apps + GitHub"], ["Includes", "AI coding tools"], ["Placement", "100% assistance"], ["Eligibility", "Any graduate"]],
    who: ["Freshers and graduates targeting developer jobs", "Engineering and BSc/BCA students", "Professionals switching into tech", "Founders who want to build their own product"],
    modules: [
      ["Web fundamentals", ["How the web works", "HTML5 and semantic markup", "CSS3, Flexbox and Grid", "Responsive design"]],
      ["JavaScript", ["Core JavaScript and ES6+", "DOM and events", "Async, fetch and APIs", "Debugging"]],
      ["React", ["Components, props and state", "Hooks and routing", "State management", "Tailwind and UI libraries"]],
      ["Back end — Node.js & Express (or Python & Django)", ["REST APIs", "Authentication and security", "File uploads and payments", "Testing"]],
      ["Databases", ["MongoDB", "SQL and MySQL/PostgreSQL", "Data modelling", "ORMs"]],
      ["Git, DevOps & deployment", ["Git and GitHub workflows", "Deploying to the cloud", "Environment variables and CI basics", "Performance"]],
      ["AI for developers", ["Coding with AI assistants", "Calling LLM APIs", "Building AI features responsibly", "Reviewing AI-written code"]],
      ["Capstone & career", ["Team project in sprints", "Portfolio and GitHub profile", "DSA basics for interviews", "Mock technical interviews"]],
    ],
    tools: ["HTML", "CSS", "JavaScript", "React", "Node.js", "Express", "MongoDB", "Python", "Django", "MySQL", "Git", "GitHub", "VS Code", "Postman", "Vercel"],
    roles: ["Full Stack Developer", "Front-end Developer", "React Developer", "Back-end Developer", "Python Developer", "Web Developer"],
    faqs: [
      ["MERN or Python full stack — which is better?", "Both lead to good jobs. MERN (MongoDB, Express, React, Node) uses JavaScript end to end and is popular with start-ups. Python full stack (Django) is popular in enterprises and pairs well with data and AI. A counsellor can help you choose."],
      ["Can a non-CS student become a full stack developer?", "Yes. The program starts from web fundamentals. Regular practice matters more than your degree."],
      ["Will I build real projects?", "Yes — multiple apps deployed live, plus a team capstone run in sprints, all on your GitHub."],
      ["What is the fee for the full stack course?", "Fees depend on the program and batch, with EMI options. Request the brochure or WhatsApp us for current details."],
    ],
  },
};

/* Real alumni quotes only. Leave empty and the section shows a "meet our students at a demo" block instead. */
export const TESTIMONIALS = [
  // { name: "Full name", role: "Role, Company", program: "AI-Powered PG in Digital Marketing", quote: "…", source: "Google review" },
];

/* Companies that hired Digifine students (names only; add logos later). Empty = section hidden. */
export const HIRING_PARTNERS = [
  ["GroupM", "groupm"], ["Jio Studios", "jio-studios"], ["Disney+ Hotstar", "hotstar"], ["FoxyMoron", "foxymoron"], ["Publicis Groupe", "publicis-groupe"],
  ["Tata", "tata"], ["Capgemini", "capgemini"], ["Larsen & Toubro", "larsen-toubro"], ["Fork Media Group", "fork-media-group"],
]; // logos from the current site's "Our alumni work with brands like" strip

export const HOME_FAQS = [
  ["What courses does Digifine Academy offer?", "Digifine Academy offers career programs through three schools: the School of Marketing — Digital Marketing (AI-Powered PG, Master, Graduate, Executive, MBA-level and Corporate Simulation programs; the School of Design — (Graphic Design, Video Editing, AI Animation, Multimedia & Animation and UI/UX); and the School of Tech — (Data Analytics, Data Science with AI, Machine Learning & AI, and Full Stack Development)."],
  ["Where are Digifine Academy's centres?", "Digifine has classroom centres in Andheri East, Mumbai (opposite Andheri station), Vashi, Navi Mumbai (Vashi Infotech Park, Sector 30A) and Hyderabad. Programs are also available online."],
  ["Does Digifine Academy provide placement?", "Yes. Every career program includes 100% placement assistance from the in-house placement cell: portfolio and resume reviews, mock interviews and interview opportunities with hiring partners. Digifine reports a 96% placement rate, a highest package of 12 LPA and an average of 4.9 LPA, with alumni at Viacom18, Kinnect, Mob Avenue and other agencies and brands. Support continues after the course ends."],
  ["What is a Corporate Simulation Program?", "It is Digifine's signature format where you work as if you were already employed — on real-style briefs, in teams, with deadlines, reviews and client-style presentations — so you graduate with experience, not just a certificate."],
  ["How much do the courses cost? Are EMIs available?", "Fees depend on the program, campus and batch. EMI options are available. Request the brochure or message us on WhatsApp for the current fee and any scholarship."],
  ["Can I attend a demo class before joining?", "Yes. You can book a free counselling session and a free demo class at any centre before you decide."],
  ["Is Digifine good for working professionals?", "Yes. Weekend batches and executive programs are designed for working professionals and business owners."],
];

export const TOOLS_MARQUEE = ["Google Ads", "Meta Ads", "GA4", "ChatGPT", "Gemini", "SEMrush", "Figma", "Photoshop", "Illustrator", "Premiere Pro", "After Effects", "Python", "SQL", "Power BI", "Tableau", "React", "Node.js", "WordPress", "Shopify", "Looker Studio"];

/* What the program finder recommends. */
export const QUIZ = {
  marketing: { title: "AI-Powered PG Program in Digital Marketing", course: "Ai Powered Digital Marketing Post Graduate Program", url: "/programs/digital-marketing.html",
    why: "You enjoy ideas, people and growth. This program gives you every channel — SEO, Google & Meta Ads, social, AI — with live campaigns and placement assistance.",
    alt: { title: "Advanced Executive Program in Digital Marketing", course: "Digital Marketing Advance Executive Program", why: "You're already working — this weekend-friendly track gets you hands-on with ads, SEO and AI quickly." } },
  design: { title: "Graphic Design Master's Program", course: "Graphic Design Master's Program", url: "/programs/graphic-design-video.html",
    why: "You think visually. Build a brand, social and motion portfolio with Adobe tools and AI — and walk into interviews with work to show." },
  ux: { title: "UI/UX Design Graduate Program", course: "UI/UX Designing Graduate Program", url: "/programs/ui-ux-design.html",
    why: "You like solving problems for people. Learn research, Figma and design systems and finish with case studies product teams want to see." },
  data: { title: "Data Science with AI", course: "Data Science with Ai", url: "/programs/data-science-ai.html",
    why: "You like patterns and numbers. Go from Excel and SQL to Python, machine learning and generative AI on real business data.",
    alt: { title: "Data Analytics", course: "Data Analytics", why: "You want a fast, practical switch — Excel, SQL and Power BI skills that analyst roles ask for." } },
  code: { title: "Full Stack Development (MERN)", course: "Full Stack Development", url: "/programs/full-stack-development.html",
    why: "You like building things. Learn React, Node.js and databases and ship real apps to your GitHub." },
};

/* ------------------------------------------------------------------
   Hero videos — one short VERTICAL (9:16) reel per page, on the right of the hero.
   Shoot on a phone; the same cut works for Instagram Reels and YouTube Shorts.
   VERIFY: paste each video's YouTube ID (the part after "v=") into `youtube`,
   or a self-hosted file path into `mp4` (with a `poster` image).
   Until a video is added, the play button shows an animated 15-second
   "highlights reel" made from the facts on that page, so nothing looks broken.
   `uploadDate` is needed for Google video results once a real video is added.
------------------------------------------------------------------- */
export const VIDEOS = {
  home: { hook: ["10,000+ careers.", "Yours is next."], title: "Why 10,000+ students chose Digifine", duration: "1:30", speaker: "Siddharth Mehta · CEO", photo: "ceo-siddharth-mehta.webp", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Our 3 schools", "How classes work", "Placements"],
    reel: [["10,000+", "students trained across Mumbai, Navi Mumbai & Hyderabad"], ["3 schools", "Marketing · Design · Tech — every program powered by AI"], ["80% practical", "live projects, corporate simulation and real brand briefs"], ["96%", "of eligible students placed — highest package 12 LPA"]] },
  programs: { title: "Which Digifine program fits you?", duration: "2:00", speaker: "Senior career counsellor", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Marketing", "Design", "Tech"],
    reel: [["22 programs", "across 3 schools — from 3-month certificates to an MBA"], ["School of Marketing", "AI-powered PG, MBA & graduate programs"], ["School of Design", "graphic design, video, UI/UX and multimedia"], ["School of Tech", "data analytics, data science, AI and full stack"]] },
  placements: { hook: ["96% placed.", "Hear it from them."], title: "Hear it from our placed students", duration: "1:45", speaker: "Digifine alumni", photo: "placed/heer-shah-viacom18.webp", pos: "center", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Interview prep", "Job drives", "First day"],
    reel: [["96%", "of eligible students placed"], ["12 LPA", "highest package · 4.9 LPA average"], ["Viacom18 · Kinnect · Mob Avenue", "and many more hiring partners"], ["Lifetime support", "placement help continues after your last class"]] },
  about: { hook: ["20% theory.", "80% practical."], title: "A message from our CEO", duration: "1:15", speaker: "Siddharth Mehta · CEO", photo: "ceo-siddharth-mehta.webp", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Our vision", "20/80 method", "Recognition"],
    reel: [["Our vision", "empower millions with AI-powered digital skills"], ["20% theory", "80% practical — simulation-based learning"], ["Recognised", "NSDC · Skill India · ISO certified · IBMI Berlin"], ["10,000+", "careers launched so far"]] },
  campuses: { title: "Take a 60-second campus tour", duration: "1:00", speaker: "Campus walkthrough", photo: "campus.webp", pos: "center", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Classrooms", "Labs", "Student lounge"],
    reel: [["3 campuses", "Andheri · Vashi · Hyderabad"], ["Small batches", "so every student gets trainer time"], ["Walk in", "Mon–Sat, 10 am – 7 pm"], ["Free demo class", "sit in before you decide"]] },
  contact: { title: "What happens when you call us", duration: "0:45", speaker: "Admissions team", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Counselling", "Demo class", "Enrolment"],
    reel: [["1 call", "a senior counsellor understands your goals"], ["Free demo", "sit in a live class at your nearest campus"], ["Clear fees", "EMI options and batch dates — no surprises"], ["Same day", "we usually call back within the hour"]] },
  resources: { title: "How to choose the right course", duration: "1:20", speaker: "Digifine career team", youtube: "", mp4: "", uploadDate: "",
    chapters: ["Your goal", "Your budget", "Your timeline"], reel: [["Honest guides", "on courses, careers and salaries"], ["Compare", "fees, duration and outcomes"], ["Ask us", "free one-to-one career advice"], ["Updated", "for 2026 hiring trends"]] },
  "digital-marketing": { hook: ["Marketing changed.", "Did your skills?"], title: "Inside the AI-Powered PG in Digital Marketing", duration: "1:50", speaker: "Lead trainer, School of Marketing", youtube: "", mp4: "", uploadDate: "", chapters: ["Curriculum", "Live projects", "Certificates"] },
  "mba-digital-marketing": { hook: ["Classroom. Dubai.", "Then the agency floor."], title: "The MBA in Digital Marketing in 90 seconds", duration: "1:30", speaker: "Program director", youtube: "", mp4: "", uploadDate: "", chapters: ["Classroom", "Dubai visit", "Residency"] },
  "multimedia-animation": { hook: ["10 software.", "One showreel."], title: "Student showreel: Multimedia & Animation", duration: "1:10", speaker: "Student work", youtube: "", mp4: "", uploadDate: "", chapters: ["Software", "Showreel", "Behance portfolio"] },
  "graphic-design-video": { hook: ["Design it.", "Then make it move."], title: "From first sketch to a pro portfolio", duration: "1:20", speaker: "Design faculty", youtube: "", mp4: "", uploadDate: "", chapters: ["Design", "Video editing", "Portfolio"] },
  "ui-ux-design": { hook: ["Great apps", "start with people."], title: "How you'll design real apps in Figma", duration: "1:15", speaker: "UX mentor", youtube: "", mp4: "", uploadDate: "", chapters: ["Research", "Figma", "Case studies"] },
  "data-science-ai": { hook: ["Data in.", "Decisions out."], title: "Data analytics with Gen AI — a class preview", duration: "1:40", speaker: "Data science trainer", youtube: "", mp4: "", uploadDate: "", chapters: ["Python & SQL", "Dashboards", "Gen AI"] },
  "full-stack-development": { hook: ["Build it.", "Ship it."], title: "Build and ship your first web app", duration: "1:25", speaker: "Full stack mentor", youtube: "", mp4: "", uploadDate: "", chapters: ["Frontend", "Backend", "Deploy"] },
};

/* ------------------------------------------------------------------
   SAMPLE CONTENT so the new sections can be previewed. Every item marked
   sample: true shows a small "Sample" tag on the page. Replace with real
   details (and set sample: false) before going live.
------------------------------------------------------------------- */
// Trainers per track (all SAMPLE — replace with real trainers before launch).
export const TRAINERS = {
  marketing: [
    { name: "Trainer name", role: "Lead trainer · Performance marketing", photo: "stock/trainer-1.webp", creds: ["12+ years in agencies & brands", "Google & Meta ad specialist", "Trained 2,000+ students"], brands: ["Brand", "Brand"], sample: true },
    { name: "Trainer name", role: "SEO, AEO & content", photo: "stock/trainer-2.webp", creds: ["10+ years in search", "Ran SEO for national brands", "Speaker at marketing events"], brands: ["Brand", "Brand"], sample: true },
    { name: "Trainer name", role: "Programmatic & OTT (guest)", photo: "stock/trainer-3.webp", creds: ["Programmatic lead at a media agency", "Campaigns for FMCG & OTT brands", "Industry guest trainer"], brands: ["Brand", "Brand"], sample: true },
    { name: "Trainer name", role: "Data analytics & strategy", photo: "stock/trainer-4.webp", creds: ["8+ years in marketing analytics", "Power BI & Tableau expert", "Ex-consulting"], brands: ["Brand", "Brand"], sample: true },
  ],
  design: [
    { name: "Trainer name", role: "Lead trainer · Graphic design & branding", photo: "stock/trainer-d1.webp", creds: ["10+ years at design studios", "Brand identities for national brands", "Adobe-certified"], sample: true },
    { name: "Trainer name", role: "Video editing & motion", photo: "stock/trainer-d2.webp", creds: ["Editor for ads, reels & YouTube", "Premiere Pro & After Effects expert", "Ex-production house"], sample: true },
    { name: "Trainer name", role: "UI/UX & product design", photo: "stock/trainer-d3.webp", creds: ["8+ years designing apps", "Figma & design systems", "Ran user research for startups"], sample: true },
    { name: "Trainer name", role: "3D, animation & AI tools (guest)", photo: "stock/trainer-d4.webp", creds: ["Blender & 2D animation artist", "Generative AI for creatives", "Industry guest trainer"], sample: true },
  ],
  tech: [
    { name: "Trainer name", role: "Lead trainer · Full stack development", photo: "stock/trainer-t1.webp", creds: ["10+ years building web apps", "React, Node.js & Django", "Ex-product company engineer"], sample: true },
    { name: "Trainer name", role: "Data analytics & BI", photo: "stock/trainer-t2.webp", creds: ["8+ years in analytics teams", "SQL, Power BI & Tableau", "Built dashboards for leadership"], sample: true },
    { name: "Trainer name", role: "Machine learning & generative AI", photo: "stock/trainer-t3.webp", creds: ["Data scientist in industry", "ML models in production", "LLMs, RAG & LangChain"], sample: true },
    { name: "Trainer name", role: "Interview & career mentor (guest)", photo: "stock/trainer-t4.webp", creds: ["Hiring manager at a tech firm", "Runs mock technical interviews", "Industry guest trainer"], sample: true },
  ],
};

// "A day at Digifine" — VERIFY the timings and activities match a real batch day.
export const DAY = {
  marketing: [
    ["10:00 am", "Concept class", "Short, sharp theory with real brand examples — why a campaign worked, not just how.", "stock/day-class.webp"],
    ["11:30 am", "Tool lab", "Hands-on in Google Ads, Meta Ads Manager, GA4 or WordPress, with the trainer at your desk.", "stock/lab.webp"],
    ["2:00 pm", "Live brand project", "Teams work on a real brief — a media plan, an SEO audit or an ad campaign — and present it.", "stock/team.webp"],
    ["4:00 pm", "Mentor & career hour", "Portfolio reviews, mock interviews and placement prep with the placement team.", "stock/mentor.webp"],
  ],
  design: [
    ["10:00 am", "Design class", "Colour, type, layout or storytelling — explained with real brand work, not slides of rules.", "stock/day-class.webp"],
    ["11:30 am", "Software lab", "Hands-on in Photoshop, Illustrator, Premiere Pro or Figma, with the trainer at your desk.", "stock/lab.webp"],
    ["2:00 pm", "Live brief", "Teams design a logo, a social campaign, a reel or an app screen for a real brief — and present it.", "stock/design.webp"],
    ["4:00 pm", "Portfolio review", "Feedback on your Behance pieces, plus mock interviews and placement prep.", "stock/mentor.webp"],
  ],
  tech: [
    ["10:00 am", "Concept class", "One idea at a time — SQL joins, React state or a model's accuracy — explained with real examples.", "stock/day-class.webp"],
    ["11:30 am", "Coding lab", "Write code with the trainer beside you: notebooks, dashboards, APIs or app screens.", "stock/tech.webp"],
    ["2:00 pm", "Team sprint", "Build a project in sprints with your team, the way tech companies work — then demo it.", "stock/sprint.webp"],
    ["4:00 pm", "Mentor & interview hour", "GitHub reviews, mock technical interviews and placement prep.", "stock/mentor.webp"],
  ],
};

export const ADMISSIONS = {
  required: [["12th pass, any stream", "Graduates, final-year students and working professionals are welcome too."], ["Basic computer skills", "If you can use email and a browser, you can start."]],
  bonus: {
    marketing: ["An Instagram page, blog or YouTube channel you've grown", "Any marketing, sales or freelancing experience", "Interest in brands, content or data", "Your own laptop (recommended)"],
    design: ["Sketches, edits or social posts you've made", "Any Canva, Photoshop or video-editing practice", "A good eye for brands, films or apps", "Your own laptop (recommended)"],
    tech: ["Any coding, Excel or SQL you've tried", "Comfort with numbers and logic", "Curiosity about how apps and AI work", "Your own laptop (recommended)"],
  },
  // Reassurance line under "Who can apply" — per program page, falls back to the track
  note: {
    marketing: "No marketing background? <b>That's fine</b> — most students start from zero.",
    design: "No design background? <b>That's fine</b> — we start with the fundamentals.",
    "ui-ux-design": "No design degree needed — <b>curiosity about people matters more.</b>",
    tech: "New to coding? <b>We start from the fundamentals</b> and build up step by step.",
  },
  steps: [["Free counselling call", "Tell us your goals; we suggest the right program.", "15 minutes"], ["Demo class", "Sit in a live class at your nearest campus or online.", "1 hour"], ["Choose batch & fee plan", "Pick weekday or weekend, campus or online, and an EMI plan.", "Same day"], ["Enrol & onboard", "Get your timetable, tools access and welcome kit.", "Before day one"]],
  // VERIFY — SAMPLE batch schedule
  batches: [["Andheri (Mumbai)", "Weekday", "Mon–Fri", "Mumbai — Andheri"], ["Andheri (Mumbai)", "Weekend", "Sat–Sun", "Mumbai — Andheri"], ["Vashi (Navi Mumbai)", "Weekday", "Mon–Fri", "Navi Mumbai — Vashi"], ["Hyderabad", "Weekend", "Sat–Sun", "Hyderabad"], ["Online", "Weekend", "Sat–Sun", "Online / not sure"]],
  finance: [
    { title: "EMI options", text: "Spread the fee over easy monthly instalments. Ask a counsellor for the current plans.", sample: false },
    { title: "Early-bird offer", text: "Reserve your seat before the batch fills to lock in the early-bird fee.", sample: true },
    { title: "Merit scholarship", text: "For students with strong academics or a standout portfolio.", sample: true },
  ],
};
