/**
 * Everything editable about the site lives here. Change a phone number or a program once and every page,
 * schema block, sitemap and llms.txt picks it up on the next `node build.mjs`.
 *
 * Items marked VERIFY came from Digifine's public pages or the CRM and should be confirmed before going live.
 */
export const SITE = {
  name: "Digifine Academy",
  legalName: "Digifine Academy of Digital Education", // VERIFY: legal entity name (also seen as "DADE")
  url: "https://digifine.in",
  founded: null, // VERIFY: year, e.g. 2016 — shown in schema and the About page when set
  phone: "+918879025425",              // primary admissions line (Andheri)
  phoneDisplay: "+91 88790 25425",
  whatsapp: "918879025425",            // VERIFY: number that has WhatsApp Business
  email: "info@digifine.in",           // VERIFY: public enquiry inbox
  hours: "Mon–Sat 10:00 am – 8:00 pm · Sun 10:00 am – 7:00 pm",
  hoursSpec: [
    { days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "10:00", closes: "20:00" },
    { days: ["Sunday"], opens: "10:00", closes: "19:00" },
  ],
  // Fill in to add sameAs links (big signal for AI engines & Knowledge Panel). Empty ones are skipped.
  social: {
    instagram: "", // VERIFY e.g. https://www.instagram.com/digifineacademy/
    linkedin: "",
    youtube: "",
    facebook: "",
    google: "", // Google Business Profile URL
  },
  // The website backend route that forwards to the CRM's /public/leads with the x-api-key header.
  endpoint: "/api/enquiry",
  nextBatch: "", // e.g. "6 January 2027" — shown in the announcement bar when set
  updated: "2026-12-17",
};

export const CAMPUSES = [
  {
    slug: "mumbai-andheri", city: "Mumbai", area: "Andheri East", name: "Digifine Academy — Andheri, Mumbai",
    street: "A Wing, 303, 3rd Floor, Vertex Vikas Building, Court Lane, above A2Z Xerox, opposite Andheri Railway Station",
    locality: "Andheri East", region: "Maharashtra", postal: "400069",
    phone: "+918879025425", phoneDisplay: "+91 88790 25425",
    geo: null, // VERIFY: { lat: 19.1197, lng: 72.8468 }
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
    geo: null,
    map: "https://www.google.com/maps/search/?api=1&query=Digifine+Academy+Hyderabad",
    org: "HYD", branch: "Hyderabad",
    near: "",
    serves: ["Ameerpet", "Hitech City", "Madhapur", "Kukatpally", "Gachibowli", "Secunderabad", "Begumpet"],
  },
];

/* Course names below match the CRM exactly, so leads land on the right course. */
export const TRACKS = {
  marketing: { name: "Digital Marketing", color: "marketing" },
  design: { name: "Design & Video", color: "design" },
  tech: { name: "Data & Tech", color: "tech" },
};

export const PROGRAMS = [
  // ---- Digital marketing
  { crm: "Ai Powered Digital Marketing Post Graduate Program", title: "AI-Powered PG Program in Digital Marketing", track: "marketing", page: "digital-marketing", flagship: true,
    duration: "≈ 12 months", level: "Freshers & graduates", blurb: "Our most complete program: 40+ modules of digital marketing and AI, live campaigns, internship and placement assistance." },
  { crm: "Ai Powered Digital Marketing Master Program", title: "AI-Powered Master Program in Digital Marketing", track: "marketing", page: "digital-marketing",
    duration: null, level: "Graduates & career switchers", blurb: "Deep specialisation in performance marketing, SEO and AI automation for people who want to lead campaigns." },
  { crm: "Digital Marketing Graduate Program", title: "Digital Marketing Graduate Program", track: "marketing", page: "digital-marketing",
    duration: "8 months", level: "Students & freshers", blurb: "Job-ready foundation in SEO, social, Google & Meta Ads, content and analytics." },
  { crm: "Digital Marketing Advance Executive Program", title: "Advanced Executive Program in Digital Marketing", track: "marketing", page: "digital-marketing",
    duration: null, level: "Working professionals & founders", blurb: "Weekend-friendly track for professionals and business owners who need results fast." },
  { crm: "MBA Level Ai Powered Marketing & Analytics Program", title: "MBA-Level AI Marketing & Analytics Program", track: "marketing", page: "digital-marketing",
    duration: null, level: "Managers & aspiring leaders", blurb: "Strategy, brand, analytics and AI for marketing leadership — includes the IBMI-certified Strategic Management module." },
  { crm: "Digifine Digital Marketing Corporate Simulation Program", title: "Digital Marketing Corporate Simulation Program", track: "marketing", page: "digital-marketing",
    duration: null, level: "Anyone who wants agency experience", blurb: "Work like you're inside an agency: real briefs, client calls, deadlines and reviews." },
  // ---- Design & video
  { crm: "Graphic Design Master's Program", title: "Graphic Design Master's Program", track: "design", page: "graphic-design-video", flagship: true,
    duration: null, level: "Beginners to intermediates", blurb: "Branding, typography, layout, social creatives and AI-assisted design — with a portfolio that gets interviews." },
  { crm: "Graphic Design Graduate Program", title: "Graphic Design Graduate Program", track: "design", page: "graphic-design-video",
    duration: null, level: "Students & freshers", blurb: "Core design principles plus Photoshop, Illustrator, InDesign and Canva, built project by project." },
  { crm: "Video Editing Master's Program", title: "Video Editing Master's Program", track: "design", page: "graphic-design-video",
    duration: null, level: "Creators & aspiring editors", blurb: "Premiere Pro, After Effects and DaVinci Resolve for reels, ads, YouTube and motion graphics." },
  { crm: "Graphic Design with Ai Animation Program", title: "Graphic Design with AI Animation", track: "design", page: "graphic-design-video",
    duration: null, level: "Designers who want motion", blurb: "Design plus AI-powered animation and motion for social-first brands." },
  { crm: "Multi-Media Program in Graphic Design", title: "Multimedia Program in Graphic Design", track: "design", page: "graphic-design-video",
    duration: null, level: "All-rounders", blurb: "Graphic design, video and motion in one program — the profile studios and in-house teams want." },
  { crm: "Digifine Graphic Design Corporate Simulation Program", title: "Graphic Design Corporate Simulation Program", track: "design", page: "graphic-design-video",
    duration: null, level: "Portfolio builders", blurb: "Studio-style simulation with real briefs, art-director reviews and client feedback loops." },
  { crm: "UI/UX Designing Graduate Program", title: "UI/UX Design Graduate Program", track: "design", page: "ui-ux-design", flagship: true,
    duration: null, level: "Beginners & graphic designers", blurb: "Research, wireframes, Figma, design systems and prototyping — finish with 3 case studies." },
  // ---- Data & tech
  { crm: "Data Science with Ai", title: "Data Science with AI", track: "tech", page: "data-science-ai", flagship: true,
    duration: null, level: "Graduates (any stream)", blurb: "Python, statistics, machine learning and generative AI applied to real business datasets." },
  { crm: "Data Analytics", title: "Data Analytics", track: "tech", page: "data-science-ai",
    duration: null, level: "Beginners", blurb: "Excel, SQL, Power BI, Tableau and Python for analyst roles in every industry." },
  { crm: "Data Science, Machine Learning Program & Ai", title: "Data Science, Machine Learning & AI", track: "tech", page: "data-science-ai",
    duration: null, level: "Graduates & engineers", blurb: "End-to-end: analytics, ML, deep learning and LLM apps, with deployment." },
  { crm: "Data Science & Machine Learning Program", title: "Data Science & Machine Learning", track: "tech", page: "data-science-ai",
    duration: null, level: "Graduates", blurb: "Statistics, Python and core machine learning with portfolio projects." },
  { crm: "Digifine Data Analytics with Gen Ai Corporate Simulation Program", title: "Data Analytics with GenAI — Corporate Simulation", track: "tech", page: "data-science-ai",
    duration: null, level: "Job-seekers", blurb: "Analyst work simulated end-to-end: stakeholder briefs, dashboards and GenAI copilots." },
  { crm: "Digifine Data Science, Machine Learning & Ai Corporate Simulation Program", title: "Data Science, ML & AI — Corporate Simulation", track: "tech", page: "data-science-ai",
    duration: null, level: "Job-seekers", blurb: "Ship ML projects the way data teams do: sprints, code reviews and demos." },
  { crm: "Full Stack Development", title: "Full Stack Development (MERN)", track: "tech", page: "full-stack-development", flagship: true,
    duration: null, level: "Beginners & graduates", blurb: "HTML, CSS, JavaScript, React, Node.js, MongoDB and deployment — build and ship real apps." },
  { crm: "Full Stack Development with Python", title: "Full Stack Development with Python", track: "tech", page: "full-stack-development",
    duration: null, level: "Beginners & graduates", blurb: "Python, Django, REST APIs, React and SQL for full-stack roles." },
  { crm: "Digifine Full Stack Development Corporate Simulation Program", title: "Full Stack Development — Corporate Simulation", track: "tech", page: "full-stack-development",
    duration: null, level: "Job-seekers", blurb: "Agile sprints, Git workflows and code reviews on a product built as a team." },
];

/* Long-form content for each program page. */
export const PROGRAM_PAGES = {
  "digital-marketing": {
    track: "marketing",
    title: "AI-Powered Digital Marketing Courses in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Digital marketing,", "rebuilt for the", "AI era."],
    metaTitle: "Digital Marketing Course in Mumbai with AI & Placement | Digifine Academy",
    metaDesc: "AI-powered digital marketing courses in Andheri, Vashi & Hyderabad: 40+ modules, live Google & Meta campaigns, internship and 100% placement assistance. Book a free demo class.",
    answer: "Digifine Academy's AI-Powered PG Program in Digital Marketing is a classroom program of about 12 months, taught in Andheri (Mumbai), Vashi (Navi Mumbai) and Hyderabad. It covers 40+ modules — SEO, Google Ads, Meta Ads, social media, content, analytics and AI tools — with live campaigns, an internship and 100% placement assistance. Shorter graduate (8 months) and executive tracks are also available.",
    flagshipCrm: "Ai Powered Digital Marketing Post Graduate Program",
    glance: [["Duration", "≈ 12 months (PG) · 8 months (Graduate)"], ["Format", "Classroom + live projects"], ["Modules", "40+ incl. AI"], ["Placement", "100% assistance"], ["Certification", "Digifine + IBMI module"], ["Batches", "Weekday & weekend"]],
    who: ["Graduates and final-year students who want a high-growth career", "Working professionals switching into marketing", "Business owners who want to grow online without depending on agencies", "Freelancers and creators who want to sell services with confidence"],
    modules: [
      ["Marketing foundations & consumer psychology", ["The modern marketing funnel", "Customer personas and journey mapping", "Positioning, offers and messaging", "How Indian buyers research online"]],
      ["Website, WordPress & landing pages", ["Domain, hosting and WordPress setup", "Landing pages that convert", "Core Web Vitals and page speed", "CRO and A/B testing basics"]],
      ["Search Engine Optimisation (SEO)", ["Keyword research and search intent", "On-page, technical and local SEO", "Google Business Profile", "Link building and content clusters"]],
      ["AEO & GEO — ranking in AI answers", ["How ChatGPT, Gemini, Perplexity and Google AI Overviews pick sources", "Structured data and entity optimisation", "Answer-first content and FAQs", "Measuring AI visibility"]],
      ["Google Ads & performance marketing", ["Search, Performance Max, Display, YouTube and Demand Gen", "Bidding strategies and Quality Score", "Conversion tracking and offline conversions", "Budgeting and ROAS"]],
      ["Meta Ads (Facebook & Instagram)", ["Campaign structure and audiences", "Lead-generation campaigns", "Pixel and Conversions API", "Creative testing and scaling"]],
      ["Social media marketing & content", ["Content calendars and reels strategy", "LinkedIn, YouTube and Instagram growth", "Community and influencer marketing", "Copywriting that sells"]],
      ["AI for marketers", ["ChatGPT, Gemini and Claude for research and copy", "AI images and video for ads", "Automations with Zapier/Make", "Prompting playbooks for teams"]],
      ["Analytics & reporting", ["GA4 and Google Tag Manager", "Microsoft Clarity heatmaps", "Looker Studio dashboards", "Attribution and decision-making"]],
      ["Email, WhatsApp & marketing automation", ["Email marketing and deliverability", "WhatsApp Business API campaigns", "Lead nurturing journeys", "CRM basics"]],
      ["E-commerce, affiliate & online reputation", ["Shopify and marketplace marketing", "Amazon Ads basics", "Affiliate and influencer programs", "Online reputation management"]],
      ["Strategy, freelancing & career launch", ["Building a digital marketing plan", "Pitching clients and pricing", "Portfolio, resume and LinkedIn", "Mock interviews with the placement cell"]],
    ],
    tools: ["Google Ads", "Meta Ads Manager", "GA4", "Google Tag Manager", "Search Console", "Microsoft Clarity", "Looker Studio", "SEMrush", "Ahrefs", "WordPress", "Shopify", "ChatGPT", "Gemini", "Canva", "Mailchimp", "WhatsApp Business", "Zapier", "LinkedIn Ads"],
    roles: ["Digital Marketing Executive", "Performance Marketer", "SEO Specialist", "Social Media Manager", "Google Ads Specialist", "Content Marketer", "Marketing Analyst", "Growth Marketer", "Freelance Consultant"],
    faqs: [
      ["Which is the best digital marketing course in Mumbai with placement?", "Look for a course that combines live ad spend, an internship and a dedicated placement cell rather than only recorded videos. Digifine's AI-Powered PG Program in Digital Marketing is classroom-based in Andheri and Vashi, covers 40+ modules including AI, runs live Google and Meta campaigns, and includes 100% placement assistance. Visit a campus or attend a free demo class to compare for yourself."],
      ["What is the duration of the digital marketing course at Digifine?", "The AI-Powered PG Program runs for about 12 months, including training and internship. The Digital Marketing Graduate Program is 8 months. Executive and master tracks have different durations — a counsellor will match you to the right one."],
      ["What is the fee for the digital marketing course?", "Fees depend on the program, campus and batch, and EMI options are available. Call or WhatsApp us, or request the brochure, and a counsellor will share the current fee and scholarship details."],
      ["Do I need a technical or marketing background?", "No. The programs start from fundamentals. Students from commerce, arts, science, engineering and management backgrounds all join, as do working professionals and business owners."],
      ["Will I get a certificate?", "Yes. You receive a Digifine Academy certificate on completion. The Strategic Management module carries an international certificate from IBMI. You'll also be prepared for Google and Meta certifications."],
      ["Is digital marketing a good career in India in 2027?", "Yes. Almost every business now buys ads and attention online, and AI has increased demand for marketers who can plan, measure and automate. Entry roles include digital marketing executive, SEO specialist and performance marketer, with fast growth for people who can show results."],
      ["Do you teach AI tools?", "Yes. AI runs through the curriculum: using ChatGPT, Gemini and Claude for research and copy, AI images and video for ads, automation, and how to get brands recommended in AI answers (AEO/GEO)."],
      ["Are classes online or offline?", "The programs are classroom-led at our Andheri, Vashi and Hyderabad centres with weekday and weekend batches. Ask a counsellor about live-online options for your program."],
    ],
  },
  "graphic-design-video": {
    track: "design",
    title: "Graphic Design & Video Editing Courses in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Design that", "gets you", "hired."],
    metaTitle: "Graphic Design & Video Editing Course in Mumbai with Placement | Digifine",
    metaDesc: "Graphic design, video editing and AI animation courses in Andheri, Vashi & Hyderabad. Photoshop, Illustrator, Premiere Pro, After Effects, Figma & AI tools. Portfolio + placement assistance.",
    answer: "Digifine Academy teaches graphic design, video editing and AI-assisted animation in classroom batches at Andheri (Mumbai), Vashi (Navi Mumbai) and Hyderabad. Students learn Photoshop, Illustrator, InDesign, Premiere Pro, After Effects and AI design tools by working on real briefs, graduate with a professional portfolio and get placement assistance.",
    flagshipCrm: "Graphic Design Master's Program",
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
    track: "design",
    title: "UI/UX Design Course in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Design products", "people", "love to use."],
    metaTitle: "UI/UX Design Course in Mumbai with Placement & Figma | Digifine Academy",
    metaDesc: "UI/UX design course in Andheri, Vashi & Hyderabad: user research, wireframing, Figma, prototyping and design systems. Graduate with 3 case studies and placement assistance.",
    answer: "Digifine Academy's UI/UX Design Graduate Program teaches user research, information architecture, wireframing, visual UI design, Figma prototyping and design systems in classroom batches at Andheri, Vashi and Hyderabad. Students finish with portfolio case studies and get placement assistance for UI/UX designer roles.",
    flagshipCrm: "UI/UX Designing Graduate Program",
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
    track: "tech",
    title: "Data Science, Data Analytics & AI Courses in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Turn data into", "decisions —", "and a career."],
    metaTitle: "Data Science & Data Analytics Course with AI in Mumbai & Hyderabad | Digifine",
    metaDesc: "Data analytics, data science, machine learning and generative AI courses in Andheri, Vashi & Hyderabad. Python, SQL, Power BI, ML and LLM projects with placement assistance.",
    answer: "Digifine Academy offers Data Analytics, Data Science with AI, and Data Science, Machine Learning & AI programs in classroom batches at Andheri, Vashi and Hyderabad. Students learn Excel, SQL, Python, Power BI/Tableau, statistics, machine learning and generative AI through business projects, and receive placement assistance for analyst and data science roles.",
    flagshipCrm: "Data Science with Ai",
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
    track: "tech",
    title: "Full Stack Development Course in Mumbai, Navi Mumbai & Hyderabad",
    h1: ["Build it.", "Ship it.", "Get hired for it."],
    metaTitle: "Full Stack Development Course (MERN & Python) in Mumbai | Digifine Academy",
    metaDesc: "Full stack development course in Andheri, Vashi & Hyderabad: HTML, CSS, JavaScript, React, Node.js, MongoDB or Python/Django, Git and deployment. Real projects + placement assistance.",
    answer: "Digifine Academy's Full Stack Development programs teach front-end (HTML, CSS, JavaScript, React) and back-end development (Node.js and MongoDB, or Python and Django) with Git, APIs and cloud deployment, in classroom batches at Andheri, Vashi and Hyderabad. Students build and deploy real applications and receive placement assistance for developer roles.",
    flagshipCrm: "Full Stack Development",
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
export const HIRING_PARTNERS = [];

export const HOME_FAQS = [
  ["What courses does Digifine Academy offer?", "Digifine Academy offers career programs in three areas: Digital Marketing (AI-Powered PG, Master, Graduate, Executive, MBA-level and Corporate Simulation programs), Design & Video (Graphic Design, Video Editing, AI Animation, Multimedia and UI/UX) and Data & Tech (Data Analytics, Data Science with AI, Machine Learning & AI, and Full Stack Development)."],
  ["Where are Digifine Academy's centres?", "Digifine has classroom centres in Andheri East, Mumbai (opposite Andheri station), Vashi, Navi Mumbai (Vashi Infotech Park, Sector 30A) and Hyderabad."],
  ["Does Digifine Academy provide placement?", "Yes. Every career program includes 100% placement assistance from the in-house placement cell: portfolio and resume reviews, mock interviews and interview opportunities with hiring partners. Placement is assistance, not a job guarantee — and you can keep using support after the course ends."],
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
