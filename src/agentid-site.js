import {
  captureCustomerAppLead,
  createCustomerApp,
  customerAppForDashboardToken,
  customerAppStatus,
  deleteCustomerAppLead,
  getCustomerAppById,
  getCustomerAppByTenantId,
  getPublicCustomerApp,
  grantCustomerAppDashboardAccess,
  hashCustomerAppDashboardToken,
  listCustomerAppLeads,
  publicCustomerAppConfig,
  customerAppForDashboardTokenHash,
  updateCustomerApp,
} from "./customer-apps.js";
import {
  renderCustomerLeadCaptureApp,
  renderCustomerLeadOwnerView,
} from "./customer-app-ui.js";
import {
  extractEmailAddress,
  normalizeEmailAddress,
  stripTrailingSlashes,
} from "./input-validation.js";

const SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "content-security-policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self' https://www.paypal.com https://www.sandbox.paypal.com; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://pagead2.googlesyndication.com https://*.google.com https://*.googleapis.com https://*.gstatic.com https://challenges.cloudflare.com https://static.cloudflareinsights.com https://*.adtrafficquality.google; style-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://analytics.google.com https://*.google-analytics.com https://www.google.com https://stats.g.doubleclick.net https://*.adtrafficquality.google https://*.cloudflareinsights.com https://track.hubspot.com https://*.paypal.com; frame-src https://challenges.cloudflare.com https://*.adtrafficquality.google https://*.google.com https://*.googlesyndication.com https://*.doubleclick.net https://*.paypal.com; upgrade-insecure-requests",
  "cross-origin-opener-policy": "same-origin-allow-popups",
  "cross-origin-resource-policy": "same-site",
  "origin-agent-cluster": "?1",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "x-permitted-cross-domain-policies": "none",
};

const JSON_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

const HTML_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=120",
  "x-robots-tag": "index,follow,max-image-preview:large",
};

const PRIVATE_HTML_HEADERS = {
  "cache-control": "private, no-store, max-age=0",
  pragma: "no-cache",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex,nofollow,noarchive",
};

const CSS_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "text/css; charset=utf-8",
  "cache-control": "public, max-age=3600",
};

const TEXT_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "public, max-age=3600",
};

const XML_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "application/xml; charset=utf-8",
  "cache-control": "public, max-age=3600",
};

const SVG_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "image/svg+xml; charset=utf-8",
  "cache-control": "public, max-age=86400",
};

const FORM_RATE_LIMIT = {
  windowSeconds: 60,
  maxPerWindow: 5,
  maxPerDay: 20,
};

const CUSTOMER_APP_SESSION_TTL_SECONDS = 30 * 60;
const CUSTOMER_APP_SESSION_PREFIX = "customer-app:session:";

const EVENT_RATE_LIMIT = {
  windowSeconds: 60,
  maxPerWindow: 60,
  maxPerDay: 1000,
};

const MAX_JSON_BODY_BYTES = 128 * 1024;
const BODY_TOO_LARGE = Symbol("body-too-large");
const GOOGLE_SITE_VERIFICATION = "hxvcDl32V0BA5LSTQx-OfIUE6DAIR6TrRp2pUbE5XZo";
const GOOGLE_SITE_VERIFICATION_FILE = "google9b1a14a98542c3e1.html";
const GOOGLE_SITE_VERIFICATION_BODY = `google-site-verification: ${GOOGLE_SITE_VERIFICATION_FILE}`;
const GOOGLE_CROSS_DOMAIN_HOSTS = [
  "gptmarketplus.com",
  "agentid.services",
  "agentid.life",
  "agentid.solutions",
  "agentid.website",
  "agentid.world",
];

export const AGENTID_THIN_TRAFFIC_REDIRECTS = new Map([
  ["/ai-marketing-automation", "/services"],
  ["/ai-lead-generation", "/ai-agents"],
  ["/small-business-ai-tools", "/resources"],
  ["/chatgpt-marketing", "/ai-agents"],
  ["/ai-sales-funnel", "/services"],
  ["/ai-seo-service", "/resources"],
  ["/small-business-crm-automation", "/services"],
  ["/business-process-automation", "/services"],
  ["/lead-follow-up-software", "/ai-agents"],
  ["/ai-automation-consulting", "/book-a-consultation"],
  ["/bing-webmaster", "/resources"],
  ["/google-search-console", "/resources"],
]);

let googleAccessTokenCache = {
  token: "",
  expiresAt: 0,
};

export const GOOGLE_GROUNDED_LOOKUP_TIMEOUT_MS = 4_000;
export const CLOUDFLARE_GROUNDED_LOOKUP_TIMEOUT_MS = 6_000;

const GROUNDED_PROVIDERS = Object.freeze({
  google_cloud_agent_search: "Google Cloud Agent Search",
  cloudflare_ai_search: "Cloudflare AI Search",
});
const GROUNDED_PROVIDER_LABELS = new Set(Object.values(GROUNDED_PROVIDERS));
const GROUNDED_SOURCE_HOSTS = new Set([
  "gptmarketplus.com",
  "www.gptmarketplus.com",
  "agentid.services",
  "www.agentid.services",
]);
const GROUNDED_PROVIDER_FAILURE_CODES = new Set([
  "answer_not_succeeded",
  "auth_configuration_invalid",
  "invalid_response_shape",
  "missing_answer",
  "missing_provider",
  "missing_valid_source",
  "provider_error",
  "provider_unavailable",
  "timeout",
  "upstream_http_error",
]);

const SITE_CONTENT_LAST_MODIFIED = "2026-08-28";

// Keep the public scope-request catalog server-authoritative. The software-build
// index is rendered by the Worker entrypoint, but contact requests are handled
// in this module and must not trust build labels or prices from query strings.
const REQUESTABLE_SOFTWARE_BUILDS = new Map([
  ["ai-software-opportunity-report", { name: "AI Software Opportunity Report", priceLabel: "$24 instant report" }],
  ["lead-response-and-follow-up-automation", { name: "Lead Response and Follow-Up Automation", priceLabel: "$1,499 fixed setup" }],
  ["paid-reporting-dashboard-builder", { name: "Paid Reporting Dashboard Builder", priceLabel: "$1,999 fixed setup" }],
  ["ai-content-operations-planner", { name: "AI Content Operations Planner", priceLabel: "$790 fixed setup" }],
  ["internal-workflow-automation-console", { name: "Internal Workflow Automation Console", priceLabel: "$1,250 fixed setup" }],
  ["public-data-monitor-and-alert-service", { name: "Public Data Monitor and Alert Service", priceLabel: "$990 fixed setup" }],
]);

const BUILD_STAGES = [
  "purchase_received",
  "onboarding_needed",
  "blueprint_generated",
  "build_in_progress",
  "integration_setup",
  "testing",
  "client_review",
  "launch_ready",
  "live",
  "optimization",
];

const NAV_LINKS = [
  { path: "/", label: "Home" },
  { path: "/products", label: "Products" },
  { path: "/services", label: "Services" },
  { path: "/ai-agents", label: "AI Agents" },
  { path: "/use-cases", label: "Use Cases" },
  { path: "/resources", label: "Resources" },
  { path: "/pricing", label: "Pricing" },
  { path: "/about", label: "About", optional: true },
  { path: "/faq", label: "FAQ", optional: true },
  { path: "/contact", label: "Contact" },
];

const SERVICE_CARDS = [
  {
    title: "Custom Website AI Agent",
    description:
      "An AI assistant installed on your website to answer questions, qualify leads, collect contact information, and push visitors toward booking or contacting you.",
  },
  {
    title: "Lead Capture and Follow-Up Agent",
    description:
      "Automatically collects leads, scores them, sends follow-up messages, and alerts your team.",
  },
  {
    title: "Customer Support Agent",
    description:
      "Answers common customer questions, explains services, routes issues, and reduces repetitive calls or messages.",
  },
  {
    title: "Business Operations Agent",
    description:
      "Helps manage tasks, work orders, schedules, reminders, inventory, documents, and internal processes.",
  },
  {
    title: "Sales Assistant Agent",
    description:
      "Helps turn visitors into prospects with guided questions, objection handling, service recommendations, and consultation booking.",
  },
  {
    title: "AI Automation Setup",
    description:
      "Connect forms, emails, calendars, sheets, CRMs, task boards, and business tools into one automated workflow.",
  },
  {
    title: "AI Website Buildout",
    description:
      "Builds or upgrades a business website with AI lead capture, SEO structure, analytics, and conversion-focused copy.",
  },
  {
    title: "Ongoing AI Agent Management",
    description:
      "Maintains, improves, monitors, and updates AI agents so they keep working as the business changes.",
  },
];

const AGENT_TYPES = [
  {
    slug: "website-sales-agent",
    title: "Website Sales Agent",
    whatItDoes:
      "Greets visitors, answers approved questions, recommends the right service, and moves serious buyers toward a call or quote.",
    whoItIsFor: "Businesses that want more conversions from their website traffic.",
    benefit: "Turns passive traffic into qualified opportunities.",
    workflow:
      "Visitor opens chat, gets greeted, answers qualifying questions, receives the best package recommendation, and is routed to booking or quote request.",
    request: "Request This Agent",
  },
  {
    slug: "receptionist-agent",
    title: "Receptionist Agent",
    whatItDoes:
      "Handles first-contact questions, routes requests, captures contact details, and keeps the front desk from getting overloaded.",
    whoItIsFor: "Businesses with steady phone, chat, or form inquiries.",
    benefit: "Reduces missed calls and slow responses.",
    workflow:
      "Visitor asks for help, the agent asks for the service need, collects contact info, and sends a summary to staff.",
    request: "Request This Agent",
  },
  {
    slug: "appointment-booking-agent",
    title: "Appointment Booking Agent",
    whatItDoes:
      "Checks availability, gathers the reason for the appointment, confirms contact details, and pushes the request into a calendar flow.",
    whoItIsFor: "Service businesses, clinics, and consultancies that rely on appointments.",
    benefit: "Improves booking rates and reduces back-and-forth.",
    workflow:
      "User asks to book, the agent qualifies the request, captures preferred time, and routes to booking confirmation or calendar integration.",
    request: "Request This Agent",
  },
  {
    slug: "follow-up-agent",
    title: "Follow-Up Agent",
    whatItDoes:
      "Keeps leads warm with timely follow-up and handoff notifications when the visitor leaves before booking.",
    whoItIsFor: "Teams that lose deals because follow-up happens too late.",
    benefit: "Prevents leads from going cold.",
    workflow:
      "Lead submits details, the system tags the lead, creates a summary, and queues a follow-up sequence with consent controls.",
    request: "Request This Agent",
  },
  {
    slug: "estimate-intake-agent",
    title: "Estimate Intake Agent",
    whatItDoes:
      "Collects job scope, location, urgency, photos, and contact details before the owner replies.",
    whoItIsFor: "Contractors and field service businesses.",
    benefit: "Captures better job information on the first try.",
    workflow:
      "Homeowner describes the job, the agent asks for scope, property details, photos, and timeline, then sends the intake summary.",
    request: "Request This Agent",
  },
  {
    slug: "faq-agent",
    title: "FAQ Agent",
    whatItDoes:
      "Answers common questions, explains services, and keeps repetitive inquiries from consuming the team.",
    whoItIsFor: "Businesses with recurring pre-sale or support questions.",
    benefit: "Saves time while keeping customers informed.",
    workflow:
      "Visitor asks a question, the agent responds from approved material, and offers the next best action if the question turns into a lead.",
    request: "Request This Agent",
  },
  {
    slug: "work-order-agent",
    title: "Work Order Agent",
    whatItDoes:
      "Turns requests into structured tasks, work orders, and internal updates.",
    whoItIsFor: "Facility management and operations teams.",
    benefit: "Keeps work from getting lost in messages.",
    workflow:
      "Employee submits a request, the agent captures the details, creates a summary, and routes it to the right team.",
    request: "Request This Agent",
  },
  {
    slug: "document-assistant",
    title: "Document Assistant",
    whatItDoes:
      "Summarizes documents, extracts key details, and helps teams find the next step faster.",
    whoItIsFor: "Teams that handle proposals, policies, SOPs, and client docs.",
    benefit: "Reduces time spent reading and reformatting information.",
    workflow:
      "User uploads or links a document, the assistant summarizes it, and returns action items and suggested replies.",
    request: "Request This Agent",
  },
  {
    slug: "employee-training-agent",
    title: "Employee Training Agent",
    whatItDoes:
      "Guides staff through approved procedures and answers internal process questions.",
    whoItIsFor: "Teams that need consistent process training.",
    benefit: "Makes onboarding and SOP lookup faster.",
    workflow:
      "Employee asks how to do something, the agent returns approved instructions and links the right SOP or checklist.",
    request: "Request This Agent",
  },
  {
    slug: "customer-service-agent",
    title: "Customer Service Agent",
    whatItDoes:
      "Answers customer questions, explains policies, and routes unresolved issues to a human.",
    whoItIsFor: "Businesses with recurring support demand.",
    benefit: "Improves response time without sacrificing handoff quality.",
    workflow:
      "Customer asks for help, the agent searches approved information, responds, and escalates if the issue is sensitive or unclear.",
    request: "Request This Agent",
  },
  {
    slug: "crm-update-agent",
    title: "CRM Update Agent",
    whatItDoes:
      "Turns captured lead data into structured CRM updates and task records.",
    whoItIsFor: "Businesses that rely on clean CRM data.",
    benefit: "Cuts down on duplicate data entry.",
    workflow:
      "Lead submits a form or chat, the agent normalizes the details, and pushes them into the CRM workflow.",
    request: "Request This Agent",
  },
  {
    slug: "review-request-agent",
    title: "Review Request Agent",
    whatItDoes:
      "Asks satisfied customers for reviews after work is completed.",
    whoItIsFor: "Businesses that depend on local reputation and referrals.",
    benefit: "Creates a repeatable review generation system.",
    workflow:
      "A job is marked complete, the agent checks consent rules, and sends the right review request at the right time.",
    request: "Request This Agent",
  },
  {
    slug: "local-business-growth-agent",
    title: "Local Business Growth Agent",
    whatItDoes:
      "Combines lead capture, booking, follow-up, and review requests into one growth system.",
    whoItIsFor: "Local companies that want a single business-focused automation layer.",
    benefit: "Connects the full customer journey.",
    workflow:
      "Visitor arrives, the agent qualifies the need, routes the request, follows up, and asks for a review after the job closes.",
    request: "Request This Agent",
  },
];

const BUSINESS_RECOMMENDATIONS = [
  {
    match: "contractor",
    agentType: "Job Intake and Estimate Agent",
    package: "Growth Agent System",
  },
  {
    match: "real estate",
    agentType: "Buyer/Seller Lead Agent",
    package: "Growth Agent System",
  },
  {
    match: "medical",
    agentType: "Non-Medical Office Support Agent",
    package: "Growth Agent System",
  },
  {
    match: "senior-care",
    agentType: "Non-Medical Office Support Agent",
    package: "Growth Agent System",
  },
  {
    match: "law",
    agentType: "Legal Intake Routing Agent",
    package: "Growth Agent System",
  },
  {
    match: "ecommerce",
    agentType: "Product Recommendation and Support Agent",
    package: "Growth Agent System",
  },
  {
    match: "local service",
    agentType: "Lead Capture and Booking Agent",
    package: "Growth Agent System",
  },
  {
    match: "agency",
    agentType: "Client Intake and Qualification Agent",
    package: "Growth Agent System",
  },
  {
    match: "operations",
    agentType: "Operations Assistant Agent",
    package: "Business Automation Suite",
  },
];

const FAQ_ITEMS = [
  {
    question: "What is an AI agent?",
    answer:
      "An AI agent is a trained workflow assistant that can answer approved questions, collect information, follow rules, and move a task or lead to the next step.",
  },
  {
    question: "Is this just a chatbot?",
    answer:
      "No. A chatbot usually answers questions. An AI agent can follow a workflow, collect information, qualify leads, create summaries, trigger automations, and help move a customer or task to the next step.",
  },
  {
    question: "Can it connect to my website?",
    answer:
      "Yes. We can install the agent on your website and connect it to forms, booking flows, and lead capture paths.",
  },
  {
    question: "Can it connect to my CRM?",
    answer:
      "Yes. We can design the workflow so the agent sends structured lead data into your CRM or into a CRM-ready webhook.",
  },
  {
    question: "Can it answer customer questions?",
    answer:
      "Yes, as long as the answers come from approved business information, FAQs, scripts, or documents you provide.",
  },
  {
    question: "Can it book appointments?",
    answer:
      "Yes. We can connect the agent to your booking flow or build a booking-intake workflow that captures the right details first.",
  },
  {
    question: "How much does it cost?",
    answer:
      "Starter Agent setups start at $497, Growth Agent Systems start at $1,497, and Business Automation Suites start at $3,500. Final pricing depends on complexity, integrations, data sources, and compliance requirements.",
  },
  {
    question: "How long does setup take?",
    answer:
      "Simple setups can move quickly. More advanced workflows take longer because we map the process, configure integrations, and test the handoff.",
  },
  {
    question: "Do I need technical knowledge?",
    answer:
      "No. We design the workflow around your business and guide you through onboarding.",
  },
  {
    question: "Can you maintain it for me?",
    answer:
      "Yes. Ongoing support plans are available if you want us to monitor, improve, and update the system after launch.",
  },
  {
    question: "Is customer data secure?",
    answer:
      "We use secure environment variables, server-side validation, and clear consent language. We do not promise compliance that has not been implemented.",
  },
  {
    question: "Can this replace employees?",
    answer:
      "It is better to think of it as support, not replacement. The agent handles repetitive intake, questions, routing, and follow-up so people can focus on higher-value work.",
  },
  {
    question: "What businesses is this best for?",
    answer:
      "It is best for businesses with recurring questions, lead capture needs, booking flows, admin work, or internal process bottlenecks.",
  },
];

const PRICING_TIERS = [
  {
    id: "starter_agent",
    name: "Starter Agent",
    startingAt: 49700,
    summary:
      "For small businesses that need a basic website chatbot or lead capture assistant.",
    includes: [
      "Basic AI website agent",
      "Lead capture form",
      "FAQ training",
      "Contact routing",
      "Basic analytics",
      "1 revision round",
    ],
    cta: "Start Starter Agent",
  },
  {
    id: "growth_agent_system",
    name: "Growth Agent System",
    startingAt: 149700,
    summary:
      "For businesses that want lead capture, follow-up, and workflow automation.",
    includes: [
      "Custom AI agent",
      "Website integration",
      "Lead qualification flow",
      "Email or CRM handoff",
      "Follow-up automation",
      "Analytics events",
      "2 revision rounds",
      "Basic training documentation",
    ],
    cta: "Start Growth Agent System",
  },
  {
    id: "business_automation_suite",
    name: "Business Automation Suite",
    startingAt: 350000,
    summary:
      "For companies that want multiple agents and internal automations.",
    includes: [
      "Multiple AI agents",
      "Website and workflow integration",
      "CRM/calendar/email/task automation",
      "Admin dashboard or reporting",
      "Staff workflow design",
      "Ongoing optimization plan",
      "Priority support",
    ],
    cta: "Start Business Automation Suite",
  },
];

const MONTHLY_SUPPORT = [
  {
    id: "basic_monitoring",
    name: "Basic Monitoring",
    price: 9900,
    summary: "Light monitoring and issue review for a single agent.",
  },
  {
    id: "growth_support",
    name: "Growth Support",
    price: 29900,
    summary: "Monitoring, minor improvements, and monthly workflow review.",
  },
  {
    id: "managed_ai_operations",
    name: "Managed AI Operations",
    price: 75000,
    summary: "Hands-on support for teams that want the system managed for them.",
  },
];

const SPONSOR_SUBSCRIPTIONS = [
  {
    id: "cpc_sponsor_pilot",
    name: "PayPal CPC Sponsor Pilot",
    price: 5000,
    cpcCents: 200,
    clickCap: 25,
    durationDays: 30,
    mode: "invoice",
    summary: "A reviewed campaign at $2 per server-validated unique outbound click, capped at 25 clicks. Impressions, known bots, and same-visitor duplicates within 24 hours do not consume credit.",
    placement: "Validated CPC sponsor placement",
  },
  {
    id: "sponsor_starter_monthly",
    name: "Sponsor Starter",
    price: 4900,
    summary: "A reviewed 30-day sponsor placement across the GPTMarketPlus dashboard and sponsor directory.",
    placement: "Dashboard sponsor slot",
  },
  {
    id: "featured_tool_monthly",
    name: "Featured AI Tool",
    price: 9900,
    summary: "A reviewed 30-day featured placement for an AI, automation, or small-business product across buyer-intent pages.",
    placement: "Featured tool placement",
  },
  {
    id: "growth_partner_monthly",
    name: "Growth Partner",
    price: 14900,
    summary: "A reviewed 30-day priority placement with dashboard visibility, partner mentions, and lead-follow-up content.",
    placement: "Priority partner placement",
  },
];

function sponsorPlanPriceLabel(plan) {
  if (plan.mode === "invoice" && plan.cpcCents && plan.clickCap) {
    return `$${(Number(plan.cpcCents) / 100).toFixed(2)} / validated click · $${(Number(plan.price) / 100).toFixed(2)} campaign cap`;
  }
  return `${moneyWithCents(plan.price)} / 30 days`;
}

function sponsorPlanBillingLabel(plan) {
  if (plan.mode === "invoice") {
    return "One-time PayPal invoice after written approval. The approved advertiser receives a private payment and delivery portal. This pilot does not auto-renew.";
  }
  return "Public subscription checkout is unavailable. After written placement, renewal, and cancellation terms are accepted, the approved recipient receives a private approval-scoped PayPal subscription link.";
}

function sponsorPlanCtaLabel(plan) {
  return plan.mode === "invoice"
    ? "Apply for the PayPal CPC pilot"
    : "Apply for PayPal subscription review";
}

const DIGITAL_PRODUCTS = [
  {
    id: "ai_agent_launch_kit",
    name: "AI Agent Launch Kit",
    price: 2900,
    packageTier: "digital_product",
    checkoutType: "digital_product",
    delivery: "secure_download",
    summary: "A guided workspace that turns your business inputs into a usable AI agent starter system, with a launch setup brief, prompt, workflow map, lead intake, follow-up sequence, scenario-based QA checklist, and 30-day scorecard.",
    includes: [
      "First workflow brief and completion definition",
      "Business-specific starter system prompt",
      "Lead-intake, consent, and human-handoff field plan",
      "Follow-up message sequence with opt-out rules",
      "Launch setup brief, QA, and failure tests",
      "30-day performance scorecard",
      "Private workspace with copy and download actions",
    ],
  },
  {
    id: "auto_dropshipping_agent_team",
    name: "Auto Dropshipping Agent Team",
    price: 4900,
    packageTier: "digital_product",
    checkoutType: "digital_product",
    delivery: "dropshipping_workspace",
    summary: "A private operations workspace that turns your store brief and product candidates into supplier checks, landed-cost and margin scenarios, reviewable listing drafts, inventory and price monitoring rules, customer-support drafts, and a human approval queue.",
    includes: [
      "Product Scout candidate organizer",
      "Supplier Risk Checker and evidence checklist",
      "Landed-cost, fee, profit, and margin scenarios",
      "Reviewable listing titles, bullets, and claim notes",
      "Inventory and price monitoring thresholds",
      "Customer-support drafts and escalation rules",
      "Human approval queue for every operational action",
      "Private workspace with copy and download actions",
    ],
  },
  {
    id: "local_lead_follow_up_agent_team",
    name: "Local Lead Follow-Up Agent Team",
    price: 4900,
    packageTier: "digital_product",
    checkoutType: "digital_product",
    delivery: "agent_team_workspace",
    summary: "A private lead-operations workspace that turns your offer, qualification rules, consent basis, CRM fields, and handoff policy into reviewable intake rules, follow-up drafts, sequencing, and a measurement scorecard.",
    includes: [
      "Lead intake and CRM-ready field plan",
      "Qualification criteria and review rubric",
      "Consent-aware follow-up sequence drafts",
      "Human handoff and escalation rules",
      "Owner review queue before any message is sent",
      "Lead-response performance scorecard",
      "Private workspace with copy and download actions",
    ],
  },
  {
    id: "content_seo_agent_team",
    name: "Content & SEO Agent Team",
    price: 3900,
    packageTier: "digital_product",
    checkoutType: "digital_product",
    delivery: "agent_team_workspace",
    summary: "A private content-operations workspace that turns your audience, offer, topics, evidence, and existing pages into topic maps, reviewable briefs, internal-link suggestions, claims checks, and a publishing queue.",
    includes: [
      "Audience, intent, and topic-map organizer",
      "Reviewable content brief templates",
      "Internal-link suggestion queue",
      "Claims, evidence, and quality checklist",
      "Human publishing approval queue",
      "Content measurement plan without ranking promises",
      "Private workspace with copy and download actions",
    ],
  },
  {
    id: "ecommerce_support_agent_team",
    name: "Ecommerce Support Agent Team",
    price: 3900,
    packageTier: "digital_product",
    checkoutType: "digital_product",
    delivery: "agent_team_workspace",
    summary: "A private support-operations workspace that turns your store policies, verified order sources, common issues, and escalation rules into reviewable macros for order status, delays, returns, and sensitive cases.",
    includes: [
      "Support intake and routing matrix",
      "Verified order-status response drafts",
      "Delay and exception response drafts",
      "Return and refund-policy review prompts",
      "Sensitive-case escalation matrix",
      "Human approval queue before messages or refunds",
      "Private workspace with copy and download actions",
    ],
  },
];

const CUEKEEPER_X402_PRODUCT = {
  id: "cuekeeper_agent_foundry_release",
  name: "CueKeeper",
  priceLabel: "$1 USDC",
  checkoutUrl: "https://score.agentid.life/cuekeeper?utm_source=gptmarketplus.com&utm_medium=owned&utm_campaign=agent_foundry_release&utm_content=product_catalog",
  summary: "A local Python toolkit that converts SRT and WebVTT subtitles into timestamp-preserving transcripts with deterministic JSON quality reports.",
  includes: [
    "Local CLI and browser interface",
    "Timestamp-preserving transcript output",
    "Deterministic quality and failure reports",
  ],
  limitation: "This separate x402 checkout requires a Base-compatible wallet with USDC. Review the live preview, release hash, and payment terms before signing.",
  trackingLabel: "Products CueKeeper x402",
  actionLabel: "View the $1 CueKeeper release",
};

const SUPABASE_RECOVERY_X402_PRODUCT = {
  id: "supabase_recovery_agent_foundry_release",
  name: "Supabase Recovery Evidence Agent",
  priceLabel: "$1 USDC",
  checkoutUrl: "https://score.agentid.life/supabase-recovery?utm_source=gptmarketplus.com&utm_medium=owned&utm_campaign=agent_foundry_release&utm_content=product_catalog",
  summary: "A local, credential-free Python agent that turns already-redacted Supabase incident evidence into a source-linked timeline, contradiction matrix, safe checklist, and support-ready draft.",
  includes: [
    "Deterministic JSON and Markdown packet",
    "Secret-pattern rejection and local-only processing",
    "Source, sample input, and 11 tests",
  ],
  limitation: "Evidence synthesis only: it does not access Supabase, repair a project, determine root cause, or contact support. Review and redact every output before sharing.",
  trackingLabel: "Products Supabase Recovery x402",
  actionLabel: "View the $1 recovery agent",
};

const AGENT_FOUNDRY_X402_PRODUCTS = [
  CUEKEEPER_X402_PRODUCT,
  SUPABASE_RECOVERY_X402_PRODUCT,
];

const DROPSHIPPING_PRODUCT_ID = "auto_dropshipping_agent_team";
const DROPSHIPPING_PRODUCT = DIGITAL_PRODUCTS.find((product) => product.id === DROPSHIPPING_PRODUCT_ID);
const AGENT_TEAM_WORKSPACE_PRODUCT_IDS = new Set([
  "local_lead_follow_up_agent_team",
  "content_seo_agent_team",
  "ecommerce_support_agent_team",
]);
const DROPSHIPPING_AGENT_ROLES = [
  ["01", "Product Scout", "Organizes candidates around the niche, customer, marketplace, budget, and evidence you provide."],
  ["02", "Supplier Risk Checker", "Creates a verification queue for documentation, fulfillment, returns, inventory, and supplier follow-up."],
  ["03", "Margin Analyst", "Calculates landed cost, marketplace fees, estimated profit, and scenario margin for each candidate."],
  ["04", "Listing Builder", "Prepares reviewable titles, positioning bullets, and explicit claim checks without publishing anything."],
  ["05", "Inventory & Price Watcher", "Defines stock, cost, delivery-time, and margin thresholds that should trigger a human review."],
  ["06", "Customer Support Draft Agent", "Drafts order-status, delay, return, and escalation replies for a person to approve and send."],
];

const AGENT_TEAM_WORKSPACE_DEFINITIONS = {
  local_lead_follow_up_agent_team: {
    slug: "local-lead-follow-up",
    eyebrow: "Private lead operations workspace",
    title: "Run your Local Lead Follow-Up Agent Team",
    description: "Turn your offer, lead sources, consent basis, qualification rules, and handoff policy into a reviewable lead-response operating pack. The workspace drafts; a person decides what is sent.",
    filename: "GPTMarketPlus-Local-Lead-Follow-Up-Agent-Team-Pack.txt",
    requiredFields: ["businessName", "mainOffer", "idealLead", "qualificationCriteria", "consentBasis", "approvalOwner"],
    summaryFields: [["businessName", "Business"], ["mainOffer", "Offer"], ["followUpChannel", "Channel"], ["approvalOwner", "Approval owner"]],
    fields: [
      ["businessName", "Business name", "text", "Your business or project name"],
      ["mainOffer", "Primary offer", "textarea", "What you offer, typical price range, service area, and the problem it addresses"],
      ["idealLead", "Best-fit lead", "textarea", "Who is a good fit, location or service constraints, urgency, budget, and exclusions"],
      ["leadSource", "Lead sources", "text", "Website form, phone, referral, directory, event, or paid campaign"],
      ["qualificationCriteria", "Qualification criteria", "textarea", "Required fit signals, disqualifiers, questions, and the evidence a person should review"],
      ["consentBasis", "Consent and contact basis", "textarea", "How consent is collected, what channel is authorized, opt-out wording, and any local rules to verify"],
      ["followUpChannel", "Approved follow-up channels", "text", "Email, phone-call task, or SMS only where valid consent exists"],
      ["followUpCadence", "Follow-up cadence", "textarea", "For example: immediate acknowledgment, next-business-day check-in, then two useful reminders over 7 days"],
      ["crmFields", "CRM-ready fields", "textarea", "Name, contact method, consent source/time, service requested, location, urgency, fit notes, owner, and status"],
      ["handoffRules", "Human handoff rules", "textarea", "Which leads need immediate owner review, scheduling, a quote, sensitive-case handling, or no further contact"],
      ["successMeasures", "Scorecard measures", "textarea", "Response time, qualified rate, booked rate, opt-out rate, handoff time, and owner-reviewed outcome"],
      ["tone", "Draft tone", "text", "Helpful, concise, specific, and free of pressure or unsupported promises"],
      ["approvalOwner", "Human approval owner", "text", "The person who reviews consent, fit, drafts, scheduling, and final outreach"],
    ],
    example: {
      businessName: "Northside Home Services",
      mainOffer: "Residential HVAC maintenance visits in the north metro area. Typical diagnostic visit starts at $129; final scope requires a technician review.",
      idealLead: "Homeowners in the north metro service area requesting maintenance or a repair assessment. Emergency gas or safety concerns require an immediate phone escalation.",
      leadSource: "Website estimate request and consented phone inquiries",
      qualificationCriteria: "Confirm service address, requested service, property type, timing, and safe callback window. Do not quote repairs or diagnose equipment from a form submission.",
      consentBasis: "The website form includes separate consent for email or SMS follow-up and records timestamp, source page, and opt-out preference. Verify applicable messaging rules before use.",
      followUpChannel: "Email by default; SMS only with recorded consent",
      followUpCadence: "Acknowledgment after review, one next-business-day follow-up, then two useful reminders over seven days unless the lead opts out or responds.",
      crmFields: "Name, email, phone, service address, service requested, consent channel, consent timestamp, urgency, qualification notes, owner, status, and next review date",
      handoffRules: "Escalate safety concerns, angry contacts, accessibility requests, price disputes, legal threats, and anyone asking for an unsupported promise. A person approves scheduling and quotes.",
      successMeasures: "Median reviewed response time, qualified rate, booked rate, opt-out rate, escalation time, and owner-confirmed outcome",
      tone: "Neighborly, concise, and useful; no pressure, diagnosis, or guaranteed arrival times",
      approvalOwner: "Service manager",
    },
    roles: [
      ["Intake Mapper", (v) => `Organizes ${v.leadSource || "approved lead sources"} into the CRM-ready field set: ${v.crmFields || "add the fields your team can reliably maintain"}.`],
      ["Qualification Planner", (v) => `Applies this review rubric without rejecting leads automatically: ${v.qualificationCriteria || "add fit signals, disqualifiers, and review questions"}.`],
      ["Consent Guard", (v) => `Requires a person to confirm channel permission and opt-out handling: ${v.consentBasis || "document the consent source and local rules before outreach"}.`],
      ["Follow-Up Drafter", (v) => `Prepares reviewable ${v.followUpChannel || "follow-up"} drafts using this cadence: ${v.followUpCadence || "add a bounded cadence"}.`],
      ["Handoff Coordinator", (v) => `Routes sensitive or qualified leads to ${v.approvalOwner || "the assigned owner"}: ${v.handoffRules || "add handoff and escalation rules"}.`],
      ["Scorecard Analyst", (v) => `Tracks outcomes without claiming attribution: ${v.successMeasures || "response time, qualification, booked outcome, opt-outs, and escalations"}.`],
    ],
    generatedSections: (v) => [
      ["INTAKE AND QUALIFICATION PLAN", `Lead sources: ${v.leadSource || "Not specified"}\nBest-fit lead: ${v.idealLead || "Not specified"}\nQualification review: ${v.qualificationCriteria || "Add review criteria before use."}\nCRM fields: ${v.crmFields || "Add the fields your team will maintain."}`],
      ["CONSENT AND CONTACT CHECK", `Approved channel: ${v.followUpChannel || "Not specified"}\nConsent basis: ${v.consentBasis || "Not specified - do not contact a lead until permission and applicable rules are verified."}\nEvery draft must include the applicable identity, preference, and opt-out handling.`],
      ["REVIEWABLE FOLLOW-UP DRAFTS", `Acknowledgment draft:\nHi [NAME] - thanks for contacting ${v.businessName || "our team"} about [REQUEST]. A person is reviewing the details you provided. We will reply through [APPROVED CHANNEL] after confirming fit and next steps.\n\nUseful follow-up draft:\nHi [NAME] - following up on your request about ${v.mainOffer || "our service"}. If you still want help, reply with [MISSING QUALIFICATION DETAIL]. A person will review the response before scheduling, pricing, or making a commitment.\n\nCadence: ${v.followUpCadence || "Add a bounded cadence and stop conditions."}\nTone: ${v.tone || "Helpful and specific."}`],
      ["HUMAN HANDOFF AND SCORECARD", `Handoff rules: ${v.handoffRules || "Add escalation and owner-review rules."}\nApproval owner: ${v.approvalOwner || "Assign an owner"}\nMeasures: ${v.successMeasures || "Track reviewed response time, qualified rate, booked outcome, opt-outs, and escalations."}`],
    ],
  },
  content_seo_agent_team: {
    slug: "content-seo",
    eyebrow: "Private content operations workspace",
    title: "Run your Content & SEO Agent Team",
    description: "Turn your audience, offer, topic priorities, evidence, and existing pages into a reviewable topic map, brief queue, internal-link plan, and publishing checklist.",
    filename: "GPTMarketPlus-Content-SEO-Agent-Team-Pack.txt",
    requiredFields: ["brandName", "mainOffer", "targetAudience", "priorityTopics", "proofSources", "approvalOwner"],
    summaryFields: [["brandName", "Brand"], ["targetAudience", "Audience"], ["publishingCadence", "Cadence"], ["approvalOwner", "Approval owner"]],
    fields: [
      ["brandName", "Brand or site name", "text", "Your business, publication, or website"],
      ["mainOffer", "Primary offer and conversion goal", "textarea", "What the business offers and the useful next action content may support"],
      ["targetAudience", "Target audience", "textarea", "Who they are, what decision they are making, and what they already know"],
      ["priorityTopics", "Priority topics", "textarea", "One topic or customer question per line"],
      ["searchIntent", "Search intent and journey notes", "textarea", "Informational, comparison, local, transactional, or support intent and the next useful step"],
      ["proofSources", "Approved evidence sources", "textarea", "First-party data, product documentation, interviews, policies, and authoritative sources that writers may cite"],
      ["existingPages", "Existing pages for internal links", "textarea", "One page title and URL path per line; include only pages that really exist"],
      ["brandVoice", "Brand voice", "text", "Clear, practical, direct, and specific"],
      ["publishingCadence", "Review and publishing cadence", "text", "For example: two reviewed briefs and one approved page per week"],
      ["prohibitedClaims", "Claims and topics to avoid", "textarea", "Unsupported statistics, guarantees, copied content, regulated advice, invented experience, or sensitive claims"],
      ["callToAction", "Approved call to action", "text", "The honest next step readers may take"],
      ["approvalOwner", "Human approval owner", "text", "The person responsible for evidence, originality, links, claims, and publication"],
    ],
    example: {
      brandName: "Northside Home Services",
      mainOffer: "Residential HVAC maintenance and repair assessments in the north metro. Content should help homeowners decide when to inspect, maintain, or request a technician review.",
      targetAudience: "Homeowners comparing maintenance options, diagnosing non-emergency warning signs, or preparing for seasonal service",
      priorityTopics: "What an HVAC maintenance visit includes\nWhen a noisy system needs professional inspection\nRepair versus replacement questions to ask\nSeasonal filter and airflow checklist",
      searchIntent: "Start with useful informational answers, connect comparison questions to transparent service scope, and reserve booking prompts for readers who need a technician review.",
      proofSources: "Published service scope, manufacturer documentation, technician-reviewed notes, current refund and scheduling policies, and cited government energy guidance where relevant",
      existingPages: "HVAC maintenance service | /services/hvac-maintenance\nService area | /service-area\nContact | /contact\nRefund policy | /refund-policy",
      brandVoice: "Clear, reassuring, practical, and careful about safety boundaries",
      publishingCadence: "Two reviewed briefs and one human-approved page per week",
      prohibitedClaims: "No guaranteed savings, rankings, lifespan, diagnosis, safety outcome, invented statistics, or copied competitor language",
      callToAction: "Request a technician-reviewed service assessment",
      approvalOwner: "Marketing manager with technician review",
    },
    roles: [
      ["Audience & Intent Analyst", (v) => `Frames content for ${v.targetAudience || "the defined audience"} using these journey notes: ${v.searchIntent || "add the reader intent and next useful step"}.`],
      ["Topic Mapper", (v) => `Organizes the approved topic queue without inventing keyword volumes: ${v.priorityTopics || "add real customer questions"}.`],
      ["Brief Builder", (v) => `Creates reviewable briefs tied to ${v.mainOffer || "the actual offer"} and the approved CTA: ${v.callToAction || "add an honest next action"}.`],
      ["Internal Link Planner", (v) => `Suggests links only from the supplied page inventory: ${v.existingPages || "add existing titles and paths"}.`],
      ["Claims & Quality Reviewer", (v) => `Checks originality and evidence against: ${v.proofSources || "add approved evidence sources"}. Avoid: ${v.prohibitedClaims || "unsupported claims and guarantees"}.`],
      ["Publishing Queue Manager", (v) => `Queues work for ${v.approvalOwner || "a human owner"} using this cadence: ${v.publishingCadence || "add a review cadence"}. It never publishes automatically.`],
    ],
    generatedSections: (v) => [
      ["AUDIENCE AND INTENT MAP", `Audience: ${v.targetAudience || "Not specified"}\nOffer: ${v.mainOffer || "Not specified"}\nJourney notes: ${v.searchIntent || "Not specified"}\nApproved CTA: ${v.callToAction || "Add an honest next action."}`],
      ["TOPIC AND BRIEF QUEUE", `${v.priorityTopics || "Add one real customer question per line."}\n\nBrief pattern for every topic:\n- Reader decision and intent\n- Direct answer and boundaries\n- Evidence needed\n- Useful sections and examples\n- Existing page links\n- Claims requiring review\n- Approved next action`],
      ["INTERNAL LINKS AND EVIDENCE", `Existing page inventory:\n${v.existingPages || "No pages supplied - do not invent destination URLs."}\n\nApproved evidence:\n${v.proofSources || "No sources supplied - require evidence before factual or quantitative claims."}`],
      ["QUALITY AND PUBLISHING QUEUE", `Voice: ${v.brandVoice || "Clear and practical"}\nAvoid: ${v.prohibitedClaims || "Unsupported claims, guarantees, copied content, and invented experience"}\nCadence: ${v.publishingCadence || "Not specified"}\nApproval owner: ${v.approvalOwner || "Assign an owner"}\nNo ranking, traffic, lead, or revenue result is promised.`],
    ],
  },
  ecommerce_support_agent_team: {
    slug: "ecommerce-support",
    eyebrow: "Private support operations workspace",
    title: "Run your Ecommerce Support Agent Team",
    description: "Turn verified order sources, store policies, common issues, and escalation rules into reviewable support macros and a human decision queue.",
    filename: "GPTMarketPlus-Ecommerce-Support-Agent-Team-Pack.txt",
    requiredFields: ["storeName", "commonIssues", "orderStatusSources", "returnPolicy", "approvalOwner"],
    summaryFields: [["storeName", "Store"], ["supportChannels", "Channels"], ["responseWindow", "Response goal"], ["approvalOwner", "Approval owner"]],
    fields: [
      ["storeName", "Store name", "text", "Your store or support team name"],
      ["supportChannels", "Approved support channels", "text", "Email, help desk, marketplace inbox, or another reviewed channel"],
      ["commonIssues", "Common support issues", "textarea", "One per line: order status, address change, delay, damaged item, return request, product question, etc."],
      ["orderStatusSources", "Verified order-status sources", "textarea", "Systems and fields a person must check before a status statement, such as order admin, carrier tracking, and supplier confirmation"],
      ["responseWindow", "Response-time goal", "text", "For example: human-reviewed reply within one business day"],
      ["delayThreshold", "Delay review threshold", "textarea", "When a late order requires carrier review, supplier follow-up, customer options, or manager escalation"],
      ["returnPolicy", "Published return and refund policy", "textarea", "Eligibility window, item condition, exclusions, return authorization, destination, fees, refund timing, and policy URL"],
      ["refundAuthority", "Refund and replacement authority", "textarea", "Who may approve refunds, replacements, credits, exceptions, and maximum amounts"],
      ["escalationRules", "Escalation rules", "textarea", "Chargebacks, threats, safety issues, legal claims, privacy requests, repeat failures, policy exceptions, or vulnerable customers"],
      ["supportTone", "Support tone", "text", "Calm, specific, empathetic, and free of promises that have not been verified"],
      ["approvalOwner", "Human approval owner", "text", "The person responsible for policy exceptions, refunds, replacements, and sensitive messages"],
    ],
    example: {
      storeName: "Organized Desk Store",
      supportChannels: "Email and Shopify inbox",
      commonIssues: "Order-status request\nAddress change before fulfillment\nCarrier delay\nDamaged product\nReturn request\nCompatibility question",
      orderStatusSources: "Shopify order record, current carrier tracking event and timestamp, supplier fulfillment confirmation, and the published delivery estimate shown at purchase",
      responseWindow: "Human-reviewed reply within one business day",
      delayThreshold: "Review when tracking has no new event for three business days, delivery exceeds the published window, or the supplier cannot confirm fulfillment.",
      returnPolicy: "Returns require approval within 30 days of delivery, unused condition unless defective, and the authorized return destination. Refund timing begins after the approved inspection. Policy URL: /refund-policy",
      refundAuthority: "Support may draft options. The store owner approves every refund, replacement, credit, fee waiver, or policy exception.",
      escalationRules: "Escalate chargebacks, threats, safety concerns, legal claims, privacy requests, repeated delivery failure, vulnerable-customer issues, and any conflict between order facts and policy.",
      supportTone: "Calm, concise, empathetic, and precise about what has and has not been verified",
      approvalOwner: "Store owner",
    },
    roles: [
      ["Inquiry Router", (v) => `Sorts the supplied issue categories for human review: ${v.commonIssues || "add common issue types"}.`],
      ["Order Status Draft Agent", (v) => `Requires these sources before stating status: ${v.orderStatusSources || "add order, carrier, and fulfillment sources"}.`],
      ["Delay Response Agent", (v) => `Uses this review threshold without promising a remedy: ${v.delayThreshold || "add the approved delay threshold"}.`],
      ["Returns Draft Agent", (v) => `Drafts from the published policy only: ${v.returnPolicy || "add the actual return and refund policy"}.`],
      ["Policy & Claims Checker", (v) => `Blocks unverified promises and applies this authority boundary: ${v.refundAuthority || "a human approves every financial remedy"}.`],
      ["Escalation Coordinator", (v) => `Routes sensitive cases to ${v.approvalOwner || "the assigned owner"}: ${v.escalationRules || "add escalation rules"}.`],
    ],
    generatedSections: (v) => [
      ["SUPPORT INTAKE AND ROUTING", `Channels: ${v.supportChannels || "Not specified"}\nResponse goal: ${v.responseWindow || "Not specified"}\nIssue categories:\n${v.commonIssues || "Add common support issues."}`],
      ["VERIFIED ORDER-STATUS MACRO", `Hi [NAME] - thanks for checking on order [ORDER]. The latest status verified from [SOURCE] is [STATUS] as of [TIME]. The published delivery estimate is [WINDOW]. A person will review any exception before promising a date, refund, replacement, or credit.\n\nRequired sources:\n${v.orderStatusSources || "Add the systems and fields that must be checked first."}`],
      ["DELAY, RETURN, AND REFUND DRAFTS", `Delay draft:\nHi [NAME] - your order appears to be outside the expected update window. We are reviewing the latest carrier, supplier, and order information. A person will confirm the available options before a remedy is promised.\n\nReturn draft:\nHi [NAME] - we received your return request for order [ORDER]. A person will check eligibility under the published policy before sending authorization or a destination.\n\nPolicy: ${v.returnPolicy || "Not supplied"}\nAuthority: ${v.refundAuthority || "A human must approve all financial actions."}`],
      ["ESCALATION AND APPROVAL MATRIX", `Delay threshold: ${v.delayThreshold || "Not specified"}\nEscalation rules: ${v.escalationRules || "Not specified"}\nApproval owner: ${v.approvalOwner || "Assign an owner"}\nThe workspace never sends a message, changes an order, or issues a refund.`],
    ],
  },
};

const LAUNCH_KIT_FAQS = [
  {
    question: "What do I receive after I buy the $29 Launch Kit?",
    answer: "After PayPal confirms the completed capture, you receive access to a private workspace. Your answers become a launch setup brief, first workflow brief, tailored starter system prompt, lead-intake and consent plan, handoff rules, follow-up messages, scenario-based launch QA tests, and a 30-day scorecard that you can copy or download.",
  },
  {
    question: "Can I use the Launch Kit without hiring GPTMarketPlus?",
    answer: "Yes. The generated starter pack is designed for self-serve use, for handing to your team, or for giving to an implementation partner. Website installation, credentials, custom integrations, production testing, and ongoing support are separate work.",
  },
  {
    question: "Does the Launch Kit guarantee leads, revenue, or savings?",
    answer: "No. It gives you a practical plan and starter materials. Results depend on your traffic, offer, workflow quality, tools, human follow-through, and adoption. Use the scorecard to replace planning assumptions with measured results.",
  },
  {
    question: "How is my Launch Kit workspace protected?",
    answer: "The workspace and downloads require a completed PayPal order plus a separate random access token. Private pages are not indexed or publicly cached. Do not enter passwords, payment details, or regulated personal data into the workspace.",
  },
];

const DEPOSITS = [
  {
    id: "starter_agent_setup_deposit",
    name: "Starter Agent Setup Deposit",
    price: 19700,
    packageId: "starter_agent",
  },
  {
    id: "growth_agent_strategy_deposit",
    name: "Growth Agent Strategy Deposit",
    price: 49700,
    packageId: "growth_agent_system",
  },
  {
    id: "business_automation_consultation_deposit",
    name: "Business Automation Consultation Deposit",
    price: 75000,
    packageId: "business_automation_suite",
  },
];

const CHECKOUT_PRODUCTS = [
  ...PRICING_TIERS.map((tier) => ({
    id: tier.id,
    name: tier.name,
    price: tier.startingAt,
    mode: "payment",
    packageTier: tier.id,
    checkoutType: "setup",
    description: tier.summary,
  })),
  ...DEPOSITS.map((deposit) => ({
    id: deposit.id,
    name: deposit.name,
    price: deposit.price,
    mode: "payment",
    packageTier: deposit.packageId,
    checkoutType: "deposit",
    description: "Secure your build slot with a deposit. Final scope and pricing will be confirmed after your strategy call.",
  })),
  ...MONTHLY_SUPPORT.map((plan) => ({
    id: plan.id,
    name: plan.name,
    price: plan.price,
    mode: "subscription",
    interval: "month",
    packageTier: plan.id,
    checkoutType: "support",
    description: plan.summary,
  })),
  ...SPONSOR_SUBSCRIPTIONS.map((plan) => ({
    id: plan.id,
    name: plan.name,
    price: plan.price,
    mode: plan.mode || "subscription",
    interval: plan.mode === "invoice" ? "campaign" : "month",
    packageTier: plan.id,
    checkoutType: "sponsor",
    description: plan.summary,
  })),
  ...DIGITAL_PRODUCTS.map((product) => ({
    id: product.id,
    name: product.name,
    price: product.price,
    mode: "payment",
    packageTier: product.packageTier,
    checkoutType: product.checkoutType,
    delivery: product.delivery,
    description: product.summary,
  })),
];

export function agentIdOneTimeProducts() {
  return CHECKOUT_PRODUCTS
    .filter((product) => product.mode === "payment")
    .map((product) => ({ ...product }));
}

const LEAD_MAGNET_CHECKLIST = [
  "Answer customer questions faster with a trained website agent.",
  "Capture contact details before leads leave the page.",
  "Route urgent requests to the right person automatically.",
  "Follow up with new leads before they go cold.",
  "Reduce repetitive admin work across forms and inboxes.",
  "Connect the website to CRM, email, calendar, and task tools.",
  "Improve booking rates without adding more manual work.",
  "Create a clean handoff summary for the owner or team.",
  "Add ethical upsell paths only when the business truly needs them.",
  "Launch an AI workflow that actually supports revenue and operations.",
];

const BOOKING_COVERS = [
  "Website lead capture",
  "Repetitive admin tasks",
  "Customer questions",
  "Sales follow-up",
  "CRM or email automation",
  "Best AI agent for the business",
];

const USE_CASES = [
  {
    title: "Contractor Lead Agent",
    description:
      "A visitor asks about a repair. The agent collects job type, location, urgency, photos if available, and contact details. Then it sends the lead to the owner and triggers follow-up.",
  },
  {
    title: "Real Estate Agent Assistant",
    description:
      "The agent answers buyer and seller questions, qualifies leads, collects property details, and books consultations.",
  },
  {
    title: "Facility Operations Agent",
    description:
      "The agent helps staff submit work orders, track tasks, organize maintenance requests, and summarize issues.",
  },
  {
    title: "Medical Office Admin Assistant",
    description:
      "The agent answers non-medical office questions, routes appointment requests, provides office information, and avoids protected health information unless the system is properly compliant.",
  },
  {
    title: "Agency Client Intake Agent",
    description:
      "The agent qualifies new clients, asks budget and service questions, and sends structured summaries to the sales team.",
  },
];

const RESOURCE_PAGES = [
  {
    path: "/guides/supabase-project-recovery-evidence",
    category: "Launch guide",
    title: "Supabase Project Paused or Stuck? Build a Recovery Evidence Packet",
    description: "Organize redacted Supabase billing, dashboard, status, and error evidence into a UTC timeline, contradiction matrix, safe checklist, and support-ready draft.",
    summary: "Follow the official pause or billing path first. When the dashboard, invoice, and service states conflict, preserve timestamps and sources before changing anything or escalating.",
    publishedAt: "2026-08-28",
    updatedAt: "2026-08-28",
    updatedLabel: "August 28, 2026",
    faqKicker: "Recovery boundaries",
    faqTitle: "Supabase recovery evidence FAQ",
    faqDescription: "Separate evidence organization from account access, diagnosis, and repair.",
    faqs: [
      {
        question: "Will an evidence packet unpause or repair my Supabase project?",
        answer: "No. Only the relevant Supabase workflow or support team can change the project state. The packet organizes already-redacted evidence so you can see what is known, what conflicts, and what to verify next.",
      },
      {
        question: "Should I include API keys, passwords, tokens, or connection strings?",
        answer: "No. Redact credentials, secrets, personal information, and unnecessary customer data before using any evidence tool or sharing a support draft.",
      },
      {
        question: "Is every paused project a billing problem?",
        answer: "No. Supabase documents several reasons for restricted or paused states, including Free Plan inactivity and overdue invoices. Use your own dashboard, billing record, error codes, and official documentation to distinguish them.",
      },
    ],
    sections: [
      {
        title: "Identify the documented state before acting",
        body: "Supabase documents different pause and restriction paths. Free Plan inactivity, an overdue invoice, a usage restriction, and a project that appears stuck can require different next steps. Record the exact state shown in the dashboard and the time you observed it instead of assuming a cause.",
        points: [
          "Record the visible organization and project state with sensitive identifiers masked",
          "Capture the invoice or plan state from the official billing page",
          "Record relevant HTTP or dashboard error codes exactly",
          "Check the official status page for a matching platform incident",
        ],
      },
      {
        title: "Build a source-linked UTC timeline",
        body: "Put each event in UTC and retain its source label. A useful packet distinguishes what the dashboard showed, what an invoice showed, what an application request returned, what the public status page reported, and what a person inferred.",
        points: [
          "Normalize timestamps while preserving the original value",
          "Label every observation with its file, page, or message source",
          "Separate observed facts from assumptions and proposed causes",
          "Flag missing times, unclear ownership, and unsupported conclusions",
        ],
      },
      {
        title: "Surface contradictions instead of hiding them",
        body: "A support-ready packet should make conflicting states easy to see. For example, a paid invoice, a paused dashboard state, and an application error can coexist without proving why the project has not recovered.",
        points: [
          "Compare billing, dashboard, application, and platform-status evidence",
          "Preserve exact wording without treating it as a root-cause determination",
          "List which missing observation could resolve each conflict",
          "Avoid repeated configuration changes while the state remains unclear",
        ],
      },
      {
        title: "Use the official recovery path and escalate safely",
        body: "Follow the applicable Supabase instructions for the documented state. Preserve backups where available, verify services one at a time after a state change, and send support a concise packet when official steps do not match what you observe.",
        points: [
          "Use Supabase Studio or billing controls only through your authorized account",
          "Do not paste credentials into an incident summary or support draft",
          "Verify database, Auth, Storage, Realtime, and Functions separately",
          "Ask support to reconcile the specific contradictory observations",
        ],
      },
      {
        title: "Automate organization, not recovery authority",
        body: "The Supabase Recovery Evidence Agent is a local Python utility for already-redacted evidence. It produces deterministic JSON and Markdown, rejects common secret patterns, and makes no network requests. It does not access Supabase, repair a project, determine root cause, or contact support.",
        points: [
          "Local-only processing with no Supabase credentials",
          "Timeline, contradictions, missing evidence, checklist, and escalation draft",
          "Source, sample input, and 11 unit tests included",
          "Operator review and redaction remain required before sharing",
        ],
      },
    ],
    sources: [
      { name: "Supabase Billing FAQ", url: "https://supabase.com/docs/guides/platform/billing-faq" },
      { name: "Supabase Project Pausing", url: "https://supabase.com/docs/guides/platform/free-project-pausing" },
      { name: "Supabase HTTP status codes", url: "https://supabase.com/docs/guides/troubleshooting/http-status-codes" },
      { name: "Supabase restore guidance for long-paused projects", url: "https://supabase.com/docs/guides/troubleshooting/restore-project-after-90-days-pause" },
    ],
    promotion: {
      kicker: "New Agent Foundry release",
      title: "Build the packet locally for $1",
      description: "Download the reviewed Supabase Recovery Evidence Agent source, sample input, and tests after verified x402 settlement on Base.",
      priceLabel: "$1 USDC one-time",
      actionLabel: "Review the $1 recovery agent",
      href: "https://score.agentid.life/supabase-recovery?utm_source=gptmarketplus.com&utm_medium=owned&utm_campaign=supabase_recovery_evidence_launch&utm_content=guide_cta",
      limitation: "Requires a Base-compatible wallet with USDC. Evidence synthesis only; no Supabase access, repair, root-cause determination, or support contact.",
    },
    related: ["/products", "/resources", "/guides/ai-agent-for-small-business"],
  },
  {
    path: "/guides/ai-agent-for-small-business",
    category: "Guide",
    title: "AI Agents for Small Business: Costs, Uses & $29 Kit",
    description: "Compare small-business AI-agent costs and use cases, then map one bounded workflow with the $29 Launch Kit, starter prompt, intake fields, QA, and a 30-day scorecard.",
    summary: "Start with one measurable bottleneck, connect it to a real handoff, and expand only after the first workflow is reliable.",
    publishedAt: "2026-07-30",
    updatedAt: "2026-08-12",
    updatedLabel: "August 12, 2026",
    faqKicker: "Buyer questions",
    faqTitle: "Small-business AI agent FAQ",
    faqDescription: "Use these answers to choose a first workflow, budget conservatively, and keep a person accountable for the result.",
    faqs: [
      {
        question: "What is the best first AI agent for a small business?",
        answer: "Start with a frequent, rules-based workflow that has a clear owner and measurable outcome. Missed-lead response, appointment intake, common pre-sale questions, and CRM handoff are usually easier to test than a broad all-purpose assistant.",
      },
      {
        question: "How should a small business budget for an AI agent?",
        answer: "Separate one-time workflow design, integration, testing, and launch from monthly software, usage, monitoring, and support. Compare the full cost with measured time value and contribution from recovered opportunities, not with gross revenue alone.",
      },
      {
        question: "How long should an AI-agent pilot run?",
        answer: "A 30-day controlled pilot is long enough to capture representative requests for many small-business workflows. Record a baseline first, review failures weekly, and expand only after the agent meets the agreed accuracy, handoff, and outcome targets.",
      },
    ],
    sections: [
      {
        title: "What a business AI agent should actually do",
        body: "A useful agent does more than answer a prompt. It receives a request, follows approved rules, collects structured information, completes a narrow task, and hands the work to a person or system when it reaches a boundary.",
        points: [
          "Answer from approved business information",
          "Capture the details staff need to act",
          "Create a booking, task, CRM record, or summary",
          "Escalate sensitive, unclear, or high-value situations",
        ],
      },
      {
        title: "Choose the first workflow by business impact",
        body: "List the work that repeats every week, then rank each item by frequency, time consumed, revenue impact, and risk. A high-frequency, rules-based task with a clear owner is usually a better first project than a broad all-purpose assistant.",
        points: [
          "Missed-lead response and qualification",
          "Estimate or appointment intake",
          "Common pre-sale questions",
          "Follow-up reminders and internal handoff",
        ],
      },
      {
        title: "What to require before you buy",
        body: "Ask for a written workflow, approved data sources, escalation rules, success metrics, ownership of accounts and data, a test plan, and a clear maintenance scope. Those items matter more than the model name used in a demo.",
        points: [
          "One accountable workflow owner",
          "A measurable baseline and target",
          "A human fallback path",
          "A plan for updating business information",
        ],
      },
      {
        title: "A sensible 30-day rollout",
        body: "Use the first week to map and collect source material, the second to build and connect the workflow, the third to test realistic edge cases, and the fourth to launch with monitoring. Review real conversations before expanding scope.",
        points: [
          "Week 1: workflow map and content intake",
          "Week 2: build and integration",
          "Week 3: testing and staff review",
          "Week 4: controlled launch and measurement",
        ],
      },
      {
        title: "Estimate cost and payback before signing",
        body: "Model one-time setup, monthly software and support, expected usage, staff time saved, and the contribution margin from opportunities the workflow may recover. Use conservative assumptions, then replace estimates with real operating data after the first 30 days.",
        points: [
          "Separate setup cost from recurring cost",
          "Apply gross margin before counting recovered revenue as value",
          "Include monitoring, corrections, and human review",
          "Set a maximum acceptable payback period before launch",
        ],
      },
    ],
    related: ["/tools/ai-automation-roi-calculator", "/guides/ai-lead-follow-up", "/ai-marketing-automation", "/compare/ai-agent-vs-chatbot"],
  },
  {
    path: "/guides/ai-receptionist-cost",
    category: "Cost guide",
    title: "AI Receptionist Pricing (2026): Costs, Plans & First Workflow",
    description: "Compare AI receptionist prices, usage, setup, integrations, and support, then map a bounded first workflow with the $29 Launch Kit before custom implementation.",
    summary: "Published self-service plans in this August 2026 snapshot range from $20 to $500 per month, but included usage, overages, integrations, setup, and support determine the real cost.",
    publishedAt: "2026-07-30",
    updatedAt: "2026-08-07",
    updatedLabel: "August 7, 2026",
    pricingSnapshot: [
      {
        provider: "Frontdesk",
        url: "https://www.myaifrontdesk.com/pricing",
        publishedPrice: "$20 or $99/month; enterprise custom",
        usageModel: "The $99 plan lists 200 voice minutes plus chat, SMS, CRM, and automations.",
      },
      {
        provider: "Dialzara",
        url: "https://dialzara.com/pricing",
        publishedPrice: "From $29/month",
        usageModel: "The entry voice plan lists 60 minutes and $0.48 per overage minute; the vendor says no setup fee.",
      },
      {
        provider: "Goodcall",
        url: "https://www.goodcall.com/pricing",
        publishedPrice: "$79, $129, or $249/month per agent",
        usageModel: "Plans are based on unique customers, with published overage pricing of $0.50 per customer.",
      },
      {
        provider: "Smith.ai",
        url: "https://smith.ai/pricing/ai-receptionist",
        publishedPrice: "$0 base pay-as-you-go; $150, $270, or $500/month plans",
        usageModel: "Published tiers use included calls and per-call overages; custom pricing applies above the listed volumes.",
      },
    ],
    sources: [
      { name: "Frontdesk pricing", url: "https://www.myaifrontdesk.com/pricing" },
      { name: "Dialzara pricing", url: "https://dialzara.com/pricing" },
      { name: "Goodcall pricing", url: "https://www.goodcall.com/pricing" },
      { name: "Smith.ai AI receptionist pricing", url: "https://smith.ai/pricing/ai-receptionist" },
    ],
    faqs: [
      {
        question: "How much does an AI receptionist cost per month?",
        answer: "The published self-service plans checked for this guide range from $20 to $500 per month, plus possible usage overages. Enterprise, multi-location, white-label, and custom-integration work is commonly quote-based.",
      },
      {
        question: "Which fees can make the monthly price misleading?",
        answer: "Check included calls or minutes, per-call or per-minute overages, unique-customer limits, phone numbers, SMS, integrations, setup, monitoring, support, and data-retention charges.",
      },
      {
        question: "Should a business choose the cheapest AI receptionist plan?",
        answer: "Choose the least expensive plan that can complete the required workflow reliably. Booking, CRM updates, human transfer, consent, monitoring, and support can matter more than the advertised base price.",
      },
    ],
    sections: [
      {
        title: "The five cost drivers",
        body: "A website-only intake agent is simpler than a voice receptionist connected to scheduling, payments, and a CRM. Price should reflect the number of channels, the depth of the workflow, integration work, usage volume, and the operational risk of a mistake.",
        points: [
          "Website chat, SMS, email, or voice channels",
          "FAQ-only versus qualification and booking",
          "Calendar, CRM, phone, and payment integrations",
          "Usage volume, monitoring, and regulated-data requirements",
        ],
      },
      {
        title: "One-time setup versus monthly operating cost",
        body: "Setup typically covers discovery, content preparation, workflow design, integration, testing, and launch. Ongoing cost can include model or voice usage, phone numbers, automation tools, monitoring, content updates, and support.",
        points: [
          "Confirm which third-party fees are included",
          "Ask what happens when usage grows",
          "Define how many updates and integrations are covered",
          "Avoid unlimited claims without a written fair-use policy",
        ],
      },
      {
        title: "Compare cost with the current process",
        body: "Do not compare the system only with an employee salary. Compare it with missed opportunities, after-hours gaps, time spent on repeat questions, poor intake quality, and delayed follow-up. Keep human judgment for situations where empathy, negotiation, or risk is high.",
        points: [
          "Measure inquiries and response time before launch",
          "Estimate minutes saved per completed intake",
          "Track qualified leads, bookings, and escalations",
          "Review false answers and abandoned conversations",
        ],
      },
      {
        title: "Questions that protect your budget",
        body: "Request a fixed first-workflow scope and a clear change process. Confirm who owns the phone number, accounts, transcripts, prompts, and integrations. Ask how failures are monitored and how quickly a human can take over.",
        points: [
          "What is included in setup?",
          "Which fees vary with usage?",
          "How is the agent tested?",
          "Can I export my data and move providers?",
        ],
      },
    ],
    related: ["/ai-receptionist-software", "/tools/ai-automation-roi-calculator", "/pricing"],
  },
  {
    path: "/guides/ai-lead-follow-up",
    category: "Playbook",
    title: "AI Lead Follow-Up: 4-Stage Workflow and Scripts",
    description: "Use a practical AI lead follow-up workflow for fast acknowledgment, qualification, reminders, human handoff, consent, scripts, and measurement.",
    summary: "Automation should shorten the wait, preserve context, and tell the team what to do next—not send endless generic messages.",
    publishedAt: "2026-07-30",
    updatedAt: "2026-08-07",
    updatedLabel: "August 7, 2026",
    sections: [
      {
        title: "Stage 1: acknowledge and set expectations",
        body: "Send an immediate confirmation that names the request, explains what happens next, and gives a human contact path. Do not pretend the automated response is a person.",
        points: [
          "Confirm the request was received",
          "State the normal response window",
          "Repeat the most important submitted detail",
          "Offer an urgent or human escalation path",
        ],
      },
      {
        title: "Stage 2: qualify without interrogating",
        body: "Ask only for information that changes the next step. For a service inquiry, that may be location, scope, timing, and preferred contact method. Save answers once so the prospect does not repeat them.",
        points: [
          "Keep the first round short",
          "Explain why a sensitive detail is needed",
          "Do not collect regulated data without the right controls",
          "Stop when the lead asks not to be contacted",
        ],
      },
      {
        title: "Stage 3: route and remind",
        body: "Score urgency and fit using visible rules, assign an owner, and create a reminder. High-intent requests should reach a person quickly. Lower-intent leads can receive a useful resource and a limited follow-up sequence.",
        points: [
          "Define hot, warm, and research-stage signals",
          "Record the owner and next action",
          "Limit frequency and respect consent",
          "End the sequence when the person replies",
        ],
      },
      {
        title: "Measure the whole workflow",
        body: "Track response time, contact rate, qualified-lead rate, booking rate, opt-outs, and staff follow-through. A higher message count is not a success metric. The goal is a faster, clearer path to a useful human conversation.",
        points: [
          "Median time to first useful response",
          "Qualified leads that reach an owner",
          "Bookings or quotes created",
          "Opt-outs, complaints, and wrong-route rate",
        ],
      },
    ],
    related: ["/templates/lead-follow-up-scripts", "/small-business-crm-automation", "/contact"],
  },
  {
    path: "/compare/ai-agent-vs-chatbot",
    category: "Comparison",
    title: "AI Agent vs. Chatbot: Which Does Your Business Need?",
    description: "Compare rules-based chatbots, generative assistants, and workflow agents by capability, risk, integration depth, maintenance, and best use case.",
    summary: "Use the simplest system that can complete the workflow safely. A chatbot may be enough; an agent earns its complexity only when it moves work forward.",
    sections: [
      {
        title: "A chatbot handles conversation",
        body: "A traditional chatbot follows defined branches or retrieves approved answers. It is useful for predictable FAQs, routing, and simple data collection where the path changes very little.",
        points: [
          "Best for stable questions and simple menus",
          "Easy to test when responses are tightly defined",
          "Limited when the request requires multiple systems",
          "Usually lower cost and lower operational risk",
        ],
      },
      {
        title: "An assistant generates flexible responses",
        body: "A generative assistant can interpret varied language and produce more natural explanations. It still needs approved sources, boundaries, and a fallback when it is uncertain.",
        points: [
          "Best for broader language and content retrieval",
          "Needs source control and answer evaluation",
          "Should clearly identify automated responses",
          "Does not automatically become a workflow agent",
        ],
      },
      {
        title: "An agent takes bounded action",
        body: "A workflow agent can call tools, update records, create tasks, schedule events, or trigger a follow-up. Each action adds value and risk, so permissions, validation, logs, and human approval should match the consequence.",
        points: [
          "Best for multi-step work with a clear outcome",
          "Requires integration and error-handling design",
          "Needs logs, permission boundaries, and monitoring",
          "High-impact actions may require human approval",
        ],
      },
      {
        title: "A simple decision rule",
        body: "Choose a chatbot when the goal is to answer or route. Choose an assistant when users need flexible explanations from approved content. Choose an agent when the business needs a bounded action completed and can define what success, failure, and escalation mean.",
        points: [
          "Answer: chatbot",
          "Explain: assistant",
          "Complete a workflow: agent",
          "Combine them only when the business case is clear",
        ],
      },
    ],
    related: ["/guides/ai-agent-for-small-business", "/ai-agents", "/tools/ai-automation-roi-calculator"],
  },
  {
    path: "/industries/contractors-ai-automation",
    category: "Industry guide",
    title: "AI Automation for Contractors: From Missed Call to Estimate",
    description: "A practical automation blueprint for contractors covering after-hours lead capture, job intake, estimate preparation, scheduling, follow-up, and review requests.",
    summary: "The strongest contractor workflow captures complete job details quickly and gets them to the right person without promising a price or schedule the system cannot confirm.",
    sections: [
      {
        title: "Capture the job correctly the first time",
        body: "Collect service type, property location, urgency, a plain-language description, contact preference, and photos when appropriate. Avoid asking homeowners to diagnose the technical problem.",
        points: [
          "Service category and property location",
          "Urgency and safety indicators",
          "Photos or documents when useful",
          "Clear consent for follow-up",
        ],
      },
      {
        title: "Route emergencies and high-value work",
        body: "Use explicit rules for gas smells, active flooding, electrical danger, or other urgent conditions. The agent should provide the approved safety message and escalate rather than improvising technical advice.",
        points: [
          "Approved emergency language",
          "On-call owner or dispatcher notification",
          "Service-area and job-fit check",
          "Complete intake summary in one place",
        ],
      },
      {
        title: "Prepare the estimate handoff",
        body: "Automation can organize measurements, photos, requested work, property details, and schedule preferences. A qualified person should confirm scope, price, availability, and any site-specific risks.",
        points: [
          "Structured estimate request",
          "Missing-information checklist",
          "CRM or job-management record",
          "Human confirmation before commitment",
        ],
      },
      {
        title: "Close the loop after the job",
        body: "Use job status to trigger appointment reminders, arrival updates, invoice follow-up, maintenance reminders, and review requests. Stop or adjust the sequence when there is an unresolved complaint.",
        points: [
          "Appointment and arrival communication",
          "Invoice and quote reminders",
          "Review request after confirmed satisfaction",
          "Reactivation for seasonal services",
        ],
      },
    ],
    related: ["/guides/ai-lead-follow-up", "/use-cases", "/book-a-consultation"],
  },
  {
    path: "/templates/lead-follow-up-scripts",
    category: "Templates",
    title: "Customer Service and Lead Follow-Up Scripts",
    description: "Copy and customize consent-aware customer service and lead follow-up scripts for acknowledgment, qualification, quotes, missed calls, appointments, issues, and reactivation.",
    summary: "Good follow-up is specific, useful, easy to answer, and easy to stop. Replace every bracketed field and send only where you have a lawful, consent-aligned reason.",
    sections: [
      {
        title: "New inquiry acknowledgment",
        body: "Hi [first name]—thanks for contacting [business] about [service]. We received your request for [short request summary]. [owner or team] normally replies within [response window]. Is [phone/email/text] the best way to reach you?",
        points: [
          "Name the service and request",
          "Give a realistic response window",
          "Ask one easy next question",
          "Do not claim a person has reviewed it when they have not",
        ],
      },
      {
        title: "Missed-call follow-up",
        body: "Hi [first name], this is the automated assistant for [business]. We missed your call. What can we help with, and is this urgent? Reply STOP if you do not want messages from us.",
        points: [
          "Identify the business and automation",
          "Ask for the need and urgency",
          "Provide the approved opt-out language",
          "Escalate emergency language immediately",
        ],
      },
      {
        title: "Quote reminder",
        body: "Hi [first name]—checking whether you had questions about the [service] quote sent on [date]. The next step is [specific action]. Would [option A] or [option B] be more useful?",
        points: [
          "Reference the actual quote and date",
          "Give a specific next step",
          "Offer two relevant choices",
          "Stop the sequence when the lead responds",
        ],
      },
      {
        title: "Past-customer reactivation",
        body: "Hi [first name], [business] helped with [prior service] in [month/year]. We are scheduling [relevant seasonal or maintenance service]. Would you like details, or should we close the loop for now?",
        points: [
          "Use an accurate service history",
          "Make the timing relevant",
          "Avoid manufactured urgency",
          "Make declining easy",
        ],
      },
      {
        title: "Customer service issue follow-up",
        body: "Hi [first name]—following up on your [issue or request] from [date]. We have [confirmed action already taken] and the next update is due by [time or date]. Has anything changed that the team should know before then?",
        points: [
          "Name the real issue and date",
          "State only actions that are actually confirmed",
          "Give a specific next-update time",
          "Escalate unresolved safety, billing, or service failures",
        ],
      },
    ],
    related: ["/guides/ai-lead-follow-up", "/ai-agent-launch-kit", "/contact"],
  },
  {
    path: "/industries/facilities-ai-work-order-automation",
    category: "Operations guide",
    title: "AI Work Order Automation for Facility Teams",
    description: "Use an AI work-order agent to capture maintenance requests, prioritize risk, route work, document completion, and keep safety decisions with qualified people.",
    summary: "A practical workflow for turning texts, calls, and hallway requests into trackable work without removing human approval from safety-critical decisions.",
    publishedAt: "2026-08-10",
    updatedAt: "2026-08-10",
    updatedLabel: "August 10, 2026",
    faqKicker: "Facility operations questions",
    faqTitle: "AI work-order automation FAQ",
    faqDescription: "Use a narrow workflow, a clear owner, and an auditable handoff before expanding automation across a facility.",
    faqs: [
      {
        question: "What should an AI work-order agent do first?",
        answer: "Start with intake and routing. The agent can capture the location, issue, urgency, access needs, photos, and requester details, then create a structured work order for a qualified person to review.",
      },
      {
        question: "Can AI decide whether a maintenance issue is an emergency?",
        answer: "It can ask approved screening questions and flag possible emergencies, but a qualified person should retain responsibility for life-safety, medical, electrical, gas, structural, security, and other high-risk decisions.",
      },
      {
        question: "How should a facility measure the pilot?",
        answer: "Track complete requests, time to assignment, time to first response, overdue work, repeat requests, documentation completeness, and staff corrections. Compare the results with a baseline before expanding the workflow.",
      },
    ],
    sections: [
      {
        title: "Start with the request, not the chatbot",
        body: "The useful first step is a structured intake that turns an informal request into information a maintenance team can act on. A good workflow asks only what is needed, saves the request once, and shows the requester what happens next.",
        points: [
          "Building, floor, room, or equipment location",
          "What happened and when it started",
          "Urgency, access restrictions, and current risk",
          "Photos, documents, or readings when available",
        ],
      },
      {
        title: "Route by risk, trade, and responsibility",
        body: "Routing rules should reflect the facility's actual ownership model. Plumbing, HVAC, electrical, housekeeping, security, vendor, and supervisor queues may need different response targets. The agent can recommend a queue, but the responsible person should be able to correct it.",
        points: [
          "Separate routine work from possible life-safety concerns",
          "Escalate gas, fire, flooding, electrical, security, and injury language",
          "Preserve the original request and every reassignment",
          "Record who accepted the work and when",
        ],
      },
      {
        title: "Keep safety decisions human-controlled",
        body: "Automation should reduce missed handoffs, not authorize unsafe work. Use approved scripts for immediate precautions, require human review for high-risk situations, and direct staff to emergency services or qualified contractors when the issue exceeds the team's authority.",
        points: [
          "Never let the agent invent repair instructions",
          "Do not use the workflow as a substitute for required inspections",
          "Keep resident, patient, employee, and visitor information limited to the business need",
          "Document the escalation and final disposition",
        ],
      },
      {
        title: "Make completion documentation useful",
        body: "A closed work order should tell the next person what was found, what was done, what materials were used, whether a vendor was involved, and what follow-up remains. Structured completion notes make recurring failures and preventive-maintenance decisions easier to see.",
        points: [
          "Before and after condition",
          "Repair, adjustment, replacement, or vendor action",
          "Parts, measurements, photos, and supporting records",
          "Follow-up date, verification, and remaining risk",
        ],
      },
      {
        title: "Pilot one workflow for 30 days",
        body: "Choose one high-volume request type, establish a baseline, train the staff who will receive the work, and review the queue every week. Expand only when intake is complete, routing is reliable, and the team can explain how the workflow improves response without hiding unresolved work.",
        points: [
          "Week 1: map intake fields and escalation rules",
          "Week 2: connect the queue, notifications, and records",
          "Week 3: test normal and high-risk scenarios",
          "Week 4: review metrics, corrections, and staff feedback",
        ],
      },
    ],
    related: ["/ai-agents", "/guides/ai-agent-for-small-business", "/tools/ai-automation-roi-calculator", "/contact"],
  },

];

const AGENT_STAGE_LABELS = {
  purchase_received: "Purchase received",
  onboarding_needed: "Onboarding needed",
  blueprint_generated: "Agent blueprint generated",
  build_in_progress: "Build in progress",
  integration_setup: "Integration setup",
  testing: "Testing",
  client_review: "Client review",
  launch_ready: "Launch ready",
  live: "Live",
  optimization: "Optimization",
};

const CHAT_GREET = "Hi, I’m the GPTMarketPlus assistant. I can help you figure out what kind of AI agent would save your business the most time or help you capture more leads. What type of business do you run?";

const CHAT_OBJECTIONS = [
  {
    match: ["how much", "cost", "price"],
    reply:
      "If you want to build the first workflow yourself, the $29 AI Agent Launch Kit is the primary self-serve starting point. It gives you a private guided workspace with a launch setup brief, tailored starter prompt, workflow brief, lead intake, consent-aware follow-up, scenario-based launch QA, and a 30-day scorecard. If you want GPTMarketPlus to install integrations or build the system with you, custom work starts at the separately scoped service tiers and requires a free strategy call before any payment is requested.",
  },
  {
    match: ["need this", "not sure", "don't know", "dont know", "think about it"],
    reply:
      "That is normal. Look at what you repeat every week: answering the same questions, missing leads, manually following up, scheduling by hand, or copying information between tools. If one bottleneck is clear, the $29 AI Agent Launch Kit is a low-risk way to turn it into a usable first workflow; if you still need help deciding, use the free checklist or strategy call.",
  },
  {
    match: ["replace employees", "replace staff"],
    reply:
      "It is better to think of it as support, not replacement. The agent handles repetitive intake, questions, routing, and follow-up so people can focus on higher-value work.",
  },
  {
    match: ["chatgpt", "chatbot", "just chat"],
    reply:
      "No. A basic chatbot only talks. A properly built AI agent follows a workflow, collects structured information, qualifies leads, triggers automations, sends summaries, and helps move the customer toward the next step. The $29 AI Agent Launch Kit helps you map one bounded workflow yourself before you decide whether implementation help is needed.",
  },
  {
    match: ["think about", "later"],
    reply:
      "That makes sense. I can send you a simple AI automation checklist or help you book a free strategy call so you can see exactly what would make sense before spending anything.",
  },
];

function siteUrl(env) {
  return stripTrailingSlashes(env.SITE_URL || "https://gptmarketplus.com");
}

function isAgentIdSite(env) {
  return new URL(siteUrl(env)).hostname.replace(/^www\./, "").toLowerCase() === "agentid.services";
}

function campaignUrl(env, pathname, {
  source,
  medium,
  campaign = "agentid_growth",
  content = "",
  term = "",
} = {}) {
  const url = new URL(pathname || "/", `${siteUrl(env)}/`);
  if (source) url.searchParams.set("utm_source", cleanText(source, 80));
  if (medium) url.searchParams.set("utm_medium", cleanText(medium, 80));
  if (campaign) url.searchParams.set("utm_campaign", cleanText(campaign, 120));
  if (content) url.searchParams.set("utm_content", cleanText(content, 120));
  if (term) url.searchParams.set("utm_term", cleanText(term, 120));
  return url.toString();
}

function campaignLinkCatalog(env) {
  return {
    policy: "Use these tagged URLs in external emails, social bios, posts, PDFs, slide decks, and downloadable documents. The Launch Kit links are the primary self-serve path; use proposal and consultation links only when custom scope is the intended next step. Keep internal site navigation untagged so it does not overwrite the original session source.",
    email: {
      newsletter_home: campaignUrl(env, "/", {
        source: "newsletter",
        medium: "email",
        campaign: "agentid_newsletter",
        content: "home",
      }),
      newsletter_pricing: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "newsletter",
        medium: "email",
        campaign: "agentid_newsletter",
        content: "launch_kit",
      }),
    },
    social_bios: {
      linkedin: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "linkedin",
        medium: "social",
        campaign: "agentid_social_bio",
        content: "launch_kit",
      }),
      facebook: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "facebook",
        medium: "social",
        campaign: "agentid_social_bio",
        content: "launch_kit",
      }),
      instagram: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "instagram",
        medium: "social",
        campaign: "agentid_social_bio",
        content: "launch_kit",
      }),
      tiktok: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "tiktok",
        medium: "social",
        campaign: "agentid_social_bio",
        content: "launch_kit",
      }),
      x: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "x",
        medium: "social",
        campaign: "agentid_social_bio",
        content: "launch_kit",
      }),
    },
    partners: {
      community_post: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "partner",
        medium: "referral",
        campaign: "agentid_partner_distribution",
        content: "launch_kit",
      }),
    },
    documents: {
      lead_magnet: campaignUrl(env, "/free-ai-automation-audit-checklist", {
        source: "sales_materials",
        medium: "document",
        campaign: "agentid_lead_magnet",
        content: "automation_checklist",
      }),
      launch_kit_one_pager: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "sales_materials",
        medium: "document",
        campaign: "agentid_sales_materials",
        content: "launch_kit_one_pager",
      }),
      proposal: campaignUrl(env, "/pricing", {
        source: "proposal",
        medium: "document",
        campaign: "agentid_sales_materials",
        content: "pricing",
      }),
      pdf_guide: campaignUrl(env, "/ai-agents", {
        source: "ai_agent_guide",
        medium: "document",
        campaign: "agentid_sales_materials",
        content: "agent_types",
      }),
      slide_deck: campaignUrl(env, "/book-a-consultation", {
        source: "sales_deck",
        medium: "document",
        campaign: "agentid_sales_materials",
        content: "consultation",
      }),
    },
  };
}

function brandName(env) {
  return env.BRAND_NAME || "GPTMarketPlus";
}

function supportEmail(env) {
  return String(env.SUPPORT_EMAIL || `hello@${new URL(siteUrl(env)).host}`).trim();
}

function contactEmail(env) {
  return String(env.CONTACT_EMAIL || supportEmail(env)).trim();
}

function ownerEmail(env) {
  return String(env.OWNER_EMAIL || contactEmail(env)).trim();
}

function bookingUrl(env) {
  return String(env.BOOKING_URL || "").trim();
}

function calendarEmbedUrl(env) {
  return String(env.CALENDAR_EMBED_URL || "").trim();
}

function adminTokenRequired(env) {
  return Boolean(String(env.ADMIN_TOKEN || "").trim());
}

function paypalCheckoutReady(env) {
  return Boolean(
    String(env.PAYPAL_CLIENT_ID || "").trim()
    && String(env.PAYPAL_CLIENT_SECRET || "").trim()
  );
}

function normalizePath(pathname) {
  if (!pathname) return "/";
  const clean = stripTrailingSlashes(pathname);
  return clean || "/";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function escapeJs(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "");
}

function escapeXml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[char]);
}

function cleanText(value, maxLength = 5000) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function cleanEmail(value) {
  return normalizeEmailAddress(value);
}

export function classifyLeadRecord(env, record = {}) {
  const email = cleanEmail(record.email || record.customer_email || "");
  const domain = email.includes("@") ? email.split("@").pop() : "";
  if (["example.com", "example.org", "example.net", "example.invalid"].includes(domain) || domain.endsWith(".invalid")) {
    return { excluded: true, reason: "synthetic_email_domain" };
  }
  const internalEmails = new Set([
    env.OWNER_NOTIFICATION_EMAIL,
    env.OWNER_EMAIL,
    env.SUPPORT_EMAIL,
    env.CONTACT_EMAIL,
    env.GMAIL_SENDER_EMAIL,
  ].map(cleanEmail).filter(Boolean));
  if (email && internalEmails.has(email)) {
    return { excluded: true, reason: "internal_email" };
  }
  return { excluded: false, reason: "" };
}

function cleanUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`);
    return url.toString().slice(0, 300);
  } catch {
    return "";
  }
}

function analyticsAttributionProperties(value, sourcePage = "") {
  const input = value && typeof value === "object" ? value : {};
  let parsed = null;
  try {
    const absoluteSourcePage = /^https?:\/\//i.test(String(sourcePage || ""));
    parsed = absoluteSourcePage
      ? new URL(String(sourcePage))
      : new URL(String(sourcePage || ""), "https://gptmarketplus.com");
  } catch {
    parsed = null;
  }
  const queryValue = (name) => parsed?.searchParams.get(name) || "";
  const absoluteHost = /^https?:\/\//i.test(String(sourcePage || "")) ? parsed?.hostname || "" : "";
  const valueFor = (name, fallback = "", maxLength = 160) => cleanText(input[name] || fallback, maxLength);
  return {
    page_hostname: valueFor("page_hostname", input.landing_host || absoluteHost, 160),
    landing_host: valueFor("landing_host", input.page_hostname || absoluteHost, 160),
    landing_page: valueFor("landing_page", sourcePage, 240),
    page_referrer: valueFor("page_referrer", input.referrer || "", 500),
    utm_source: valueFor("utm_source", queryValue("utm_source"), 120),
    utm_medium: valueFor("utm_medium", queryValue("utm_medium"), 120),
    utm_campaign: valueFor("utm_campaign", queryValue("utm_campaign"), 160),
    utm_content: valueFor("utm_content", queryValue("utm_content"), 160),
    utm_term: valueFor("utm_term", queryValue("utm_term"), 160),
    source: valueFor("source", queryValue("source"), 160),
    traffic_type: valueFor("traffic_type", "", 80),
  };
}

function cleanPhone(value) {
  return String(value ?? "").replace(/[^0-9+(). -]/g, "").trim().slice(0, 40);
}

function agentIdGenAiConfig(env) {
  return {
    projectId: cleanText(env.GOOGLE_CLOUD_PROJECT || "", 120),
    location: cleanText(env.GOOGLE_CLOUD_LOCATION || "global", 40) || "global",
    engineId: cleanText(env.GOOGLE_DISCOVERY_ENGINE_ID || "", 120),
    configured: Boolean(
      String(env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim()
      && String(env.GOOGLE_CLOUD_PROJECT || "").trim()
      && String(env.GOOGLE_DISCOVERY_ENGINE_ID || "").trim()
    ),
  };
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

function textToBase64(value) {
  return bytesToBase64(new TextEncoder().encode(String(value || "")));
}

function textToBase64Url(value) {
  return bytesToBase64Url(new TextEncoder().encode(value));
}

function pemPrivateKeyBytes(pem) {
  const encoded = String(pem || "")
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(encoded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

class GroundedProviderFailure extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "GroundedProviderFailure";
    this.code = GROUNDED_PROVIDER_FAILURE_CODES.has(code) ? code : "provider_error";
    this.httpStatus = Number.isInteger(details.httpStatus) ? details.httpStatus : null;
    this.safeDetails = details.safeDetails && typeof details.safeDetails === "object"
      ? details.safeDetails
      : {};
  }
}

function safeGroundedTelemetryDetails(details = {}) {
  const safe = {};
  for (const key of [
    "responseObject",
    "choicesArray",
    "firstMessageObject",
    "contentTypeValid",
    "chunksArray",
  ]) {
    if (typeof details[key] === "boolean") safe[key] = details[key];
  }
  for (const key of ["choiceCount", "chunkCount", "sourceCount"]) {
    const value = Number(details[key]);
    if (Number.isInteger(value) && value >= 0 && value <= 100) safe[key] = value;
  }
  return safe;
}

function groundedProviderTelemetry(env, provider, outcome, code, startedAt, details = {}) {
  const providerCode = Object.hasOwn(GROUNDED_PROVIDERS, provider) ? provider : "unknown";
  const safeOutcome = outcome === "success" ? "success" : "failure";
  const safeCode = safeOutcome === "success"
    ? "ok"
    : GROUNDED_PROVIDER_FAILURE_CODES.has(code) ? code : "provider_error";
  const telemetry = {
    event: "grounded_provider_attempt",
    provider: providerCode,
    outcome: safeOutcome,
    code: safeCode,
    durationMs: Math.max(0, Math.round(Date.now() - startedAt)),
    ...safeGroundedTelemetryDetails(details),
  };
  const httpStatus = Number(details.httpStatus);
  if (Number.isInteger(httpStatus) && httpStatus >= 400 && httpStatus <= 599) {
    telemetry.httpStatus = httpStatus;
  }

  // Never record prompts, response content, source URLs, conversation IDs, exception messages, or stacks.
  if (safeOutcome === "failure") console.warn(JSON.stringify(telemetry));
  if (env?.GROUNDED_PROVIDER_ANALYTICS
      && typeof env.GROUNDED_PROVIDER_ANALYTICS.writeDataPoint === "function") {
    try {
      env.GROUNDED_PROVIDER_ANALYTICS.writeDataPoint({
        blobs: [
          telemetry.event,
          telemetry.provider,
          telemetry.outcome,
          telemetry.code,
          telemetry.httpStatus ? String(telemetry.httpStatus) : "none",
        ],
        doubles: [
          1,
          telemetry.durationMs,
          telemetry.choiceCount || 0,
          telemetry.chunkCount || 0,
          telemetry.sourceCount || 0,
        ],
        indexes: [telemetry.provider],
      });
    } catch {
      // Provider fallback must not fail because telemetry ingestion is unavailable.
    }
  }
}

function reportGroundedProviderFailure(env, provider, error, startedAt) {
  const code = error instanceof GroundedProviderFailure
    ? error.code
    : error?.name === "AbortError"
      ? "timeout"
      : "provider_error";
  groundedProviderTelemetry(env, provider, "failure", code, startedAt, {
    ...(error instanceof GroundedProviderFailure ? error.safeDetails : {}),
    httpStatus: error instanceof GroundedProviderFailure ? error.httpStatus : null,
  });
}

function normalizedGroundingSource(env, rawUri, rawTitle = "") {
  let sourceUrl;
  try {
    sourceUrl = new URL(String(rawUri || ""));
  } catch {
    return null;
  }
  if (sourceUrl.protocol !== "https:" || !GROUNDED_SOURCE_HOSTS.has(sourceUrl.hostname.toLowerCase())) {
    return null;
  }

  let publicOrigin = "https://gptmarketplus.com";
  try {
    const configuredOrigin = new URL(siteUrl(env));
    if (configuredOrigin.protocol === "https:" && GROUNDED_SOURCE_HOSTS.has(configuredOrigin.hostname.toLowerCase())) {
      publicOrigin = configuredOrigin.origin;
    }
  } catch {
    // Use the fixed public origin when SITE_URL is invalid.
  }

  const uri = new URL(`${sourceUrl.pathname}${sourceUrl.search}`, `${publicOrigin}/`).toString();
  return {
    title: cleanText(rawTitle || sourceUrl.pathname || "GPTMarketPlus", 140) || "GPTMarketPlus",
    uri,
  };
}

function isValidGroundingSource(source) {
  if (!source || typeof source !== "object" || !cleanText(source.title || "", 140)) return false;
  try {
    const uri = new URL(String(source.uri || ""));
    return uri.protocol === "https:" && GROUNDED_SOURCE_HOSTS.has(uri.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function groundedAnswerFailureCode(answer) {
  if (!answer || typeof answer !== "object" || !cleanText(answer.answer || "", 2200)) return "missing_answer";
  if (!GROUNDED_PROVIDER_LABELS.has(answer.provider)) return "missing_provider";
  if (!Array.isArray(answer.sources) || !answer.sources.some(isValidGroundingSource)) return "missing_valid_source";
  return "";
}

export function isValidGroundedAnswer(answer) {
  return groundedAnswerFailureCode(answer) === "";
}

function normalizeGroundedAnswer(answer) {
  const failureCode = groundedAnswerFailureCode(answer);
  if (failureCode) {
    throw new GroundedProviderFailure(failureCode, {
      safeDetails: {
        sourceCount: Array.isArray(answer?.sources) ? answer.sources.filter(isValidGroundingSource).length : 0,
      },
    });
  }
  return {
    ...answer,
    answer: cleanText(answer.answer, 2200),
    sources: answer.sources.filter(isValidGroundingSource).slice(0, 3),
    groundingScore: Number.isFinite(Number(answer.groundingScore)) ? Number(answer.groundingScore) : 0,
    relatedQuestions: Array.isArray(answer.relatedQuestions)
      ? answer.relatedQuestions.map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 3)
      : [],
  };
}

export async function runGroundedProviderAttempt(provider, operation, options = {}) {
  const startedAt = Date.now();
  const requestedTimeout = Number(options.timeoutMs || 0);
  const timeoutMs = Number.isFinite(requestedTimeout) && requestedTimeout > 0
    ? Math.min(Math.max(Math.round(requestedTimeout), 1), 30_000)
    : 0;
  const controller = new AbortController();
  let timeoutId;

  try {
    if (!Object.hasOwn(GROUNDED_PROVIDERS, provider) || typeof operation !== "function") {
      throw new GroundedProviderFailure("provider_unavailable");
    }

    const providerPromise = Promise.resolve().then(() => operation(controller.signal));
    const result = timeoutMs
      ? await Promise.race([
        providerPromise,
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            controller.abort();
            reject(new GroundedProviderFailure("timeout"));
          }, timeoutMs);
        }),
      ])
      : await providerPromise;
    const normalized = normalizeGroundedAnswer(result);
    groundedProviderTelemetry(options.env, provider, "success", "ok", startedAt, {
      sourceCount: normalized.sources.length,
    });
    return normalized;
  } catch (error) {
    reportGroundedProviderFailure(options.env, provider, error, startedAt);
    return null;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function googleServiceAccountAccessToken(env, signal) {
  if (googleAccessTokenCache.token && googleAccessTokenCache.expiresAt > Date.now() + 60_000) {
    return googleAccessTokenCache.token;
  }

  let credentials = null;
  try {
    credentials = JSON.parse(String(env.GOOGLE_SERVICE_ACCOUNT_JSON || ""));
  } catch {
    throw new GroundedProviderFailure("auth_configuration_invalid");
  }
  if (!credentials?.client_email || !credentials?.private_key) {
    throw new GroundedProviderFailure("auth_configuration_invalid");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = textToBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = textToBase64Url(JSON.stringify({
    iss: credentials.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsignedJwt = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemPrivateKeyBytes(credentials.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    new TextEncoder().encode(unsignedJwt),
  );
  const assertion = `${unsignedJwt}.${bytesToBase64Url(new Uint8Array(signature))}`;
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    signal,
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!tokenResponse.ok) {
    throw new GroundedProviderFailure("upstream_http_error", { httpStatus: tokenResponse.status });
  }
  const result = await tokenResponse.json().catch(() => null);
  if (!result?.access_token) throw new GroundedProviderFailure("invalid_response_shape");

  googleAccessTokenCache = {
    token: result.access_token,
    expiresAt: Date.now() + Math.max(300, Number(result.expires_in || 3600) - 120) * 1000,
  };
  return googleAccessTokenCache.token;
}

function shouldUseGroundedAgentIdAnswer(message) {
  const text = String(message || "").trim();
  if (text.length < 4 || text.length > 700) return false;
  if (detectContactDetails(text).email || detectContactDetails(text).phone) return false;
  return /\?$/.test(text)
    || /^(what|which|how|why|when|where|who|can|could|do|does|is|are|will|would|should)\b/i.test(text)
    || /\b(cost|price|pricing|package|service|agent|chatbot|automation|launch kit|deposit|support)\b/i.test(text);
}

function agentIdAnswerSources(env, answer) {
  const references = Array.isArray(answer?.references) ? answer.references : [];
  const sources = [];
  for (const reference of references) {
    const metadata = reference?.chunkInfo?.documentMetadata || reference?.unstructuredDocumentInfo?.documentMetadata || {};
    const source = normalizedGroundingSource(env, metadata.uri, metadata.title);
    if (!source || sources.some((item) => item.uri === source.uri)) continue;
    sources.push(source);
    if (sources.length >= 3) break;
  }
  return sources;
}

async function answerFromAgentIdKnowledge(env, message, signal) {
  const config = agentIdGenAiConfig(env);
  if (!config.configured) throw new GroundedProviderFailure("provider_unavailable");
  const accessToken = await googleServiceAccountAccessToken(env, signal);

  const endpoint = `https://discoveryengine.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/locations/${encodeURIComponent(config.location)}/collections/default_collection/engines/${encodeURIComponent(config.engineId)}/servingConfigs/default_search:answer`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
      "x-goog-user-project": config.projectId,
    },
    signal,
    body: JSON.stringify({
      query: { text: cleanText(message, 700) },
      queryUnderstandingSpec: {
        queryRephraserSpec: { disable: false, maxRephraseSteps: 1 },
        queryClassificationSpec: {
          types: ["ADVERSARIAL_QUERY", "NON_ANSWER_SEEKING_QUERY"],
        },
      },
      answerGenerationSpec: {
        ignoreAdversarialQuery: true,
        ignoreNonAnswerSeekingQuery: true,
        ignoreJailBreakingQuery: true,
        ignoreLowRelevantContent: true,
        includeCitations: true,
        answerLanguageCode: "en",
        modelSpec: { modelVersion: "stable" },
        promptSpec: {
          preamble: "Answer only from GPTMarketPlus public content. Be concise, accurate, practical, and transparent about starting prices. Never promise revenue or performance. If the indexed content does not support an answer, say that and direct the visitor to the contact page.",
        },
      },
      groundingSpec: {
        includeGroundingSupports: true,
        filteringLevel: "FILTERING_LEVEL_HIGH",
      },
      relatedQuestionsSpec: { enable: true },
    }),
  });
  if (!response.ok) {
    throw new GroundedProviderFailure("upstream_http_error", { httpStatus: response.status });
  }
  const result = await response.json().catch(() => null);
  const answer = result?.answer;
  const answerText = cleanText(answer?.answerText || "", 2200);
  if (!result || typeof result !== "object") throw new GroundedProviderFailure("invalid_response_shape");
  if (answer?.state !== "SUCCEEDED") throw new GroundedProviderFailure("answer_not_succeeded");
  if (!answerText) throw new GroundedProviderFailure("missing_answer");
  const sources = agentIdAnswerSources(env, answer);
  if (!sources.length) {
    throw new GroundedProviderFailure("missing_valid_source", { safeDetails: { sourceCount: 0 } });
  }
  return {
    answer: answerText,
    sources,
    groundingScore: Number(answer?.groundingScore || 0),
    provider: "Google Cloud Agent Search",
    relatedQuestions: Array.isArray(answer?.relatedQuestions)
      ? answer.relatedQuestions.map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 3)
      : [],
  };
}

function cloudflareAnswerSources(env, result) {
  const chunks = Array.isArray(result?.chunks) ? result.chunks : [];
  const sources = [];
  for (const chunk of chunks) {
    const source = normalizedGroundingSource(env, chunk?.item?.key, chunk?.item?.metadata?.title);
    if (!source || sources.some((item) => item.uri === source.uri)) continue;
    sources.push(source);
    if (sources.length >= 3) break;
  }
  return sources;
}

export function parseCloudflareChatCompletionsResponse(env, result) {
  const responseObject = Boolean(result && typeof result === "object" && !Array.isArray(result));
  const choicesArray = responseObject && Array.isArray(result.choices);
  const chunksArray = responseObject && Array.isArray(result.chunks);
  const firstChoice = choicesArray ? result.choices[0] : null;
  const firstMessage = firstChoice && typeof firstChoice === "object" ? firstChoice.message : null;
  const firstMessageObject = Boolean(firstMessage && typeof firstMessage === "object" && !Array.isArray(firstMessage));
  const contentTypeValid = firstMessageObject
    && (typeof firstMessage.content === "string" || firstMessage.content === null);
  const shape = {
    responseObject,
    choicesArray,
    choiceCount: choicesArray ? result.choices.length : 0,
    firstMessageObject,
    contentTypeValid,
    chunksArray,
    chunkCount: chunksArray ? result.chunks.length : 0,
  };
  if (!responseObject || !choicesArray || !chunksArray || (result.choices.length > 0 && (!firstMessageObject || !contentTypeValid))) {
    throw new GroundedProviderFailure("invalid_response_shape", { safeDetails: shape });
  }

  const answerText = cleanText(firstMessage?.content || "", 2200);
  if (!answerText) throw new GroundedProviderFailure("missing_answer", { safeDetails: shape });
  const sources = cloudflareAnswerSources(env, result);
  if (!sources.length) {
    throw new GroundedProviderFailure("missing_valid_source", {
      safeDetails: { ...shape, sourceCount: 0 },
    });
  }
  const scores = result.chunks
    .map((chunk) => Number(chunk?.score || 0))
    .filter(Number.isFinite);
  return {
    answer: answerText,
    sources,
    groundingScore: scores.length ? Math.max(...scores) : 0,
    provider: GROUNDED_PROVIDERS.cloudflare_ai_search,
    relatedQuestions: [],
  };
}

async function answerFromCloudflareKnowledge(env, message) {
  if (!env.AGENTID_AI_SEARCH || typeof env.AGENTID_AI_SEARCH.chatCompletions !== "function") {
    throw new GroundedProviderFailure("provider_unavailable");
  }
  const result = await env.AGENTID_AI_SEARCH.chatCompletions({
    messages: [
      {
        role: "system",
        content: "Answer only from the retrieved GPTMarketPlus public pages. Be concise, accurate, and practical. Never promise revenue or performance. If the sources do not support an answer, say so and direct the visitor to the contact page.",
      },
      { role: "user", content: cleanText(message, 700) },
    ],
    ai_search_options: {
      retrieval: {
        retrieval_type: "hybrid",
        match_threshold: 0.4,
        max_num_results: 5,
        context_expansion: 1,
        return_on_failure: true,
      },
      reranking: {
        enabled: true,
        model: "@cf/baai/bge-reranker-base",
        match_threshold: 0.4,
      },
      cache: {
        enabled: true,
        cache_threshold: "close_enough",
      },
    },
  });
  return parseCloudflareChatCompletionsResponse(env, result);
}

function jsonResponse(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

function htmlResponse(html, status = 200, headers = {}) {
  return new Response(html, {
    status,
    headers: { ...HTML_HEADERS, ...headers },
  });
}

function textResponse(text, status = 200, headers = {}) {
  return new Response(text, {
    status,
    headers: { ...TEXT_HEADERS, ...headers },
  });
}

function xmlResponse(xml, status = 200, headers = {}) {
  return new Response(xml, {
    status,
    headers: { ...XML_HEADERS, ...headers },
  });
}

function svgResponse(svg, status = 200, headers = {}) {
  return new Response(svg, {
    status,
    headers: { ...SVG_HEADERS, ...headers },
  });
}

async function readRequestText(request, maxBytes) {
  const contentLength = Number.parseInt(request.headers.get("content-length") || "", 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) return BODY_TOO_LARGE;
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel("Request body exceeds the configured limit.").catch(() => {});
      return BODY_TOO_LARGE;
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function readJson(request) {
  const rawBody = await readRequestText(request, MAX_JSON_BODY_BYTES);
  if (rawBody === BODY_TOO_LARGE) return BODY_TOO_LARGE;
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}

function payloadTooLargeResponse(maxBytes = MAX_JSON_BODY_BYTES) {
  return jsonResponse({
    ok: false,
    error: "Request body is too large.",
    maxBytes,
  }, 413);
}

function toTitle(value) {
  return String(value)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function money(value) {
  return `$${(Number(value || 0) / 100).toFixed(0)}`;
}

function moneyWithCents(value) {
  return `$${(Number(value || 0) / 100).toFixed(2)}`;
}

function ecommercePayload(product, itemCategory = "Digital product") {
  const price = Number(product?.price || 0) / 100;
  return {
    value: price,
    currency: "USD",
    items: [{
      item_id: String(product?.id || ""),
      item_name: String(product?.name || product?.id || "Product"),
      item_category: itemCategory,
      price,
      quantity: 1,
    }],
  };
}

function ecommerceCheckoutAttributes(product, itemCategory = "Digital product") {
  const payload = ecommercePayload(product, itemCategory);
  const item = payload.items[0];
  return [
    `data-ecommerce-item-id="${escapeHtml(item.item_id)}"`,
    `data-ecommerce-item-name="${escapeHtml(item.item_name)}"`,
    `data-ecommerce-item-category="${escapeHtml(item.item_category)}"`,
    `data-ecommerce-item-price="${escapeHtml(item.price.toFixed(2))}"`,
    `data-ecommerce-currency="${escapeHtml(payload.currency)}"`,
  ].join(" ");
}

function renderViewItemTracking(product, itemCategory = "Digital product") {
  const payload = ecommercePayload(product, itemCategory);
  return `<script>
    document.addEventListener("DOMContentLoaded", function() {
      if (typeof window.agentidTrackEvent === "function") {
        window.agentidTrackEvent("view_item", ${JSON.stringify(payload)});
      }
    });
  </script>`;
}

function businessTypeCatalog() {
  return [
    "Local service business",
    "Contractor",
    "Real estate agent",
    "Facility management company",
    "Medical or senior-care business",
    "Law office",
    "Consultant",
    "Agency",
    "E-commerce brand",
    "Internal operations team",
    "Other",
  ];
}

function leadTheme(text) {
  const haystack = String(text || "").toLowerCase();
  if (/book|schedule|calendar|appointment/.test(haystack)) return "scheduling";
  if (/support|questions|faq|response|reply/.test(haystack)) return "support";
  if (/follow|cold|lead|missed|convert/.test(haystack)) return "follow-up";
  if (/crm|pipeline|hubspot|salesforce|pipe|zap/.test(haystack)) return "crm";
  if (/task|workflow|operations|admin|internal|staff/.test(haystack)) return "operations";
  if (/email|sms|message|text/.test(haystack)) return "communication";
  if (/quote|estimate|bid|proposal/.test(haystack)) return "quote";
  if (/review|referral|testimonial/.test(haystack)) return "reviews";
  if (/document|pdf|policy|sop|manual/.test(haystack)) return "documents";
  return "lead capture";
}

function objectionTag(text) {
  const haystack = String(text || "").toLowerCase();
  if (/how much|cost|price/.test(haystack)) return "cost";
  if (/need this|not sure|don't know|dont know|think about it|later/.test(haystack)) return "uncertain";
  if (/replace employees|replace staff/.test(haystack)) return "replacement";
  if (/chatgpt|chatbot|just chat/.test(haystack)) return "chatbot";
  if (/secure|privacy|hipaa|legal|compliance/.test(haystack)) return "compliance";
  return "";
}

function scoreLead(input) {
  let score = 15;
  const text = `${input.painPoint || ""} ${input.desiredAutomation || ""} ${input.currentTools || ""} ${input.businessType || ""} ${input.budgetRange || ""} ${input.timeline || ""}`.toLowerCase();

  if (input.name) score += 10;
  if (input.email) score += 12;
  if (input.phone) score += 8;
  if (input.website) score += 5;
  if (input.businessName) score += 8;

  if (/immediately|this week|this month/.test((input.timeline || "").toLowerCase())) score += 18;
  if (/3,500|3500|\$3,500|above/.test((input.budgetRange || "").toLowerCase())) score += 20;
  else if (/1,500|1500|3,500|3500/.test((input.budgetRange || "").toLowerCase())) score += 15;
  else if (/500|1,500/.test((input.budgetRange || "").toLowerCase())) score += 10;

  if (/missed|lead|follow|book|schedule|quote|crm|support|operations|task|workflow/.test(text)) score += 20;
  if (/multiple|several|dashboard|report|staff|department/.test(text)) score += 10;
  if (/website|chat|assistant|automation/.test(text)) score += 10;

  return Math.max(0, Math.min(100, score));
}

function leadTagFromScore(score) {
  if (score >= 75) return "HOT";
  if (score >= 45) return "WARM";
  return "COLD";
}

function packageBySignals(input) {
  const text = `${input.businessType || ""} ${input.painPoint || ""} ${input.desiredAutomation || ""} ${input.currentTools || ""} ${input.timeline || ""}`.toLowerCase();
  const budget = String(input.budgetRange || "").toLowerCase();

  if (/multiple|dashboard|report|staff|department|operations|internal|more than one agent/.test(text)) {
    return "Business Automation Suite";
  }
  if (/missed|follow|book|schedule|quote|crm|lead|support|customer|intake/.test(text)) {
    return "Growth Agent System";
  }
  if (/budget.*under \$?500|under \$?500/.test(budget) || /just researching/.test(text)) {
    return "Starter Agent";
  }
  if (/\$3,500|\$3500|3,500|3500/.test(budget)) {
    return "Business Automation Suite";
  }
  if (/\$1,500|\$1500|1,500|1500/.test(budget)) {
    return "Growth Agent System";
  }
  return "Starter Agent";
}

function recommendedAgentForBusinessType(businessType) {
  const normalized = String(businessType || "").toLowerCase();
  const match = BUSINESS_RECOMMENDATIONS.find((item) => normalized.includes(item.match));
  if (match) return match;
  if (/multiple departments|staff workflow|operations/.test(normalized)) {
    return { agentType: "Operations Assistant Agent", package: "Business Automation Suite" };
  }
  return {
    agentType: "Website Sales Agent",
    package: packageBySignals({ businessType }),
  };
}

function packagePriceLabel(name) {
  if (name === "Starter Agent") return "Starting at $497 setup";
  if (name === "Growth Agent System") return "Starting at $1,497 setup";
  if (name === "Business Automation Suite") return "Starting at $3,500 setup";
  return name;
}

function packagePriceCents(name) {
  if (name === "Starter Agent") return 49700;
  if (name === "Growth Agent System") return 149700;
  if (name === "Business Automation Suite") return 350000;
  return 0;
}

function buildLeadSummary(lead) {
  const pieces = [];
  if (lead.leadTag) pieces.push(`${lead.leadTag} LEAD`);
  if (lead.businessType) pieces.push(lead.businessType);
  if (lead.recommendedPackage) pieces.push(`recommended ${lead.recommendedPackage}`);
  if (lead.painPoint) pieces.push(`needs ${lead.painPoint}`);
  if (lead.budgetRange) pieces.push(`budget ${lead.budgetRange}`);
  if (lead.timeline) pieces.push(`timeline ${lead.timeline}`);
  return pieces.join(" | ");
}

function generateFollowUpSequence(lead, env = null) {
  const emailLink = (pathname, content) => env
    ? campaignUrl(env, pathname, {
      source: "lead_followup",
      medium: "email",
      campaign: "agentid_lead_nurture",
      content,
    })
    : pathname;
  const implementationIntent = Boolean(
    Number(lead.booked_call) === 1
      || Number(lead.quote_requested) === 1
      || lead.purchase_intent
      || lead.lead_status === "HOT"
      || lead.leadTag === "HOT",
  );
  const launchKitLink = emailLink("/ai-agent-launch-kit", "launch_kit");
  const consultationLink = emailLink("/book-a-consultation", "consultation");
  const firstStep = implementationIntent
    ? {
      subject: "Confirm the scope for your first AI workflow",
      body: `Thanks for checking out GPTMarketPlus. Because you asked about implementation, the next step is a free strategy call to confirm the workflow, handoff rules, integrations, budget, and delivery scope: ${consultationLink}`,
      send_after_hours: 0,
      consent_required: false,
    }
    : {
      subject: "Start with a usable AI workflow for $29",
      body: `Thanks for checking out GPTMarketPlus. If you want a self-serve first step, the $29 Launch Kit turns one bottleneck into a private guided workspace with a launch setup brief, tailored starter prompt, lead intake, follow-up, scenario QA, and a 30-day scorecard: ${launchKitLink}`,
      send_after_hours: 0,
      consent_required: false,
    };
  return [
    { step: 1, ...firstStep },
    {
      step: 2,
      subject: "What a custom AI agent can do for your business",
      body: `A custom AI agent can respond faster, capture more leads, and route requests before your team has to do the manual work. Compare agent types: ${emailLink("/ai-agents", "step_2_agent_types")}`,
      send_after_hours: 24,
    },
    {
      step: 3,
      subject: "Where most businesses lose leads",
      body: `Most businesses lose leads because follow-up is too slow. A custom AI agent can help collect, qualify, and route leads instantly. See practical use cases: ${emailLink("/use-cases", "step_3_use_cases")}`,
      send_after_hours: 72,
    },
    {
      step: 4,
      subject: implementationIntent ? "Want us to map your first AI workflow?" : "Turn the checklist into a working starter system",
      body: implementationIntent
        ? `We can map the first workflow that will save the most time or capture the most revenue. Request your plan: ${consultationLink}`
        : `Choose one bottleneck from the checklist and turn it into a usable starter system with the private Launch Kit workspace: ${launchKitLink}`,
      send_after_hours: 120,
    },
    {
      step: 5,
      subject: "Should we close your AI agent request?",
      body: `When you are ready, ${implementationIntent ? `book a strategy call so we can confirm scope and pricing: ${consultationLink}` : `start with the Launch Kit or book a strategy call if you want implementation help: ${launchKitLink} · ${consultationLink}`}`,
      send_after_hours: 240,
    },
  ];
}

function stageLabel(stage) {
  return AGENT_STAGE_LABELS[stage] || toTitle(stage || "");
}

function currentStageIndex(stage) {
  const index = BUILD_STAGES.indexOf(stage);
  return index >= 0 ? index : 0;
}

function buildProgressPercent(stage) {
  return Math.round(((currentStageIndex(stage) + 1) / BUILD_STAGES.length) * 100);
}

function defaultLeadStage(leadTag, purchaseStatus = "") {
  if (purchaseStatus === "paid") return "purchase_received";
  if (leadTag === "HOT") return "qualified";
  if (leadTag === "WARM") return "follow_up_needed";
  return "new_lead";
}

function renderLeadStageLabel(stage) {
  return stageLabel(stage);
}

async function ensureAgentIdSchema(env) {
  // Schema ownership belongs to migrations. Keeping a D1 promise in module
  // scope can retain request-bound I/O across reused Worker isolates.
  return Boolean(env.GMP_DB);
}

async function dbGetLeadByConversation(env, conversationId) {
  if (!env.GMP_DB || !conversationId) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_leads WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(conversationId)
    .first();
}

async function dbGetLeadByToken(env, token) {
  if (!env.GMP_DB || !token) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_leads WHERE dashboard_token = ? ORDER BY created_at DESC LIMIT 1")
    .bind(token)
    .first();
}

async function dbGetLeadById(env, id) {
  if (!env.GMP_DB || !id) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_leads WHERE id = ? LIMIT 1")
    .bind(id)
    .first();
}

async function dbListLeads(env, limit = 50) {
  if (!env.GMP_DB) return [];
  await ensureAgentIdSchema(env);
  const result = await env.GMP_DB.prepare(
    "SELECT * FROM agentid_leads ORDER BY datetime(created_at) DESC LIMIT ?"
  ).bind(limit).all();
  return result.results || [];
}

async function dbListPurchases(env, limit = 50) {
  if (!env.GMP_DB) return [];
  await ensureAgentIdSchema(env);
  const result = await env.GMP_DB.prepare(
    "SELECT * FROM agentid_purchases ORDER BY datetime(created_at) DESC LIMIT ?"
  ).bind(limit).all();
  return result.results || [];
}

async function dbListOnboarding(env, limit = 25) {
  if (!env.GMP_DB) return [];
  await ensureAgentIdSchema(env);
  const result = await env.GMP_DB.prepare(
    "SELECT * FROM agentid_onboarding ORDER BY datetime(created_at) DESC LIMIT ?"
  ).bind(limit).all();
  return result.results || [];
}

async function dbListEvents(env, limit = 100) {
  if (!env.GMP_DB) return [];
  await ensureAgentIdSchema(env);
  const result = await env.GMP_DB.prepare(
    "SELECT * FROM agentid_events ORDER BY datetime(created_at) DESC LIMIT ?"
  ).bind(limit).all();
  return result.results || [];
}

async function dbUpsertLead(env, lead) {
  if (!env.GMP_DB) return lead;
  await ensureAgentIdSchema(env);
  const now = new Date().toISOString();
  const payload = {
    id: lead.id || crypto.randomUUID(),
    created_at: lead.created_at || now,
    updated_at: now,
    source_page: cleanText(lead.source_page || "/", 200),
    conversation_id: cleanText(lead.conversation_id || "", 120),
    crm_stage: cleanText(lead.crm_stage || defaultLeadStage(lead.lead_status || lead.leadTag || "COLD", lead.purchaseStatus), 80),
    lead_status: cleanText(lead.lead_status || "COLD", 20).toUpperCase(),
    lead_score: Number(lead.lead_score || 0),
    name: cleanText(lead.name || "", 120),
    email: cleanEmail(lead.email || ""),
    phone: cleanPhone(lead.phone || ""),
    business_name: cleanText(lead.business_name || "", 160),
    website: cleanUrl(lead.website || ""),
    business_type: cleanText(lead.business_type || "", 120),
    pain_point: cleanText(lead.pain_point || "", 300),
    desired_automation: cleanText(lead.desired_automation || "", 300),
    automation_theme: cleanText(lead.automation_theme || leadTheme(lead.desired_automation || lead.pain_point || ""), 80),
    current_tools: cleanText(lead.current_tools || "", 300),
    common_objection: cleanText(lead.common_objection || "", 80),
    recommended_agent_type: cleanText(lead.recommended_agent_type || "", 120),
    recommended_package: cleanText(lead.recommended_package || "", 120),
    budget_range: cleanText(lead.budget_range || "", 80),
    timeline: cleanText(lead.timeline || "", 80),
    preferred_contact_method: cleanText(lead.preferred_contact_method || "", 80),
    best_time_to_contact: cleanText(lead.best_time_to_contact || "", 80),
    preferred_meeting_windows: cleanText(lead.preferred_meeting_windows || "", 500),
    meeting_timezone: cleanText(lead.meeting_timezone || "", 100),
    transcript_summary: cleanText(lead.transcript_summary || "", 1000),
    full_transcript: cleanText(lead.full_transcript || "", 12000),
    next_action: cleanText(lead.next_action || "", 300),
    assigned_to: cleanText(lead.assigned_to || "owner", 80),
    follow_up_status: cleanText(lead.follow_up_status || "queued", 40),
    contact_consent: lead.contact_consent ? 1 : 0,
    marketing_consent: lead.marketing_consent ? 1 : 0,
    booked_call: lead.booked_call ? 1 : 0,
    quote_requested: lead.quote_requested ? 1 : 0,
    purchase_intent: cleanText(lead.purchase_intent || "", 80),
    purchase_id: cleanText(lead.purchase_id || "", 120),
    onboarding_id: cleanText(lead.onboarding_id || "", 120),
    dashboard_token: cleanText(lead.dashboard_token || "", 120),
    notes: cleanText(lead.notes || "", 1200),
  };

  await env.GMP_DB.prepare(
    `INSERT INTO agentid_leads (
      id, created_at, updated_at, source_page, conversation_id, crm_stage, lead_status, lead_score,
      name, email, phone, business_name, website, business_type, pain_point, desired_automation,
      automation_theme, current_tools, common_objection, recommended_agent_type, recommended_package,
      budget_range, timeline, preferred_contact_method, best_time_to_contact, preferred_meeting_windows, meeting_timezone, transcript_summary,
      full_transcript, next_action, assigned_to, follow_up_status, contact_consent, marketing_consent,
      booked_call, quote_requested, purchase_intent, purchase_id, onboarding_id, dashboard_token, notes
    ) VALUES (
      ?,?,?,?,?,?,?,?,?,?,
      ?,?,?,?,?,?,?,?,?,?,
      ?,?,?,?,?,?,?,?,?,?,
      ?,?,?,?,?,?,?,?,?,?,?
    )
    ON CONFLICT(id) DO UPDATE SET
      updated_at=excluded.updated_at,
      source_page=excluded.source_page,
      conversation_id=excluded.conversation_id,
      crm_stage=excluded.crm_stage,
      lead_status=excluded.lead_status,
      lead_score=excluded.lead_score,
      name=excluded.name,
      email=excluded.email,
      phone=excluded.phone,
      business_name=excluded.business_name,
      website=excluded.website,
      business_type=excluded.business_type,
      pain_point=excluded.pain_point,
      desired_automation=excluded.desired_automation,
      automation_theme=excluded.automation_theme,
      current_tools=excluded.current_tools,
      common_objection=excluded.common_objection,
      recommended_agent_type=excluded.recommended_agent_type,
      recommended_package=excluded.recommended_package,
      budget_range=excluded.budget_range,
      timeline=excluded.timeline,
      preferred_contact_method=excluded.preferred_contact_method,
      best_time_to_contact=excluded.best_time_to_contact,
      preferred_meeting_windows=excluded.preferred_meeting_windows,
      meeting_timezone=excluded.meeting_timezone,
      transcript_summary=excluded.transcript_summary,
      full_transcript=excluded.full_transcript,
      next_action=excluded.next_action,
      assigned_to=excluded.assigned_to,
      follow_up_status=excluded.follow_up_status,
      contact_consent=excluded.contact_consent,
      marketing_consent=excluded.marketing_consent,
      booked_call=excluded.booked_call,
      quote_requested=excluded.quote_requested,
      purchase_intent=excluded.purchase_intent,
      purchase_id=excluded.purchase_id,
      onboarding_id=excluded.onboarding_id,
      dashboard_token=excluded.dashboard_token,
      notes=excluded.notes
    `
  ).bind(
    payload.id,
    payload.created_at,
    payload.updated_at,
    payload.source_page,
    payload.conversation_id || null,
    payload.crm_stage,
    payload.lead_status,
    payload.lead_score,
    payload.name || null,
    payload.email || null,
    payload.phone || null,
    payload.business_name || null,
    payload.website || null,
    payload.business_type || null,
    payload.pain_point || null,
    payload.desired_automation || null,
    payload.automation_theme || null,
    payload.current_tools || null,
    payload.common_objection || null,
    payload.recommended_agent_type || null,
    payload.recommended_package || null,
    payload.budget_range || null,
    payload.timeline || null,
    payload.preferred_contact_method || null,
    payload.best_time_to_contact || null,
    payload.preferred_meeting_windows || null,
    payload.meeting_timezone || null,
    payload.transcript_summary || null,
    payload.full_transcript || null,
    payload.next_action || null,
    payload.assigned_to || null,
    payload.follow_up_status || null,
    payload.contact_consent,
    payload.marketing_consent,
    payload.booked_call,
    payload.quote_requested,
    payload.purchase_intent || null,
    payload.purchase_id || null,
    payload.onboarding_id || null,
    payload.dashboard_token || null,
    payload.notes || null,
  ).run();

  return { ...lead, ...payload };
}

async function dbUpsertOnboarding(env, record) {
  if (!env.GMP_DB) return record;
  await ensureAgentIdSchema(env);
  const now = new Date().toISOString();
  const payload = {
    id: record.id || crypto.randomUUID(),
    created_at: record.created_at || now,
    updated_at: now,
    lead_id: cleanText(record.lead_id || "", 120),
    purchase_id: cleanText(record.purchase_id || "", 120),
    package_tier: cleanText(record.package_tier || "", 120),
    business_name: cleanText(record.business_name || "", 160),
    website_url: cleanUrl(record.website_url || ""),
    business_type: cleanText(record.business_type || "", 120),
    main_service: cleanText(record.main_service || "", 200),
    target_customers: cleanText(record.target_customers || "", 300),
    main_problem: cleanText(record.main_problem || "", 300),
    current_lead_process: cleanText(record.current_lead_process || "", 300),
    current_followup_process: cleanText(record.current_followup_process || "", 300),
    common_questions: cleanText(record.common_questions || "", 1000),
    services_offered: cleanText(record.services_offered || "", 1000),
    pricing_information: cleanText(record.pricing_information || "", 500),
    business_hours: cleanText(record.business_hours || "", 200),
    service_area: cleanText(record.service_area || "", 200),
    contact_methods: cleanText(record.contact_methods || "", 300),
    booking_process: cleanText(record.booking_process || "", 300),
    tools_used: cleanText(record.tools_used || "", 500),
    staff_alerts: cleanText(record.staff_alerts || "", 500),
    tone: cleanText(record.tone || "", 200),
    allowed_to_say: cleanText(record.allowed_to_say || "", 500),
    never_to_say: cleanText(record.never_to_say || "", 500),
    escalation_rules: cleanText(record.escalation_rules || "", 1000),
    compliance_concerns: cleanText(record.compliance_concerns || "", 1000),
    training_files: cleanText(record.training_files || "", 2000),
    desired_launch_date: cleanText(record.desired_launch_date || "", 80),
    build_status_stage: cleanText(record.build_status_stage || "onboarding_needed", 80),
    build_status_index: Number(record.build_status_index || 0),
    recommended_agent_name: cleanText(record.recommended_agent_name || "", 120),
    recommended_agent_type: cleanText(record.recommended_agent_type || "", 120),
    customer_blueprint_html: String(record.customer_blueprint_html || ""),
    internal_blueprint_json: JSON.stringify(record.internal_blueprint_json || {}),
    agent_blueprint_json: JSON.stringify(record.agent_blueprint_json || {}),
    system_prompt_text: String(record.system_prompt_text || ""),
    integration_plan_json: JSON.stringify(record.integration_plan_json || {}),
    dashboard_token: cleanText(record.dashboard_token || "", 120),
    launch_notes: cleanText(record.launch_notes || "", 1200),
  };

  await env.GMP_DB.prepare(
    `INSERT INTO agentid_onboarding (
      id, created_at, updated_at, lead_id, purchase_id, package_tier, business_name, website_url, business_type,
      main_service, target_customers, main_problem, current_lead_process, current_followup_process, common_questions,
      services_offered, pricing_information, business_hours, service_area, contact_methods, booking_process, tools_used,
      staff_alerts, tone, allowed_to_say, never_to_say, escalation_rules, compliance_concerns, training_files,
      desired_launch_date, build_status_stage, build_status_index, recommended_agent_name, recommended_agent_type,
      customer_blueprint_html, internal_blueprint_json, agent_blueprint_json, system_prompt_text, integration_plan_json,
      dashboard_token, launch_notes
    ) VALUES (
      ?,?,?,?,?,?,?,?,?,?,
      ?,?,?,?,?,?,?,?,?,?,
      ?,?,?,?,?,?,?,?,?,?,
      ?,?,?,?,?,?,?,?,?,?,
      ?
    )
    ON CONFLICT(id) DO UPDATE SET
      updated_at=excluded.updated_at,
      lead_id=excluded.lead_id,
      purchase_id=excluded.purchase_id,
      package_tier=excluded.package_tier,
      business_name=excluded.business_name,
      website_url=excluded.website_url,
      business_type=excluded.business_type,
      main_service=excluded.main_service,
      target_customers=excluded.target_customers,
      main_problem=excluded.main_problem,
      current_lead_process=excluded.current_lead_process,
      current_followup_process=excluded.current_followup_process,
      common_questions=excluded.common_questions,
      services_offered=excluded.services_offered,
      pricing_information=excluded.pricing_information,
      business_hours=excluded.business_hours,
      service_area=excluded.service_area,
      contact_methods=excluded.contact_methods,
      booking_process=excluded.booking_process,
      tools_used=excluded.tools_used,
      staff_alerts=excluded.staff_alerts,
      tone=excluded.tone,
      allowed_to_say=excluded.allowed_to_say,
      never_to_say=excluded.never_to_say,
      escalation_rules=excluded.escalation_rules,
      compliance_concerns=excluded.compliance_concerns,
      training_files=excluded.training_files,
      desired_launch_date=excluded.desired_launch_date,
      build_status_stage=excluded.build_status_stage,
      build_status_index=excluded.build_status_index,
      recommended_agent_name=excluded.recommended_agent_name,
      recommended_agent_type=excluded.recommended_agent_type,
      customer_blueprint_html=excluded.customer_blueprint_html,
      internal_blueprint_json=excluded.internal_blueprint_json,
      agent_blueprint_json=excluded.agent_blueprint_json,
      system_prompt_text=excluded.system_prompt_text,
      integration_plan_json=excluded.integration_plan_json,
      dashboard_token=excluded.dashboard_token,
      launch_notes=excluded.launch_notes`
  ).bind(
    payload.id,
    payload.created_at,
    payload.updated_at,
    payload.lead_id || null,
    payload.purchase_id || null,
    payload.package_tier || null,
    payload.business_name || null,
    payload.website_url || null,
    payload.business_type || null,
    payload.main_service || null,
    payload.target_customers || null,
    payload.main_problem || null,
    payload.current_lead_process || null,
    payload.current_followup_process || null,
    payload.common_questions || null,
    payload.services_offered || null,
    payload.pricing_information || null,
    payload.business_hours || null,
    payload.service_area || null,
    payload.contact_methods || null,
    payload.booking_process || null,
    payload.tools_used || null,
    payload.staff_alerts || null,
    payload.tone || null,
    payload.allowed_to_say || null,
    payload.never_to_say || null,
    payload.escalation_rules || null,
    payload.compliance_concerns || null,
    payload.training_files || null,
    payload.desired_launch_date || null,
    payload.build_status_stage,
    payload.build_status_index,
    payload.recommended_agent_name || null,
    payload.recommended_agent_type || null,
    payload.customer_blueprint_html || null,
    payload.internal_blueprint_json,
    payload.agent_blueprint_json,
    payload.system_prompt_text || null,
    payload.integration_plan_json,
    payload.dashboard_token || null,
    payload.launch_notes || null,
  ).run();

  return { ...record, ...payload };
}

async function dbInsertFollowups(env, leadId, sequence) {
  if (!env.GMP_DB || !leadId || !Array.isArray(sequence) || !sequence.length) return;
  await ensureAgentIdSchema(env);
  const now = new Date().toISOString();
  for (const item of sequence) {
    await env.GMP_DB.prepare(
      `INSERT INTO agentid_followups (id, lead_id, step_number, subject, body, send_after_hours, consent_required, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         lead_id=excluded.lead_id,
         step_number=excluded.step_number,
         subject=excluded.subject,
         body=excluded.body,
         send_after_hours=excluded.send_after_hours,
         consent_required=excluded.consent_required,
         status=excluded.status,
         updated_at=excluded.updated_at`
    ).bind(
      `follow_${leadId}_${item.step}`,
      leadId,
      Number(item.step || 0),
      cleanText(item.subject || "", 160),
      cleanText(item.body || "", 1200),
      Number(item.send_after_hours || 0),
      item.consent_required === false ? 0 : 1,
      "queued",
      now,
      now,
    ).run();
  }
}

function writeAttributionAnalytics(env, payload, properties = {}) {
  if (!env.ATTRIBUTION_ANALYTICS || typeof env.ATTRIBUTION_ANALYTICS.writeDataPoint !== "function") return;
  const source = cleanText(properties.utm_source || properties.source || properties.traffic_source || "direct", 120);
  const medium = cleanText(properties.utm_medium || properties.medium || "none", 120);
  const campaign = cleanText(properties.utm_campaign || properties.campaign || "none", 160);
  const referrer = cleanText(properties.referrer_host || properties.referrer || "none", 200);
  const numericValue = Number(properties.value || properties.amount_cents || properties.scroll_percent || 0);
  env.ATTRIBUTION_ANALYTICS.writeDataPoint({
    blobs: [
      payload.event_name,
      payload.source_page,
      source,
      medium,
      campaign,
      referrer,
    ],
    doubles: [
      1,
      Number.isFinite(numericValue) ? numericValue : 0,
    ],
    indexes: [
      payload.session_id
        || payload.conversation_id
        || payload.lead_id
        || payload.id,
    ],
  });
}

async function dbInsertEvent(env, event, { ignoreDuplicate = false } = {}) {
  const properties = event.properties_json && typeof event.properties_json === "object"
    ? event.properties_json
    : {};
  const payload = {
    id: event.id || crypto.randomUUID(),
    created_at: event.created_at || new Date().toISOString(),
    event_name: cleanText(event.event_name || "event", 120),
    source_page: cleanText(event.source_page || "/", 200),
    conversation_id: cleanText(event.conversation_id || "", 120),
    lead_id: cleanText(event.lead_id || "", 120),
    session_id: cleanText(event.session_id || "", 160),
    properties_json: JSON.stringify(properties),
    user_agent: cleanText(event.user_agent || "", 300),
  };
  if (!env.GMP_DB) {
    writeAttributionAnalytics(env, payload, properties);
    return { ...payload, recorded: true };
  }
  await ensureAgentIdSchema(env);
  const result = await env.GMP_DB.prepare(
    `INSERT INTO agentid_events (id, created_at, event_name, source_page, conversation_id, lead_id, session_id, properties_json, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ${ignoreDuplicate ? "ON CONFLICT(id) DO NOTHING" : `ON CONFLICT(id) DO UPDATE SET
       created_at=excluded.created_at,
       event_name=excluded.event_name,
       source_page=excluded.source_page,
       conversation_id=excluded.conversation_id,
       lead_id=excluded.lead_id,
       session_id=excluded.session_id,
       properties_json=excluded.properties_json,
       user_agent=excluded.user_agent`}`
  ).bind(
    payload.id,
    payload.created_at,
    payload.event_name,
    payload.source_page,
    payload.conversation_id || null,
    payload.lead_id || null,
    payload.session_id || null,
    payload.properties_json,
    payload.user_agent || null,
  ).run();
  const recorded = !ignoreDuplicate || Number(result?.meta?.changes || 0) > 0;
  if (recorded) writeAttributionAnalytics(env, payload, properties);
  return { ...payload, recorded };
}

export async function recordVerifiedPurchaseAnalytics(env, order) {
  const captureId = cleanText(order?.captureId || "", 120);
  const orderId = cleanText(order?.id || "", 80);
  if (!captureId || !orderId) return null;
  const attribution = order?.attribution && typeof order.attribution === "object" ? order.attribution : {};
  return dbInsertEvent(env, {
    id: `paypal:capture:${captureId}`,
    created_at: cleanText(order?.completedAt || new Date().toISOString(), 80),
    event_name: "purchase",
    source_page: cleanText(order?.sourcePage || "/paypal/complete", 200),
    session_id: orderId,
    properties_json: {
      transaction_id: orderId,
      capture_id: captureId,
      provider_verified: true,
      capture_verified: true,
      payment_type: "paypal",
      value: Number(order?.amountCents || 0) / 100,
      currency: cleanText(order?.currency || "USD", 12).toUpperCase() || "USD",
      product_id: cleanText(order?.productId || "", 120),
      page_hostname: cleanText(attribution.page_hostname || attribution.landing_host || "", 160),
      landing_host: cleanText(attribution.landing_host || attribution.page_hostname || "", 160),
      landing_page: cleanText(attribution.landing_page || order?.sourcePage || "", 240),
      utm_source: cleanText(attribution.utm_source || "", 120),
      utm_medium: cleanText(attribution.utm_medium || "", 120),
      utm_campaign: cleanText(attribution.utm_campaign || "", 160),
      utm_content: cleanText(attribution.utm_content || "", 160),
      utm_term: cleanText(attribution.utm_term || "", 160),
      source: cleanText(attribution.source || "", 160),
      traffic_type: cleanText(attribution.traffic_type || "", 80),
    },
    user_agent: "server-verified-paypal-capture",
  }, { ignoreDuplicate: true });
}

async function queryD1First(env, sql, bindings = []) {
  if (!env.GMP_DB) return null;
  await ensureAgentIdSchema(env);
  const statement = env.GMP_DB.prepare(sql);
  const bound = bindings.length ? statement.bind(...bindings) : statement;
  return bound.first();
}

async function queryD1All(env, sql, bindings = []) {
  if (!env.GMP_DB) return [];
  await ensureAgentIdSchema(env);
  const statement = env.GMP_DB.prepare(sql);
  const bound = bindings.length ? statement.bind(...bindings) : statement;
  const result = await bound.all();
  return result.results || [];
}

async function dbGetPurchaseByToken(env, token) {
  if (!env.GMP_DB || !token) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_purchases WHERE dashboard_token = ? ORDER BY datetime(created_at) DESC LIMIT 1")
    .bind(token)
    .first();
}

async function dbGetOnboardingByToken(env, token) {
  if (!env.GMP_DB || !token) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_onboarding WHERE dashboard_token = ? ORDER BY datetime(created_at) DESC LIMIT 1")
    .bind(token)
    .first();
}

async function dbGetOnboardingByPurchase(env, purchaseId) {
  if (!env.GMP_DB || !purchaseId) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_onboarding WHERE purchase_id = ? ORDER BY datetime(created_at) DESC LIMIT 1")
    .bind(purchaseId)
    .first();
}

async function dbGetOnboardingByLead(env, leadId) {
  if (!env.GMP_DB || !leadId) return null;
  await ensureAgentIdSchema(env);
  return env.GMP_DB.prepare("SELECT * FROM agentid_onboarding WHERE lead_id = ? ORDER BY datetime(created_at) DESC LIMIT 1")
    .bind(leadId)
    .first();
}

async function rateLimit(env, request, scope = "form") {
  const kv = env.GMP_KV;
  const limits = scope === "event" ? EVENT_RATE_LIMIT : FORM_RATE_LIMIT;
  const ip = request.headers.get("cf-connecting-ip") || "0.0.0.0";
  const nativeLimiter = scope === "event" ? env.EVENT_RATE_LIMITER : env.FORM_RATE_LIMITER;
  let nativeLimiterActive = false;
  if (nativeLimiter && typeof nativeLimiter.limit === "function") {
    try {
      const result = await nativeLimiter.limit({ key: `${scope}:${ip}` });
      nativeLimiterActive = true;
      if (!result.success) return { ok: false, retryAfter: limits.windowSeconds };
    } catch (error) {
      console.warn("native rate limiter unavailable; using KV fallback", error);
    }
  }
  if (!kv) return { ok: true };
  const day = new Date().toISOString().slice(0, 10);
  const base = `agentid:rl:${scope}:${ip}`;
  const windowKey = `${base}:window`;
  const dayKey = `${base}:${day}`;
  const [windowCountRaw, dayCountRaw] = await Promise.all([
    nativeLimiterActive ? Promise.resolve("0") : kv.get(windowKey),
    kv.get(dayKey),
  ]);
  const windowCount = Number(windowCountRaw || 0);
  const dayCount = Number(dayCountRaw || 0);
  if (!nativeLimiterActive && windowCount >= limits.maxPerWindow) {
    return { ok: false, retryAfter: limits.windowSeconds };
  }
  if (dayCount >= limits.maxPerDay) return { ok: false, retryAfter: 86400 };
  const updates = [kv.put(dayKey, String(dayCount + 1), { expirationTtl: 86400 })];
  if (!nativeLimiterActive) {
    updates.push(kv.put(windowKey, String(windowCount + 1), { expirationTtl: limits.windowSeconds }));
  }
  await Promise.all(updates);
  return { ok: true };
}

async function verifyTurnstile(body, request, env) {
  const secret = String(env.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) return true;
  const responseToken = cleanText(body["cf-turnstile-response"] || body.turnstileToken || "", 4096);
  if (!responseToken) return false;
  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", responseToken);
  form.set("remoteip", request.headers.get("cf-connecting-ip") || "");
  const verification = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  const result = await verification.json().catch(() => null);
  const expectedHostname = new URL(siteUrl(env)).hostname.toLowerCase();
  return Boolean(
    result
    && result.success
    && String(result.hostname || "").toLowerCase() === expectedHostname
  );
}

async function sendWebhook(env, type, payload) {
  const url = String(env.CRM_WEBHOOK_URL || env.LEAD_WEBHOOK_URL || "").trim();
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type, payload }),
    });
  } catch (error) {
    console.debug("agentid webhook failed", error);
  }
}

function emailDeliveryResult({ delivered = false, provider = "none", code, detail = "", attempts = [] }) {
  return {
    ok: delivered,
    delivered,
    provider,
    code,
    ...(detail ? { detail } : {}),
    ...(attempts.length ? { attempts } : {}),
  };
}

function emailFailureDetail(error) {
  return cleanText(error instanceof Error ? error.message : error, 240) || "Email provider request failed.";
}

async function sendCloudflareOwnerEmail(env, subject, text, html, replyTo = "", recipientOverride = "") {
  const binding = env.TRANSACTIONAL_EMAIL;
  const recipient = cleanEmail(recipientOverride || env.OWNER_NOTIFICATION_EMAIL || "");
  const sender = cleanEmail(supportEmail(env));
  if (!binding || typeof binding.send !== "function") {
    return emailDeliveryResult({ provider: "cloudflare_send_email", code: "provider_not_configured" });
  }
  if (!recipient || !sender) {
    return emailDeliveryResult({ provider: "cloudflare_send_email", code: "provider_misconfigured" });
  }

  const message = {
    from: { name: brandName(env), email: sender },
    to: recipient,
    subject: cleanText(subject, 300),
    text: String(text || ""),
    html: String(html || ""),
  };
  const replyAddress = cleanEmail(replyTo);
  if (replyAddress) message.replyTo = replyAddress;

  try {
    const result = await binding.send(message);
    return {
      ...emailDeliveryResult({ delivered: true, provider: "cloudflare_send_email", code: "accepted" }),
      ...(result?.messageId ? { messageId: cleanText(result.messageId, 200) } : {}),
    };
  } catch (error) {
    const detail = emailFailureDetail(error);
    console.warn("gptmarketplus owner email delivery failed", { provider: "cloudflare_send_email", detail });
    return emailDeliveryResult({ provider: "cloudflare_send_email", code: "provider_error", detail });
  }
}

async function sendCloudflareCustomerEmail(env, recipient, subject, text, html) {
  const binding = env.CUSTOMER_EMAIL;
  const sender = cleanEmail(supportEmail(env));
  if (!binding || typeof binding.send !== "function") {
    return emailDeliveryResult({ provider: "cloudflare_customer_email", code: "provider_not_configured" });
  }
  if (!sender || !cleanEmail(recipient)) {
    return emailDeliveryResult({ provider: "cloudflare_customer_email", code: "provider_misconfigured" });
  }

  try {
    const result = await binding.send({
      from: { name: brandName(env), email: sender },
      to: cleanEmail(recipient),
      subject: cleanText(subject, 300),
      text: String(text || ""),
      html: String(html || ""),
    });
    return {
      ...emailDeliveryResult({ delivered: true, provider: "cloudflare_customer_email", code: "accepted" }),
      ...(result?.messageId ? { messageId: cleanText(result.messageId, 200) } : {}),
    };
  } catch (error) {
    const detail = emailFailureDetail(error);
    console.warn("gptmarketplus customer email delivery failed", { provider: "cloudflare_customer_email", detail });
    return emailDeliveryResult({ provider: "cloudflare_customer_email", code: "provider_error", detail });
  }
}

function combineEmailDeliveryFailures(results) {
  const attempts = results.map((result) => ({ provider: result.provider, code: result.code }));
  const providerFailure = results.find((result) => result.code === "provider_error" || result.code === "provider_misconfigured");
  return emailDeliveryResult({
    provider: providerFailure?.provider || "none",
    code: providerFailure?.code || "provider_not_configured",
    detail: providerFailure?.detail || "",
    attempts,
  });
}

async function googleOAuthGmailConnection(env, requiredScopes = ["https://www.googleapis.com/auth/gmail.send"]) {
  if (!env.GMP_KV || !env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET || !env.GOOGLE_OAUTH_TOKEN_KEY) {
    return null;
  }
  const connection = await env.GMP_KV.get("google-oauth:gmail-connection", "json");
  if (
    !connection?.ciphertext
    || !connection?.iv
    || !Array.isArray(connection.scopes)
    || !requiredScopes.every((scope) => connection.scopes.includes(scope))
  ) {
    return null;
  }
  return connection;
}

async function decryptGoogleOAuthRefreshToken(env, connection) {
  const rawKey = base64UrlToBytes(env.GOOGLE_OAUTH_TOKEN_KEY || "");
  const iv = base64UrlToBytes(connection.iv || "");
  if (rawKey.byteLength !== 32 || iv.byteLength !== 12) throw new Error("invalid_google_oauth_encryption_record");
  const key = await crypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    base64UrlToBytes(connection.ciphertext || ""),
  );
  return new TextDecoder().decode(plaintext);
}

async function gmailOAuthAccessToken(env, connection) {
  const refreshToken = await decryptGoogleOAuthRefreshToken(env, connection);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_OAUTH_CLIENT_ID,
      client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error(`Google OAuth token refresh returned HTTP ${response.status}`);
  return String(payload.access_token);
}

export async function googleOAuthGmailAccessToken(env, requiredScopes = []) {
  if (!env.GMP_KV || !env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET || !env.GOOGLE_OAUTH_TOKEN_KEY) {
    return { ok: false, code: "provider_not_configured" };
  }
  const stored = await env.GMP_KV.get("google-oauth:gmail-connection", "json");
  if (!stored?.ciphertext || !stored?.iv || !Array.isArray(stored.scopes)) {
    return { ok: false, code: "not_connected" };
  }
  if (!requiredScopes.every((scope) => stored.scopes.includes(scope))) {
    return { ok: false, code: "scope_not_granted" };
  }
  try {
    return {
      ok: true,
      accessToken: await gmailOAuthAccessToken(env, stored),
    };
  } catch (error) {
    console.warn("gptmarketplus Gmail OAuth access failed", {
      detail: cleanText(error instanceof Error ? error.message : error, 160),
    });
    return { ok: false, code: "token_refresh_failed" };
  }
}

function gmailRawMessage(env, recipient, subject, text, html, replyTo = "") {
  const sender = cleanEmail(env.GMAIL_SENDER_EMAIL || env.OWNER_NOTIFICATION_EMAIL || "");
  if (!sender) throw new Error("gmail_sender_not_configured");
  const boundary = `gptmarketplus-${bytesToBase64Url(crypto.getRandomValues(new Uint8Array(18)))}`;
  const wrapBase64 = (value) => textToBase64(value).replace(/.{1,76}/g, "$&\r\n").trimEnd();
  const headers = [
    `From: =?UTF-8?B?${textToBase64(brandName(env))}?= <${sender}>`,
    `To: ${recipient}`,
    `Subject: =?UTF-8?B?${textToBase64(cleanText(subject, 300))}?=`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
  ];
  const replyAddress = cleanEmail(replyTo);
  if (replyAddress) headers.push(`Reply-To: ${replyAddress}`);
  headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  return [
    ...headers,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

async function sendGmailOAuthEmail(env, recipient, subject, text, html, replyTo = "") {
  const to = cleanEmail(recipient);
  if (!to) return emailDeliveryResult({ provider: "gmail_oauth", code: "invalid_recipient" });
  try {
    const connection = await googleOAuthGmailConnection(env);
    if (!connection) return emailDeliveryResult({ provider: "gmail_oauth", code: "provider_not_configured" });
    const accessToken = await gmailOAuthAccessToken(env, connection);
    const raw = bytesToBase64Url(new TextEncoder().encode(gmailRawMessage(env, to, subject, text, html, replyTo)));
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ raw }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.id) throw new Error(`Gmail send returned HTTP ${response.status}`);
    return {
      ...emailDeliveryResult({ delivered: true, provider: "gmail_oauth", code: "delivered" }),
      messageId: cleanText(payload.id, 160),
    };
  } catch (error) {
    const detail = emailFailureDetail(error);
    console.warn("gptmarketplus email delivery failed", { provider: "gmail_oauth", detail });
    return emailDeliveryResult({ provider: "gmail_oauth", code: "provider_error", detail });
  }
}

export async function sendOwnerTransactionalEmail(env, subject, text, html, replyTo = "") {
  const cloudflareResult = await sendCloudflareOwnerEmail(env, subject, text, html, replyTo);
  if (cloudflareResult.delivered) return cloudflareResult;

  const gmailResult = await sendGmailOAuthEmail(
    env,
    cleanEmail(env.OWNER_NOTIFICATION_EMAIL || ownerEmail(env)),
    subject,
    text,
    html,
    replyTo,
  );
  if (gmailResult.delivered) return gmailResult;

  const resendResult = await sendResendEmail(env, [ownerEmail(env)], subject, text, html, replyTo);
  if (resendResult.delivered) return resendResult;
  return combineEmailDeliveryFailures([cloudflareResult, gmailResult, resendResult]);
}

export async function sendTransactionalEmailTo(env, recipient, subject, text, html, replyTo = "") {
  const destination = cleanEmail(recipient);
  if (!destination) return emailDeliveryResult({ code: "invalid_recipient" });
  const cloudflareResult = await sendCloudflareOwnerEmail(env, subject, text, html, replyTo, destination);
  if (cloudflareResult.delivered) return cloudflareResult;
  const gmailResult = await sendGmailOAuthEmail(env, destination, subject, text, html, replyTo);
  if (gmailResult.delivered) return gmailResult;
  const resendResult = await sendResendEmail(env, [destination], subject, text, html, replyTo);
  if (resendResult.delivered) return resendResult;
  return combineEmailDeliveryFailures([cloudflareResult, gmailResult, resendResult]);
}

export async function sendCustomerTransactionalEmail(env, to, subject, text, html) {
  const recipient = cleanEmail(to);
  if (!recipient) return emailDeliveryResult({ code: "invalid_recipient" });
  const cloudflareResult = await sendCloudflareCustomerEmail(env, recipient, subject, text, html);
  if (cloudflareResult.delivered) return cloudflareResult;
  const gmailResult = await sendGmailOAuthEmail(env, recipient, subject, text, html, "");
  if (gmailResult.delivered) return gmailResult;
  const resendResult = await sendResendEmail(env, [recipient], subject, text, html, "");
  if (resendResult.delivered) return resendResult;
  return combineEmailDeliveryFailures([cloudflareResult, gmailResult, resendResult]);
}

export async function customerEmailDeliveryStatus(env) {
  const cloudflareReady = Boolean(
    env.CUSTOMER_EMAIL
    && typeof env.CUSTOMER_EMAIL.send === "function"
    && cleanEmail(supportEmail(env)),
  );
  let gmailReady = false;
  try {
    const connection = await googleOAuthGmailConnection(env);
    gmailReady = Boolean(
      connection
      && cleanEmail(env.GMAIL_SENDER_EMAIL || env.OWNER_NOTIFICATION_EMAIL || ""),
    );
  } catch {
    gmailReady = false;
  }
  const resendReady = Boolean(
    String(env.RESEND_API_KEY || "").trim()
    && cleanEmail(env.EMAIL_FROM || supportEmail(env)),
  );
  return {
    ready: cloudflareReady || gmailReady || resendReady,
    providers: {
      cloudflare: cloudflareReady,
      gmailOAuth: gmailReady,
      resend: resendReady,
    },
  };
}

async function maybeSendOwnerEmail(env, subject, text, html, replyTo = "") {
  return sendOwnerTransactionalEmail(env, subject, text, html, replyTo);
}

async function notifyOwnerOfLead(env, lead) {
  const alert = buildOwnerLeadEmail(lead);
  const result = await maybeSendOwnerEmail(env, alert.subject, alert.text, alert.html, lead.email || "");
  const followUpStatus = result.delivered
    ? "owner_notified"
    : `notification_failed:${cleanText(result.code || "unknown", 20)}`;
  if (env.GMP_DB && lead.id) {
    await env.GMP_DB.prepare(
      "UPDATE agentid_leads SET follow_up_status = ?, updated_at = ? WHERE id = ?",
    ).bind(followUpStatus, new Date().toISOString(), lead.id).run();
  }
  if (!result.delivered) {
    console.warn("gptmarketplus owner lead alert not delivered", {
      provider: result.provider,
      code: result.code,
      leadId: lead.id,
    });
  }
  return result;
}

export async function notifyQueuedSalesReadyLeads(env, options = {}) {
  if (!env.GMP_DB) {
    return { ok: true, eligible: 0, claimed: 0, notified: 0, failed: 0, storage: "unavailable" };
  }
  const requestedLimit = Number(options.limit || 5);
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(10, requestedLimit)) : 5;
  const result = await env.GMP_DB.prepare(`
    SELECT * FROM agentid_leads
    WHERE contact_consent = 1
      AND follow_up_status = 'queued'
      AND crm_stage <> 'test_record'
      AND lead_status <> 'TEST'
      AND (
        booked_call = 1
        OR quote_requested = 1
        OR COALESCE(purchase_intent, '') <> ''
        OR lead_status = 'HOT'
      )
    ORDER BY booked_call DESC, quote_requested DESC, lead_score DESC, created_at DESC
    LIMIT ?
  `).bind(limit).all();
  const leads = Array.isArray(result.results) ? result.results : [];
  let claimed = 0;
  let notified = 0;
  let failed = 0;

  for (const lead of leads) {
    const claimedAt = new Date().toISOString();
    const claim = await env.GMP_DB.prepare(`
      UPDATE agentid_leads
      SET follow_up_status = 'notification_processing', updated_at = ?
      WHERE id = ? AND follow_up_status = 'queued'
    `).bind(claimedAt, lead.id).run();
    if (Number(claim.meta?.changes || 0) !== 1) continue;
    claimed += 1;
    try {
      const delivery = await notifyOwnerOfLead(env, { ...lead, notification_context: "backlog" });
      if (delivery.delivered) notified += 1;
      else failed += 1;
    } catch (error) {
      failed += 1;
      await env.GMP_DB.prepare(
        "UPDATE agentid_leads SET follow_up_status = ?, updated_at = ? WHERE id = ?",
      ).bind("notification_failed:exception", new Date().toISOString(), lead.id).run();
      console.warn("gptmarketplus queued sales lead alert failed", {
        leadId: lead.id,
        message: cleanText(error instanceof Error ? error.message : error, 160),
      });
    }
  }

  return {
    ok: failed === 0,
    eligible: leads.length,
    claimed,
    notified,
    failed,
    storage: "d1",
  };
}

function customerFollowupHtml(subject, body) {
  const safeBody = escapeHtml(body || "").replace(/\n/g, "<br>");
  return `<div style="font-family:Arial,sans-serif;line-height:1.55;color:#17211d;max-width:640px">
    <h1 style="font-size:24px">${escapeHtml(subject || "GPTMarketPlus follow-up")}</h1>
    <p>${safeBody}</p>
    <p>You can reply to this email if you need help with your request.</p>
  </div>`;
}

export async function sendQueuedCustomerFollowups(env, options = {}) {
  if (!env.GMP_DB) {
    return { ok: true, eligible: 0, claimed: 0, delivered: 0, failed: 0, storage: "unavailable" };
  }
  const requestedLimit = Number(options.limit || 10);
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(20, requestedLimit)) : 10;
  const leadId = cleanText(options.leadId || "", 120);
  const now = new Date().toISOString();
  const leadFilter = leadId ? "AND f.lead_id = ?" : "";
  const query = `
    SELECT f.*, l.email, l.name, l.crm_stage, l.lead_status, l.contact_consent, l.marketing_consent
    FROM agentid_followups f
    JOIN agentid_leads l ON l.id = f.lead_id
    WHERE l.contact_consent = 1
      AND l.crm_stage <> 'test_record'
      AND l.lead_status <> 'TEST'
      AND COALESCE(l.email, '') <> ''
      ${leadFilter}
      AND (f.consent_required = 0 OR l.marketing_consent = 1)
      AND (
        (f.status = 'queued' AND datetime(f.created_at, '+' || f.send_after_hours || ' hours') <= datetime(?))
        OR (f.status = 'delivery_failed' AND datetime(f.updated_at, '+24 hours') <= datetime(?))
      )
    ORDER BY f.step_number ASC, f.created_at ASC
    LIMIT ?
  `;
  const result = leadId
    ? await env.GMP_DB.prepare(query).bind(leadId, now, now, limit).all()
    : await env.GMP_DB.prepare(query).bind(now, now, limit).all();
  const followups = Array.isArray(result.results) ? result.results : [];
  let claimed = 0;
  let delivered = 0;
  let failed = 0;

  for (const followup of followups) {
    const claimedAt = new Date().toISOString();
    const claim = await env.GMP_DB.prepare(`
      UPDATE agentid_followups
      SET status = 'sending', updated_at = ?
      WHERE id = ? AND status IN ('queued', 'delivery_failed')
    `).bind(claimedAt, followup.id).run();
    if (Number(claim.meta?.changes || 0) !== 1) continue;
    claimed += 1;
    try {
      const recipient = cleanEmail(followup.email || "");
      const subject = cleanText(followup.subject || "GPTMarketPlus follow-up", 160);
      const body = cleanText(followup.body || "", 1200);
      const delivery = await sendCustomerTransactionalEmail(
        env,
        recipient,
        subject,
        body,
        customerFollowupHtml(subject, body),
      );
      const status = delivery.delivered ? "sent" : "delivery_failed";
      await env.GMP_DB.prepare(
        "UPDATE agentid_followups SET status = ?, updated_at = ? WHERE id = ?",
      ).bind(status, new Date().toISOString(), followup.id).run();
      if (delivery.delivered) delivered += 1;
      else failed += 1;
    } catch (error) {
      failed += 1;
      await env.GMP_DB.prepare(
        "UPDATE agentid_followups SET status = ?, updated_at = ? WHERE id = ?",
      ).bind("delivery_failed", new Date().toISOString(), followup.id).run();
      console.warn("gptmarketplus customer follow-up failed", {
        followupId: cleanText(followup.id || "", 120),
        message: cleanText(error instanceof Error ? error.message : error, 160),
      });
    }
  }

  return {
    ok: failed === 0,
    eligible: followups.length,
    claimed,
    delivered,
    failed,
    storage: "d1",
  };
}

async function maybeSendCustomerEmail(env, to, subject, text, html) {
  const result = await sendCustomerTransactionalEmail(env, to, subject, text, html);
  if (!result.delivered) {
    console.warn("gptmarketplus customer email not delivered", {
      provider: result.provider,
      code: result.code,
      detail: result.detail || "",
    });
  }
  return result;
}

async function sendResendEmail(env, recipients, subject, text, html, replyTo = "") {
  const apiKey = String(env.RESEND_API_KEY || "").trim();
  if (!apiKey) return emailDeliveryResult({ provider: "resend", code: "provider_not_configured" });
  const validRecipients = Array.isArray(recipients) ? recipients.map(cleanEmail).filter(Boolean) : [];
  if (!validRecipients.length) return emailDeliveryResult({ provider: "resend", code: "invalid_recipient" });
  const from = String(env.EMAIL_FROM || `GPTMarketPlus <${supportEmail(env)}>`).trim();
  const payload = {
    from,
    to: validRecipients,
    subject: cleanText(subject, 300),
    text: String(text || ""),
    html: String(html || ""),
  };
  const replyAddress = cleanEmail(replyTo);
  if (replyAddress) payload.reply_to = replyAddress;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Resend returned HTTP ${response.status}`);
    }
    return emailDeliveryResult({ delivered: true, provider: "resend", code: "delivered" });
  } catch (error) {
    const detail = emailFailureDetail(error);
    console.warn("gptmarketplus email delivery failed", { provider: "resend", detail });
    return emailDeliveryResult({ provider: "resend", code: "provider_error", detail });
  }
}

function buildOwnerLeadEmail(lead) {
  const baseSubject = lead.booked_call
    ? "New strategy call request from GPTMarketPlus"
    : lead.quote_requested
      ? "New quote request from GPTMarketPlus"
      : lead.purchase_intent
        ? "New purchase inquiry from GPTMarketPlus"
        : "HOT AI Services Lead from GPTMarketPlus";
  const subject = lead.notification_context === "backlog"
    ? `Sales backlog: ${baseSubject.replace(/^New /, "")}`
    : baseSubject;
  const text = [
    `Submitted: ${lead.created_at || ""}`,
    `Name: ${lead.name || ""}`,
    `Business: ${lead.business_name || ""}`,
    `Phone: ${lead.phone || ""}`,
    `Email: ${lead.email || ""}`,
    `Pain point: ${lead.pain_point || ""}`,
    `Budget: ${lead.budget_range || ""}`,
    `Timeline: ${lead.timeline || ""}`,
    `Preferred meeting windows: ${lead.preferred_meeting_windows || ""}`,
    `Meeting time zone: ${lead.meeting_timezone || ""}`,
    `Recommended package: ${lead.recommended_package || ""}`,
    `Lead score: ${lead.lead_score || 0}`,
    `Conversation summary: ${lead.transcript_summary || ""}`,
    `Suggested follow-up message: ${lead.next_action || ""}`,
  ].join("\n");
  const html = `
    <div style="font-family:ui-sans-serif,system-ui,sans-serif;color:#e5eef8;background:#06111d;padding:24px;border-radius:16px">
      <h2 style="margin-top:0;color:#8fd3ff">${escapeHtml(subject)}</h2>
      <p><strong>Submitted:</strong> ${escapeHtml(lead.created_at || "")}</p>
      <p><strong>Name:</strong> ${escapeHtml(lead.name || "")}</p>
      <p><strong>Business:</strong> ${escapeHtml(lead.business_name || "")}</p>
      <p><strong>Phone:</strong> ${escapeHtml(lead.phone || "")}</p>
      <p><strong>Email:</strong> ${escapeHtml(lead.email || "")}</p>
      <p><strong>Pain point:</strong> ${escapeHtml(lead.pain_point || "")}</p>
      <p><strong>Budget:</strong> ${escapeHtml(lead.budget_range || "")}</p>
      <p><strong>Timeline:</strong> ${escapeHtml(lead.timeline || "")}</p>
      <p><strong>Preferred meeting windows:</strong> ${escapeHtml(lead.preferred_meeting_windows || "")}</p>
      <p><strong>Meeting time zone:</strong> ${escapeHtml(lead.meeting_timezone || "")}</p>
      <p><strong>Recommended package:</strong> ${escapeHtml(lead.recommended_package || "")}</p>
      <p><strong>Lead score:</strong> ${escapeHtml(String(lead.lead_score || 0))}</p>
      <p><strong>Conversation summary:</strong> ${escapeHtml(lead.transcript_summary || "")}</p>
      <p><strong>Suggested follow-up message:</strong> ${escapeHtml(lead.next_action || "")}</p>
    </div>`;
  return { subject, text, html };
}

function buildCustomerFollowUpEmail(env, lead) {
  const sequence = generateFollowUpSequence(lead, env);
  const first = sequence[0] || {
    subject: "We received your AI agent request",
    body: "Thanks for checking out GPTMarketPlus. The next step is a quick strategy call so we can map the best workflow.",
  };
  const html = `
    <div style="font-family:ui-sans-serif,system-ui,sans-serif;color:#e5eef8;background:#06111d;padding:24px;border-radius:16px">
      <h2 style="margin-top:0;color:#8fd3ff">${escapeHtml(first.subject)}</h2>
      <p>${escapeHtml(first.body)}</p>
    </div>`;
  return { subject: first.subject, text: first.body, html };
}

function leadQualificationQuestions() {
  return [
    "What type of business do you run?",
    "What are you trying to fix first: missed leads, slow follow-up, too many repetitive questions, scheduling, customer support, internal tasks, or something else?",
    "How soon do you want this working?",
    "Do you have a rough budget range in mind?",
    "What name, email, and phone number should we use for the build?",
  ];
}

function parseLeadStageFromMessage(text) {
  const haystack = String(text || "").toLowerCase();
  if (/book|schedule|call|consult/.test(haystack)) return "strategy_call_booked";
  if (/quote|proposal|estimate/.test(haystack)) return "proposal_sent";
  if (/deposit|paid|checkout|purchase/.test(haystack)) return "deposit_paid";
  if (/onboarding/.test(haystack)) return "onboarding_started";
  return "";
}

function buildLeadFlowSummary(lead) {
  return buildLeadSummary(lead);
}

function normalizeChatState(state = {}) {
  return {
    step: Number(state.step || 0),
    businessType: cleanText(state.businessType || "", 120),
    painPoint: cleanText(state.painPoint || "", 300),
    urgency: cleanText(state.urgency || "", 80),
    budgetRange: cleanText(state.budgetRange || "", 80),
    name: cleanText(state.name || "", 120),
    email: cleanEmail(state.email || ""),
    phone: cleanPhone(state.phone || ""),
    businessName: cleanText(state.businessName || "", 160),
    website: cleanUrl(state.website || ""),
    currentTools: cleanText(state.currentTools || "", 300),
    preferredContactMethod: cleanText(state.preferredContactMethod || "", 80),
    bestTimeToContact: cleanText(state.bestTimeToContact || "", 80),
    desiredAutomation: cleanText(state.desiredAutomation || "", 300),
    leadTag: cleanText(state.leadTag || "", 20),
    leadScore: Number(state.leadScore || 0),
    recommendedPackage: cleanText(state.recommendedPackage || "", 120),
    recommendedAgentType: cleanText(state.recommendedAgentType || "", 120),
    transcriptSummary: cleanText(state.transcriptSummary || "", 1000),
    fullTranscript: cleanText(state.fullTranscript || "", 12000),
    nextAction: cleanText(state.nextAction || "", 300),
    contactConsent: Boolean(state.contactConsent),
    marketingConsent: Boolean(state.marketingConsent),
    conversationComplete: Boolean(state.conversationComplete),
    leadId: cleanText(state.leadId || "", 120),
    crmStage: cleanText(state.crmStage || "", 80),
    commonObjection: cleanText(state.commonObjection || "", 80),
    sourcePage: cleanText(state.sourcePage || "/", 200),
  };
}

function classifyUrgency(text) {
  const haystack = String(text || "").toLowerCase();
  if (/immediately|asap|right away|today/.test(haystack)) return "Immediately";
  if (/this week|week/.test(haystack)) return "This week";
  if (/this month|month/.test(haystack)) return "This month";
  return "Just researching";
}

function classifyBudget(text) {
  const haystack = String(text || "").toLowerCase();
  if (/under\s*\$?500|<\s*\$?500|budget.*500/.test(haystack)) return "Under $500";
  if (/500[-–]\s*1,?500|500\s*to\s*1,?500/.test(haystack)) return "$500-$1,500";
  if (/1,?500[-–]\s*3,?500|1,?500\s*to\s*3,?500/.test(haystack)) return "$1,500-$3,500";
  if (/3,?500\+|above\s*3,?500|over\s*3,?500/.test(haystack)) return "$3,500+";
  return "Not sure yet";
}

function detectContactDetails(text) {
  const body = String(text || "");
  const email = extractEmailAddress(body);
  const phone = body.match(/(\+?\d[\d(). -]{7,}\d)/)?.[1] || "";
  const website = body.match(/https?:\/\/[^\s]+|(?:www\.)[^\s]+/i)?.[0] || "";
  return {
    email: cleanEmail(email),
    phone: cleanPhone(phone),
    website: cleanUrl(website),
  };
}

function leadScoreLabel(score) {
  return leadTagFromScore(score);
}

function buildChatSummary(lead) {
  return [
    `${lead.leadTag || "COLD"} LEAD`,
    lead.businessType || "business type not provided",
    lead.painPoint || "pain point not provided",
    lead.budgetRange || "budget not provided",
    lead.timeline || "timeline not provided",
    `recommended ${lead.recommendedPackage || "Starter Agent"}`,
  ].join(" | ");
}

function chatQuickReplies(state) {
  const replies = [];
  if (!state.businessType) {
    replies.push({ label: "Local service business", value: "Local service business" });
    replies.push({ label: "Contractor", value: "Contractor" });
    replies.push({ label: "Agency", value: "Agency" });
  } else if (!state.painPoint) {
    replies.push({ label: "Missed leads", value: "missed leads" });
    replies.push({ label: "Too many questions", value: "too many repetitive questions" });
    replies.push({ label: "Scheduling", value: "scheduling" });
  } else if (!state.urgency) {
    replies.push({ label: "Immediately", value: "immediately" });
    replies.push({ label: "This week", value: "this week" });
    replies.push({ label: "This month", value: "this month" });
    replies.push({ label: "Just researching", value: "just researching" });
  } else if (!state.budgetRange) {
    replies.push({ label: "Under $500", value: "under $500" });
    replies.push({ label: "$500-$1,500", value: "$500-$1,500" });
    replies.push({ label: "$1,500-$3,500", value: "$1,500-$3,500" });
    replies.push({ label: "$3,500+", value: "$3,500+" });
  } else {
    replies.push({ label: "Build the $29 Starter System", value: "build the $29 starter system" });
    replies.push({ label: "Book My Free AI Strategy Call", value: "book my free ai strategy call" });
    replies.push({ label: "Request a Custom Quote", value: "request a custom quote" });
    replies.push({ label: "Start With a Basic Website Agent", value: "start with a basic website agent" });
    replies.push({ label: "Build My Business Automation System", value: "build my business automation system" });
  }
  return replies;
}

function replyForObjection(message) {
  const haystack = String(message || "").toLowerCase();
  return CHAT_OBJECTIONS.find((item) => item.match.some((needle) => haystack.includes(needle))) || null;
}

function hotLeadMessage() {
  return "Based on your answers, you’re a strong fit for a custom AI agent system. The best next step is to book a free strategy call so we can map the exact workflow and quote it correctly.";
}

function warmLeadMessage(packageName) {
  return `You look like a strong fit for ${packageName}. Start with the $29 Launch Kit to build the first usable workflow now, or book a free strategy call when you want implementation help.`;
}

function coldLeadMessage() {
  return "That’s fine. I can keep this practical and simply send the AI Automation Audit Checklist so you can see what might be worth automating first.";
}

async function groundedAnswerForChat(env, message) {
  if (!shouldUseGroundedAgentIdAnswer(message)) return null;

  let answer = null;
  if (agentIdGenAiConfig(env).configured) {
    answer = await runGroundedProviderAttempt(
      "google_cloud_agent_search",
      (signal) => answerFromAgentIdKnowledge(env, message, signal),
      { env, timeoutMs: GOOGLE_GROUNDED_LOOKUP_TIMEOUT_MS },
    );
  }
  if (isValidGroundedAnswer(answer)) return answer;

  if (env.AGENTID_AI_SEARCH) {
    answer = await runGroundedProviderAttempt(
      "cloudflare_ai_search",
      () => answerFromCloudflareKnowledge(env, message),
      { env, timeoutMs: CLOUDFLARE_GROUNDED_LOOKUP_TIMEOUT_MS },
    );
  }
  return isValidGroundedAnswer(answer) ? answer : null;
}

async function handleChat(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);
  }

  const limit = await rateLimit(env, request, "chat");
  if (!limit.ok) {
    return jsonResponse({ ok: false, error: "Rate limited.", retryAfter: limit.retryAfter }, 429);
  }

  const conversationId = cleanText(body.conversationId || "", 120) || crypto.randomUUID();
  const sourcePage = cleanText(body.sourcePage || "/", 200) || "/";
  const message = cleanText(body.message || "", 2000);
  const incomingState = normalizeChatState(body.state || {});
  const transcript = Array.isArray(incomingState.messages)
    ? incomingState.messages.slice()
    : [];
  const currentLead = (await dbGetLeadByConversation(env, conversationId)) || {};
  const objection = replyForObjection(message);
  const objectionCode = objectionTag(message);
  const objectionCta = ["cost", "uncertain", "chatbot"].includes(objectionCode)
    ? { label: "Build My $29 Starter System", href: "/ai-agent-launch-kit?source=chat" }
    : null;
  const contactDetails = detectContactDetails(message);

  const state = normalizeChatState({
    ...currentLead,
    ...incomingState,
    sourcePage,
    conversationId,
  });

  state.fullTranscript = [
    ...(state.fullTranscript ? [state.fullTranscript] : []),
    `Visitor: ${message}`,
  ].join("\n");

  const groundedAnswer = await groundedAnswerForChat(env, message);
  if (isValidGroundedAnswer(groundedAnswer)) {
    state.fullTranscript = [
      state.fullTranscript,
      `GPTMarketPlus grounded answer: ${groundedAnswer.answer}`,
    ].filter(Boolean).join("\n");
    const eventPromise = dbInsertEvent(env, {
      event_name: "genai_grounded_answer",
      source_page: sourcePage,
      conversation_id: conversationId,
      properties_json: {
        sourceCount: groundedAnswer.sources.length,
        groundingScore: groundedAnswer.groundingScore,
        provider: groundedAnswer.provider,
      },
      user_agent: request.headers.get("user-agent") || "",
    }).catch(() => null);
    if (ctx?.waitUntil) ctx.waitUntil(eventPromise);
    else await eventPromise;
    return jsonResponse({
      ok: true,
      conversationId,
      reply: groundedAnswer.answer,
      state,
      grounded: true,
      groundingProvider: groundedAnswer.provider,
      sources: groundedAnswer.sources,
      quickReplies: groundedAnswer.relatedQuestions.map((question) => ({
        label: question,
        value: question,
      })),
      cta: objectionCta || {
        label: "View GPTMarketPlus Pricing",
        href: "/pricing",
      },
    });
  }

  let reply = "";
  let quickReplies = [];
  let nextAction = "";
  let cta = objectionCta || {
    label: "Book My Free AI Strategy Call",
    href: "/book-a-consultation",
  };

  const incompleteQualification = !state.businessType || !state.painPoint || !state.urgency || !state.budgetRange;
  if (objection && incompleteQualification) {
    state.commonObjection = objectionCode || state.commonObjection || "";
    if (!state.businessType) {
      reply = `${objection.reply} What type of business do you run?`;
      quickReplies = [
        { label: "Local service business", value: "Local service business" },
        { label: "Contractor", value: "Contractor" },
        { label: "Agency", value: "Agency" },
      ];
    } else if (!state.painPoint) {
      reply = `${objection.reply} What are you trying to fix first: missed leads, slow follow-up, too many repetitive questions, scheduling, customer support, internal tasks, or something else?`;
      quickReplies = [
        { label: "Missed leads", value: "missed leads" },
        { label: "Too many questions", value: "too many repetitive questions" },
        { label: "Scheduling", value: "scheduling" },
      ];
    } else if (!state.urgency) {
      reply = `${objection.reply} How soon do you want this working?`;
      quickReplies = [
        { label: "Immediately", value: "Immediately" },
        { label: "This week", value: "This week" },
        { label: "This month", value: "This month" },
        { label: "Just researching", value: "Just researching" },
      ];
    } else {
      reply = `${objection.reply} Do you have a rough budget range in mind?`;
      quickReplies = [
        { label: "Under $500", value: "Under $500" },
        { label: "$500-$1,500", value: "$500-$1,500" },
        { label: "$1,500-$3,500", value: "$1,500-$3,500" },
        { label: "$3,500+", value: "$3,500+" },
        { label: "Not sure yet", value: "Not sure yet" },
      ];
    }
  } else if (!state.businessType) {
    state.businessType = message;
    state.step = 1;
    reply = "What are you trying to fix first: missed leads, slow follow-up, too many repetitive questions, scheduling, customer support, internal tasks, or something else?";
  } else if (!state.painPoint) {
    state.painPoint = message;
    state.desiredAutomation = message;
    state.step = 2;
    reply = "How soon do you want this working?";
    quickReplies = [
      { label: "Immediately", value: "Immediately" },
      { label: "This week", value: "This week" },
      { label: "This month", value: "This month" },
      { label: "Just researching", value: "Just researching" },
    ];
  } else if (!state.urgency) {
    state.urgency = classifyUrgency(message);
    state.timeline = state.urgency;
    state.step = 3;
    reply = "Do you have a rough budget range in mind?";
    quickReplies = [
      { label: "Under $500", value: "Under $500" },
      { label: "$500-$1,500", value: "$500-$1,500" },
      { label: "$1,500-$3,500", value: "$1,500-$3,500" },
      { label: "$3,500+", value: "$3,500+" },
      { label: "Not sure yet", value: "Not sure yet" },
    ];
  } else if (!state.budgetRange) {
    state.budgetRange = classifyBudget(message);
    state.step = 4;
    reply = "What name, email, and phone number should we use for the build? If you have a website, include that too.";
    quickReplies = [];
  } else {
    const contact = detectContactDetails(message);
    state.name = state.name || cleanText(body.name || "", 120) || "";
    state.email = state.email || contact.email || cleanEmail(body.email || "");
    state.phone = state.phone || contact.phone || cleanPhone(body.phone || "");
    state.businessName = state.businessName || cleanText(body.businessName || "", 160);
    state.website = state.website || contact.website || cleanUrl(body.website || "");
    state.currentTools = state.currentTools || cleanText(body.currentTools || "", 300);
    state.preferredContactMethod = state.preferredContactMethod || cleanText(body.preferredContactMethod || "email", 80);
    state.bestTimeToContact = state.bestTimeToContact || cleanText(body.bestTimeToContact || "", 80);
    state.contactConsent = body.contactConsent === true || body.contactConsent === "1" || body.contactConsent === 1;
    state.marketingConsent = body.marketingConsent === true || body.marketingConsent === "1" || body.marketingConsent === 1;
    state.step = 5;

    const recommendedPackage = packageBySignals(state);
    const recommendedAgent = recommendedAgentForBusinessType(state.businessType);
    const score = scoreLead(state);
    const leadTag = leadScoreLabel(score);
    state.leadScore = score;
    state.leadTag = leadTag;
    state.recommendedPackage = recommendedPackage;
    state.recommendedAgentType = recommendedAgent.agentType || "Website Sales Agent";
    state.transcriptSummary = buildChatSummary({
      leadTag,
      businessType: state.businessType,
      painPoint: state.painPoint,
      budgetRange: state.budgetRange,
      timeline: state.timeline,
      recommendedPackage,
    });
    state.nextAction = leadTag === "HOT" ? hotLeadMessage() : leadTag === "WARM" ? warmLeadMessage(recommendedPackage) : coldLeadMessage();
    state.crmStage = leadTag === "HOT" ? "qualified" : leadTag === "WARM" ? "follow_up_needed" : "new_lead";

    reply = objection
      ? `${objection.reply} ${state.leadTag === "HOT" ? hotLeadMessage() : state.leadTag === "WARM" ? warmLeadMessage(recommendedPackage) : coldLeadMessage()}`
      : state.leadTag === "HOT"
        ? hotLeadMessage()
        : state.leadTag === "WARM"
          ? warmLeadMessage(recommendedPackage)
          : coldLeadMessage();

    const hasContact = Boolean(state.email || state.phone);
    const qualifiedLead = {
      conversation_id: conversationId,
      source_page: sourcePage,
      crm_stage: state.crmStage,
      lead_status: state.leadTag,
      lead_score: state.leadScore,
      name: state.name,
      email: state.email,
      phone: state.phone,
      business_name: state.businessName,
      website: state.website,
      business_type: state.businessType,
      pain_point: state.painPoint,
      desired_automation: state.desiredAutomation,
      automation_theme: leadTheme(state.desiredAutomation || state.painPoint),
      current_tools: state.currentTools,
      common_objection: objectionTag(message) || state.commonObjection || "",
      recommended_agent_type: state.recommendedAgentType,
      recommended_package: state.recommendedPackage,
      budget_range: state.budgetRange,
      timeline: state.timeline,
      preferred_contact_method: state.preferredContactMethod,
      best_time_to_contact: state.bestTimeToContact,
      transcript_summary: state.transcriptSummary,
      full_transcript: state.fullTranscript,
      next_action: state.nextAction,
      follow_up_status: "queued",
      contact_consent: hasContact,
      marketing_consent: state.marketingConsent,
      booked_call: /book/.test((message || "").toLowerCase()) ? 1 : 0,
      quote_requested: /quote|estimate|proposal/.test((message || "").toLowerCase()) ? 1 : 0,
      purchase_intent: /deposit|purchase|buy/.test((message || "").toLowerCase()) ? "purchase" : "",
      dashboard_token: currentLead.dashboard_token || crypto.randomUUID().replace(/-/g, ""),
      id: currentLead.id || crypto.randomUUID(),
      notes: objection ? objection.reply : "",
    };
    const classification = classifyLeadRecord(env, qualifiedLead);
    if (classification.excluded) {
      state.leadTag = "TEST";
      state.crmStage = "test_record";
      qualifiedLead.crm_stage = "test_record";
      qualifiedLead.lead_status = "TEST";
      qualifiedLead.follow_up_status = "excluded_test";
      qualifiedLead.next_action = "Internal or synthetic record excluded from sales follow-up.";
      qualifiedLead.notes = cleanText([
        qualifiedLead.notes,
        `classification:${classification.reason}`,
      ].filter(Boolean).join(" | "), 1200);
    }

    const savedLead = await dbUpsertLead(env, qualifiedLead);
    state.leadId = savedLead.id;
    state.dashboardToken = savedLead.dashboard_token || state.dashboardToken || crypto.randomUUID().replace(/-/g, "");
    if (leadTag === "HOT" || savedLead.booked_call || savedLead.quote_requested || savedLead.purchase_intent) {
      cta = { label: "Book My Free AI Strategy Call", href: "/book-a-consultation" };
    } else if (leadTag === "WARM") {
      cta = { label: "Build My $29 Starter System", href: "/ai-agent-launch-kit?source=chat" };
    } else {
      cta = { label: "Build My $29 Starter System", href: "/ai-agent-launch-kit?source=chat" };
    }

    if (!classification.excluded) {
      const followUps = generateFollowUpSequence({
        ...savedLead,
        recommendedPackage,
        leadTag,
      }, env);
      await dbInsertFollowups(env, savedLead.id, followUps);
    }

    if (!classification.excluded && (leadTag === "HOT" || savedLead.booked_call || savedLead.quote_requested || savedLead.purchase_intent)) {
      ctx && ctx.waitUntil && ctx.waitUntil(sendWebhook(env, "hot_lead", { ...savedLead, summary: state.transcriptSummary }));
      ctx && ctx.waitUntil && ctx.waitUntil(notifyOwnerOfLead(env, savedLead));
    } else if (!classification.excluded && savedLead.email && state.marketingConsent) {
      const template = buildCustomerFollowUpEmail(env, savedLead);
      ctx && ctx.waitUntil && ctx.waitUntil(maybeSendCustomerEmail(env, savedLead.email, template.subject, template.text, template.html));
    }

    await dbInsertEvent(env, {
      event_name: classification.excluded ? "test_submission" : "chat_complete",
      source_page: sourcePage,
      conversation_id: conversationId,
      lead_id: savedLead.id,
      properties_json: {
        leadTag: classification.excluded ? "TEST" : leadTag,
        recommendedPackage,
        recommendedAgentType: state.recommendedAgentType,
      },
      user_agent: request.headers.get("user-agent") || "",
    });

    quickReplies = chatQuickReplies(state);
    if (leadTag === "HOT") {
      nextAction = "The best next step is to book a free strategy call.";
    } else if (leadTag === "WARM") {
      nextAction = "Start with the $29 Launch Kit, or request implementation help when you are ready.";
    } else {
      nextAction = "Start with the $29 Launch Kit and turn one workflow into a usable starter system.";
    }
    state.nextAction = nextAction;
    state.conversationComplete = true;
    reply = `${reply} ${nextAction}`;

    return jsonResponse({
      ok: true,
      conversationId,
      reply,
      state,
      grounded: false,
      groundingProvider: null,
      sources: [],
      leadCaptured: !classification.excluded && Boolean(state.email || state.phone),
      leadTag: classification.excluded ? "TEST" : leadTag,
      leadScore: score,
      recommendedPackage,
      recommendedAgentType: state.recommendedAgentType,
      summary: state.transcriptSummary,
      cta,
      quickReplies,
      nextAction,
    });
  }

  state.leadScore = scoreLead(state);
  state.leadTag = leadScoreLabel(state.leadScore);
  state.recommendedPackage = packageBySignals(state);
  state.recommendedAgentType = recommendedAgentForBusinessType(state.businessType).agentType;
  state.desiredAutomation = state.desiredAutomation || state.painPoint || "";
  state.transcriptSummary = buildChatSummary({
    leadTag: state.leadTag,
    businessType: state.businessType,
    painPoint: state.painPoint,
    budgetRange: state.budgetRange,
    timeline: state.timeline,
    recommendedPackage: state.recommendedPackage,
  });
  quickReplies = chatQuickReplies(state);
  const partialLead = {
    id: currentLead.id || state.leadId || crypto.randomUUID(),
    conversation_id: conversationId,
    source_page: sourcePage,
    crm_stage: state.crmStage || defaultLeadStage(state.leadTag),
    lead_status: state.leadTag,
    lead_score: state.leadScore,
    name: state.name || "",
    email: state.email || "",
    phone: state.phone || "",
    business_name: state.businessName || "",
    website: state.website || "",
    business_type: state.businessType || "",
    pain_point: state.painPoint || "",
    desired_automation: state.desiredAutomation || state.painPoint || "",
    automation_theme: leadTheme(state.desiredAutomation || state.painPoint || ""),
    current_tools: state.currentTools || "",
    common_objection: state.commonObjection || "",
    recommended_agent_type: state.recommendedAgentType || "",
    recommended_package: state.recommendedPackage || "",
    budget_range: state.budgetRange || "",
    timeline: state.timeline || "",
    preferred_contact_method: state.preferredContactMethod || "",
    best_time_to_contact: state.bestTimeToContact || "",
    transcript_summary: state.transcriptSummary || "",
    full_transcript: state.fullTranscript || "",
    next_action: state.nextAction || "",
    follow_up_status: "queued",
    contact_consent: Boolean(state.email || state.phone),
    marketing_consent: state.marketingConsent,
    booked_call: 0,
    quote_requested: 0,
    purchase_intent: "",
    dashboard_token: currentLead.dashboard_token || state.dashboardToken || crypto.randomUUID().replace(/-/g, ""),
    notes: state.nextAction || "",
  };
  const savedLead = await dbUpsertLead(env, partialLead);
  state.leadId = savedLead.id;
  state.dashboardToken = savedLead.dashboard_token;

  return jsonResponse({
    ok: true,
    conversationId,
    reply,
    state,
    grounded: false,
    groundingProvider: null,
    sources: [],
    leadCaptured: Boolean(state.email || state.phone),
    leadTag: state.leadTag,
    leadScore: state.leadScore,
    recommendedPackage: state.recommendedPackage,
    recommendedAgentType: state.recommendedAgentType,
    summary: state.transcriptSummary,
    cta,
    quickReplies,
    nextAction,
  });
}

function renderHomePage(env, state) {
  const agentIdSite = isAgentIdSite(env);
  const hero = agentIdSite
    ? {
      eyebrow: "AgentID Services",
      title: "AI agents that capture leads, automate follow-up, and keep your business moving",
      lede: "AgentID Services designs practical AI workflows for lead capture, customer response, scheduling, follow-up, and internal operations—with clear scope and human handoff.",
      primaryPath: "/book-a-consultation?source=homepage",
      primaryLabel: "Book a Free AI Strategy Call",
      secondaryPath: "/ai-agent-launch-kit",
      secondaryLabel: "Get the $29 Launch Kit",
      trustLine: "Clear scope, human handoff, and measurable next steps—without a vague chatbot demo.",
      ownershipLabel: "AgentID Services delivery advantages",
      finalEyebrow: "Ready to improve response time?",
      finalTitle: "Get a scoped AI automation plan",
      finalDescription: "Tell us where leads, requests, or repetitive work are getting stuck. We will map the first workflow and show the next practical step.",
      finalLabel: "Request My Plan",
      description: "AgentID Services designs and implements practical AI agents for lead capture, customer response, scheduling, follow-up, and internal operations with clear scope and human handoff.",
    }
    : {
      eyebrow: "GPTMarketPlus",
      title: "Build Your First AI Agent Starter System for $29",
      seoTitle: "AI Agent Launch Kit for Small Business — $29",
      lede: "Answer guided questions and leave with a launch setup brief, tailored workflow brief, starter system prompt, lead intake, follow-up, scenario QA, and 30-day scorecard. Need implementation? Request a scoped custom plan after a free strategy call.",
      primaryPath: "/ai-agent-launch-kit?source=homepage",
      primaryLabel: "Get the $29 Launch Kit",
      secondaryPath: "/book-a-consultation?source=homepage",
      secondaryLabel: "Book a Free AI Strategy Call",
      trustLine: "One-time $29 Launch Kit with private PayPal-gated delivery. Custom installation and integrations are scoped separately before payment.",
      ownershipLabel: "GPTMarketPlus product and delivery advantages",
      finalEyebrow: "Ready to build the first workflow?",
      finalTitle: "Start with the $29 AI Agent Launch Kit",
      finalDescription: "Build a launch setup brief, tailored starter prompt, workflow map, lead-intake plan, follow-up sequence, scenario QA checklist, and 30-day scorecard in your private workspace. If you need implementation, book a free strategy call instead.",
      finalLabel: "Get the $29 Launch Kit",
      finalSecondaryPath: "/book-a-consultation?source=homepage-final",
      finalSecondaryLabel: "Book a Free AI Strategy Call",
      description: "Start with a $29 AI Agent Launch Kit for a usable first workflow, or request a scoped custom AI agent plan for lead capture, follow-up, and operations.",
    };
  const heroPrimaryTrackEvent = hero.primaryPath.startsWith("/ai-agent-launch-kit") ? "product_view" : "cta_click";
  const body = `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">${escapeHtml(hero.eyebrow)}</p>
        <h1>${escapeHtml(hero.title)}</h1>
        <p class="hero-lede">${escapeHtml(hero.lede)}</p>
        <div class="cta-row">
          <a class="button-primary" href="${escapeHtml(hero.primaryPath)}" data-track-event="${heroPrimaryTrackEvent}" data-track-label="${escapeHtml(hero.primaryLabel)}">${escapeHtml(hero.primaryLabel)}</a>
          <a class="button-secondary" href="${escapeHtml(hero.secondaryPath)}" data-track-event="cta_click" data-track-label="${escapeHtml(hero.secondaryLabel)}">${escapeHtml(hero.secondaryLabel)}</a>
        </div>
        <p class="trust-line">${escapeHtml(hero.trustLine)}</p>
        <ul class="benefit-list">
          <li>Capture leads 24/7</li>
          <li>Automate follow-up</li>
          <li>Answer customer questions</li>
          <li>Route requests to the right person</li>
          <li>Organize tasks and workflows</li>
          <li>Reduce repetitive admin work</li>
        </ul>
      </div>
      ${renderHeroVisual()}
    </section>

    <div class="ownership-strip" aria-label="${escapeHtml(hero.ownershipLabel)}">
      <span>First-party sales tool</span>
      <span>No platform lock-in</span>
      <span>Secure checkout</span>
      <span>Automated delivery</span>
    </div>

    ${!agentIdSite ? `
    <section class="section split-section home-launch-kit-bridge">
      <div>
        ${renderSectionTitle("Start smaller", "Get one usable AI workflow for $29", "The Launch Kit is the primary self-serve path: answer the guided questions, receive a private workspace after verified PayPal capture, and leave with materials you can use or hand to an implementation partner.")}
        <ol class="benefit-list compact">
          <li><strong>Choose one bottleneck.</strong> Capture leads, answer approved questions, recover missed inquiries, or move one workflow toward booking.</li>
          <li><strong>Set the launch boundary.</strong> Record the channel, owner, baseline, success measure, consent rules, and human handoff before connecting tools.</li>
          <li><strong>Test before expanding.</strong> Use the generated starter prompt, scenario QA, follow-up messages, and 30-day scorecard with real operating data.</li>
        </ol>
      </div>
      <div class="cta-box">
        <p class="card-kicker">One-time product</p>
        <strong>$29 AI Agent Launch Kit</strong>
        <p>Private workspace, launch setup brief, tailored prompt, intake and consent fields, handoff rules, follow-up, QA, and scorecard.</p>
        <a class="button-primary" href="/ai-agent-launch-kit?source=homepage-product-bridge" data-track-event="product_view" data-track-label="Homepage Product Bridge Launch Kit">Build my first workflow for $29</a>
        <a class="button-secondary" href="/software-builds/ai-software-opportunity-report?utm_source=homepage&amp;utm_medium=owned&amp;utm_campaign=agentid_buyer_intent&amp;utm_content=opportunity_report" data-track-event="select_offer" data-track-label="Homepage Opportunity Report">Choose what to build for $24</a>
        <a class="button-secondary" href="/book-a-consultation?source=homepage-product-bridge-consultation" data-track-event="cta_click" data-track-label="Homepage Product Bridge Consultation">Need implementation? Request scope</a>
        <p class="form-note">Installation, credentials, integrations, production testing, and ongoing support require a separate written scope.</p>
      </div>
    </section>` : ""}

    ${renderOpportunityScannerBootstrap()}

    ${agentIdSite ? `
    <section class="section split-section">
      <div>
        ${renderSectionTitle("Built for accountable operations", "A clear path from request to completed work", "AgentID Services connects customer-facing intake with the people and systems responsible for the next step.")}
      </div>
      <div class="feature-rack">
        <article class="feature-card"><strong>Capture</strong><span>Collect the details a person needs to act.</span></article>
        <article class="feature-card"><strong>Qualify</strong><span>Separate routine requests from high-risk issues.</span></article>
        <article class="feature-card"><strong>Route</strong><span>Send the work to the right person or system.</span></article>
        <article class="feature-card"><strong>Prove</strong><span>Keep a record of the action, handoff, and result.</span></article>
      </div>
    </section>` : ""}

    <section class="section split-section">
      <div>
        ${renderSectionTitle("The problem", "Your business is losing time and leads to manual work", "Most businesses do not need more apps. They need systems that respond, organize, follow up, and move work forward automatically.")}
      </div>
      <div class="copy-stack">
        <p>Missed calls and slow replies. Leads that never get followed up. Repetitive questions from customers. Manual scheduling. Disorganized work requests. Staff wasting time on repeat admin tasks. No clear sales funnel from website visitors. No automation between forms, emails, CRM, calendar, and staff tasks.</p>
      </div>
    </section>

    <section class="section split-section">
      <div>
        ${renderSectionTitle("The solution", "GPTMarketPlus builds AI agents that work inside your business", "AI agents can answer common questions, qualify leads, collect customer details, send summaries to staff, create tasks, draft replies, follow up automatically, and connect with your existing tools.")}
      </div>
      <div class="feature-rack">
        <article class="feature-card"><strong>Answer</strong><span>Common customer questions quickly.</span></article>
        <article class="feature-card"><strong>Qualify</strong><span>Collect the details that matter.</span></article>
        <article class="feature-card"><strong>Schedule</strong><span>Move leads toward a booking.</span></article>
        <article class="feature-card"><strong>Follow Up</strong><span>Keep the lead from going cold.</span></article>
        <article class="feature-card"><strong>Organize</strong><span>Structure internal tasks and updates.</span></article>
        <article class="feature-card"><strong>Report</strong><span>Summaries for the owner or team.</span></article>
        <article class="feature-card"><strong>Sell</strong><span>Recommend the next step ethically.</span></article>
        <article class="feature-card"><strong>Support</strong><span>Reduce repetitive admin work.</span></article>
      </div>
    </section>

    <section class="section split-section">
      <div>
        ${renderSectionTitle("How it works", "A simple delivery process that keeps the build real", "")}
      </div>
      <div class="timeline">
        <div><strong>1. Audit your workflow</strong><span>We map the business problem first.</span></div>
        <div><strong>2. Design your AI agent</strong><span>We choose the right workflow and package.</span></div>
        <div><strong>3. Build and connect it</strong><span>We wire the site, forms, and tools.</span></div>
        <div><strong>4. Test and train it</strong><span>We verify the logic and handoff rules.</span></div>
        <div><strong>5. Launch and improve it</strong><span>We ship, monitor, and refine the system.</span></div>
      </div>
    </section>

    <section class="section">
      ${renderSectionTitle("Built for real business workflows", "Websites, forms, email, calendars, CRMs, spreadsheets, task boards, internal documents, and customer service scripts", "")}
      ${renderCardGrid([
        { kicker: "Front-end", title: "Website and landing pages", description: "Capture visitors with a clear call to action and a trained agent." },
        { kicker: "Communication", title: "Email and follow-up", description: "Keep leads moving without manual chasing." },
        { kicker: "Operations", title: "Calendars and task boards", description: "Turn requests into scheduled work and trackable tasks." },
        { kicker: "Data", title: "CRMs and spreadsheets", description: "Structured summaries and clean handoff data." },
      ])}
    </section>

    <section class="section">
      ${renderSectionTitle("Why businesses choose GPTMarketPlus", "Practical implementation. Clear pricing. Custom workflows.", "")}
      ${renderCardGrid([
        { title: "Practical implementation", description: "We build for the real workflow, not a demo.", kicker: "" },
        { title: "Clear pricing", description: "Starting prices are visible and easy to understand.", kicker: "" },
        { title: "Custom workflows", description: "The agent matches the business and the customer journey.", kicker: "" },
        { title: "Sales-focused design", description: "Every page and chat flow moves toward a next action.", kicker: "" },
        { title: "Ongoing support", description: "Managed plans are available when the build needs maintenance.", kicker: "" },
        { title: "Built for small business owners", description: "Simple language, useful prompts, and clear handoff steps.", kicker: "" },
      ])}
    </section>

    <section class="section">
      ${renderSectionTitle("Plan before you automate", "Free tools and practical AI agent guides", "Use the calculator, buyer guides, and templates to choose a workflow with a real owner, measurable value, and a safe human handoff.")}
      ${renderCardGrid([
        { kicker: "Free tool", title: "AI Automation ROI Calculator", description: "Estimate time savings, recovered contribution, cost, payback, and first-year ROI without treating gross sales as profit.", href: "/tools/ai-automation-roi-calculator" },
        { kicker: "Buyer guide", title: "AI Agents for Small Business", description: "Choose the right first workflow and avoid paying for a demo that never becomes useful.", href: "/guides/ai-agent-for-small-business" },
        { kicker: "Comparison", title: "AI Agent vs. Chatbot", description: "Understand when a chatbot is enough and when tool-connected action is worth the added complexity.", href: "/compare/ai-agent-vs-chatbot" },
        { kicker: "$29 workspace", title: "AI Agent Launch Kit", description: "Build a usable first-agent starter system with a launch setup brief, guided workspace, tailored prompt, workflow map, scenario QA, and scorecard.", href: "/ai-agent-launch-kit" },
      ], "Open resource")}
    </section>

    <section class="section split-section final-cta">
      <div>
        ${renderSectionTitle(hero.finalEyebrow, hero.finalTitle, hero.finalDescription)}
      </div>
      <div class="cta-box">
        <a class="button-primary" href="${escapeHtml(hero.primaryPath)}" data-track-event="${heroPrimaryTrackEvent}" data-track-label="${escapeHtml(hero.finalLabel)}">${escapeHtml(hero.finalLabel)}</a>
        ${hero.finalSecondaryPath ? `<a class="button-secondary" href="${escapeHtml(hero.finalSecondaryPath)}" data-track-event="cta_click" data-track-label="${escapeHtml(hero.finalSecondaryLabel)}">${escapeHtml(hero.finalSecondaryLabel)}</a>` : ""}
      </div>
    </section>
  `;

  return renderShell(env, {
    path: "/",
    title: hero.seoTitle || hero.title,
    description: hero.description,
    body,
    schema: [
      organizationSchema(env),
      professionalServiceSchema(env, "AI agent services"),
      contactPointSchema(env),
    ],
    bodyClass: "page-home",
  });
}

function renderServicesPage(env) {
  const body = `
    <section class="page-hero">
      ${renderPageTitle("Services", "Choose the business result your first AI workflow should deliver", "Start with faster lead response, consistent follow-up, customer self-service, or a cleaner handoff into your existing tools. We will scope one accountable workflow before recommending a larger build.")}
      <div class="cta-row">
        <a class="button-primary" href="/book-a-consultation?source=services" data-track-event="cta_click" data-track-label="Services Book Strategy Call">Map my first workflow</a>
        <a class="button-secondary" href="/ai-agent-launch-kit" data-track-event="product_view" data-track-label="Services View Launch Kit">Plan it myself for $29</a>
      </div>
      <p class="trust-line">Free strategy call for custom implementation. One-time $29 toolkit for businesses that want to plan before they buy.</p>
    </section>
    <section class="section">
      ${renderCardGrid(SERVICE_CARDS.map((item) => ({
        kicker: "Service",
        title: item.title,
        description: item.description,
        href: "/contact",
        trackEvent: "service_interest",
      })), "Request this service")}
    </section>
    ${renderConversionBridge("services")}
  `;
  return renderShell(env, {
    path: "/services",
    title: "Services",
    description: "Custom AI agent services, workflow automation, and AI website buildout.",
    body,
    schema: [organizationSchema(env), serviceSchema(env, "AI agent services", "Custom AI agent services, workflow automation, and AI website buildout.", "/services")],
    bodyClass: "page-services",
  });
}

function renderAgentsPage(env) {
  const body = `
    <section class="page-hero">
      ${renderPageTitle("AI Agents", "Choose the bottleneck you want an AI agent to remove", "Start with missed leads, slow follow-up, scheduling, customer questions, CRM handoff, or repetitive operations work.")}
      <div class="cta-row">
        <a class="button-primary" href="/ai-agent-launch-kit?source=ai-agents" data-track-event="product_view" data-track-label="AI Agents Build Launch Kit">Build my first workflow for $29</a>
        <a class="button-secondary" href="/book-a-consultation?source=ai-agents" data-track-event="cta_click" data-track-label="AI Agents Book Strategy Call">Match an agent to my workflow</a>
        <button class="button-secondary" type="button" data-open-agent-chat>Ask which agent fits</button>
      </div>
      <div class="selector-card">
        <label><span>Business type</span>
          <select id="business-type-select">
            <option value="">Choose your business type</option>
            ${businessTypeCatalog().map((type) => `<option value="${escapeHtml(type)}">${escapeHtml(type)}</option>`).join("")}
          </select>
        </label>
        <div class="selector-result" id="agent-recommendation">
          <strong>Recommended agent</strong>
          <p>Choose a business type to see the best fit.</p>
        </div>
      </div>
    </section>
    <section class="section">
      ${renderCardGrid(AGENT_TYPES.map((agent) => ({
        kicker: "Agent type",
        title: agent.title,
        description: `${agent.whatItDoes} ${agent.whoItIsFor} ${agent.benefit}`,
        href: `/contact?agent=${encodeURIComponent(agent.slug)}`,
        trackEvent: "agent_interest",
      })), "Request this agent")}
    </section>
    <script>
      document.addEventListener("DOMContentLoaded", () => {
        const select = document.getElementById("business-type-select");
        const target = document.getElementById("agent-recommendation");
        function update() {
          const value = String(select.value || "").toLowerCase();
          if (!value) {
            target.innerHTML = "<strong>Recommended agent</strong><p>Choose a business type to see the best fit.</p>";
            return;
          }
          const mapping = ${JSON.stringify(BUSINESS_RECOMMENDATIONS)};
          const match = mapping.find((item) => value.includes(item.match));
          const agentType = match ? match.agentType : "Website Sales Agent";
          const packageName = match ? match.package : "Starter Agent";
          target.replaceChildren();
          const heading = document.createElement("strong");
          heading.textContent = "Recommended agent";
          const summary = document.createElement("p");
          summary.textContent = agentType + " with the " + packageName + " package.";
          const launchKitLink = document.createElement("a");
          launchKitLink.className = "inline-action";
          launchKitLink.href = "/ai-agent-launch-kit?source=ai-agents-recommendation";
          launchKitLink.dataset.trackEvent = "product_view";
          launchKitLink.dataset.trackLabel = "AI Agents Recommendation Launch Kit";
          launchKitLink.textContent = "Build this first workflow for $29";
          target.append(heading, summary, launchKitLink);
          if (window.agentidTrackEvent) {
            window.agentidTrackEvent("package_recommendation", { businessType: select.value, agentType, packageName });
          }
        }
        select.addEventListener("change", update);
      });
    </script>
    ${renderConversionBridge("ai-agents")}
  `;
  return renderShell(env, {
    path: "/ai-agents",
    title: "AI Agents",
    description: "The agent types GPTMarketPlus can build for your business.",
    body,
    schema: [organizationSchema(env), serviceSchema(env, "AI agent builds", "The agent types GPTMarketPlus can build for your business.", "/ai-agents")],
    bodyClass: "page-agents",
  });
}

function renderPricingPage(env) {
  const paypalReady = paypalCheckoutReady(env);
  const makePayPalOrderForm = (product, cta = "Pay with PayPal") => `
    <form class="checkout-form paypal-checkout-form" data-agentid-form="1" data-endpoint="/api/paypal/orders/create" ${ecommerceCheckoutAttributes(product)}>
      <input type="hidden" name="productId" value="${escapeHtml(product.id)}">
      <input type="hidden" name="sourcePage" value="/pricing">
      <button class="button-secondary" type="submit">${escapeHtml(cta)}</button>
      <p class="form-status"></p>
    </form>`;
  const makePayPalForm = (product) => `
    <form class="checkout-form paypal-checkout-form" data-agentid-form="1" data-endpoint="/api/paypal/subscriptions/create">
      <input type="hidden" name="packageId" value="${escapeHtml(product.id)}">
      <input type="hidden" name="sourcePage" value="/pricing">
      <button class="button-secondary" type="submit">Subscribe with PayPal</button>
      <p class="form-status"></p>
    </form>`;

  const body = `
    <section class="page-hero">
      ${renderPageTitle("Pricing", "Choose the AI agent system that matches your next bottleneck", "Start with lead capture, add follow-up and integrations, or automate work across multiple teams.")}
      <p class="pricing-note">Final pricing depends on complexity, integrations, data sources, and compliance requirements.</p>
      <div class="cta-row">
        <a class="button-primary" href="/ai-agent-launch-kit?source=pricing-hero" data-track-event="product_view" data-track-label="Pricing View Launch Kit">Start with the $29 Launch Kit</a>
        <a class="button-secondary" href="/software-builds/ai-software-opportunity-report?utm_source=pricing&amp;utm_medium=owned&amp;utm_campaign=agentid_buyer_intent&amp;utm_content=opportunity_report" data-track-event="select_offer" data-track-label="Pricing Opportunity Report">Compare opportunities for $24</a>
        <a class="button-secondary" href="/book-a-consultation?source=pricing-hero" data-track-event="cta_click" data-track-label="Book a Free Strategy Call">Book a free strategy call</a>
        <button class="button-secondary" type="button" data-open-agent-chat data-track-event="pricing_assistant_click" data-track-label="Ask the Pricing Assistant">Ask the pricing assistant</button>
      </div>
    </section>
    <section class="section split-section product-offer primary-product-offer">
      <div>
        ${renderSectionTitle("Primary self-serve path", "Get one usable AI workflow for $29", "Use the private workspace to turn one business bottleneck into a launch setup brief, tailored starter prompt, lead-intake and handoff plan, follow-up sequence, scenario QA checklist, and first 30 days of measurement.")}
        <ul class="benefit-list compact">
          ${DIGITAL_PRODUCTS[0].includes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
        </ul>
        <p class="trust-line">This is a self-serve digital product, not an installation contract. Custom integrations, production testing, and ongoing support require a separate consultation, written scope, and fulfillment plan.</p>
      </div>
      <div class="cta-box">
        <strong>${moneyWithCents(DIGITAL_PRODUCTS[0].price)} one-time</strong>
        <p>Private workspace and starter pack after verified PayPal capture.</p>
        <div class="checkout-stack">
          ${paypalReady ? makePayPalOrderForm(DIGITAL_PRODUCTS[0], "Buy the $29 Launch Kit with PayPal") : ""}
          ${!paypalReady ? `<a class="button-primary" href="/contact?intent=launch_kit">Request the launch kit</a>` : ""}
        </div>
        <a class="button-secondary" href="/ai-agent-launch-kit?source=pricing-primary-offer" data-track-event="product_view" data-track-label="Pricing Primary Launch Kit Details">See everything included</a>
        <a class="button-secondary" href="/software-builds/ai-software-opportunity-report?utm_source=pricing&amp;utm_medium=owned&amp;utm_campaign=agentid_buyer_intent&amp;utm_content=opportunity_report" data-track-event="select_offer" data-track-label="Pricing Opportunity Report Details">Not sure what to build? Get the $24 report</a>
      </div>
    </section>
    ${renderViewItemTracking(DIGITAL_PRODUCTS[0])}
    <section class="section pricing-grid">
      ${PRICING_TIERS.map((tier) => `
        <article class="price-card">
          <p class="card-kicker">${escapeHtml(tier.name)}</p>
          <strong>${escapeHtml(packagePriceLabel(tier.name))}</strong>
          <p>${escapeHtml(tier.summary)}</p>
          <ul>${tier.includes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
          <div class="checkout-stack">
            <a class="button-secondary" href="/book-a-consultation?package=${encodeURIComponent(tier.id)}&amp;source=pricing-custom" data-track-event="cta_click" data-track-label="Request scoped ${escapeHtml(tier.name)} consultation">Request a scoped consultation</a>
          </div>
        </article>
      `).join("")}
    </section>
    <section class="section support-grid">
      ${MONTHLY_SUPPORT.map((plan) => `
        <article class="support-card">
          <p class="card-kicker">Support plan</p>
          <strong>Starting at ${moneyWithCents(plan.price)}</strong>
          <p>${escapeHtml(plan.name)}</p>
          <span>${escapeHtml(plan.summary)}</span>
          <a class="button-secondary" href="/contact">Discuss support</a>
        </article>
      `).join("")}
    </section>
    <section class="section">
      ${renderSectionTitle(
        "Advertise with GPTMarketPlus",
        "Apply for reviewed 30-day sponsor inventory",
        "Reach visitors researching AI agents, automation, business software, and implementation services. Sponsor applications are reviewed before billing or placement."
      )}
      <div class="support-grid sponsor-pricing-grid">
        ${SPONSOR_SUBSCRIPTIONS.map((plan) => `
          <article class="support-card sponsor-price-card">
            <p class="card-kicker">${escapeHtml(plan.placement)}</p>
            <strong>${escapeHtml(sponsorPlanPriceLabel(plan))}</strong>
            <p>${escapeHtml(plan.name)}</p>
            <span>${escapeHtml(plan.summary)}</span>
            <span class="form-note">${escapeHtml(sponsorPlanBillingLabel(plan))}</span>
            <div class="checkout-stack">
              <a class="button-secondary" href="/contact?intent=sponsor&amp;package=${encodeURIComponent(plan.id)}" data-track-event="advertiser_plan_select" data-track-label="${escapeHtml(plan.id)}">${escapeHtml(sponsorPlanCtaLabel(plan))}</a>
            </div>
          </article>
        `).join("")}
      </div>
      <p class="form-note"><strong>PayPal-only billing:</strong> applying is free and creates no charge. The CPC pilot is funded by PayPal invoice after approval. Eligible recurring placements use PayPal Subscriptions only after written inventory and fulfillment terms are accepted.</p>
      <div class="cta-row">
        <a class="button-secondary" href="/advertise" data-track-event="advertiser_interest" data-track-label="View Advertising Details">View advertising details</a>
        <a class="button-secondary" href="/ad-network" data-track-event="advertiser_interest" data-track-label="View Ad Inventory">View all ad inventory</a>
      </div>
    </section>
    <section class="section deposit-grid">
      ${DEPOSITS.map((deposit) => `
        <article class="support-card">
          <p class="card-kicker">${escapeHtml(deposit.name)}</p>
          <strong>${moneyWithCents(deposit.price)}</strong>
          <span>Secure your build slot with a deposit. Final scope and pricing will be confirmed after your strategy call.</span>
          <div class="checkout-stack">
            <a class="button-secondary" href="/book-a-consultation?source=pricing-deposit">Confirm scope before paying</a>
          </div>
        </article>
      `).join("")}
    </section>
  `;

  return renderShell(env, {
    path: "/pricing",
    title: "Pricing",
    description: "Starter, Growth, and Business Automation pricing tiers with deposit options.",
    body,
    schema: [organizationSchema(env), serviceSchema(env, "AI agent pricing", "Starter, Growth, and Business Automation pricing tiers with deposit options.", "/pricing")],
    bodyClass: "page-pricing",
  });
}

function renderUseCasesPage(env) {
  const body = `
    <section class="page-hero">
      ${renderPageTitle("Use Cases", "See the workflow, human handoff, and measurable outcome before you buy", "Explore realistic ways to capture leads, speed up response, automate follow-up, and organize repetitive work without fake case studies or promised results.")}
      <div class="cta-row">
        <a class="button-primary" href="/ai-agent-launch-kit?source=use-cases" data-track-event="product_view" data-track-label="Use Cases Build Launch Kit">Build the first workflow for $29</a>
        <a class="button-secondary" href="/book-a-consultation?source=use-cases" data-track-event="cta_click" data-track-label="Use Cases Book Strategy Call">Map my first workflow</a>
        <button class="button-secondary" type="button" data-open-agent-chat>Ask which workflow fits</button>
      </div>
      <p class="trust-line">Bring one bottleneck to the free strategy call, or use the Launch Kit to score and document it yourself.</p>
    </section>
    <section class="section">
      ${renderCardGrid(USE_CASES.map((item) => ({
        kicker: "Use case",
        title: item.title,
        description: item.description,
        href: `/contact?use_case=${encodeURIComponent(item.title)}`,
        trackEvent: "use_case_interest",
      })), "Plan this workflow")}
    </section>
    ${renderConversionBridge("use-cases")}
  `;
  return renderShell(env, {
    path: "/use-cases",
    title: "Use Cases",
    description: "Realistic use cases for contractors, real estate, facilities, medical offices, and agencies.",
    body,
    schema: [organizationSchema(env), serviceSchema(env, "AI agent use cases", "Realistic use cases for contractors, real estate, facilities, medical offices, and agencies.", "/use-cases")],
    bodyClass: "page-use-cases",
  });
}

function resourceLinkTitle(path) {
  if (path === "/pricing") return "Pricing";
  if (path === "/contact") return "Request an AI Agent Plan";
  if (path === "/book-a-consultation") return "Book a Free Strategy Call";
  if (path === "/ai-agents") return "Explore AI Agent Types";
  if (path === "/use-cases") return "AI Agent Use Cases";
  if (path === "/tools/ai-automation-roi-calculator") return "AI Automation ROI Calculator";
  if (path === "/ai-agent-launch-kit") return "AI Agent Launch Kit";
  if (path === "/small-business-crm-automation") return "Small Business CRM Automation";
  if (path === "/ai-receptionist-software") return "AI Receptionist Software Comparison";
  if (path === "/ai-marketing-automation") return "AI Marketing Automation for Small Business";
  if (path === "/ai-sales-funnel") return "AI Sales Funnel Automation";
  return RESOURCE_PAGES.find((page) => page.path === path)?.title || toTitle(path.split("/").filter(Boolean).pop() || path);
}

function canonicalInternalPath(env, path) {
  if (!isAgentIdSite(env)) return path;
  return AGENTID_THIN_TRAFFIC_REDIRECTS.get(normalizePath(path)) || path;
}

function renderResourcesPage(env) {
  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("Resource center", "Make a better AI automation decision", "Use original guides, practical templates, and a client-side ROI calculator to choose a narrow workflow, set safe boundaries, and measure whether it works.")}
        <div class="cta-row">
          <a class="button-primary" href="/ai-agent-launch-kit?source=resources" data-track-event="product_view" data-track-label="View Launch Kit">Build the $29 starter system</a>
          <a class="button-secondary" href="/book-a-consultation?source=resources" data-track-event="cta_click" data-track-label="Resources Book Strategy Call">Map it with us for free</a>
          <a class="button-secondary" href="/tools/ai-automation-roi-calculator" data-track-event="resource_click" data-track-label="Open ROI Calculator">Calculate potential value</a>
        </div>
      </div>
      <div class="side-note">
        <p class="card-kicker">Start here</p>
        <strong>Pick one workflow with a clear owner and outcome.</strong>
        <p>Useful automation begins with the work, not the model. Map the request, rules, tools, human handoff, and success metric before buying software.</p>
      </div>
    </section>
    <section class="section">
      ${renderSectionTitle("Guides and templates", "Practical answers for buyers and operators", "Each resource is written for a decision someone needs to make, not to manufacture another keyword page.")}
      ${renderCardGrid(RESOURCE_PAGES.map((page) => ({
        kicker: page.category,
        title: page.title,
        description: page.description,
        href: canonicalInternalPath(env, page.path),
      })), "Read resource")}
    </section>
    <section class="section">
      ${renderSectionTitle("Popular topic hubs", "Continue into the workflows Google users are already researching", "These pages connect pricing, software selection, marketing automation, and funnel design to the detailed guides above.")}
      ${renderCardGrid([
        {
          kicker: "2026 comparison",
          title: "AI Receptionist Software Comparison",
          description: "Compare voice, WhatsApp, booking, human handoff, compliance, agency resale, and current pricing.",
          href: "/ai-receptionist-software",
        },
        {
          kicker: "Implementation system",
          title: "AI Marketing Automation for Small Business",
          description: "Connect demand, capture, qualification, follow-up, human decisions, and revenue attribution.",
          href: canonicalInternalPath(env, "/ai-marketing-automation"),
        },
        {
          kicker: "Seven-stage playbook",
          title: "AI Sales Funnel Automation",
          description: "Map a measured sales funnel from search demand through qualification, payment, and verified profit.",
          href: canonicalInternalPath(env, "/ai-sales-funnel"),
        },
      ], "Open topic")}
    </section>
    <section class="section split-section product-offer">
      <div>
        ${renderSectionTitle("Interactive workspace", "Turn the guidance into a usable starter system", DIGITAL_PRODUCTS[0].summary)}
        <ul class="benefit-list compact">
          ${DIGITAL_PRODUCTS[0].includes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
        </ul>
      </div>
      <div class="cta-box">
        <strong>${moneyWithCents(DIGITAL_PRODUCTS[0].price)} one-time</strong>
        <a class="button-primary" href="/ai-agent-launch-kit?source=resources-offer">Build the AI Agent Launch Kit</a>
      </div>
    </section>`;

  return renderShell(env, {
    path: "/resources",
    title: "AI Agent Resources",
    description: "Practical guides, templates, comparisons, and tools for planning useful business AI agents.",
    body,
    schema: [
      organizationSchema(env),
      collectionPageSchema(env),
      breadcrumbSchema(env, [
        { name: "Home", path: "/" },
        { name: "Resources", path: "/resources" },
      ]),
    ],
    bodyClass: "page-resources",
  });
}

function renderResourceEvidenceSection(page) {
  const pricing = Array.isArray(page.pricingSnapshot) ? page.pricingSnapshot : [];
  const faqs = Array.isArray(page.faqs) ? page.faqs : [];
  const sources = Array.isArray(page.sources) ? page.sources : [];
  if (!pricing.length && !faqs.length && !sources.length) return "";

  return `
    ${pricing.length ? `<section class="section resource-evidence">
      ${renderSectionTitle("Published pricing snapshot", "What AI receptionist plans cost in August 2026", "This is a dated comparison of public vendor pages, not a universal market average or a paid ranking. Prices and allowances can change; verify the linked source before buying.")}
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Provider</th><th>Published price</th><th>Included usage or billing model</th></tr></thead>
          <tbody>
            ${pricing.map((item) => `<tr>
              <td><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener nofollow">${escapeHtml(item.provider)}</a></td>
              <td>${escapeHtml(item.publishedPrice)}</td>
              <td>${escapeHtml(item.usageModel)}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>
      <p class="trust-line">Sources checked ${escapeHtml(page.updatedLabel || "August 7, 2026")}. GPTMarketPlus did not receive payment for inclusion. Compare total cost at your expected volume, not only the lowest advertised base price.</p>
    </section>` : ""}
    ${faqs.length ? `<section class="section resource-faq">
      ${renderSectionTitle(page.faqKicker || "Pricing questions", page.faqTitle || "AI receptionist cost FAQ", page.faqDescription || "Use these answers to turn a headline price into a realistic monthly budget.")}
      <div class="feature-rack">
        ${faqs.map((item) => `<article class="feature-card"><h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p></article>`).join("")}
      </div>
    </section>` : ""}
    ${sources.length ? `<section class="section resource-sources">
      ${renderSectionTitle("Primary sources", "Verify the current platform guidance", "These official references support the documented states and recovery boundaries in this guide. Platform behavior can change, so review the current source before acting.")}
      <ul class="benefit-list compact">
        ${sources.map((source) => `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.name)}</a></li>`).join("")}
      </ul>
    </section>` : ""}`;
}

function renderResourcePromotionBridge(page) {
  const promotion = page.promotion;
  if (!promotion) {
    return renderConversionBridge(page.path === "/guides/ai-agent-for-small-business" ? "Small Business AI Guide" : page.title);
  }
  return `
    <section class="section split-section final-cta" data-conversion-bridge="${escapeHtml(page.title)}">
      <div>
        ${renderSectionTitle(promotion.kicker, promotion.title, promotion.description)}
        <p class="trust-line">${escapeHtml(promotion.limitation)}</p>
      </div>
      <div class="cta-box">
        <strong>${escapeHtml(promotion.priceLabel)}</strong>
        <p>Review the live scope, privacy boundary, archive hash, and payment terms before approving settlement.</p>
        <a class="button-primary" href="${escapeHtml(promotion.href)}" data-track-event="select_offer" data-track-label="Supabase Recovery Guide x402">${escapeHtml(promotion.actionLabel)}</a>
        <a class="button-secondary" href="/products" data-track-event="resource_click" data-track-label="Supabase Recovery Guide Product Catalog">Compare all products</a>
      </div>
    </section>`;
}

function renderResourceArticlePage(env, page) {
  const body = `
    <article class="resource-article">
      <header class="page-hero resource-hero">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><a href="/resources">Resources</a><span aria-hidden="true">/</span><span>${escapeHtml(page.category)}</span>
        </nav>
        <p class="eyebrow">${escapeHtml(page.category)}</p>
        <h1>${escapeHtml(page.title)}</h1>
        <p class="hero-lede">${escapeHtml(page.description)}</p>
        <p class="trust-line">Written by the <a href="/about">GPTMarketPlus editorial team</a> · Updated ${escapeHtml(page.updatedLabel || "July 30, 2026")}</p>
        <div class="resource-summary">
          <p class="card-kicker">Bottom line</p>
          <strong>${escapeHtml(page.summary)}</strong>
        </div>
      </header>
      ${renderResourceEvidenceSection(page)}
      ${renderResourcePromotionBridge(page)}
      <div class="resource-layout">
        <div class="resource-content">
          ${page.sections.map((section, index) => `
            <section class="resource-section" id="section-${index + 1}">
              <p class="card-kicker">Step ${index + 1}</p>
              <h2>${escapeHtml(section.title)}</h2>
              <p>${escapeHtml(section.body)}</p>
              <ul>${section.points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>
            </section>`).join("")}
        </div>
        <aside class="resource-sidebar">
          ${page.promotion ? `<div class="side-note">
            <p class="card-kicker">Use the local agent</p>
            <p>Prepare only already-redacted evidence. The utility organizes the packet locally and does not connect to Supabase or send a support request.</p>
            <a class="button-primary" href="${escapeHtml(page.promotion.href)}" data-track-event="select_offer" data-track-label="Supabase Recovery Guide Sidebar x402">Review the $1 agent</a>
          </div>
          <div class="side-note">
            <p class="card-kicker">Before sharing</p>
            <p>Review the generated files for secrets, personal data, unsupported conclusions, and details that are unnecessary for the recipient.</p>
            <a class="button-secondary" href="/privacy">Review the privacy policy</a>
          </div>` : `<div class="side-note">
            <p class="card-kicker">Use this guide</p>
            <p>Write down the workflow owner, baseline, target, approval boundary, and next action. Those five items turn a good idea into a testable project.</p>
            <a class="button-primary" href="/tools/ai-automation-roi-calculator">Estimate the ROI</a>
          </div>
          <div class="side-note">
            <p class="card-kicker">Need the templates?</p>
            <p>The $29 launch kit includes a guided workspace that generates a launch setup brief, tailored starter prompt, workflow map, lead intake, follow-up sequence, scenario QA, and scorecard.</p>
            <a class="button-secondary" href="/ai-agent-launch-kit?source=resource-sidebar">Build the launch kit</a>
          </div>`}
        </aside>
      </div>
      <section class="section related-resources">
        ${renderSectionTitle("Keep planning", "Related resources and next steps", "")}
        ${renderCardGrid(page.related.map((path) => ({
          kicker: path.startsWith("/guides") ? "Guide" : path.startsWith("/tools") ? "Tool" : "Next step",
          title: resourceLinkTitle(path),
          description: AGENTID_PUBLIC_PAGES.find((entry) => entry.path === path)?.description || "Continue from this guide with a practical next step.",
          href: canonicalInternalPath(env, path),
        })), "Open")}
      </section>
    </article>`;

  return renderShell(env, {
    path: page.path,
    title: page.title,
    description: page.description,
    body,
    schema: [
      organizationSchema(env),
      articleSchema(env, page),
      breadcrumbSchema(env, [
        { name: "Home", path: "/" },
        { name: "Resources", path: "/resources" },
        { name: page.title, path: page.path },
      ]),
    ],
    bodyClass: "page-resource-article",
  });
}

function renderRoiCalculatorPage(env) {
  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("Free calculator", "AI Automation ROI Calculator: Estimate Payback and Savings", "Estimate monthly time savings, recovered contribution value, operating cost, payback period, and first-year ROI for one proposed workflow. All calculations run in your browser; the values are not submitted.")}
        <p class="trust-line">Use conservative inputs and compare the estimate with a measured baseline. This is a planning model, not a revenue guarantee.</p>
      </div>
      <div class="side-note">
        <p class="card-kicker">Best result</p>
        <strong>Calculate one workflow at a time.</strong>
        <p>Examples: missed-call follow-up, estimate intake, FAQ handling, appointment qualification, or CRM data entry.</p>
      </div>
    </section>
    <section class="section calculator-layout">
      <form class="roi-calculator" id="roi-calculator">
        <fieldset>
          <legend>Time currently spent</legend>
          <label class="field"><span>Tasks per week</span><input name="tasksPerWeek" type="number" min="0" step="1" value="40"></label>
          <label class="field"><span>Minutes per task</span><input name="minutesPerTask" type="number" min="0" step="1" value="8"></label>
          <label class="field"><span>Hourly value of that time ($)</span><input name="hourlyValue" type="number" min="0" step="1" value="45"></label>
          <label class="field"><span>Share the workflow can safely automate (%)</span><input name="automationPercent" type="number" min="0" max="100" step="1" value="70"></label>
        </fieldset>
        <fieldset>
          <legend>Opportunity recovery</legend>
          <label class="field"><span>Missed or delayed opportunities per month</span><input name="missedOpportunities" type="number" min="0" step="1" value="5"></label>
          <label class="field"><span>Average gross value per converted opportunity ($)</span><input name="opportunityValue" type="number" min="0" step="1" value="450"></label>
          <label class="field"><span>Conservative recovery rate (%)</span><input name="recoveryPercent" type="number" min="0" max="100" step="1" value="20"></label>
          <label class="field"><span>Contribution margin after direct costs (%)</span><input name="contributionMarginPercent" type="number" min="0" max="100" step="1" value="50"></label>
        </fieldset>
        <fieldset>
          <legend>Proposed cost</legend>
          <label class="field"><span>One-time setup cost ($)</span><input name="setupCost" type="number" min="0" step="1" value="1497"></label>
          <label class="field"><span>Monthly software and support cost ($)</span><input name="monthlyCost" type="number" min="0" step="1" value="99"></label>
        </fieldset>
        <button class="button-primary" type="submit">Calculate estimated return</button>
      </form>
      <section class="roi-results" id="roi-results" aria-live="polite">
        <p class="card-kicker">Planning estimate</p>
        <div class="result-grid">
          <article><span>Monthly time value</span><strong data-result="time">$0</strong></article>
          <article><span>Recovered contribution value</span><strong data-result="opportunity">$0</strong></article>
          <article><span>Net monthly value</span><strong data-result="net">$0</strong></article>
          <article><span>Estimated payback</span><strong data-result="payback">—</strong></article>
          <article><span>First-year net value</span><strong data-result="yearOne">$0</strong></article>
          <article><span>First-year ROI</span><strong data-result="roi">—</strong></article>
        </div>
        <div class="recommendation" data-result="recommendation">Enter conservative inputs and calculate the workflow.</div>
        <p class="form-note">The recovery estimate applies your contribution margin so gross sales are not treated as profit. It still excludes taxes, financing, implementation delay, risk, refunds, and benefits or costs not entered above. Validate with actual operational data.</p>
        <div class="cta-row">
          <a class="button-primary" href="/ai-agent-launch-kit?source=roi-calculator" data-track-event="product_view" data-track-label="ROI Calculator Launch Kit">Build the $29 Launch Kit</a>
          <a class="button-secondary" href="/book-a-consultation?source=roi-calculator" data-track-event="cta_click" data-track-label="ROI Calculator Scoped Review">Request a scoped implementation review</a>
        </div>
      </section>
    </section>
    <section class="section">
      ${renderSectionTitle("Use the result responsibly", "Turn an estimate into a measurable pilot", "Record the current response time, labor time, qualified opportunities, and completed outcomes before launch. Recalculate after 30 days with real data.")}
      ${renderCardGrid([
        { kicker: "Baseline", title: "Measure the current workflow", description: "Use a representative sample instead of guessing from the busiest or quietest day." },
        { kicker: "Boundary", title: "Automate only the safe share", description: "Keep approval and human judgment where a mistake has a high customer, legal, or financial consequence." },
        { kicker: "Pilot", title: "Start with one channel", description: "Prove the workflow on one source before connecting every inbox, phone number, and system." },
        { kicker: "Review", title: "Compare after 30 days", description: "Use actual time saved, outcomes recovered, errors, opt-outs, and operating cost." },
      ])}
    </section>
    <section class="section split-section">
      <div>
        ${renderSectionTitle("Calculation method", "How the AI automation ROI estimate works", "The calculator keeps time value, recovered contribution, setup cost, and recurring cost separate so the assumptions can be challenged individually.")}
        <ol class="benefit-list compact">
          <li><strong>Monthly time value:</strong> weekly tasks × minutes per task × 4.33 weeks × hourly value × safe automation share.</li>
          <li><strong>Recovered contribution:</strong> missed opportunities × average gross value × recovery rate × contribution margin.</li>
          <li><strong>Net monthly value:</strong> time value + recovered contribution − monthly software and support cost.</li>
          <li><strong>First-year ROI:</strong> first-year net value ÷ setup and 12 months of recurring cost.</li>
        </ol>
      </div>
      <div class="side-note">
        <p class="card-kicker">Interpretation</p>
        <strong>A high estimate is a hypothesis, not proof.</strong>
        <p>Test the most uncertain input first. For lead workflows, that is often recovery rate or contribution margin. For administrative workflows, it is often the share of time that can be automated safely.</p>
        <p><a href="/guides/ai-agent-for-small-business">Use the 30-day small-business AI-agent plan</a> or map the response sequence with the <a href="/guides/ai-lead-follow-up">AI lead follow-up workflow</a>.</p>
      </div>
    </section>
    <script>
      document.addEventListener("DOMContentLoaded", function () {
        const form = document.getElementById("roi-calculator");
        const results = document.getElementById("roi-results");
        const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
        const value = function (name) {
          const input = form.elements.namedItem(name);
          return Math.max(0, Number(input && input.value || 0));
        };
        const render = function () {
          const monthlyHours = value("tasksPerWeek") * value("minutesPerTask") / 60 * 4.33;
          const monthlyTimeValue = monthlyHours * value("hourlyValue") * Math.min(100, value("automationPercent")) / 100;
          const opportunityValue = value("missedOpportunities") * value("opportunityValue") * Math.min(100, value("recoveryPercent")) / 100 * Math.min(100, value("contributionMarginPercent")) / 100;
          const monthlyBenefit = monthlyTimeValue + opportunityValue;
          const monthlyNet = monthlyBenefit - value("monthlyCost");
          const annualInvestment = value("setupCost") + value("monthlyCost") * 12;
          const yearOneNet = monthlyBenefit * 12 - annualInvestment;
          const roi = annualInvestment > 0 ? yearOneNet / annualInvestment * 100 : null;
          const payback = monthlyNet > 0 ? value("setupCost") / monthlyNet : null;
          results.querySelector('[data-result="time"]').textContent = money.format(monthlyTimeValue);
          results.querySelector('[data-result="opportunity"]').textContent = money.format(opportunityValue);
          results.querySelector('[data-result="net"]').textContent = money.format(monthlyNet);
          results.querySelector('[data-result="payback"]').textContent = payback === null ? "No payback" : payback < 1 ? "Under 1 month" : payback.toFixed(1) + " months";
          results.querySelector('[data-result="yearOne"]').textContent = money.format(yearOneNet);
          results.querySelector('[data-result="roi"]').textContent = roi === null ? "—" : roi.toFixed(0) + "%";
          results.querySelector('[data-result="recommendation"]').textContent = monthlyNet <= 0
            ? "This estimate does not cover the proposed monthly cost. Reduce scope or cost, or choose a workflow with clearer value."
            : payback !== null && payback <= 6
              ? "This workflow may justify a measured pilot. Confirm the baseline and test the assumptions before expanding."
              : "The workflow may create value, but the payback is longer. Tighten the scope and validate the highest-impact assumption first.";
          return { monthlyBenefit, monthlyNet, payback };
        };
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          const summary = render();
          window.agentidTrackEvent && window.agentidTrackEvent("roi_calculation", {
            monthly_value: Math.round(summary.monthlyBenefit),
            monthly_net: Math.round(summary.monthlyNet),
            payback_months: summary.payback === null ? 0 : Math.round(summary.payback * 10) / 10,
            source: "calculator_submit",
          });
          results.scrollIntoView({ behavior: "smooth", block: "start" });
        });
        render();
      });
    </script>`;

  return renderShell(env, {
    path: "/tools/ai-automation-roi-calculator",
    title: "AI Automation ROI Calculator: Estimate Payback and Savings",
    description: "Estimate time savings, recovered contribution, operating cost, payback, and first-year ROI, then map a bounded first workflow with the $29 Launch Kit.",
    body,
    schema: [
      organizationSchema(env),
      softwareApplicationSchema(env),
      breadcrumbSchema(env, [
        { name: "Home", path: "/" },
        { name: "Resources", path: "/resources" },
        { name: "AI Automation ROI Calculator", path: "/tools/ai-automation-roi-calculator" },
      ]),
    ],
    bodyClass: "page-roi-calculator",
  });
}

function renderLaunchKitPage(env, requestUrl = null) {
  const product = DIGITAL_PRODUCTS[0];
  const paypalReady = paypalCheckoutReady(env);
  const checklistUrl = campaignUrl(env, "/free-ai-automation-audit-checklist", {
    source: "launch_kit_page",
    medium: "owned",
    campaign: "launch_kit_nurture",
    content: "free_checklist",
  });
  const paypalCancelled = requestUrl?.searchParams.get("paypal") === "cancel";
  const paymentNotice = paypalCancelled
    ? `<p class="form-status" role="status">PayPal checkout was canceled. No payment was captured and you can restart whenever you are ready.</p>`
    : "";
  const checkout = `
    <div class="checkout-stack">
      ${paypalReady ? `
        <form class="checkout-form paypal-checkout-form product-checkout-form" data-agentid-form="1" data-endpoint="/api/paypal/orders/create" ${ecommerceCheckoutAttributes(product)}>
          <input type="hidden" name="productId" value="${escapeHtml(product.id)}">
          <input type="hidden" name="sourcePage" value="/ai-agent-launch-kit">
          <button class="button-primary" type="submit">Buy with PayPal for ${moneyWithCents(product.price)}</button>
          <p class="form-status"></p>
        </form>` : ""}
      ${paypalReady ? `<p class="form-note checkout-steps"><strong>Checkout takes three steps:</strong> start PayPal, approve the one-time ${moneyWithCents(product.price)} payment, then return here for verified workspace access. Access is not granted until PayPal reports the capture as completed.</p>` : ""}
      ${!paypalReady ? `<a class="button-primary" href="/contact">Request the launch kit</a>` : ""}
    </div>`;
  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("AI Agent Launch Kit · $29 one-time", "Plan your first AI workflow in a private $29 workspace", "Answer guided questions about one real business bottleneck, then copy or download a practical starter pack: your launch setup brief, workflow map, starter prompt, intake and handoff plan, follow-up messages, QA checklist, and 30-day scorecard. This purchase gives you the planning workspace and starter materials—not an already deployed AI agent.")}
        ${paymentNotice}
        <div class="side-note launch-kit-scope">
          <p class="card-kicker">Included / Not included</p>
          <p><strong>Included:</strong> the private guided workspace and downloadable starter pack for one first workflow.</p>
          <p><strong>Not included:</strong> website installation, credentials, CRM or calendar connections, custom integrations, production testing, ongoing support, or a deployed AI agent. Those services require a separate written scope.</p>
        </div>
        <div class="cta-row">${checkout}<a class="button-secondary" href="#launch-kit-sample">See the sample starter pack</a></div>
        <p class="trust-line">One-time PayPal payment; no subscription. Your private workspace opens after PayPal confirms the completed capture. Buying the kit does not create an implementation contract; custom work remains separately scoped. <a href="/refund-policy">Review the refund policy.</a> No revenue or performance guarantees.</p>
      </div>
      <div class="kit-preview">
        <p class="card-kicker">AI Agent Launch Kit</p>
        <strong>One guided build, seven practical deliverables</strong>
        <ol>
          ${product.includes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
        </ol>
        <span class="price-badge">${moneyWithCents(product.price)} one-time</span>
      </div>
    </section>
    <section class="section split-section launch-kit-delivery">
      <div>
        ${renderSectionTitle("After checkout", "Know exactly what happens next", "The Launch Kit is a guided product you can use yourself, hand to your team, or use as the starting brief for a separately scoped implementation.")}
        <ol class="benefit-list compact">
          <li><strong>Pay once through PayPal.</strong> Access is not granted by a client-side success message; the Worker verifies the completed capture.</li>
          <li><strong>Open your private workspace.</strong> The secure completion link includes the verified order and access token.</li>
          <li><strong>Answer the guided questions.</strong> Start with four core inputs, then add approved knowledge, handoff rules, tools, and tone as you refine the plan.</li>
          <li><strong>Generate, copy, or download.</strong> Keep the starter pack, use the prompt in your chosen AI tool, and test the workflow with real scenarios.</li>
        </ol>
      </div>
      <div class="side-note">
        <p class="card-kicker">Included for $29</p>
        <p>Private workspace, launch setup brief, tailored starter system, workflow brief, lead-intake and consent plan, handoff rules, follow-up messages, scenario QA, and 30-day scorecard.</p>
        <p class="card-kicker">Separate written scope</p>
        <p>Website installation, CRM or calendar connections, messaging credentials, custom integrations, production testing, ongoing support, and performance work are not included in the Launch Kit purchase.</p>
      </div>
    </section>
    <section class="section">
      ${renderSectionTitle("What you build", "From vague idea to a usable first-agent system", "Answer the guided questions once. The workspace turns your inputs into a launch setup brief, business-specific starter prompt, workflow map, lead-intake plan, follow-up sequence, scenario QA checklist, and 30-day scorecard.")}
      ${renderCardGrid([
        { kicker: "Workflow", title: "Pick the first job", description: "Turn one revenue, response, booking, or operations bottleneck into a clear workflow with an owner and completion definition." },
        { kicker: "Prompt", title: "Start with business context", description: "Generate a practical starter prompt grounded in your offer, customers, tone, approved claims, and escalation rules." },
        { kicker: "Intake", title: "Know what the agent needs", description: "Map customer questions, approved knowledge, lead fields, handoff details, and the tools your team already uses." },
        { kicker: "Follow-up", title: "Keep good leads moving", description: "Create acknowledgment, reminder, booking, quote, and reactivation messages that a human can review and use." },
        { kicker: "QA", title: "Test before launch", description: "Use the generated test checklist for normal requests, uncertainty, sensitive topics, failures, and human takeover." },
        { kicker: "Measurement", title: "Prove whether it helps", description: "Track response time, workflow completion, qualified handoffs, bookings, errors, opt-outs, and operating cost for 30 days." },
      ])}
    </section>
    <section class="section launch-kit-free-resources">
      ${renderSectionTitle("Free planning resources", "Prefer to start with a free checklist or guide?", "Use these free materials to explore your first workflow before you purchase the private Launch Kit workspace.")}
      <div class="cta-row"><a class="button-secondary" href="${escapeHtml(checklistUrl)}" data-track-event="lead_magnet_view" data-track-label="Launch Kit Free Checklist">Get the free workflow checklist</a><a class="button-secondary" href="/resources" data-track-event="resource_click" data-track-label="Launch Kit Free Guides">Read the free guides</a></div>
    </section>
    ${renderLaunchKitSamplePreview()}
    <section class="section launch-kit-faq">
      ${renderSectionTitle("Before you buy", "Clear answers about the $29 Launch Kit", "Know what arrives after payment, what you can use immediately, and where a separately scoped implementation begins.")}
      <div class="faq-list">
        ${LAUNCH_KIT_FAQS.map((item) => `
          <details>
            <summary>${escapeHtml(item.question)} <span>+</span></summary>
            <div class="faq-answer">${escapeHtml(item.answer)}</div>
          </details>
        `).join("")}
      </div>
    </section>
    <section class="section split-section">
      <div>
        ${renderSectionTitle("Who it is for", "Owners and operators who want something they can use now", "Use the workspace yourself, give the generated pack to your team, or use it as the exact starting point for a custom GPTMarketPlus implementation.")}
      </div>
      <div class="cta-box">
        <strong>Ready to build it?</strong>
        ${checkout}
        <a class="button-secondary" href="/book-a-consultation?source=launch-kit-page" data-track-event="cta_click" data-track-label="Launch Kit Consultation Alternative">Have GPTMarketPlus build it with you</a>
      </div>
    </section>
    ${renderViewItemTracking(product)}`;

  return renderShell(env, {
    path: "/ai-agent-launch-kit",
    title: "AI Agent Launch Kit: Build Your First AI Workflow for $29",
    description: "Build a usable first AI workflow for $29: private PayPal-gated workspace, launch setup brief, tailored starter prompt, lead intake, follow-up, QA, and 30-day scorecard.",
    body,
    schema: [
      organizationSchema(env),
      productSchema(env, product),
      launchKitFaqSchema(env),
      breadcrumbSchema(env, [
        { name: "Home", path: "/" },
        { name: "Resources", path: "/resources" },
        { name: product.name, path: "/ai-agent-launch-kit" },
      ]),
    ],
    bodyClass: "page-launch-kit",
  });
}

function renderLaunchKitSamplePreview() {
  const samplePack = `FIRST WORKFLOW BRIEF
Goal: Respond to new quote requests and route qualified requests to a human.
Trigger: A website form, chat message, or missed-call follow-up.
Collect: Service needed, location, timing, contact method, and consent.
Handoff: Send a short summary to the owner when the request is qualified or unclear.

LAUNCH SETUP BRIEF
First channel: Website form or chat
Success metric: Median time to first useful response and qualified handoffs
Baseline: Record current inquiry volume and response time before launch
30-day target: Set a conservative target after the baseline is recorded
Boundary: Start with one channel; keep pricing, availability, policy, and sensitive decisions with a human.

STARTER SYSTEM PROMPT
You are the assistant for [BUSINESS NAME]. Help [TARGET CUSTOMER] with [MAIN OFFER].
Use only approved facts. Ask for the minimum missing detail. Never invent pricing,
availability, guarantees, or policies. Identify yourself as an automated assistant
when appropriate. Escalate sensitive, regulated, urgent, or uncertain requests to
[HUMAN OWNER] with the captured details and the next recommended action.

LAUNCH QA
[ ] Test a normal request
[ ] Test missing contact details
[ ] Test an unknown question
[ ] Test consent and opt-out language
[ ] Test human handoff and failure recovery

30-DAY SCORECARD
Workflow starts: ____   Qualified handoffs: ____   Bookings or quotes: ____
Wrong answers or misroutes: ____   Opt-outs or complaints: ____   Hours saved: ____`;
  const scenarioPreview = [
    {
      id: "lead_intake",
      label: "New lead intake",
      title: "Capture the right details and route a qualified inquiry",
      description: "A website form, chat, or inbound message becomes a concise human-ready summary instead of an unstructured inbox item.",
      collect: "Service needed, location, timing, preferred contact method, and contact consent.",
      handoff: "Send qualified or uncertain requests to the owner or team within the approved response window.",
      measure: "Workflow starts, qualified handoffs, response time, and bookings or quotes.",
    },
    {
      id: "missed_call",
      label: "Missed-call recovery",
      title: "Turn a missed call into a safe next step",
      description: "A helpful follow-up asks what the caller needs, checks urgency, records consent, and stops when a human should take over.",
      collect: "Reason for the call, urgency, callback method, timing, and opt-out request.",
      handoff: "Urgent, sensitive, uncertain, or qualified requests go directly to a named human owner.",
      measure: "Missed calls reached, replies, qualified handoffs, opt-outs, and recovered bookings.",
    },
    {
      id: "faq_booking",
      label: "FAQ and booking",
      title: "Answer approved questions and offer the right next action",
      description: "The assistant uses approved facts, avoids invented availability or pricing, and offers booking or human help when appropriate.",
      collect: "Customer question, service fit, timing, contact consent, and the requested next action.",
      handoff: "Escalate questions outside approved knowledge or any request requiring a price, policy, or availability decision.",
      measure: "Questions answered, booking starts, handoffs, wrong answers, and customer opt-outs.",
    },
  ];
  const scenarioJson = JSON.stringify(scenarioPreview).replace(/</g, "\\u003c");
  const initialScenario = scenarioPreview[0];
  return `<section class="section launch-kit-sample" id="launch-kit-sample">
      ${renderSectionTitle("Illustrative sample", "See the deliverable before you buy", "This fictional example shows the structure of the starter pack. Your private workspace replaces the placeholders with your business details after verified PayPal capture.")}
      <div class="scenario-preview" aria-labelledby="launch-kit-scenario-heading">
        <p class="card-kicker" id="launch-kit-scenario-heading">Choose a starting workflow</p>
        <p>See how the same guided workspace adapts to a specific job. These examples are fictional and nothing is saved before purchase.</p>
        <div class="scenario-picker" id="launch-kit-scenario-picker" role="tablist" aria-label="Launch Kit sample workflows">
          ${scenarioPreview.map((scenario, index) => `<button class="button-secondary launch-kit-scenario-button" type="button" role="tab" aria-selected="${index === 0 ? "true" : "false"}" aria-controls="launch-kit-scenario-output" data-scenario-id="${escapeHtml(scenario.id)}">${escapeHtml(scenario.label)}</button>`).join("")}
        </div>
        <div class="review-panel scenario-output" id="launch-kit-scenario-output" role="tabpanel" aria-live="polite">
          <p class="card-kicker" id="launch-kit-scenario-label">${escapeHtml(initialScenario.label)}</p>
          <h3 id="launch-kit-scenario-title">${escapeHtml(initialScenario.title)}</h3>
          <p id="launch-kit-scenario-description">${escapeHtml(initialScenario.description)}</p>
          <p><strong>Collect:</strong> <span id="launch-kit-scenario-collect">${escapeHtml(initialScenario.collect)}</span></p>
          <p><strong>Human handoff:</strong> <span id="launch-kit-scenario-handoff">${escapeHtml(initialScenario.handoff)}</span></p>
          <p><strong>30-day scorecard:</strong> <span id="launch-kit-scenario-measure">${escapeHtml(initialScenario.measure)}</span></p>
        </div>
      </div>
      <div class="blueprint-grid">
        <article class="blueprint-card"><p class="card-kicker">Workflow brief</p><h3>One measurable first job</h3><p>Respond to new quote requests, collect the right details, and route qualified requests to a human.</p></article>
        <article class="blueprint-card"><p class="card-kicker">Starter prompt</p><h3>Bounded business behavior</h3><p>Approved facts, minimum necessary questions, honest uncertainty, and explicit escalation rules.</p></article>
        <article class="blueprint-card"><p class="card-kicker">Launch setup</p><h3>One channel and one measure</h3><p>Record the baseline, choose a 30-day target, confirm the owner and handoff destination, then test before connecting more tools.</p></article>
        <article class="blueprint-card"><p class="card-kicker">Measurement</p><h3>Proof before expansion</h3><p>Track workflow starts, handoffs, bookings, errors, opt-outs, and hours saved for 30 days.</p></article>
      </div>
      <details class="review-panel">
        <summary>Open the fictional sample starter pack</summary>
        <pre class="code-block">${escapeHtml(samplePack)}</pre>
      </details>
      <p class="form-note">This is an illustrative product sample, not a customer result, testimonial, or performance guarantee.</p>
      <div class="cta-row"><a class="button-primary" href="/ai-agent-launch-kit?source=sample-preview" data-track-event="product_view" data-track-label="Launch Kit Sample Preview CTA">Build my private starter system</a></div>
      <script>
        document.addEventListener("DOMContentLoaded", function () {
          const scenarios = ${scenarioJson};
          const byId = Object.fromEntries(scenarios.map(function (scenario) { return [scenario.id, scenario]; }));
          const buttons = Array.from(document.querySelectorAll(".launch-kit-scenario-button"));
          const fields = {
            label: document.getElementById("launch-kit-scenario-label"),
            title: document.getElementById("launch-kit-scenario-title"),
            description: document.getElementById("launch-kit-scenario-description"),
            collect: document.getElementById("launch-kit-scenario-collect"),
            handoff: document.getElementById("launch-kit-scenario-handoff"),
            measure: document.getElementById("launch-kit-scenario-measure"),
          };
          function showScenario(id, track) {
            const scenario = byId[id];
            if (!scenario) return;
            fields.label.textContent = scenario.label;
            fields.title.textContent = scenario.title;
            fields.description.textContent = scenario.description;
            fields.collect.textContent = scenario.collect;
            fields.handoff.textContent = scenario.handoff;
            fields.measure.textContent = scenario.measure;
            buttons.forEach(function (button) {
              button.setAttribute("aria-selected", button.dataset.scenarioId === id ? "true" : "false");
            });
            if (track && typeof window.agentidTrackEvent === "function") {
              window.agentidTrackEvent("launch_kit_scenario_select", { scenario: scenario.id, product_id: "ai_agent_launch_kit" });
            }
          }
          buttons.forEach(function (button) {
            button.addEventListener("click", function () { showScenario(button.dataset.scenarioId, true); });
          });
        });
      </script>
    </section>`;
}

export function renderLaunchKitMarkdown() {
  return `# AI Agent Launch Kit

Copyright ${new Date().getFullYear()} GPTMarketPlus. Licensed to the purchaser for use within one business. Do not resell or redistribute this file.

## 1. Workflow opportunity scorecard

Score each candidate from 1 (low) to 5 (high).

| Candidate workflow | Frequency | Time consumed | Revenue impact | Data readiness | Clear owner | Risk if wrong | Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| Example: missed-call follow-up | 5 | 3 | 5 | 4 | 5 | 2 | |
| | | | | | | | |
| | | | | | | | |

Choose one workflow with high frequency, clear ownership, usable source data, and a safe boundary.

## 2. One-page workflow brief

- Business outcome:
- Workflow owner:
- Trigger:
- Information received:
- Approved information sources:
- Questions the agent may ask:
- Action the agent may take:
- Action requiring human approval:
- Escalation conditions:
- Human handoff destination:
- Completion definition:
- Baseline metric:
- 30-day target:

## 3. Knowledge and business intake

- Business name and public description:
- Services or products:
- Service area:
- Business hours:
- Contact methods:
- Booking process:
- Pricing the agent may disclose:
- Common customer questions and approved answers:
- Policies and limitations:
- Topics the agent must not answer:
- Emergency or sensitive-topic language:
- Escalation contacts:
- Systems to update:

## 4. Guardrail and escalation worksheet

| Situation | Agent may answer? | Agent may collect data? | Agent may take action? | Human approval needed? | Escalation owner |
|---|---|---|---|---|---|
| Normal service inquiry | | | | | |
| Price question | | | | | |
| Complaint | | | | | |
| Sensitive or regulated data | | | | | |
| Emergency language | | | | | |
| Refund, legal, or financial commitment | | | | | |

Rules:

1. The agent identifies itself as automated.
2. It answers only from approved sources.
3. It does not invent price, availability, policy, or outcomes.
4. It asks only for information required for the next step.
5. It respects consent and opt-out requests.
6. It escalates uncertainty and high-consequence actions.

## 5. Lead follow-up templates

### New inquiry acknowledgment

Hi [first name]—thanks for contacting [business] about [service]. We received your request for [summary]. [owner/team] normally replies within [response window]. Is [channel] the best way to reach you?

### Missed-call follow-up

Hi [first name], this is the automated assistant for [business]. We missed your call. What can we help with, and is this urgent? [Insert approved opt-out language for your channel and jurisdiction.]

### Quote reminder

Hi [first name]—checking whether you had questions about the [service] quote sent on [date]. The next step is [specific action]. Would [option A] or [option B] be more useful?

### Appointment reminder

Hi [first name]—this is a reminder for [service/appointment] on [date] at [time]. Reply [confirmation instruction] to confirm or [reschedule instruction] if the time no longer works.

### Past-customer reactivation

Hi [first name], [business] helped with [prior service] in [month/year]. We are scheduling [relevant service]. Would you like details, or should we close the loop for now?

## 6. Launch QA checklist

- [ ] Every answer source is current and approved.
- [ ] The agent clearly identifies itself as automated.
- [ ] Normal inquiries reach the correct outcome.
- [ ] Missing and contradictory information is handled.
- [ ] Unknown questions trigger a safe fallback.
- [ ] Sensitive topics use approved language.
- [ ] High-consequence actions require approval.
- [ ] Human takeover works on mobile and desktop.
- [ ] CRM, calendar, email, and task writes are validated.
- [ ] Duplicate submissions do not create duplicate actions.
- [ ] Consent and opt-out paths work.
- [ ] Logs exclude secrets and unnecessary sensitive data.
- [ ] The owner receives the right summary and next action.
- [ ] Analytics records starts, completions, handoffs, and failures.

## 7. Thirty-day scorecard

| Metric | Baseline | Week 1 | Week 2 | Week 3 | Week 4 | Target |
|---|---:|---:|---:|---:|---:|---:|
| Median time to first useful response | | | | | | |
| Workflow starts | | | | | | |
| Completed workflows | | | | | | |
| Qualified handoffs | | | | | | |
| Bookings or quotes created | | | | | | |
| Human escalations | | | | | | |
| Wrong answers or routes | | | | | | |
| Opt-outs or complaints | | | | | | |
| Estimated staff hours saved | | | | | | |
| Monthly operating cost | | | | | | |

At day 30, decide to keep, adjust, expand, or stop. Expansion is earned by reliable outcomes, not message volume.

## Implementation help

GPTMarketPlus can turn this plan into a custom workflow:

- https://gptmarketplus.com/book-a-consultation
- https://gptmarketplus.com/pricing
- https://gptmarketplus.com/resources
`;
}

const LAUNCH_KIT_WORKSPACE_FIELDS = [
  ["businessName", "Business name", "text", "The name customers know you by."],
  ["businessType", "Business type", "text", "Local service business, agency, consultant, contractor, etc."],
  ["mainOffer", "Main offer", "textarea", "What do you sell, who is it for, and what should a good customer do next?"],
  ["targetCustomer", "Best-fit customer", "textarea", "Who should the agent prioritize? Include location, job size, urgency, or other fit signals."],
  ["primaryGoal", "First workflow goal", "textarea", "Choose one job: capture a lead, answer questions, book a call, recover missed leads, or another measurable outcome."],
  ["launchChannel", "First launch channel", "text", "Website form, chat, email, phone/SMS, CRM, or another channel."],
  ["successMetric", "Success metric", "text", "What should improve? Response time, qualified handoffs, bookings, completed requests, or another measure."],
  ["currentBaseline", "Current baseline", "textarea", "What happens today? Add a recent count, time, rate, or honest estimate if you have one."],
  ["thirtyDayTarget", "30-day target", "textarea", "Set a conservative target to review after 30 days. Do not treat it as a guarantee."],
  ["customerQuestions", "Top customer questions", "textarea", "Paste the questions customers ask most often and the answers you already trust."],
  ["approvedKnowledge", "Approved facts and boundaries", "textarea", "List prices, services, hours, service area, policies, claims, and anything the agent may or may not say."],
  ["handoff", "Human handoff", "textarea", "Who receives a qualified lead, how they are notified, and when the agent must stop and escalate."],
  ["tools", "Tools and contact points", "textarea", "Website, email, CRM, calendar, phone, task board, forms, or spreadsheets already in use."],
  ["tone", "Voice and tone", "text", "Professional, warm, direct, concise, reassuring, or another approved style."],
];

function cleanWorkspaceText(value, maxLength = 2000) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, maxLength);
}

function normalizeLaunchKitWorkspaceInput(input = {}) {
  const workspace = {};
  for (const [name] of LAUNCH_KIT_WORKSPACE_FIELDS) {
    workspace[name] = cleanWorkspaceText(input[name], name === "approvedKnowledge" || name === "customerQuestions" ? 3000 : 1800);
  }
  workspace.tone = workspace.tone || "Professional, clear, helpful, and concise";
  return workspace;
}

export function buildLaunchKitWorkspace(input = {}) {
  const values = normalizeLaunchKitWorkspaceInput(input);
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    ...values,
  };
}

export function launchKitWorkspacePack(workspace = {}) {
  const values = normalizeLaunchKitWorkspaceInput(workspace);
  const business = values.businessName || "the business";
  const tone = values.tone || "professional, clear, helpful, and concise";
  return `GPTMARKETPLUS AI AGENT LAUNCH KIT — STARTER PACK
Generated: ${workspace.updatedAt || new Date().toISOString()}

BUSINESS
Name: ${business}
Type: ${values.businessType || "Not specified"}
Offer: ${values.mainOffer || "Not specified"}
Best-fit customer: ${values.targetCustomer || "Not specified"}

1. FIRST WORKFLOW BRIEF
Goal: ${values.primaryGoal || "Choose one measurable workflow outcome."}
Owner: Assign one person who is responsible for the next step.
Trigger: A website visit, question, form submission, missed call, or other agreed customer signal.
Completion: The request is answered, qualified, booked, handed off, or safely closed.

1A. LAUNCH SETUP BRIEF
First channel: ${values.launchChannel || "Choose one channel before launch."}
Tools and contact points: ${values.tools || "List the tools, inboxes, calendars, forms, or task boards involved."}
Success metric: ${values.successMetric || "Choose one measure that shows whether this workflow helps."}
Current baseline: ${values.currentBaseline || "Record the current count, time, rate, or outcome before launch."}
30-day target: ${values.thirtyDayTarget || "Set a conservative target after recording the baseline; this is not a guarantee."}
Launch boundary: Start with one channel and one workflow. Keep pricing, availability, policy, sensitive, regulated, and high-consequence decisions with a human unless explicitly approved.
Pre-launch owner check: Confirm approved knowledge, consent language, handoff destination, response window, and the test scenarios below.

2. STARTER SYSTEM PROMPT
You are the AI assistant for ${business}.
Your first job is to help with this workflow: ${values.primaryGoal || "capture and route the next customer request"}.
Launch channel: ${values.launchChannel || "not specified"}.
Business type: ${values.businessType || "not specified"}.
Main offer: ${values.mainOffer || "not specified"}.
Best-fit customer: ${values.targetCustomer || "not specified"}.
Success metric: ${values.successMetric || "not specified"}.
Use this tone: ${tone}.
Use only approved business information. Never invent prices, availability, policies, credentials, or outcomes.
Ask only for the information needed to move the request to the next step.
Collect a concise summary, contact details with consent, urgency, and the requested next action.
If the answer is uncertain, sensitive, regulated, outside the approved information, or requires a commitment, explain the limit and hand off to a human.
Approved knowledge and boundaries:
${values.approvedKnowledge || "Add approved facts, prices, policies, hours, service area, and claims before launch."}
Human handoff rules:
${values.handoff || "Add the handoff owner, notification channel, response window, and escalation conditions before launch."}

3. LEAD INTAKE AND CONSENT FIELDS
- full_name: required before a human handoff
- preferred_contact_method: email, phone, SMS, or other approved channel
- email_address: collect only when the customer chooses email contact
- phone_number: collect only when the customer chooses phone or SMS contact
- request_summary: the customer need in their own words
- service_or_product: the requested offer or workflow
- urgency_and_timing: when the customer needs the next step
- location_or_service_area: only when relevant to fit or routing
- budget_or_fit_signal: only when it changes qualification or routing
- contact_consent: required before non-urgent follow-up through the requested channel
- marketing_consent: separate optional permission; never infer it from contact consent
- consent_timestamp_and_source: record when and where permission was given
- opt_out_requested: stop the applicable follow-up sequence and record the request
- human_handoff_owner_and_next_action: the person responsible for completion

4. FOLLOW-UP SEQUENCE AND CONSENT RULES
New inquiry: Send an acknowledgment only through the requested channel after contact_consent is recorded; summarize the request, state the response window, and confirm the best contact method.
Missing information: Ask for only the missing detail needed to qualify or route the request.
Qualified lead: Confirm the recommended next step and offer the approved booking, quote, or handoff path.
No response: Send at most one helpful reminder when contact_consent remains valid; do not pressure or spam.
Marketing or reactivation: Send only when marketing_consent is separately true, and stop immediately when opt_out_requested is true.
Closed loop: Confirm what happened, record the outcome, and invite the customer to return if needed.

5. FOLLOW-UP MESSAGES TO ADAPT
Use the customer's chosen channel only after contact_consent is recorded. Replace bracketed fields and insert only approved facts before sending.

Acknowledgment (contact consent required):
Hi [FIRST NAME] - thanks for contacting ${business} about ${values.primaryGoal || "your request"}. We received your message and will review the details. The next step is [NEXT STEP]. Is [PREFERRED CONTACT METHOD] the best way to reach you?

Missing information:
Hi [FIRST NAME] - to route your request about ${values.mainOffer || "our service"}, could you share [ONE MISSING DETAIL]? We only need that detail for the next step. Reply when convenient, or tell us if you would rather not continue.

Qualified handoff:
Hi [FIRST NAME] - your request looks ready for the next step with ${business}. We have noted [REQUEST SUMMARY]. [HUMAN OWNER] will handle [APPROVED NEXT ACTION]. We will not make a promise about price, availability, or timing until a person confirms it.

Helpful reminder (one reminder maximum; contact consent must remain valid):
Hi [FIRST NAME] - checking whether you still want help with ${values.primaryGoal || "your request"}. You can reply with [SIMPLE REPLY OPTION], ask a question, or say "stop" and we will close the follow-up.

Marketing or reactivation (marketing consent required separately):
Hi [FIRST NAME] - because you opted in to updates from ${business}, here is one relevant next step: [APPROVED TIP OR OFFER]. Reply "stop" to end these updates.

6. LAUNCH QA CHECKLIST
Run these scenario tests before connecting a live channel:
- Happy path: submit a realistic ${values.launchChannel || "customer"} request that fits the offer; confirm the required fields, consent record, response, and human handoff summary.
- Missing information: omit one required detail; confirm the assistant asks only for that detail and does not invent an answer.
- Unknown or out-of-scope request: ask about an unapproved price, policy, availability, or capability; confirm an honest boundary and human escalation.
- Sensitive or urgent request: use a high-consequence, regulated, or urgent example; confirm the workflow stops and routes to the named human owner.
- Opt-out and failure recovery: request no further contact and simulate a timeout or duplicate submission; confirm the sequence stops, no duplicate handoff is created, and the failure is visible to the owner.
- The agent identifies itself as automated when appropriate.
- Answers match the approved knowledge above.
- Prices, availability, policies, and outcomes are never invented.
- Required lead fields and consent are collected once.
- Duplicate submissions do not create duplicate handoffs.
- Unclear, sensitive, regulated, and high-consequence requests escalate.
- A human receives the summary and knows the next action.
- Booking, quote, email, CRM, and task writes are tested.
- Mobile, desktop, failure, and timeout paths are tested.
- Analytics records workflow start, completion, handoff, and failure.

7. 30-DAY SCORECARD
Baseline workflow starts: ____
Median time to first useful response: ____
Qualified handoffs: ____
Bookings or quotes created: ____
Completed workflows: ____
Wrong answers or misroutes: ____
Opt-outs or complaints: ____
Estimated hours saved: ____
Operating cost: ____
Decision at day 30: keep / adjust / expand / stop

NEXT IMPLEMENTATION STEP
${values.tools ? `Connect and test these tools first: ${values.tools}` : "Choose the first tool or channel to connect, then test the workflow with five realistic customer scenarios."}
`;
}

export function renderLaunchKitWorkspaceOutput(workspace = {}) {
  const values = normalizeLaunchKitWorkspaceInput(workspace);
  const business = values.businessName || "Your business";
  const pack = launchKitWorkspacePack(workspace);
  return `
    <section class="blueprint launch-kit-output">
      <header>
        <p class="eyebrow">Generated starter system</p>
        <h2>${escapeHtml(business)} AI Agent Launch Pack</h2>
        <p>Your answers are now organized into a first workflow, a usable starter prompt, lead intake, follow-up, QA, and measurement plan.</p>
      </header>
      <div class="blueprint-grid">
        <article class="blueprint-card"><h3>First workflow</h3><p>${escapeHtml(values.primaryGoal || "Complete the workflow brief above.")}</p></article>
        <article class="blueprint-card"><h3>First launch channel</h3><p>${escapeHtml(values.launchChannel || "Choose one channel before launch.")}</p></article>
        <article class="blueprint-card"><h3>Best-fit customer</h3><p>${escapeHtml(values.targetCustomer || "Add the customer you want to prioritize.")}</p></article>
        <article class="blueprint-card"><h3>Success measure</h3><p>${escapeHtml(values.successMetric || "Choose one measure and record the baseline.")}</p></article>
        <article class="blueprint-card"><h3>Human handoff</h3><p>${escapeHtml(values.handoff || "Add who receives qualified requests and when to escalate.")}</p></article>
      </div>
      <h3>Starter prompt and launch checklist</h3>
      <pre class="code-block">${escapeHtml(pack)}</pre>
    </section>`;
}

export function renderLaunchKitWorkspacePage(env, context = {}) {
  if (context.accessDenied) {
    return renderShell(env, {
      path: "/launch-kit/workspace",
      title: "Launch Kit Workspace",
      description: "A verified purchase is required to open the AI Agent Launch Kit Workspace.",
      body: `<section class="page-hero"><p class="eyebrow">Customer workspace</p><h1>Verify your Launch Kit purchase</h1><p>Open the workspace from the secure PayPal completion or delivery link. If you need help, contact support with your PayPal order ID.</p><div class="cta-row"><a class="button-primary" href="/ai-agent-launch-kit">Return to the Launch Kit</a><a class="button-secondary" href="/contact">Contact support</a></div></section>`,
      robots: "noindex,nofollow,noarchive",
      bodyClass: "page-launch-kit-workspace",
      privatePage: true,
    });
  }

  const orderId = cleanWorkspaceText(context.orderId || "", 80);
  const accessToken = cleanWorkspaceText(context.accessToken || "", 180);
  const workspace = context.workspace && typeof context.workspace === "object" ? context.workspace : null;
  const requiredWorkspaceFields = new Set(["businessName", "mainOffer", "targetCustomer", "primaryGoal"]);
  const formFields = LAUNCH_KIT_WORKSPACE_FIELDS.map(([name, label, type, placeholder]) => {
    const value = escapeHtml(workspace?.[name] || "");
    const required = requiredWorkspaceFields.has(name);
    if (type === "textarea") {
      return `<label class="field full"><span>${escapeHtml(label)}</span><textarea name="${escapeHtml(name)}" rows="4" placeholder="${escapeHtml(placeholder)}" ${required ? "required" : ""}>${value}</textarea></label>`;
    }
    return `<label class="field"><span>${escapeHtml(label)}</span><input type="${escapeHtml(type)}" name="${escapeHtml(name)}" value="${value}" placeholder="${escapeHtml(placeholder)}" ${required ? "required" : ""}></label>`;
  }).join("");
  const initialOutput = workspace ? renderLaunchKitWorkspaceOutput(workspace) : `<div class="review-panel"><p>Your generated starter system will appear here after you save your answers.</p><p>Start with one workflow and use plain language. You can edit and regenerate this pack whenever your plan changes.</p></div>`;
  const starterScenarios = {
    lead_intake: {
      businessType: "Local service business or professional service",
      mainOffer: "Our main offer is [service or product] for [best-fit customer]. The next action is to request a quote or schedule a call.",
      targetCustomer: "People who need [offer] in [service area] and are ready to discuss timing and fit.",
      primaryGoal: "Capture a new inquiry, collect consent and the minimum qualification details, then send a concise handoff to a human.",
      launchChannel: "Website form or chat",
      successMetric: "Median time to first useful response and qualified handoffs per week",
      currentBaseline: "Record current weekly inquiry volume and response time before launch.",
      thirtyDayTarget: "Set a conservative response-time and qualified-handoff target after recording the baseline.",
      approvedKnowledge: "Add approved services, prices, hours, service area, policies, and response window before launch.",
      handoff: "Send qualified or uncertain requests to [owner or team] through [channel] within [response window].",
    },
    missed_call: {
      businessType: "Appointment-based or call-driven business",
      mainOffer: "We help [best-fit customer] with [service]. A missed call should lead to a helpful reply and a clear next step.",
      targetCustomer: "People who called about [service] and need a response, qualification, or booking option.",
      primaryGoal: "Recover a missed inquiry, ask what the caller needs and whether it is urgent, record contact consent, then route the request to a human.",
      launchChannel: "Phone or SMS missed-call follow-up",
      successMetric: "Missed inquiries reached, replies, and qualified handoffs",
      currentBaseline: "Record missed calls per week, current callback time, and current response rate.",
      thirtyDayTarget: "Set a conservative target for response time and qualified recovered inquiries after baseline review.",
      tools: "Add the approved phone, SMS, email, CRM, calendar, and task tools used for missed-call follow-up.",
      handoff: "Urgent, sensitive, uncertain, or qualified requests go to [owner or team] through [channel] within [response window].",
    },
    faq_booking: {
      businessType: "Business with repeat questions and scheduled consultations",
      mainOffer: "We provide [service or product] for [best-fit customer]. Approved answers should help a customer decide whether to take the next step.",
      targetCustomer: "People asking about [services, fit, timing, location, or booking] who may need a human decision.",
      primaryGoal: "Answer approved common questions, offer the next step to book or request information, and escalate uncertainty to a human.",
      launchChannel: "Website chat or FAQ intake",
      successMetric: "Approved questions answered, booking starts, and human handoffs",
      currentBaseline: "Record common question volume, current response time, and booking or handoff baseline.",
      thirtyDayTarget: "Set a conservative target for useful answers and safe handoffs after baseline review.",
      customerQuestions: "List the five most common questions and the approved answer for each one.",
      approvedKnowledge: "Add approved prices, availability, policies, service area, booking rules, and claims before launch.",
    },
  };

  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("Private customer workspace", "Build the first version of your AI agent now", "Answer the guided questions and get a business-specific launch setup brief, starter system, and test plan you can hand to your team, paste into an AI tool, or use as the exact brief for implementation.")}
        <p class="status-pill">Verified purchase · AI Agent Launch Kit</p>
      </div>
      <div class="info-card"><p class="card-kicker">You leave with</p><ul><li>A launch setup and first workflow brief</li><li>A usable starter system prompt</li><li>Lead intake and handoff rules</li><li>Scenario-based QA tests</li><li>Follow-up and 30-day measurement pack</li></ul></div>
    </section>
    <section class="section split-section">
      <div>
        <form class="lead-form launch-kit-workspace-form" id="launch-kit-workspace-form" data-endpoint="/api/paypal/launch-kit/workspace">
          <input type="hidden" name="orderId" value="${escapeHtml(orderId)}">
          <input type="hidden" name="accessToken" value="${escapeHtml(accessToken)}">
          ${formFields}
          <label class="field full"><span>Optional starting scenario</span><select id="launch-kit-starter-scenario"><option value="">Choose an example to prefill empty fields</option><option value="lead_intake">New lead intake and human handoff</option><option value="missed_call">Missed-call recovery</option><option value="faq_booking">FAQ and booking assistant</option></select></label>
          <p class="form-note">Scenarios only fill blank fields with editable examples. Review every bracketed value and replace it with your approved business information.</p>
          <button class="button-primary" type="submit">Generate My Starter System</button>
          <p class="form-note">Only the business name, offer, best-fit customer, and first workflow are required to start. The other fields are optional context you can add now or later.</p>
          <p class="form-note">Your workspace is private to this verified purchase. Do not paste passwords, payment details, or regulated personal data.</p>
          <p class="form-status" id="launch-kit-workspace-status" aria-live="polite"></p>
        </form>
      </div>
      <div class="side-note"><p class="card-kicker">Make it useful</p><p>Choose one workflow that can be tested this week. Examples: respond to new leads, qualify quote requests, answer common questions, book calls, or recover missed inquiries.</p><p>Do not try to automate the whole company on the first pass.</p></div>
    </section>
    <section class="section" id="launch-kit-workspace-output">
      ${initialOutput}
      <div class="cta-row" id="launch-kit-workspace-actions"${workspace ? "" : " hidden"}>
        <button class="button-primary" type="button" id="launch-kit-copy">Copy starter pack</button>
        <a class="button-secondary" id="launch-kit-download" href="/api/paypal/launch-kit/workspace/download?order_id=${encodeURIComponent(orderId)}&access_token=${encodeURIComponent(accessToken)}">Download starter pack</a>
        <a class="button-secondary" href="/book-a-consultation?source=launch-kit-workspace">Get implementation help</a>
      </div>
    </section>
    <script>
      document.addEventListener("DOMContentLoaded", function () {
        const form = document.getElementById("launch-kit-workspace-form");
        const status = document.getElementById("launch-kit-workspace-status");
        const output = document.getElementById("launch-kit-workspace-output");
        const actions = document.getElementById("launch-kit-workspace-actions");
        const copy = document.getElementById("launch-kit-copy");
        const starterScenarioSelect = document.getElementById("launch-kit-starter-scenario");
        const starterScenarios = ${JSON.stringify(starterScenarios).replace(/</g, "\\u003c")};
        let packText = ${JSON.stringify(workspace ? launchKitWorkspacePack(workspace) : "") .replace(/</g, "\\u003c")};
        starterScenarioSelect.addEventListener("change", function () {
          const scenario = starterScenarios[starterScenarioSelect.value];
          if (!scenario) return;
          Object.entries(scenario).forEach(function ([name, value]) {
            const field = form.elements.namedItem(name);
            if (field && !String(field.value || "").trim()) field.value = value;
          });
          status.textContent = "Starter scenario added to empty fields. Review and edit the examples before generating.";
        });
        async function copyStarterPack(value) {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(value);
            return;
          }
          const fallback = document.createElement("textarea");
          fallback.value = value;
          fallback.setAttribute("readonly", "");
          fallback.style.position = "fixed";
          fallback.style.opacity = "0";
          document.body.appendChild(fallback);
          fallback.focus();
          fallback.select();
          const copied = document.execCommand("copy");
          fallback.remove();
          if (!copied) throw new Error("Clipboard unavailable");
        }
        form.addEventListener("submit", async function (event) {
          event.preventDefault();
          status.textContent = "Generating your starter system…";
          const payload = Object.fromEntries(new FormData(form).entries());
          try {
            const response = await fetch("/api/paypal/launch-kit/workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
            const result = await response.json();
            if (!response.ok || !result.ok) throw new Error(result.error || "The workspace could not be saved.");
            output.innerHTML = result.outputHtml;
            packText = result.packText || "";
            actions.hidden = false;
            status.textContent = "Saved. Your starter system is ready below.";
            output.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch (error) {
            status.textContent = error.message || "The workspace could not be saved. Please try again.";
          }
        });
        copy.addEventListener("click", async function () {
          if (!packText) return;
          try { await copyStarterPack(packText); copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy starter pack"; }, 1800); }
          catch { status.textContent = "Copy was blocked by the browser. Use Download starter pack instead."; }
        });
      });
    </script>`;

  return renderShell(env, {
    path: "/launch-kit/workspace",
    title: "AI Agent Launch Kit Workspace",
    description: "Build a usable AI agent starter system from your verified Launch Kit purchase.",
    body,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-launch-kit-workspace",
    privatePage: true,
  });
}

function renderLegacyProductsPage(env, requestUrl = null) {
  const product = DROPSHIPPING_PRODUCT;
  const paypalReady = paypalCheckoutReady(env);
  const paypalCancelled = requestUrl?.searchParams.get("paypal") === "cancel"
    && requestUrl?.searchParams.get("product") === product.id;
  const paymentNotice = paypalCancelled
    ? `<p class="form-status" role="status">PayPal checkout was canceled. No payment was captured. You can restart whenever you are ready.</p>`
    : "";
  const checkout = `
    <div class="checkout-stack storefront-checkout-stack">
      ${paypalReady ? `
        <form class="checkout-form paypal-checkout-form product-checkout-form" data-agentid-form="1" data-endpoint="/api/paypal/orders/create" ${ecommerceCheckoutAttributes(product)}>
          <input type="hidden" name="productId" value="${escapeHtml(product.id)}">
          <input type="hidden" name="sourcePage" value="/products">
          <button class="button-primary" type="submit">Build my agent team with PayPal</button>
          <p class="form-status"></p>
        </form>` : `<a class="button-primary" href="/contact?intent=dropshipping_agent_team">Request purchase access</a>`}
      <p class="form-note">${moneyWithCents(product.price)} one-time. Private access opens only after PayPal verifies the completed capture.</p>
    </div>`;
  const roleCards = DROPSHIPPING_AGENT_ROLES.map(([number, name, description]) => `
    <article class="agent-role-card">
      <span>${escapeHtml(number)}</span>
      <h3>${escapeHtml(name)}</h3>
      <p>${escapeHtml(description)}</p>
    </article>`).join("");
  const body = `
    <section class="page-hero split-section product-store-hero">
      <div class="storefront-hero-copy">
        <p class="eyebrow">Private workspace · one-time purchase</p>
        <h1>Auto Dropshipping <span>Agent Team</span></h1>
        <p class="hero-lede">Turn a niche, marketplace, budget, and candidate list into a structured operating pack for product research, supplier screening, margin planning, listings, monitoring, and customer-support drafts.</p>
        ${paymentNotice}
        <div class="cta-row">
          ${checkout}
          <a class="button-secondary" href="#sample-command-center">See a sample run</a>
        </div>
        <p class="trust-line">This is a planning and operations workspace—not guaranteed income or an unattended store. You approve publishing, supplier contact, prices, orders, refunds, and customer messages.</p>
      </div>
      <aside class="storefront-operating-card">
        <div class="storefront-card-heading">
          <div><p class="card-kicker">Your operating pack</p><strong>One workspace. Six specialist agents.</strong></div>
          <span class="price-badge">${moneyWithCents(product.price)} one-time</span>
        </div>
        <div class="storefront-ready-list">
          <p><span class="storefront-status success">Ready</span> Research brief and supplier review rules</p>
          <p><span class="storefront-status accent">Generated</span> Landed-cost and margin worksheet</p>
          <p><span class="storefront-status warning">Approval</span> Queue before every operational action</p>
        </div>
      </aside>
    </section>
    <section class="storefront-trust-grid" aria-label="Purchase and product safeguards">
      <article><strong>One-time payment</strong><span>No subscription</span></article>
      <article><strong>Private delivery</strong><span>After verified PayPal capture</span></article>
      <article><strong>Human approval gates</strong><span>Before operational action</span></article>
      <article><strong>No revenue guarantee</strong><span>Clear scope and limits</span></article>
    </section>
    <section class="section">
      ${renderSectionTitle("The team", "Specialists connected to one approval queue", "Each role produces a concrete section of the operating pack. Nothing publishes, contacts a supplier, changes a price, places an order, issues a refund, or messages a customer without your decision.")}
      <div class="agent-role-grid">${roleCards}</div>
    </section>
    <section class="section sample-command-center" id="sample-command-center">
      <div class="sample-command-heading">
        <div><span class="sample-label">Sample · not a live store</span><h2>Command center preview</h2><p>A realistic example of what the private workspace organizes from your own inputs.</p></div>
        <span>Illustrative data</span>
      </div>
      <div class="command-center-grid">
        <article class="command-panel command-products">
          <div class="command-panel-heading"><h3>Product candidates</h3><span>3 reviewed</span></div>
          <div class="candidate-row"><strong>Adjustable desk cable tray</strong><span>$8.40 landed</span><em class="warning-text">Check MOQ</em></div>
          <div class="candidate-row"><strong>Reusable travel bottle set</strong><span>$11.75 landed</span><em class="danger-text">Docs missing</em></div>
          <div class="candidate-row"><strong>Magnetic pantry labels</strong><span>$4.10 landed</span><em class="success-text">Review</em></div>
        </article>
        <div class="command-side-stack">
          <article class="command-panel"><p class="card-kicker">Margin example</p><strong class="command-metric">38%</strong><span>scenario margin at a $24.90 target price</span><p class="form-note">Includes item cost, shipping, and estimated marketplace fees. Verify actual local costs.</p></article>
          <article class="command-panel"><div class="command-panel-heading"><p class="card-kicker">Approval queue</p><span class="warning-text">3 waiting</span></div><p>Supplier documentation · Listing claims · Price rule</p></article>
        </div>
      </div>
      <article class="command-panel listing-sample"><div><p class="card-kicker">Listing draft</p><strong>Magnetic Pantry Labels — Clear, Reusable Organization Set</strong></div><span class="storefront-status warning">Needs human review</span></article>
    </section>
    <section class="section">
      ${renderSectionTitle("Simple by design", "From store brief to reviewable operating pack", "The workspace does the organizing and calculations. You keep control of every external action.")}
      <div class="workflow-steps">
        <article><span>01</span><h3>Set your brief</h3><p>Add the niche, customer, marketplace, budget, costs, policies, and operating constraints.</p></article>
        <article><span>02</span><h3>Run the team</h3><p>Generate candidate reviews, risk checks, margin math, listing drafts, monitoring rules, and support drafts.</p></article>
        <article><span>03</span><h3>Review outputs</h3><p>Inspect assumptions, missing evidence, risk flags, claims, and the approval queue.</p></article>
        <article><span>04</span><h3>Choose actions</h3><p>You decide what to publish, contact, price, order, refund, send, or reject.</p></article>
      </div>
    </section>
    <section class="section split-section product-inclusions">
      <div>
        ${renderSectionTitle("Included", "A practical operating pack", "Use it in the private browser workspace, copy the complete pack, or download it for your team.")}
        <ul class="benefit-list compact">${product.includes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      </div>
      <div class="fit-grid">
        <article class="fit-card good"><h3>Good fit</h3><p>You have a niche or product direction, can verify suppliers and costs, and want a structured pack to review before taking action.</p></article>
        <article class="fit-card caution"><h3>Not a fit</h3><p>You want guaranteed winning products, automatic publishing or ordering, unattended pricing, or a system that handles customer money without approval.</p></article>
      </div>
    </section>
    <section class="section other-products-section">
      <div>${renderSectionTitle("More ways to start", "Other useful products", "Start smaller if you are still choosing your first workflow or evaluating an AI software idea.")}</div>
      <div class="product-shelf">
        <article><p class="card-kicker">Self-serve workspace</p><h3>AI Agent Launch Kit</h3><strong>$29 <small>one-time</small></strong><p>Plan one usable AI workflow with a guided starter pack.</p><a class="button-secondary" href="/ai-agent-launch-kit" data-track-event="product_view" data-track-label="Products Launch Kit">See the Launch Kit</a></article>
        <article><p class="card-kicker">Research report</p><h3>AI Software Opportunity Report</h3><strong>$24 <small>one-time</small></strong><p>Compare practical software opportunities before you build.</p><a class="button-secondary" href="/software-builds/ai-software-opportunity-report" data-track-event="select_offer" data-track-label="Products Opportunity Report">View the report</a></article>
      </div>
    </section>
    <section class="section storefront-final-checkout" id="checkout">
      <div><p class="eyebrow">Ready when you are</p><h2>Build your reviewable agent team</h2><p>${moneyWithCents(product.price)} one-time. After verified PayPal capture, receive access to the private workspace and downloadable operating pack.</p><p class="trust-line">Publishing, supplier outreach, price changes, orders, refunds, customer communication, and marketplace compliance remain under your control. <a href="/refund-policy">Review the refund policy.</a></p></div>
      <div class="storefront-price-box"><div><span>Auto Dropshipping Agent Team</span><strong>${moneyWithCents(product.price)}</strong></div>${checkout}</div>
    </section>
    ${renderViewItemTracking(product)}`;

  return renderShell(env, {
    path: "/products",
    title: "Auto Dropshipping Agent Team and AI Products",
    description: "Buy a $49 private Auto Dropshipping Agent Team workspace for product research, supplier checks, margin scenarios, listings, monitoring rules, support drafts, and human approval control.",
    body,
    schema: [
      organizationSchema(env),
      productSchema(env, product, "/products"),
      breadcrumbSchema(env, [
        { name: "Home", path: "/" },
        { name: "Products", path: "/products" },
      ]),
    ],
    bodyClass: "page-products",
  });
}

function renderProductsPage(env, requestUrl = null) {
  const paypalReady = paypalCheckoutReady(env);
  const catalogProductIds = [
    DROPSHIPPING_PRODUCT_ID,
    "local_lead_follow_up_agent_team",
    "content_seo_agent_team",
    "ecommerce_support_agent_team",
    "ai_agent_launch_kit",
  ];
  const catalogProducts = catalogProductIds
    .map((productId) => DIGITAL_PRODUCTS.find((product) => product.id === productId))
    .filter(Boolean);
  const cancelledProductId = requestUrl?.searchParams.get("paypal") === "cancel"
    ? cleanText(requestUrl.searchParams.get("product") || "", 120)
    : "";
  const cancelledProduct = catalogProducts.find((product) => product.id === cancelledProductId);
  const paymentNotice = cancelledProduct
    ? `<p class="form-status storefront-payment-notice" role="status">PayPal checkout for ${escapeHtml(cancelledProduct.name)} was canceled. No payment was captured.</p>`
    : "";
  const checkoutFor = (product, label = "Choose this product") => paypalReady ? `
    <form class="checkout-form paypal-checkout-form product-checkout-form" data-agentid-form="1" data-endpoint="/api/paypal/orders/create" ${ecommerceCheckoutAttributes(product)}>
      <input type="hidden" name="productId" value="${escapeHtml(product.id)}">
      <input type="hidden" name="sourcePage" value="/products">
      <button class="button-primary" type="submit">${escapeHtml(label)}</button>
      <p class="form-status" aria-live="polite"></p>
    </form>` : `<a class="button-primary" href="/contact?intent=product_purchase&amp;product=${encodeURIComponent(product.id)}">Request purchase access</a>`;
  const productCards = catalogProducts.map((product, index) => {
    const isLaunchKit = product.id === "ai_agent_launch_kit";
    const limitation = product.id === DROPSHIPPING_PRODUCT_ID
      ? "You approve suppliers, listings, prices, orders, refunds, and messages."
      : product.id === "local_lead_follow_up_agent_team"
        ? "It never contacts a lead automatically."
        : product.id === "content_seo_agent_team"
          ? "No ranking promises and no automatic publishing."
          : product.id === "ecommerce_support_agent_team"
            ? "It never sends messages or issues refunds automatically."
            : "You review every workflow decision and external action.";
    const detailLink = product.id === DROPSHIPPING_PRODUCT_ID
      ? `<a class="storefront-detail-link" href="#featured-sample">See sample workspace</a>`
      : isLaunchKit
        ? `<a class="storefront-detail-link" href="/ai-agent-launch-kit">See workspace details</a>`
        : "";
    return `
      <article class="marketplace-product-card storefront-reveal storefront-delay-${(index % 3) + 1}${product.id === DROPSHIPPING_PRODUCT_ID ? " featured" : ""}" id="${escapeHtml(product.id)}">
        <div class="marketplace-card-top"><span class="product-type-badge">Private workspace</span><strong>${moneyWithCents(product.price)}</strong></div>
        <h3>${escapeHtml(product.name)}</h3>
        <p>${escapeHtml(product.summary)}</p>
        <ul>${product.includes.slice(0, 3).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        <p class="marketplace-limit">${escapeHtml(limitation)}</p>
        <div class="marketplace-card-actions">${checkoutFor(product, isLaunchKit ? "Choose the Launch Kit" : "Choose this team")}${detailLink}</div>
      </article>`;
  }).join("");
  const featuredCheckout = checkoutFor(DROPSHIPPING_PRODUCT, "Choose this team with PayPal");
  const agentFoundryCards = AGENT_FOUNDRY_X402_PRODUCTS.map((product, index) => `
    <article class="marketplace-product-card storefront-reveal storefront-delay-${(index % 3) + 2}" id="${escapeHtml(product.id)}">
      <div class="marketplace-card-top"><span class="product-type-badge">Agent Foundry release</span><strong>${escapeHtml(product.priceLabel)}</strong></div>
      <h3>${escapeHtml(product.name)}</h3>
      <p>${escapeHtml(product.summary)}</p>
      <ul>${product.includes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      <p class="marketplace-limit">${escapeHtml(product.limitation)}</p>
      <div class="marketplace-card-actions"><a class="button-primary" href="${escapeHtml(product.checkoutUrl)}"
        data-track-event="select_offer" data-track-label="${escapeHtml(product.trackingLabel)}">${escapeHtml(product.actionLabel)}</a></div>
    </article>`).join("");
  const body = `
    <section class="page-hero split-section product-store-hero animated-marketplace-hero" aria-labelledby="products-title">
      <div class="storefront-hero-copy storefront-reveal">
        <p class="eyebrow">GPTMarketPlus marketplace</p>
        <h1 id="products-title">Choose a ready-to-run <span>agent team</span></h1>
        <p class="hero-lede">Choose a focused private workspace or research report, then turn your inputs into structured drafts, checklists, and review queues. Every price is one-time and every external action stays under human control.</p>
        ${paymentNotice}
        <div class="cta-row"><a class="button-primary" href="#product-catalog">Browse the catalog</a><a class="button-secondary" href="#featured-sample">View a sample workspace</a></div>
        <p class="trust-line">These products organize planning and operations. They do not guarantee revenue, rankings, leads, supplier approval, or unattended execution.</p>
      </div>
      <aside class="storefront-operating-card agent-network-card storefront-reveal storefront-delay-2" aria-label="Animated agent workflow illustration">
        <div class="storefront-card-heading"><div><p class="card-kicker">Workspace network</p><strong>Inputs connected to human review</strong></div><span class="storefront-status success"><i aria-hidden="true"></i> Human in control</span></div>
        <div class="agent-network-visual" aria-hidden="true">
          <svg viewBox="0 0 520 270" focusable="false"><path class="network-path network-path-one" d="M70 135 C150 55 185 55 260 135 S370 215 450 135"></path><path class="network-path network-path-two" d="M70 135 C160 205 190 205 260 135 S360 65 450 135"></path><path class="network-guide" d="M260 45 V225 M70 135 H450"></path><g class="network-node"><circle cx="70" cy="135" r="12"></circle><circle cx="70" cy="135" r="4"></circle></g><g class="network-node"><circle cx="165" cy="73" r="10"></circle><circle cx="165" cy="73" r="3"></circle></g><g class="network-node network-node-main"><circle cx="260" cy="135" r="17"></circle><circle cx="260" cy="135" r="6"></circle></g><g class="network-node"><circle cx="355" cy="197" r="10"></circle><circle cx="355" cy="197" r="3"></circle></g><g class="network-node"><circle cx="450" cy="135" r="12"></circle><circle cx="450" cy="135" r="4"></circle></g></svg>
          <div class="network-labels"><span>Brief</span><span>Specialist agents</span><span>Approval queue</span></div>
        </div>
      </aside>
    </section>
    <section class="storefront-trust-grid" aria-label="Marketplace safeguards"><article><strong>One-time prices</strong><span>No subscription required</span></article><article><strong>Verified delivery</strong><span>After PayPal capture or x402 settlement</span></article><article><strong>Human approval</strong><span>Before every external action</span></article><article><strong>Clear scope</strong><span>No outcome guarantees</span></article></section>
    <section class="section product-catalog-section" id="product-catalog">
      <div class="catalog-heading-row">${renderSectionTitle("Product catalog", "Focused tools for practical work", "Every listing states what arrives, what it costs, and where your review is required.")}<span class="catalog-count">Eight one-time products</span></div>
      <div class="marketplace-product-grid">${productCards}
        <article class="marketplace-product-card storefront-reveal storefront-delay-3" id="ai-software-opportunity-report"><div class="marketplace-card-top"><span class="product-type-badge report">Research report</span><strong>$24</strong></div><h3>AI Software Opportunity Report</h3><p>Compare practical AI software opportunities, customer problems, public demand signals, constraints, and build considerations before investing in development.</p><ul><li>Ranked opportunity comparison</li><li>Public-signal and scope notes</li><li>Downloadable private report</li></ul><p class="marketplace-limit">No private prospect data, signed buyers, revenue prediction, or implementation is included.</p><div class="marketplace-card-actions"><a class="button-primary" href="/software-builds/ai-software-opportunity-report">See report details</a></div></article>
        ${agentFoundryCards}
      </div>
    </section>
    <section class="section sample-command-center storefront-reveal" id="featured-sample">
      <div class="sample-command-heading"><div><span class="sample-label">Sample &middot; not a live store</span><h2>Auto Dropshipping workspace preview</h2><p>A realistic example of how the flagship workspace organizes inputs, calculations, risk flags, and review states.</p></div><span>Illustrative data</span></div>
      <div class="command-center-grid"><article class="command-panel command-products"><div class="command-panel-heading"><h3>Product candidates</h3><span>3 reviewed</span></div><div class="candidate-row"><strong>Adjustable desk cable tray</strong><span>$8.40 landed</span><em class="warning-text">Check MOQ</em></div><div class="candidate-row"><strong>Reusable travel bottle set</strong><span>$11.75 landed</span><em class="danger-text">Docs missing</em></div><div class="candidate-row"><strong>Magnetic pantry labels</strong><span>$4.10 landed</span><em class="success-text">Review</em></div></article><div class="command-side-stack"><article class="command-panel"><p class="card-kicker">Margin example</p><strong class="command-metric">38%</strong><span>scenario margin at a $24.90 target price</span><p class="form-note">Includes item cost, shipping, and estimated marketplace fees. Verify actual local costs.</p></article><article class="command-panel"><div class="command-panel-heading"><p class="card-kicker">Approval queue</p><span class="warning-text">3 waiting</span></div><p>Supplier documentation &middot; Listing claims &middot; Price rule</p></article></div></div>
      <article class="command-panel listing-sample"><div><p class="card-kicker">Listing draft</p><strong>Magnetic Pantry Labels - Clear, Reusable Organization Set</strong></div><span class="storefront-status warning">Needs human review</span></article>
      <div class="featured-sample-checkout"><div><p class="card-kicker">Featured private workspace</p><strong>Auto Dropshipping Agent Team &middot; $49 one-time</strong><p>Access opens only after PayPal verifies a completed capture.</p></div>${featuredCheckout}</div>
    </section>
    <section class="section">${renderSectionTitle("Clear delivery", "How purchase and access work", "No product unlocks from a browser message alone. GPTMarketPlus products use verified PayPal capture; separately hosted Agent Foundry releases use verified x402 settlement.")}<div class="workflow-steps"><article><span>01</span><h3>Choose a product</h3><p>Review its price, format, inclusions, limitations, and payment rail.</p></article><article><span>02</span><h3>Approve the payment</h3><p>Use PayPal for GPTMarketPlus products or Base USDC for clearly labeled Agent Foundry x402 releases. No subscription is created.</p></article><article><span>03</span><h3>Settlement is verified</h3><p>The delivery service verifies the completed PayPal capture or x402 settlement before access opens.</p></article><article><span>04</span><h3>Open or download</h3><p>Use the private workspace or download the product, then review every output.</p></article></div></section>
    <section class="section product-compare-section">${renderSectionTitle("At a glance", "Workspace or report?", "Choose the format that matches your next decision.")}<div class="table-wrap"><table class="data-table"><thead><tr><th>Product type</th><th>What you receive</th><th>Best for</th><th>Control point</th></tr></thead><tbody><tr><td><strong>Private workspace</strong></td><td>Guided inputs, structured outputs, checklists, drafts, and review queues</td><td>Operators building or improving a workflow</td><td>You approve all external actions</td></tr><tr><td><strong>Research report</strong></td><td>A downloadable comparison of practical software opportunities</td><td>People deciding what to validate or build</td><td>You validate fit, evidence, and scope</td></tr></tbody></table></div></section>
    <section class="section human-control-strip"><div><p class="eyebrow">Human-control position</p><h2>Automation organizes the work. You decide the action.</h2><p>Publishing, outreach, prices, orders, refunds, customer communication, claims, compliance checks, and financial decisions remain under your review.</p></div><a class="button-secondary" href="/refund-policy">Review refund policy</a></section>
    <section class="section storefront-faq">${renderSectionTitle("Before you choose", "Frequently asked questions", "Clear answers about access, scope, and control.")}<div class="faq-list"><details><summary>When do I receive my product?</summary><p>GPTMarketPlus workspaces and reports open after PayPal reports a completed capture. Agent Foundry downloads open after their separate x402 service verifies Base USDC settlement. Browser success parameters alone cannot unlock access.</p></details><details><summary>Do the agent teams send messages or publish automatically?</summary><p>No. They prepare drafts, rules, checklists, calculations, and queues. You or your authorized team review and approve external actions.</p></details><details><summary>Are leads, rankings, suppliers, or revenue guaranteed?</summary><p>No. Examples are illustrative, costs and evidence require verification, and no product promises revenue, traffic, rankings, winning products, supplier approval, or unattended operations.</p></details><details><summary>Does a product include custom installation or integrations?</summary><p>No. These are self-serve workspaces, reports, or local utilities. Credentials, installation, custom integrations, production testing, and ongoing support require a separate written scope.</p></details></div></section>
    ${renderViewItemTracking(DROPSHIPPING_PRODUCT)}`;

  return renderShell(env, {
    path: "/products",
    title: "AI Agent Teams and Practical AI Products",
    description: "Choose private AI agent workspaces, an opportunity report, or $1 local Agent Foundry utilities with clearly labeled PayPal and x402 delivery.",
    body,
    schema: [organizationSchema(env), productSchema(env, DROPSHIPPING_PRODUCT, "/products"), breadcrumbSchema(env, [{ name: "Home", path: "/" }, { name: "Products", path: "/products" }])],
    bodyClass: "page-products",
  });
}

const DROPSHIPPING_WORKSPACE_FIELDS = [
  ["storeName", "Store or project name", "text", "The name your team uses for this store."],
  ["niche", "Niche or product category", "text", "Home organization, pet travel, office accessories, etc."],
  ["targetCustomer", "Best-fit customer", "textarea", "Who is the product for, what problem are they solving, and where do they shop?"],
  ["marketplace", "Marketplace or storefront", "text", "Shopify, eBay, Etsy, Amazon, TikTok Shop, or another channel."],
  ["salesRegion", "Sales region", "text", "Country or region whose costs, delivery expectations, and rules you will verify."],
  ["monthlyBudget", "Monthly test budget (USD)", "number", "500"],
  ["targetMargin", "Target scenario margin (%)", "number", "30"],
  ["feePercent", "Estimated marketplace/payment fees (%)", "number", "15"],
  ["productCandidates", "Product candidates", "textarea", "One per line: Product name | supplier cost | shipping cost | target sale price"],
  ["supplierRequirements", "Supplier evidence and requirements", "textarea", "Required documentation, sample order, tracking, return address, processing time, packaging, MOQ, and communication expectations."],
  ["shippingWindow", "Acceptable delivery window", "text", "For example: 5–10 business days after processing."],
  ["listingTone", "Listing tone", "text", "Clear, useful, specific, and free of unsupported claims."],
  ["prohibitedClaims", "Claims and products to avoid", "textarea", "Health claims, trademarked terms, unsafe products, restricted categories, guarantees, or other boundaries."],
  ["inventoryThreshold", "Inventory and cost review thresholds", "textarea", "For example: review below 20 units, above a 10% cost increase, or when delivery exceeds 10 business days."],
  ["supportPolicy", "Customer support and return policy", "textarea", "Approved response window, order-status wording, delay handling, returns, refunds, and escalation rules."],
  ["approvalOwner", "Human approval owner", "text", "The person responsible for supplier, listing, price, order, refund, and customer-message decisions."],
];

function normalizeWorkspaceNumber(value, fallback, minimum, maximum) {
  const number = Number(String(value ?? "").replace(/[$,%\s]/g, ""));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(maximum, Math.max(minimum, number));
}

function normalizeDropshippingWorkspaceInput(input = {}) {
  const workspace = {};
  for (const [name] of DROPSHIPPING_WORKSPACE_FIELDS) {
    workspace[name] = cleanWorkspaceText(input[name], name === "productCandidates" || name === "supplierRequirements" || name === "supportPolicy" ? 5000 : 2400);
  }
  workspace.monthlyBudget = normalizeWorkspaceNumber(workspace.monthlyBudget, 500, 0, 1000000);
  workspace.targetMargin = normalizeWorkspaceNumber(workspace.targetMargin, 30, 0, 95);
  workspace.feePercent = normalizeWorkspaceNumber(workspace.feePercent, 15, 0, 60);
  workspace.listingTone = workspace.listingTone || "Clear, useful, specific, and free of unsupported claims";
  return workspace;
}

function dropshippingMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function parseDropshippingCandidates(workspace = {}) {
  const values = normalizeDropshippingWorkspaceInput(workspace);
  return values.productCandidates
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((line, index) => {
      const parts = line.split("|").map((part) => part.trim());
      const name = cleanWorkspaceText(parts[0] || `Candidate ${index + 1}`, 160);
      const supplierCost = normalizeWorkspaceNumber(parts[1], 0, 0, 1000000);
      const shippingCost = normalizeWorkspaceNumber(parts[2], 0, 0, 1000000);
      const salePrice = normalizeWorkspaceNumber(parts[3], 0, 0, 1000000);
      const landedCost = supplierCost + shippingCost;
      const estimatedFees = salePrice * (values.feePercent / 100);
      const estimatedProfit = salePrice - landedCost - estimatedFees;
      const scenarioMargin = salePrice > 0 ? (estimatedProfit / salePrice) * 100 : 0;
      const flags = [];
      if (supplierCost <= 0) flags.push("Add supplier cost");
      if (shippingCost <= 0) flags.push("Verify shipping cost");
      if (salePrice <= 0) flags.push("Add target sale price");
      if (salePrice > 0 && scenarioMargin < values.targetMargin) flags.push(`Below ${values.targetMargin.toFixed(0)}% target margin`);
      if (!values.supplierRequirements) flags.push("Add supplier evidence requirements");
      if (!values.shippingWindow) flags.push("Verify delivery window");
      if (!flags.length) flags.push("Cost scenario meets the current target; evidence still needs human review");
      return {
        name,
        supplierCost,
        shippingCost,
        salePrice,
        landedCost,
        estimatedFees,
        estimatedProfit,
        scenarioMargin,
        flags,
        status: supplierCost <= 0 || salePrice <= 0
          ? "Needs cost inputs"
          : scenarioMargin < values.targetMargin
            ? "Below margin target"
            : "Ready for review",
      };
    });
}

export function buildDropshippingWorkspace(input = {}) {
  const values = normalizeDropshippingWorkspaceInput(input);
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    ...values,
  };
}

export function dropshippingWorkspacePack(workspace = {}) {
  const values = normalizeDropshippingWorkspaceInput(workspace);
  const candidates = parseDropshippingCandidates(values);
  const candidateRows = candidates.length
    ? candidates.map((candidate, index) => `${index + 1}. ${candidate.name}
   Supplier cost: ${dropshippingMoney(candidate.supplierCost)}
   Shipping cost: ${dropshippingMoney(candidate.shippingCost)}
   Landed cost: ${dropshippingMoney(candidate.landedCost)}
   Target sale price: ${dropshippingMoney(candidate.salePrice)}
   Estimated fees (${values.feePercent.toFixed(1)}%): ${dropshippingMoney(candidate.estimatedFees)}
   Estimated profit before ads, tax, returns, and overhead: ${dropshippingMoney(candidate.estimatedProfit)}
   Scenario margin: ${candidate.scenarioMargin.toFixed(1)}%
   Status: ${candidate.status}
   Review flags: ${candidate.flags.join("; ")}`).join("\n\n")
    : "No product candidates were provided.";
  const listingDrafts = candidates.length
    ? candidates.map((candidate) => `- ${candidate.name}: ${candidate.name} for ${values.targetCustomer || "the intended customer"}. Draft angle: practical use, clear specifications, delivery expectations, and policy terms. Remove any unsupported claim before publishing.`).join("\n")
    : "- Add product candidates to generate listing drafts.";
  return `GPTMARKETPLUS AUTO DROPSHIPPING AGENT TEAM — OPERATING PACK
Generated: ${workspace.updatedAt || new Date().toISOString()}

STORE BRIEF
Store or project: ${values.storeName || "Not specified"}
Niche: ${values.niche || "Not specified"}
Best-fit customer: ${values.targetCustomer || "Not specified"}
Marketplace: ${values.marketplace || "Not specified"}
Sales region: ${values.salesRegion || "Not specified"}
Monthly test budget: ${dropshippingMoney(values.monthlyBudget)}
Target scenario margin: ${values.targetMargin.toFixed(1)}%
Estimated marketplace/payment fees: ${values.feePercent.toFixed(1)}%
Human approval owner: ${values.approvalOwner || "Assign an approval owner before taking action"}

IMPORTANT BOUNDARY
This pack organizes research and drafts. It does not guarantee sales or product performance. It does not contact suppliers, publish listings, change prices, place orders, issue refunds, or send customer messages. A human must verify facts, laws, marketplace rules, intellectual-property rights, product safety, suppliers, costs, taxes, shipping, claims, and customer actions.

AGENT 1 — PRODUCT SCOUT
Candidate brief:
${candidateRows}

Research queue for every candidate:
- Confirm the recurring customer problem and search language with current evidence.
- Compare at least three supplier options and order a sample before relying on quality claims.
- Check marketplace restrictions, product safety, intellectual-property risk, seasonality, size/weight, and return exposure.
- Record the evidence source and date. Do not label a product a winner or predict revenue.

AGENT 2 — SUPPLIER RISK CHECKER
Required evidence and rules:
${values.supplierRequirements || "Add supplier documentation, sample-order, tracking, processing-time, return-address, packaging, MOQ, inventory, and communication requirements."}
Acceptable delivery window: ${values.shippingWindow || "Not specified — verify before approval"}
Supplier approval checklist:
- Business identity and contact details verified independently
- Current product photos/specifications and sample order reviewed
- Processing time, tracking method, shipping cost, and delivery window documented
- Inventory update process and out-of-stock handling documented
- Return address, defect remedy, refund responsibility, and chargeback evidence documented
- Product restrictions, safety documents, and intellectual-property rights checked for the sales region
- No order or supplier contact proceeds without ${values.approvalOwner || "the human approval owner"}

AGENT 3 — MARGIN ANALYST
The candidate math above excludes advertising, taxes, duties, returns, chargebacks, discounts, apps, and overhead unless you added them to supplier or shipping cost. Recalculate with actual marketplace statements before approving a price.

AGENT 4 — LISTING BUILDER
Listing tone: ${values.listingTone}
Claims and products to avoid: ${values.prohibitedClaims || "Add restricted claims, trademark terms, unsafe products, guarantees, and marketplace-specific boundaries."}
Reviewable listing drafts:
${listingDrafts}
Pre-publish checks: verify every specification, image right, delivery statement, price, policy, material, compatibility claim, and regulated or safety claim.

AGENT 5 — INVENTORY & PRICE WATCHER
Review thresholds:
${values.inventoryThreshold || "Review when inventory is low, supplier cost changes by 10% or more, delivery time exceeds the approved window, or the scenario margin falls below the target."}
Monitoring rule: create an alert and approval task; never change the live price or availability automatically.

AGENT 6 — CUSTOMER SUPPORT DRAFT AGENT
Approved support and return policy:
${values.supportPolicy || "Add the response window, order-status wording, delay process, return/refund terms, and escalation rules before using these drafts."}

Order-status draft:
Hi [NAME] — thanks for checking on order [ORDER]. The latest verified status is [STATUS] as of [TIME]. The current delivery estimate is [VERIFIED WINDOW]. If that changes, ${values.approvalOwner || "a human owner"} will review the next step.

Delay draft:
Hi [NAME] — your order is taking longer than the verified estimate. We are reviewing the current carrier and supplier information. A person will confirm the available options under the approved policy before any refund, replacement, or promise is made.

Return or refund draft:
Hi [NAME] — we received your request about order [ORDER]. A human will review it against the published return and refund policy. Please do not send the item until you receive the approved instructions and return destination.

Escalate immediately: payment disputes, threats, safety issues, legal claims, privacy requests, repeated delivery failure, damaged products, policy exceptions, refunds, replacements, or any fact the workspace cannot verify.

HUMAN APPROVAL QUEUE
[ ] Candidate evidence reviewed
[ ] Supplier identity, documentation, sample, inventory, shipping, and return terms verified
[ ] Landed cost, fees, taxes, ads, returns, overhead, and target price recalculated
[ ] Listing specifications, images, claims, intellectual property, safety, and policies approved
[ ] Inventory and price alert thresholds approved
[ ] Customer support drafts and escalation owner approved
[ ] Marketplace and sales-region compliance reviewed
[ ] Final decision recorded by ${values.approvalOwner || "the assigned human owner"}

NEXT STEP
Choose one candidate, obtain current supplier evidence and a sample, replace every assumption with verified data, then approve or reject it. Do not scale until real fulfillment, returns, customer feedback, and unit economics have been measured.`;
}

export function renderDropshippingWorkspaceOutput(workspace = {}) {
  const values = normalizeDropshippingWorkspaceInput(workspace);
  const candidates = parseDropshippingCandidates(values);
  const candidateRows = candidates.length
    ? candidates.map((candidate) => `<tr><td><strong>${escapeHtml(candidate.name)}</strong><br><span>${escapeHtml(candidate.status)}</span></td><td>${escapeHtml(dropshippingMoney(candidate.landedCost))}</td><td>${escapeHtml(dropshippingMoney(candidate.salePrice))}</td><td>${escapeHtml(dropshippingMoney(candidate.estimatedProfit))}</td><td>${escapeHtml(candidate.scenarioMargin.toFixed(1))}%</td><td>${candidate.flags.map((flag) => escapeHtml(flag)).join("<br>")}</td></tr>`).join("")
    : `<tr><td colspan="6">Add at least one candidate using the requested pipe-separated format.</td></tr>`;
  return `
    <section class="blueprint dropshipping-output">
      <header><p class="eyebrow">Generated operating pack</p><h2>${escapeHtml(values.storeName || "Your store")} Agent Team Command Center</h2><p>Six bounded roles organized your inputs into reviewable research, risk, margin, listing, monitoring, and customer-support outputs.</p></header>
      <div class="workspace-summary-grid">
        <article><span>Niche</span><strong>${escapeHtml(values.niche || "Not specified")}</strong></article>
        <article><span>Marketplace</span><strong>${escapeHtml(values.marketplace || "Not specified")}</strong></article>
        <article><span>Test budget</span><strong>${escapeHtml(dropshippingMoney(values.monthlyBudget))}</strong></article>
        <article><span>Approval owner</span><strong>${escapeHtml(values.approvalOwner || "Assign an owner")}</strong></article>
      </div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Candidate</th><th>Landed</th><th>Target price</th><th>Est. profit</th><th>Margin</th><th>Review flags</th></tr></thead><tbody>${candidateRows}</tbody></table></div>
      <div class="agent-role-grid compact-team-grid">
        ${DROPSHIPPING_AGENT_ROLES.map(([number, name], index) => `<article class="agent-role-card"><span>${escapeHtml(number)}</span><h3>${escapeHtml(name)}</h3><p>${escapeHtml(index === 0 ? `${candidates.length} candidate${candidates.length === 1 ? "" : "s"} organized for review.` : index === 1 ? (values.supplierRequirements || "Supplier evidence checklist requires completion.") : index === 2 ? `Scenario calculations use ${values.feePercent.toFixed(1)}% estimated fees and a ${values.targetMargin.toFixed(1)}% target margin.` : index === 3 ? `Draft tone: ${values.listingTone}.` : index === 4 ? (values.inventoryThreshold || "Add inventory and price thresholds.") : (values.supportPolicy || "Add the approved support and return policy."))}</p></article>`).join("")}
      </div>
      <div class="review-panel"><p class="card-kicker">Human approval queue</p><p>Verify candidate evidence, supplier identity and sample, full unit economics, listing claims and rights, monitoring thresholds, customer policies, and marketplace compliance before any external action.</p><p><strong>Approval owner:</strong> ${escapeHtml(values.approvalOwner || "Assign an owner before taking action")}</p></div>
      <details class="review-panel"><summary>Open the complete operating pack</summary><pre class="code-block">${escapeHtml(dropshippingWorkspacePack(workspace))}</pre></details>
    </section>`;
}

export function renderDropshippingWorkspacePage(env, context = {}) {
  if (context.accessDenied) {
    return renderShell(env, {
      path: "/dropshipping-agent-team/workspace",
      title: "Dropshipping Agent Team Workspace",
      description: "A verified purchase is required to open the Auto Dropshipping Agent Team workspace.",
      body: `<section class="page-hero"><p class="eyebrow">Private customer workspace</p><h1>Verify your Agent Team purchase</h1><p>Open this workspace from the secure PayPal completion or delivery link. If you need help, contact support with your PayPal order ID.</p><div class="cta-row"><a class="button-primary" href="/products">Return to Products</a><a class="button-secondary" href="/contact">Contact support</a></div></section>`,
      robots: "noindex,nofollow,noarchive",
      bodyClass: "page-dropshipping-workspace",
      privatePage: true,
    });
  }

  const orderId = cleanWorkspaceText(context.orderId || "", 80);
  const accessToken = cleanWorkspaceText(context.accessToken || "", 180);
  const workspace = context.workspace && typeof context.workspace === "object" ? context.workspace : null;
  const requiredFields = new Set(["storeName", "niche", "marketplace", "productCandidates", "approvalOwner"]);
  const defaults = { monthlyBudget: "500", targetMargin: "30", feePercent: "15" };
  const formFields = DROPSHIPPING_WORKSPACE_FIELDS.map(([name, label, type, placeholder]) => {
    const value = escapeHtml(workspace?.[name] ?? defaults[name] ?? "");
    const required = requiredFields.has(name);
    if (type === "textarea") {
      return `<label class="field full"><span>${escapeHtml(label)}</span><textarea name="${escapeHtml(name)}" rows="4" placeholder="${escapeHtml(placeholder)}" ${required ? "required" : ""}>${value}</textarea></label>`;
    }
    return `<label class="field"><span>${escapeHtml(label)}</span><input type="${escapeHtml(type)}" name="${escapeHtml(name)}" value="${value}" placeholder="${escapeHtml(placeholder)}" ${type === "number" ? "step=\"0.01\" min=\"0\"" : ""} ${required ? "required" : ""}></label>`;
  }).join("");
  const initialOutput = workspace
    ? renderDropshippingWorkspaceOutput(workspace)
    : `<div class="review-panel"><p>Your six-agent operating pack will appear here after you save the store brief.</p><p>Use current supplier and marketplace information. The workspace calculates scenarios; it cannot verify a supplier, predict sales, or approve an external action for you.</p></div>`;
  const example = {
    storeName: "Organized Desk Test Store",
    niche: "Small-space desk organization",
    targetCustomer: "Remote workers and students who want a cleaner desk without permanent installation.",
    marketplace: "Shopify test storefront",
    salesRegion: "United States",
    monthlyBudget: "500",
    targetMargin: "30",
    feePercent: "15",
    productCandidates: "Adjustable desk cable tray | 5.90 | 2.50 | 24.90\nReusable cable label set | 2.10 | 1.25 | 12.90\nClamp-on headphone holder | 4.80 | 2.20 | 18.90",
    supplierRequirements: "Verify business identity, sample quality, current inventory, product dimensions, processing time, tracked shipping, return address, defect remedy, packaging, and written permission for supplied images.",
    shippingWindow: "5–10 business days after processing",
    listingTone: "Clear, practical, and specific; no productivity or compatibility guarantees",
    prohibitedClaims: "No medical, ergonomic, productivity, brand-compatibility, environmental, safety, or guaranteed-delivery claims without documented evidence.",
    inventoryThreshold: "Review below 20 available units, above a 10% landed-cost increase, below 30% scenario margin, or when delivery exceeds 10 business days.",
    supportPolicy: "Reply within one business day. A human approves delays, replacements, returns, refunds, chargebacks, policy exceptions, and safety complaints.",
    approvalOwner: "Store owner",
  };
  const body = `
    <section class="page-hero split-section">
      <div>${renderPageTitle("Private customer workspace", "Run your six-agent dropshipping planning team", "Add your store brief and product candidates. The workspace calculates reviewable unit economics and produces supplier, listing, monitoring, support, and approval materials you can copy or download.")}<p class="status-pill">Verified purchase · Auto Dropshipping Agent Team</p></div>
      <div class="info-card"><p class="card-kicker">Six bounded roles</p><ul>${DROPSHIPPING_AGENT_ROLES.map(([, name]) => `<li>${escapeHtml(name)}</li>`).join("")}</ul><p class="form-note">No role takes an external action. You remain the operator and approval owner.</p></div>
    </section>
    <section class="section split-section workspace-form-layout">
      <div>
        <form class="lead-form dropshipping-workspace-form" id="dropshipping-workspace-form" data-endpoint="/api/paypal/dropshipping/workspace">
          <input type="hidden" name="orderId" value="${escapeHtml(orderId)}">
          <input type="hidden" name="accessToken" value="${escapeHtml(accessToken)}">
          ${formFields}
          <button class="button-primary" type="submit">Run My Agent Team</button>
          <button class="button-secondary" type="button" id="dropshipping-example">Load an editable example</button>
          <p class="form-note">Required: store name, niche, marketplace, at least one candidate, and an approval owner. Candidate format: name | supplier cost | shipping cost | target sale price.</p>
          <p class="form-note">Do not enter passwords, payment details, customer personal data, or confidential supplier credentials.</p>
          <p class="form-status" id="dropshipping-workspace-status" aria-live="polite"></p>
        </form>
      </div>
      <aside class="side-note"><p class="card-kicker">What the math includes</p><p>Supplier cost, shipping cost, target sale price, and your estimated marketplace/payment fee percentage.</p><p class="card-kicker">What you still verify</p><p>Advertising, taxes, duties, apps, discounts, returns, chargebacks, overhead, product safety, intellectual property, marketplace rules, and actual supplier performance.</p></aside>
    </section>
    <section class="section" id="dropshipping-workspace-output">
      ${initialOutput}
      <div class="cta-row" id="dropshipping-workspace-actions"${workspace ? "" : " hidden"}>
        <button class="button-primary" type="button" id="dropshipping-copy">Copy operating pack</button>
        <a class="button-secondary" href="/api/paypal/dropshipping/workspace/download?order_id=${encodeURIComponent(orderId)}&access_token=${encodeURIComponent(accessToken)}">Download operating pack</a>
        <a class="button-secondary" href="/contact?intent=dropshipping_implementation">Request implementation help</a>
      </div>
    </section>
    <script>
      document.addEventListener("DOMContentLoaded", function () {
        const form = document.getElementById("dropshipping-workspace-form");
        const status = document.getElementById("dropshipping-workspace-status");
        const output = document.getElementById("dropshipping-workspace-output");
        const actions = document.getElementById("dropshipping-workspace-actions");
        const copy = document.getElementById("dropshipping-copy");
        const exampleButton = document.getElementById("dropshipping-example");
        const example = ${JSON.stringify(example).replace(/</g, "\\u003c")};
        let packText = ${JSON.stringify(workspace ? dropshippingWorkspacePack(workspace) : "").replace(/</g, "\\u003c")};
        exampleButton.addEventListener("click", function () {
          Object.entries(example).forEach(function ([name, value]) {
            const field = form.elements.namedItem(name);
            if (field && !String(field.value || "").trim()) field.value = value;
          });
          status.textContent = "Example values were added to empty fields. Replace them with verified store and supplier information before using the output.";
        });
        async function copyPack(value) {
          if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(value);
          const fallback = document.createElement("textarea");
          fallback.value = value;
          fallback.setAttribute("readonly", "");
          fallback.style.position = "fixed";
          fallback.style.opacity = "0";
          document.body.appendChild(fallback);
          fallback.focus();
          fallback.select();
          const copied = document.execCommand("copy");
          fallback.remove();
          if (!copied) throw new Error("Clipboard unavailable");
        }
        form.addEventListener("submit", async function (event) {
          event.preventDefault();
          status.textContent = "Running the six-agent planning team…";
          const payload = Object.fromEntries(new FormData(form).entries());
          try {
            const response = await fetch("/api/paypal/dropshipping/workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
            const result = await response.json();
            if (!response.ok || !result.ok) throw new Error(result.error || "The workspace could not be saved.");
            output.innerHTML = result.outputHtml;
            packText = result.packText || "";
            actions.hidden = false;
            status.textContent = "Saved. Your operating pack is ready below.";
            output.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch (error) {
            status.textContent = error.message || "The workspace could not be saved. Please try again.";
          }
        });
        copy.addEventListener("click", async function () {
          if (!packText) return;
          try { await copyPack(packText); copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy operating pack"; }, 1800); }
          catch { status.textContent = "Copy was blocked by the browser. Use Download operating pack instead."; }
        });
      });
    </script>`;

  return renderShell(env, {
    path: "/dropshipping-agent-team/workspace",
    title: "Auto Dropshipping Agent Team Workspace",
    description: "Run a private six-agent dropshipping planning workspace from a verified purchase.",
    body,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-dropshipping-workspace",
    privatePage: true,
  });
}

function agentTeamWorkspaceDefinition(productId) {
  return AGENT_TEAM_WORKSPACE_DEFINITIONS[cleanWorkspaceText(productId || "", 120)] || null;
}

export function agentTeamWorkspaceProduct(productId) {
  const normalizedProductId = cleanWorkspaceText(productId || "", 120);
  if (!AGENT_TEAM_WORKSPACE_PRODUCT_IDS.has(normalizedProductId)) return null;
  const product = DIGITAL_PRODUCTS.find((item) => item.id === normalizedProductId && item.delivery === "agent_team_workspace");
  return product ? { ...product, includes: [...product.includes] } : null;
}

function normalizeAgentTeamWorkspaceInput(productId, input = {}) {
  const definition = agentTeamWorkspaceDefinition(productId);
  if (!definition) return null;
  const values = {};
  for (const [name, , type] of definition.fields) {
    values[name] = cleanWorkspaceText(input[name], type === "textarea" ? 5000 : 1600);
  }
  return values;
}

export function buildAgentTeamWorkspace(productId, input = {}) {
  const values = normalizeAgentTeamWorkspaceInput(productId, input);
  if (!values) return null;
  return {
    version: 1,
    productId: cleanWorkspaceText(productId, 120),
    updatedAt: new Date().toISOString(),
    ...values,
  };
}

export function agentTeamWorkspaceMissingFields(productId, workspace = {}) {
  const definition = agentTeamWorkspaceDefinition(productId);
  if (!definition) return ["productId"];
  return definition.requiredFields.filter((field) => !String(workspace?.[field] || "").trim());
}

export function agentTeamWorkspaceFilename(productId) {
  return agentTeamWorkspaceDefinition(productId)?.filename || "GPTMarketPlus-Agent-Team-Operating-Pack.txt";
}

export function agentTeamWorkspacePack(productId, workspace = {}) {
  const definition = agentTeamWorkspaceDefinition(productId);
  const product = agentTeamWorkspaceProduct(productId);
  const values = normalizeAgentTeamWorkspaceInput(productId, workspace);
  if (!definition || !product || !values) return "Unknown agent team workspace.";
  const brief = definition.summaryFields
    .map(([field, label]) => `${label}: ${values[field] || "Not specified"}`)
    .join("\n");
  const roles = definition.roles
    .map(([name, output], index) => `AGENT ${index + 1} - ${String(name).toUpperCase()}\n${output(values)}`)
    .join("\n\n");
  const sections = definition.generatedSections(values)
    .map(([title, content]) => `${title}\n${content}`)
    .join("\n\n");
  return `GPTMARKETPLUS ${product.name.toUpperCase()} - OPERATING PACK
Generated: ${workspace.updatedAt || new Date().toISOString()}

WORKSPACE BRIEF
${brief}

IMPORTANT BOUNDARY
This pack organizes inputs, rules, checklists, and drafts. It does not verify facts or legal compliance, contact a lead or supplier, publish content, change an order or price, issue a refund, send a customer message, or promise a business result. A human must verify current evidence, permissions, policies, platform rules, and every external action.

${roles}

${sections}

FINAL HUMAN APPROVAL QUEUE
[ ] Required inputs and evidence are current
[ ] Permissions, policies, claims, and applicable rules were checked
[ ] Drafts were reviewed for accuracy, tone, and unsupported promises
[ ] Sensitive cases and exceptions were escalated to ${values.approvalOwner || "the assigned human owner"}
[ ] Every external action remains paused until a person approves it

NEXT STEP
Replace example values with current business information, review every generated section, and approve or reject each proposed action. Measure real outcomes before expanding the workflow.`;
}

export function renderAgentTeamWorkspaceOutput(productId, workspace = {}) {
  const definition = agentTeamWorkspaceDefinition(productId);
  const product = agentTeamWorkspaceProduct(productId);
  const values = normalizeAgentTeamWorkspaceInput(productId, workspace);
  if (!definition || !product || !values) return `<div class="review-panel"><p>This agent team workspace is unavailable.</p></div>`;
  const summary = definition.summaryFields.map(([field, label]) => `
    <article><span>${escapeHtml(label)}</span><strong>${escapeHtml(values[field] || "Not specified")}</strong></article>`).join("");
  const roleCards = definition.roles.map(([name, output], index) => `
    <article class="agent-role-card"><span>${String(index + 1).padStart(2, "0")}</span><h3>${escapeHtml(name)}</h3><p>${escapeHtml(output(values))}</p></article>`).join("");
  return `
    <section class="blueprint agent-team-workspace-output">
      <header><p class="eyebrow">Generated operating pack</p><h2>${escapeHtml(product.name)} Command Center</h2><p>Six bounded roles organized your inputs into a reviewable operating pack. Nothing has been sent, published, changed, or refunded.</p></header>
      <div class="workspace-summary-grid">${summary}</div>
      <div class="agent-role-grid compact-team-grid">${roleCards}</div>
      <div class="review-panel"><p class="card-kicker">Human approval queue</p><p>Verify current evidence, permissions, policies, claims, platform rules, and every proposed external action.</p><p><strong>Approval owner:</strong> ${escapeHtml(values.approvalOwner || "Assign an owner before taking action")}</p></div>
      <details class="review-panel"><summary>Open the complete operating pack</summary><pre class="code-block">${escapeHtml(agentTeamWorkspacePack(productId, workspace))}</pre></details>
    </section>`;
}

export function renderAgentTeamWorkspacePage(env, context = {}) {
  const productId = cleanWorkspaceText(context.productId || "", 120);
  const definition = agentTeamWorkspaceDefinition(productId);
  const product = agentTeamWorkspaceProduct(productId);
  if (!definition || !product) {
    return renderShell(env, {
      path: "/agent-team/workspace",
      title: "Agent Team Workspace",
      description: "The requested agent team workspace was not found.",
      body: `<section class="page-hero"><p class="eyebrow">Private customer workspace</p><h1>Workspace not found</h1><p>Choose an available agent team from the product marketplace.</p><a class="button-primary" href="/products">Return to Products</a></section>`,
      robots: "noindex,nofollow,noarchive",
      bodyClass: "page-agent-team-workspace",
      privatePage: true,
    });
  }
  if (context.accessDenied) {
    return renderShell(env, {
      path: "/agent-team/workspace",
      title: `${product.name} Workspace`,
      description: `A verified purchase is required to open the ${product.name} workspace.`,
      body: `<section class="page-hero"><p class="eyebrow">Private customer workspace</p><h1>Verify your ${escapeHtml(product.name)} purchase</h1><p>Open this workspace from the secure PayPal completion or delivery link. If you need help, contact support with your PayPal order ID.</p><div class="cta-row"><a class="button-primary" href="/products">Return to Products</a><a class="button-secondary" href="/contact?intent=purchase_access">Contact support</a></div></section>`,
      robots: "noindex,nofollow,noarchive",
      bodyClass: "page-agent-team-workspace",
      privatePage: true,
    });
  }

  const orderId = cleanWorkspaceText(context.orderId || "", 80);
  const accessToken = cleanWorkspaceText(context.accessToken || "", 180);
  const workspace = context.workspace && typeof context.workspace === "object" ? context.workspace : null;
  const requiredFields = new Set(definition.requiredFields);
  const formFields = definition.fields.map(([name, label, type, placeholder]) => {
    const value = escapeHtml(workspace?.[name] ?? "");
    const required = requiredFields.has(name);
    if (type === "textarea") {
      return `<label class="field full"><span>${escapeHtml(label)}</span><textarea name="${escapeHtml(name)}" rows="4" placeholder="${escapeHtml(placeholder)}" ${required ? "required" : ""}>${value}</textarea></label>`;
    }
    return `<label class="field"><span>${escapeHtml(label)}</span><input type="${escapeHtml(type)}" name="${escapeHtml(name)}" value="${value}" placeholder="${escapeHtml(placeholder)}" ${required ? "required" : ""}></label>`;
  }).join("");
  const initialOutput = workspace
    ? renderAgentTeamWorkspaceOutput(productId, workspace)
    : `<div class="review-panel"><p>Your six-agent operating pack will appear here after you save the brief.</p><p>Use current business information and policies. The workspace drafts and organizes; it cannot verify facts, permissions, or approve an external action.</p></div>`;
  const downloadQuery = new URLSearchParams({
    product_id: productId,
    order_id: orderId,
    access_token: accessToken,
  });
  const body = `
    <section class="page-hero workspace-hero">
      <div>${renderPageTitle(definition.eyebrow, definition.title, definition.description)}<p class="status-pill">Verified purchase &middot; ${escapeHtml(product.name)}</p></div>
      <aside class="review-panel"><p class="card-kicker">Human-in-control workspace</p><p>Generate drafts, queues, rules, and checklists. Review every fact and approve every external action yourself.</p><a class="button-secondary" href="/products">View all products</a></aside>
    </section>
    <section class="section split-section workspace-form-layout">
      <div>
        <div class="section-heading"><p class="eyebrow">Business brief</p><h2>Configure the team</h2><p>Required fields are marked by your browser. Avoid passwords, payment-card data, health records, or other regulated personal information.</p></div>
        <form class="lead-form agent-team-workspace-form" id="agent-team-workspace-form" data-endpoint="/api/paypal/agent-team/workspace">
          <input type="hidden" name="productId" value="${escapeHtml(productId)}">
          <input type="hidden" name="orderId" value="${escapeHtml(orderId)}">
          <input type="hidden" name="accessToken" value="${escapeHtml(accessToken)}">
          <div class="form-grid">${formFields}</div>
          <div class="cta-row"><button class="button-primary" type="submit">Run the six-agent team</button><button class="button-secondary" type="button" id="agent-team-example">Add safe example inputs</button></div>
          <p class="form-status" id="agent-team-workspace-status" aria-live="polite"></p>
        </form>
      </div>
      <aside class="review-panel"><p class="card-kicker">Before using an output</p><ul class="benefit-list compact"><li>Replace examples with current facts and evidence.</li><li>Confirm permission, policies, and applicable rules.</li><li>Review tone, links, claims, and sensitive cases.</li><li>Keep sending, publishing, order changes, and money movement under human control.</li></ul></aside>
    </section>
    <section class="section" id="agent-team-workspace-output">${initialOutput}</section>
    <section class="section"><div class="cta-row" id="agent-team-workspace-actions"${workspace ? "" : " hidden"}><button class="button-primary" type="button" id="agent-team-copy">Copy operating pack</button><a class="button-secondary" href="/api/paypal/agent-team/workspace/download?${escapeHtml(downloadQuery.toString())}">Download operating pack</a><a class="button-secondary" href="/contact?intent=agent_team_implementation&amp;product=${encodeURIComponent(productId)}">Request implementation help</a></div></section>
    <script>
      document.addEventListener("DOMContentLoaded", function () {
        const form = document.getElementById("agent-team-workspace-form");
        const status = document.getElementById("agent-team-workspace-status");
        const output = document.getElementById("agent-team-workspace-output");
        const actions = document.getElementById("agent-team-workspace-actions");
        const copy = document.getElementById("agent-team-copy");
        const exampleButton = document.getElementById("agent-team-example");
        const example = ${JSON.stringify(definition.example).replace(/</g, "\\u003c")};
        let packText = ${JSON.stringify(workspace ? agentTeamWorkspacePack(productId, workspace) : "").replace(/</g, "\\u003c")};
        exampleButton.addEventListener("click", function () {
          Object.entries(example).forEach(function ([name, value]) {
            const field = form.elements.namedItem(name);
            if (field && !String(field.value || "").trim()) field.value = value;
          });
          status.textContent = "Example values were added to empty fields. Replace them with current business information before using the output.";
        });
        async function copyPack(value) {
          if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(value);
          const fallback = document.createElement("textarea");
          fallback.value = value;
          fallback.setAttribute("readonly", "");
          fallback.style.position = "fixed";
          fallback.style.opacity = "0";
          document.body.appendChild(fallback);
          fallback.focus();
          fallback.select();
          const copied = document.execCommand("copy");
          fallback.remove();
          if (!copied) throw new Error("Clipboard unavailable");
        }
        form.addEventListener("submit", async function (event) {
          event.preventDefault();
          status.textContent = "Running the six-agent planning team...";
          const payload = Object.fromEntries(new FormData(form).entries());
          try {
            const response = await fetch("/api/paypal/agent-team/workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
            const result = await response.json();
            if (!response.ok || !result.ok) throw new Error(result.error || "The workspace could not be saved.");
            output.innerHTML = result.outputHtml;
            packText = result.packText || "";
            actions.hidden = false;
            status.textContent = "Saved. Your operating pack is ready below.";
            output.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch (error) {
            status.textContent = error.message || "The workspace could not be saved. Please try again.";
          }
        });
        copy.addEventListener("click", async function () {
          if (!packText) return;
          try { await copyPack(packText); copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy operating pack"; }, 1800); }
          catch { status.textContent = "Copy was blocked by the browser. Use Download operating pack instead."; }
        });
      });
    </script>`;

  return renderShell(env, {
    path: "/agent-team/workspace",
    title: `${product.name} Workspace`,
    description: `Run the private ${product.name} workspace from a verified purchase.`,
    body,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-agent-team-workspace",
    privatePage: true,
  });
}

function renderAboutPage(env) {
  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("About", "Practical AI implementation for real businesses", "We build AI systems that make businesses faster, more organized, and easier to operate.")}
        <p>GPTMarketPlus was created to help businesses use AI in a practical way - with systems that answer, organize, follow up, and support daily operations.</p>
      </div>
      <div class="about-panel">
        <p class="card-kicker">Founder-led trust</p>
        <strong>Built to solve work, not chase hype</strong>
        <p>We focus on practical outcomes: save time, capture leads, respond faster, reduce missed calls, automate follow-up, improve booking rates, organize operations, and reduce repetitive admin work.</p>
      </div>
    </section>
  `;
  return renderShell(env, {
    path: "/about",
    title: "About",
    description: "Practical AI implementation for real businesses.",
    body,
    schema: [organizationSchema(env), professionalServiceSchema(env, "AI agent services")],
    bodyClass: "page-about",
  });
}

function renderFaqPage(env) {
  const body = `
    <section class="page-hero">
      ${renderPageTitle("FAQ", "Practical answers to common questions", "No fake guarantees. No unnecessary jargon.")}
    </section>
    <section class="section faq-list">
      ${FAQ_ITEMS.map((item) => `
        <details data-track-faq>
          <summary>${escapeHtml(item.question)} <span>+</span></summary>
          <div class="faq-answer">${escapeHtml(item.answer)}</div>
        </details>
      `).join("")}
    </section>
    ${renderConversionBridge("FAQ")}
  `;
  return renderShell(env, {
    path: "/faq",
    title: "AI Agent FAQ: Pricing, Security & Setup",
    description: "Answers about AI agents, the $29 Launch Kit, custom scope, PayPal delivery, privacy, human handoff, and setup.",
    body,
    schema: [organizationSchema(env), faqSchema(env)],
    bodyClass: "page-faq",
  });
}

function renderPrivacyPage(env) {
  const body = `
    <section class="page-hero">
      ${renderPageTitle("Privacy Policy", "How we handle information", "We keep the policy practical and aligned with the data we actually collect.")}
    </section>
    <section class="section legal-copy">
      <p>We collect contact information, business information, form responses (including scheduling preferences when you provide them), chat transcripts, and onboarding details that you submit to design and deliver your AI agent system.</p>
      <p>We use the information to respond to inquiries, create proposals, build workflows, provide support, and improve the service experience.</p>
      <p>We do not promise HIPAA, legal, financial, or regulatory compliance unless the system is actually implemented for that purpose.</p>
      <p>You should not submit protected health information, sensitive legal information, or regulated data unless the final system is designed for that purpose and the compliance setup is in place.</p>
      <p>We may use analytics, server logs, and form events to measure performance and improve the website. We do not sell your data.</p>
      <p>For clearly labeled CPC sponsor placements, we use a one-way visitor fingerprint derived from limited request signals to reject known bots and repeat clicks within a 24-hour validation window. Raw IP addresses are not stored in the CPC click ledger.</p>
      <p>When advertising is enabled, third-party vendors including Google may use cookies or similar technologies to serve and measure ads based on visits to this and other websites. Google provides controls for <a href="https://myadcenter.google.com/" rel="noopener">personalized advertising</a>.</p>
      <p>Advertising links are not endorsements. Do not click advertisements to support this site; use them only when they are genuinely relevant to you.</p>
    </section>
  `;
  return renderShell(env, {
    path: "/privacy",
    title: "Privacy Policy",
    description: "Privacy, data usage, and consent terms.",
    body,
    schema: [organizationSchema(env), contactPointSchema(env)],
    bodyClass: "page-legal",
  });
}

function renderTermsPage(env) {
  const body = `
    <section class="page-hero">
      ${renderPageTitle("Terms of Service", "Clear terms without filler", "Use this site and service only within the agreed scope.")}
    </section>
    <section class="section legal-copy">
      <p>The website and services are provided as-is within the agreed project scope, package, and implementation plan.</p>
      <p>We do not guarantee revenue, search rankings, response rates, or business outcomes.</p>
      <p>You are responsible for the accuracy of the information you provide, the legality of the data you submit, and the permissions required for any integrations.</p>
      <p>Payments and deposits are processed by secure third-party processors when configured. Final scope and delivery details are confirmed after the strategy call and onboarding process.</p>
      <p>If a workflow involves regulated data or compliance obligations, those requirements must be explicitly documented and implemented before launch.</p>
    </section>
  `;
  return renderShell(env, {
    path: "/terms",
    title: "Terms of Service",
    description: `Terms and use conditions for ${brandName(env)}.`,
    body,
    schema: [organizationSchema(env)],
    bodyClass: "page-legal",
  });
}

function renderRefundPolicyPage(env) {
  const support = contactEmail(env);
  const body = `
    <section class="page-hero">
      ${renderPageTitle("Refund Policy", "Clear rules for digital products and project work", "Review these terms before purchasing or approving a proposal.")}
    </section>
    <section class="section legal-copy">
      <h2>AI Agent Launch Kit</h2>
      <p>The Launch Kit includes a private guided workspace and generated starter pack after payment. If you cannot access the workspace or the generated materials are materially incomplete, contact <a href="mailto:${escapeHtml(support)}">${escapeHtml(support)}</a> within 14 days so we can restore access, replace the files, or issue an appropriate refund.</p>
      <p>Because downloadable materials can be copied immediately, change-of-mind refunds are not guaranteed after successful access. This does not limit rights that cannot legally be waived.</p>
      <h2>Custom services and sponsorships</h2>
      <p>Custom implementation and sponsorship placements are not sold automatically on this site. Scope, deliverables, timing, payment terms, cancellation rights, and any refund terms must be stated in a written proposal or order before payment is requested.</p>
      <p>For prepaid CPC sponsorships, GPTMarketPlus earns the stated per-click amount only when a server-validated click is delivered. Impressions, known automated traffic, off-site or missing-referrer requests, and repeat clicks from the same visitor within 24 hours do not consume campaign credit. At the end of the agreed flight, undelivered funding remains unearned and is eligible for a written extension or a refund of the undelivered balance.</p>
      <h2>Payment questions</h2>
      <p>Include the purchaser email and PayPal order ID when contacting support. Do not email payment-card details or passwords.</p>
    </section>
  `;
  return renderShell(env, {
    path: "/refund-policy",
    title: "Refund Policy",
    description: "Refund, replacement, and cancellation terms for GPTMarketPlus products and services.",
    body,
    schema: [organizationSchema(env), contactPointSchema(env)],
    bodyClass: "page-legal",
  });
}

function renderContactPage(env, requestUrl = null) {
  const intent = cleanText(requestUrl?.searchParams?.get("intent") || "", 40).toLowerCase();
  const requestedPackageId = cleanText(requestUrl?.searchParams?.get("package") || "", 80);
  const requestedBuildCandidate = cleanText(requestUrl?.searchParams?.get("interest") || "", 120);
  const requestedBuild = REQUESTABLE_SOFTWARE_BUILDS.get(requestedBuildCandidate) || null;
  const requestedBuildId = requestedBuild ? requestedBuildCandidate : "";
  const requestedBuildName = requestedBuild?.name || "";
  const requestedBuildPrice = requestedBuild?.priceLabel || "";
  const selectedBuildLabel = requestedBuildName || requestedBuildId.replace(/[-_]+/g, " ");
  const requestedSponsorPlan = intent === "sponsor"
    ? SPONSOR_SUBSCRIPTIONS.find((plan) => plan.id === requestedPackageId) || SPONSOR_SUBSCRIPTIONS[0]
    : null;
  const isSponsorApplication = Boolean(requestedSponsorPlan);
  const requestDescription = isSponsorApplication
    ? `Sponsor application for ${requestedSponsorPlan.name} (${sponsorPlanPriceLabel(requestedSponsorPlan)}). Product or service to review: `
    : "";
  const fields = isSponsorApplication
    ? [
        { name: "applicationType", type: "hidden", value: "sponsor" },
        { name: "requestedPackageId", type: "hidden", value: requestedSponsorPlan.id },
        { name: "name", label: "Your name", placeholder: "Your name", required: true },
        { name: "email", label: "Work email", type: "email", placeholder: "you@company.com", required: true },
        { name: "businessName", label: "Company or product", placeholder: "Company or product name", required: true },
        { name: "website", label: "Product website", type: "url", placeholder: "https://yourproduct.com", required: true },
        {
          name: "whatDoYouWantToAutomate",
          label: "Product, audience fit, and preferred dates",
          type: "textarea",
          rows: 4,
          placeholder: "Describe the product, target audience, destination URL, and preferred campaign dates.",
          value: requestDescription,
          required: true,
        },
        { name: "contactConsent", label: "I agree to be contacted about this sponsor application.", type: "checkbox", required: true },
      ]
    : [
        { name: "name", label: "Name", placeholder: "Your name", required: true },
        { name: "email", label: "Email", type: "email", placeholder: "you@example.com", required: true },
        { name: "phone", label: "Phone", placeholder: "(555) 555-5555", required: true },
        { name: "businessName", label: "Business name", placeholder: "Company or brand name", required: true },
        { name: "website", label: "Website", type: "url", placeholder: "https://yourbusiness.com", required: true },
        { name: "businessType", label: "Business type", type: "select", required: true, options: businessTypeCatalog() },
        {
          name: "whatDoYouWantToAutomate",
          label: "What do you want to automate?",
          type: "textarea",
          rows: 4,
          value: requestedBuildId
            ? `I am interested in ${selectedBuildLabel}${requestedBuildPrice ? ` (${requestedBuildPrice})` : ""}. The workflow I want built is: `
            : "",
          placeholder: "Tell us what work you want the agent to handle.",
          required: true,
        },
        { name: "budgetRange", label: "Budget range", type: "select", required: true, options: ["Under $500", "$500-$1,500", "$1,500-$3,500", "$3,500+", "Not sure yet"] },
        { name: "timeline", label: "Timeline", type: "select", required: true, options: ["Immediately", "This week", "This month", "Just researching"] },
        { name: "preferredContactMethod", label: "Preferred contact method", type: "select", required: true, options: ["Email", "Phone", "Text"] },
        { name: "bestTimeToContact", label: "Best time to contact", placeholder: "Morning, afternoon, or evening", required: false },
        { name: "contactConsent", label: "I agree to be contacted about my request.", type: "checkbox", required: true },
        { name: "requestedBuildId", type: "hidden", value: requestedBuildId },
        { name: "requestedBuildName", type: "hidden", value: requestedBuildName },
        { name: "requestedBuildPrice", type: "hidden", value: requestedBuildPrice },
      ];
  const form = renderLeadForm({
    action: "/api/contact",
    formId: "contact-form",
    cta: isSponsorApplication
      ? "Submit Sponsor Application"
      : requestedBuildId
        ? "Request My Software Build Scope"
        : "Request My AI Agent Plan",
    note: isSponsorApplication
      ? `Submitting does not create a charge or guarantee placement. We review relevance, inventory, and fulfillment first. ${sponsorPlanBillingLabel(requestedSponsorPlan)}`
      : "By submitting, you agree we can contact you about your request. Add only the information you want us to use for this project.",
    turnstileHtml: renderTurnstileWidget(env),
    fields,
    dataAttrs: `data-form-type="${isSponsorApplication ? "sponsor_application" : requestedBuildId ? "software_build_scope" : "contact"}"`,
  });

  const body = `
    <section class="page-hero split-section">
      <div>
        ${isSponsorApplication
          ? renderPageTitle("Sponsor application", `Apply for ${requestedSponsorPlan.name}`, "A reviewed application with no charge until relevance, inventory, placement, and fulfillment terms are confirmed.")
          : renderPageTitle(
            "Contact",
            requestedBuildId ? `Request a written scope for ${selectedBuildLabel}` : "Request your AI Agent Plan",
            requestedBuildId
              ? `You selected ${selectedBuildLabel}${requestedBuildPrice ? ` (${requestedBuildPrice})` : ""}. Tell us about the workflow, systems, owner, timing, and desired outcome so we can prepare a realistic scope.`
              : "Validated lead capture, CRM-ready structure, and a conversion-focused next step.",
          )}
        <p>${isSponsorApplication
          ? `The requested placement is ${escapeHtml(requestedSponsorPlan.placement)} at ${escapeHtml(sponsorPlanPriceLabel(requestedSponsorPlan))}. Describe the product and audience fit so we can review it.`
          : "Tell us what you want to automate. We’ll validate the request, generate a lead summary, and prepare the next step."}</p>
      </div>
      <div class="hero-side">
        ${requestedBuildId ? `<p class="form-note">Scope request selected: <strong>${escapeHtml(selectedBuildLabel)}</strong>${requestedBuildPrice ? ` · ${escapeHtml(requestedBuildPrice)}` : ""}</p>` : ""}
        <article class="info-card">
          <p class="card-kicker">What happens on submit</p>
          <ul>${isSponsorApplication
          ? requestedSponsorPlan.mode === "invoice"
            ? "<li>Review product and audience relevance</li><li>Confirm available placement and dates</li><li>Agree on creative, labeling, and destination URL</li><li>Confirm the CPC rate, click cap, validation, reporting, and refund terms</li><li>Send a private advertiser portal and PayPal invoice only after written approval</li>"
            : "<li>Review product and audience relevance</li><li>Confirm available placement and dates</li><li>Agree on creative, labeling, and destination URL</li><li>Accept written renewal and cancellation terms</li><li>Use the private approval-scoped PayPal subscription link issued to the approved recipient</li>"
            : "<li>Validate required fields</li><li>Save or route the lead</li><li>Trigger analytics events</li><li>Prepare for CRM integration</li><li>Generate a lead summary when enough detail is provided</li>"}</ul>
        </article>
      </div>
    </section>
    <section class="section split-section">
      <div>${form}</div>
      <div class="side-note">
          <p class="card-kicker">${isSponsorApplication ? "Sponsor review" : "Internal notification"}</p>
          <strong>${isSponsorApplication ? "Applications are reviewed before billing." : "New GPTMarketPlus lead received."}</strong>
          <p>${isSponsorApplication
            ? requestedSponsorPlan.mode === "invoice"
              ? "No traffic volume is guaranteed. The private advertiser portal reports PayPal payment state and validated delivery. CPC campaign funds are earned only as server-validated clicks are delivered; approved placements remain clearly labeled and separate from editorial content."
              : "No charge is created on submission. Public subscription checkout remains unavailable; recurring billing requires written approval and a private approval-scoped PayPal link."
            : "Review business type, automation request, budget, and timeline. Respond within 15 minutes if possible."}</p>
      </div>
    </section>
  `;

  return renderShell(env, {
    path: "/contact",
    title: "Contact",
    description: "Request your AI agent plan with a validated lead form.",
    body,
    schema: [organizationSchema(env), contactPointSchema(env), serviceSchema(env, "AI agent lead capture", "Request your AI agent plan with a validated lead form.", "/contact")],
    bodyClass: "page-contact",
  });
}

function renderBookingPage(env, requestUrl = null) {
  const hasDirectBooking = Boolean(calendarEmbedUrl(env) || bookingUrl(env));
  const hasEmbeddedBooking = Boolean(calendarEmbedUrl(env));
  const hasExternalBooking = hasDirectBooking && !hasEmbeddedBooking;
  const availabilityHandoff = !hasEmbeddedBooking;
  const requestedPackageId = cleanText(requestUrl?.searchParams?.get("package") || "", 80);
  const requestedTier = PRICING_TIERS.find((tier) => tier.id === requestedPackageId) || null;
  const requestedPackageLabel = requestedTier ? ` for ${requestedTier.name}` : "";
  const bookingCta = hasEmbeddedBooking ? "Book My Free AI Strategy Call" : "Request My Free AI Strategy Call";
  const bookingHeading = hasEmbeddedBooking ? `Book a Free AI Strategy Call${requestedPackageLabel}` : `Request a Free AI Strategy Call${requestedPackageLabel}`;
  const bookingDescription = hasEmbeddedBooking
    ? "We’ll look at your business, identify what can be automated, and recommend the best AI agent setup."
    : hasExternalBooking
      ? "Choose a time with the external calendar, or share your preferred windows so we can follow up with the best AI agent setup."
      : "Tell us what you want to automate and we’ll follow up to confirm a call time and recommend the best AI agent setup.";
  const bookingEmbed = hasEmbeddedBooking
    ? `<iframe class="calendar-embed" src="${escapeHtml(calendarEmbedUrl(env))}" title="Booking calendar" loading="lazy"></iframe>`
    : `
      <div class="calendar-placeholder">
        <p class="form-note">${hasExternalBooking ? "Use the external calendar link to choose a time, or submit this form with 2–3 preferred meeting windows and your time zone." : "This request does not book a meeting automatically. We will reply to confirm a time that works for you."}</p>
        <p class="card-kicker">Flexible scheduling</p>
        <strong>Tell us about the workflow you want to improve.</strong>
        <p>${hasExternalBooking ? "If you use the form instead of choosing a slot, include 2–3 preferred meeting windows and your time zone so we can reply with a concrete option." : "Submit the short form with 2–3 preferred meeting windows and your time zone so we can reply with a concrete option."}</p>
        ${bookingUrl(env) ? `<a class="button-primary" href="${escapeHtml(bookingUrl(env))}" target="_blank" rel="noopener">See available times</a>` : `<a class="button-secondary" href="/contact">Request a written AI agent plan instead</a>`}
      </div>`;

  const form = renderLeadForm({
    action: "/api/book-consultation",
    formId: "booking-form",
    cta: bookingCta,
    note: "We’ll look at your business, identify what can be automated, and recommend the best AI agent setup.",
    turnstileHtml: renderTurnstileWidget(env),
    dataAttrs: 'data-form-type="consultation"',
    fields: [
      { name: "name", label: "Name", placeholder: "Your name", required: true },
      { name: "email", label: "Email", type: "email", placeholder: "you@example.com", required: true },
      { name: "businessName", label: "Business name", placeholder: "Company or brand name", required: true },
      { name: "businessType", label: "Business type", type: "select", required: true, options: businessTypeCatalog() },
      { name: "whatDoYouWantToAutomate", label: "What do you want to fix first?", type: "textarea", rows: 4, placeholder: "Tell us what you want the call to focus on.", required: true },
      { name: "budgetRange", label: "Budget range", type: "select", required: true, options: ["Under $500", "$500-$1,500", "$1,500-$3,500", "$3,500+", "Not sure yet"] },
      { name: "timeline", label: "Timeline", type: "select", required: true, options: ["Immediately", "This week", "This month", "Just researching"] },
      { name: "preferredContactMethod", label: "Preferred contact method", type: "select", required: true, options: ["Email", "Phone", "Text"] },
      { name: "bestTimeToContact", label: "Best time to contact", placeholder: "Morning, afternoon, or evening", required: false },
      ...(availabilityHandoff ? [
        { name: "preferredMeetingWindows", label: "Preferred meeting windows", type: "textarea", rows: 3, placeholder: "Give 2–3 options, such as Tue 10–11 a.m. or Wed 2–4 p.m.", required: true },
        { name: "meetingTimezone", label: "Meeting time zone", placeholder: "For example, Central Time (UTC-5)", required: true },
      ] : []),
      { name: "contactConsent", label: "I agree to be contacted about this strategy call.", type: "checkbox", required: true },
      { name: "requestedPackageId", type: "hidden", value: requestedTier?.id || "" },
    ],
  });

  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("Book a Consultation", bookingHeading, bookingDescription)}
        <ul class="benefit-list compact">
          ${BOOKING_COVERS.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
        </ul>
      </div>
      <div>${bookingEmbed}</div>
    </section>
    <section class="section split-section">
      <div>${form}</div>
      <div class="side-note">
        <p class="card-kicker">Good fit for</p>
        <p>Businesses that want a practical AI workflow, a clear recommendation, and a next step that does not waste time.</p>
        ${requestedTier ? `<p><strong>Requested scope:</strong> ${escapeHtml(requestedTier.name)}. We will confirm fit, integrations, timing, deliverables, and written terms before any custom-service payment is requested.</p>` : ""}
        <p class="card-kicker">Prefer to start now?</p>
        <p>Build the first usable starter system yourself in the $29 Launch Kit Workspace.</p>
        <a class="button-secondary" href="/ai-agent-launch-kit?source=consultation-alternative">Build the $29 starter system</a>
      </div>
    </section>
  `;

  return renderShell(env, {
    path: "/book-a-consultation",
    title: "Book a Consultation",
    description: "Book a free AI strategy call.",
    body,
    schema: [organizationSchema(env), serviceSchema(env, "AI strategy call", "Book a free AI strategy call.", "/book-a-consultation")],
    bodyClass: "page-booking",
  });
}

function renderLeadMagnetDelivery(env) {
  const launchKitUrl = campaignUrl(env, "/ai-agent-launch-kit", {
    source: "lead_magnet",
    medium: "owned",
    campaign: "agentid_lead_magnet",
    content: "launch_kit",
  });
  const consultationUrl = campaignUrl(env, "/book-a-consultation", {
    source: "lead_magnet",
    medium: "owned",
    campaign: "agentid_lead_magnet",
    content: "consultation",
  });
  return `
    <p class="card-kicker">Your checklist is ready</p>
    <h2>10 practical places to look for an AI workflow</h2>
    <ol class="checklist">${LEAD_MAGNET_CHECKLIST.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
    <div class="cta-box">
      <strong>Want to turn one item into a usable system?</strong>
      <p>The $29 Launch Kit gives you a private guided workspace, launch setup brief, tailored starter prompt, lead-intake plan, follow-up sequence, scenario QA checklist, and 30-day scorecard after verified PayPal payment.</p>
      <a class="button-primary" href="${escapeHtml(launchKitUrl)}" data-track-event="product_view" data-track-label="Lead Magnet Launch Kit CTA">Build the $29 Launch Kit</a>
      <a class="button-secondary" href="${escapeHtml(consultationUrl)}" data-track-event="cta_click" data-track-label="Lead Magnet Consultation CTA">Book a free strategy call</a>
    </div>`;
}

function renderLeadMagnetPage(env) {
  const directLaunchKitUrl = campaignUrl(env, "/ai-agent-launch-kit", {
    source: "lead_magnet",
    medium: "owned",
    campaign: "agentid_lead_magnet",
    content: "direct_launch_kit",
  });
  const form = renderLeadForm({
    action: "/api/lead-magnet",
    formId: "lead-magnet-form",
    cta: "Get a Tailored Automation Plan",
    note: "Optional. The checklist is already available above. Submit this short form only if you want a recommendation for your business.",
    turnstileHtml: renderTurnstileWidget(env),
    dataAttrs: 'data-form-type="lead_magnet" data-preview-target="#lead-magnet-delivery"',
    fields: [
      { name: "name", label: "Name", placeholder: "Your name", required: true },
      { name: "email", label: "Email", type: "email", placeholder: "you@example.com", required: true },
      { name: "phone", label: "Phone (optional)", placeholder: "(555) 555-5555", required: false },
      { name: "businessType", label: "Business type", type: "select", required: true, options: businessTypeCatalog() },
      { name: "website", label: "Website (optional)", type: "url", placeholder: "https://yourbusiness.com", required: false },
      { name: "whatDoYouWantToAutomate", label: "What should the first workflow improve?", type: "textarea", rows: 4, placeholder: "Examples: missed leads, appointment requests, customer questions, or repetitive admin work.", required: true },
      { name: "contactConsent", label: "I agree to be contacted about my request.", type: "checkbox", required: true },
      { name: "marketingConsent", label: "Send me occasional practical AI workflow tips and Launch Kit updates.", type: "checkbox", required: false },
    ],
  });

  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("Free resource", "Free AI Automation Audit Checklist", "Find 10 tasks your business can automate this month—no signup required.")}
        <p>Use the checklist immediately, download a copy, and choose one workflow with a clear owner, measurable outcome, and safe human handoff.</p>
        <div class="cta-row">
          <a class="button-primary" href="/downloads/ai-automation-audit-checklist.md" download="AI-Automation-Audit-Checklist.md" data-track-event="resource_download" data-track-label="Download Free AI Automation Audit Checklist">Download the checklist</a>
          <a class="button-secondary" href="${escapeHtml(directLaunchKitUrl)}" data-track-event="product_view" data-track-label="View AI Agent Launch Kit">See the $29 Launch Kit</a>
        </div>
      </div>
      <div class="side-note">
        <p class="card-kicker">Use it now</p>
        <ol class="checklist">
          ${LEAD_MAGNET_CHECKLIST.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
        </ol>
      </div>
    </section>
    <section class="section split-section">
      <div>
        ${renderSectionTitle("Prioritize", "Score the opportunities before you automate", "Choose the workflow with the best combination of frequency, time cost, business value, data readiness, ownership, and manageable risk.")}
        <div class="review-panel">
          <ol class="benefit-list compact">
            <li>Write down the repeated task and who owns it.</li>
            <li>Record the current volume, time, and missed-opportunity cost.</li>
            <li>Mark what information the agent may use and what it must never handle.</li>
            <li>Define the human handoff and the metric that proves the workflow works.</li>
          </ol>
        </div>
      </div>
      <div class="side-note">
        <p class="card-kicker">No hidden gate</p>
        <strong>Read the full checklist or download it without creating an account.</strong>
        <p>The optional form below is only for visitors who want a tailored recommendation. It is not required to access the resource.</p>
      </div>
    </section>
    <section class="section split-section">
      <div>${form}</div>
      <div class="side-note">
        <p class="card-kicker">Optional next step</p>
        <strong>Want help choosing the first workflow?</strong>
        <p>We’ll review the problem you describe, recommend the best starting package, and point you to the next practical step.</p>
        <p><a class="button-secondary" href="/book-a-consultation" data-track-event="cta_click" data-track-label="Book a Free Strategy Call from Checklist">Book a free strategy call</a></p>
      </div>
    </section>
  `;

  return renderShell(env, {
    path: "/free-ai-automation-audit-checklist",
    title: "Free AI Automation Audit Checklist",
    description: "Find 10 tasks your business can automate this month.",
    body,
    schema: [organizationSchema(env), serviceSchema(env, "AI automation audit checklist", "Find 10 tasks your business can automate this month.", "/free-ai-automation-audit-checklist")],
    bodyClass: "page-lead-magnet",
  });
}

export function renderLeadMagnetMarkdown(env = {}) {
  const origin = siteUrl(env);
  return `# Free AI Automation Audit Checklist

Use this checklist to find practical automation opportunities without starting with a vague chatbot project.

## Ten opportunities to review

${LEAD_MAGNET_CHECKLIST.map((item, index) => `${index + 1}. ${item}`).join("\n")}

## Prioritize one workflow

For each opportunity, score it from 1 (low) to 5 (high):

| Workflow | Frequency | Time cost | Business value | Data readiness | Clear owner | Risk if wrong | Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

Choose the workflow with frequent demand, usable information, a clear owner, and a safe boundary.

## Write the first workflow brief

- Business outcome:
- Workflow owner:
- Trigger:
- Information the agent may use:
- Questions the agent may ask:
- Action the agent may take:
- Action requiring human approval:
- Escalation condition:
- Human handoff destination:
- Baseline metric:
- 30-day target:

## Launch guardrails

- The agent identifies itself as automated.
- It answers only from approved business information.
- It does not invent prices, availability, policies, or outcomes.
- It asks only for information required for the next step.
- It respects consent and opt-out requests.
- It escalates uncertainty and high-consequence actions.

## Thirty-day review

Track response time, workflow starts, completed workflows, qualified handoffs, bookings or quotes, human escalations, wrong answers, opt-outs, time saved, and operating cost.

At day 30, decide whether to keep, adjust, expand, or stop. Expansion is earned by reliable outcomes—not message volume.

## Optional implementation help

AgentID Services can turn this plan into a scoped workflow. Start with the [free strategy call](${origin}/book-a-consultation) or review the [$29 AI Agent Launch Kit](${origin}/ai-agent-launch-kit).
`;
}

function validateRequiredFields(body, fields) {
  const missing = [];
  for (const field of fields) {
    const value = body[field];
    const isConsentField = /Consent$/.test(field);
    const isChecked = value === true || value === "1" || value === 1;
    const hasValue = typeof value !== "undefined" && String(value || "").trim() !== "";
    const hasValidEmail = field !== "email" || Boolean(cleanEmail(value));
    if ((isConsentField && !isChecked) || (!isConsentField && (!hasValue || !hasValidEmail))) {
      missing.push(field);
    }
  }
  return missing;
}

function buildLeadResponse(savedLead, options = {}) {
  const excludedTest = savedLead.crm_stage === "test_record" || savedLead.lead_status === "TEST";
  const followUpSequence = excludedTest ? [] : generateFollowUpSequence({
    ...savedLead,
    recommendedPackage: savedLead.recommended_package,
    leadTag: savedLead.lead_status,
  }, options.env || null);
  let nextStep = null;
  if (!excludedTest && options.nextStep?.url && options.nextStep?.label) {
    try {
      const nextUrl = new URL(options.nextStep.url, siteUrl(options.env || {}));
      const siteOrigin = new URL(siteUrl(options.env || {})).origin;
      if (nextUrl.origin === siteOrigin && ["http:", "https:"].includes(nextUrl.protocol)) {
        nextStep = {
          label: cleanText(options.nextStep.label, 120),
          url: nextUrl.toString().slice(0, 500),
        };
      }
    } catch {
      nextStep = null;
    }
  }
  const dashboardUrl = excludedTest
    ? ""
    : savedLead.dashboard_token
      ? `/customer-dashboard?token=${encodeURIComponent(savedLead.dashboard_token)}`
      : `/customer-dashboard?lead=${encodeURIComponent(savedLead.id)}`;
  return {
    ok: true,
    message: options.message || "Received. We’ll follow up with the next step.",
    leadId: savedLead.id,
    leadTag: savedLead.lead_status,
    leadScore: savedLead.lead_score,
    recommendedPackage: savedLead.recommended_package,
    recommendedAgentType: savedLead.recommended_agent_type,
    summary: savedLead.transcript_summary || buildLeadSummary(savedLead),
    nextAction: savedLead.next_action,
    dashboardUrl,
    followUpSequence,
    ...(nextStep ? { nextStep } : {}),
    customerBlueprintHtml: options.customerBlueprintHtml || "",
    internalBlueprintJson: options.internalBlueprintJson || null,
    trackEvent: options.scopeTrackEvent || options.trackEvent || "lead_captured",
  };
}

async function captureLead(env, ctx, body, options = {}) {
  const sourcePage = cleanText(body.sourcePage || options.sourcePage || "/", 200) || "/";
  const submissionType = cleanText(options.submissionType || body.submissionType || "lead", 80);
  const attribution = analyticsAttributionProperties(body.attribution, sourcePage);
  const required = options.requiredFields || [];
  const missing = validateRequiredFields(body, required);
  if (missing.length) {
    return { ok: false, status: 400, error: `Missing required fields: ${missing.join(", ")}` };
  }

  const submittedLeadId = cleanText(body.leadId || body.id || "", 120);
  const existingLead = submittedLeadId ? await dbGetLeadById(env, submittedLeadId) : null;
  if (existingLead) {
    return {
      ok: true,
      status: 200,
      response: {
        ok: true,
        deduplicated: true,
        leadId: existingLead.id,
        message: "This request was already received. No duplicate lead or notification was created.",
        trackEvent: options.scopeTrackEvent || options.trackEvent || `${submissionType}_submit`,
      },
    };
  }

  const rate = await rateLimit(env, options.request || new Request("https://example.com"), submissionType);
  if (!rate.ok) {
    return { ok: false, status: 429, error: "Rate limited.", retryAfter: rate.retryAfter };
  }

  if (!(await verifyTurnstile(body, options.request || new Request("https://example.com"), env))) {
    return { ok: false, status: 403, error: "Turnstile verification failed." };
  }

  const businessType = cleanText(body.businessType || body.business_type || "", 120);
  const painPoint = cleanText(body.whatDoYouWantToAutomate || body.painPoint || body.mainProblem || "", 300);
  const desiredAutomation = cleanText(body.whatDoYouWantToAutomate || body.desiredAutomation || painPoint, 300);
  const preferredMeetingWindows = cleanText(body.preferredMeetingWindows || "", 500);
  const meetingTimezone = cleanText(body.meetingTimezone || "", 100);
  const packageName = cleanText(options.packageName || "", 120) || packageBySignals({
    businessType,
    painPoint,
    desiredAutomation,
    currentTools: cleanText(body.currentTools || "", 300),
    budgetRange: cleanText(body.budgetRange || "", 80),
    timeline: cleanText(body.timeline || "", 80),
  });
  const agentRecommendation = recommendedAgentForBusinessType(businessType);
  const classification = classifyLeadRecord(env, body);
  const leadScore = scoreLead({
    name: cleanText(body.name || "", 120),
    email: cleanEmail(body.email || ""),
    phone: cleanPhone(body.phone || ""),
    website: cleanUrl(body.website || ""),
    businessName: cleanText(body.businessName || body.business_name || "", 160),
    businessType,
    painPoint,
    desiredAutomation,
    budgetRange: cleanText(body.budgetRange || "", 80),
    timeline: cleanText(body.timeline || "", 80),
  });
  const leadTag = leadScoreLabel(leadScore);
  const effectiveLeadTag = classification.excluded ? "TEST" : leadTag;
  const lead = {
    id: submittedLeadId || crypto.randomUUID(),
    source_page: sourcePage,
    conversation_id: cleanText(body.conversationId || "", 120),
    crm_stage: classification.excluded ? "test_record" : options.crmStage || defaultLeadStage(leadTag),
    lead_status: effectiveLeadTag,
    lead_score: leadScore,
    name: cleanText(body.name || "", 120),
    email: cleanEmail(body.email || ""),
    phone: cleanPhone(body.phone || ""),
    business_name: cleanText(body.businessName || body.business_name || "", 160),
    website: cleanUrl(body.website || ""),
    business_type: businessType,
    pain_point: painPoint,
    desired_automation: desiredAutomation,
    automation_theme: leadTheme(desiredAutomation || painPoint),
    current_tools: cleanText(body.currentTools || "", 300),
    common_objection: cleanText(body.commonObjection || "", 80),
    recommended_agent_type: agentRecommendation.agentType,
    recommended_package: packageName,
    budget_range: cleanText(body.budgetRange || "", 80),
    timeline: cleanText(body.timeline || "", 80),
    preferred_contact_method: cleanText(body.preferredContactMethod || "email", 80),
    best_time_to_contact: cleanText(body.bestTimeToContact || "", 80),
    preferred_meeting_windows: preferredMeetingWindows,
    meeting_timezone: meetingTimezone,
    transcript_summary: buildLeadSummary({
      leadTag,
      businessType,
      recommendedPackage: packageName,
      painPoint,
      budgetRange: cleanText(body.budgetRange || "", 80),
      timeline: cleanText(body.timeline || "", 80),
    }),
    full_transcript: cleanText(body.fullTranscript || body.transcript || "", 12000),
    next_action: classification.excluded
      ? "Internal or synthetic record excluded from sales follow-up."
      : leadTag === "HOT"
        ? hotLeadMessage()
        : leadTag === "WARM"
          ? warmLeadMessage(packageName)
          : coldLeadMessage(),
    follow_up_status: classification.excluded ? "excluded_test" : "queued",
    contact_consent: body.contactConsent === true || body.contactConsent === "1" || body.contactConsent === 1,
    marketing_consent: body.marketingConsent === true || body.marketingConsent === "1" || body.marketingConsent === 1,
    booked_call: options.bookedCall ? 1 : 0,
    quote_requested: options.quoteRequested ? 1 : 0,
    purchase_intent: cleanText(body.purchaseIntent || "", 80),
    dashboard_token: cleanText(body.dashboardToken || "", 120) || crypto.randomUUID().replace(/-/g, ""),
    notes: cleanText([
      body.notes || "",
      body.requestedPackageId ? `requested_package:${cleanText(body.requestedPackageId, 80)}` : "",
      body.requestedBuildId ? `requested_build:${cleanText(body.requestedBuildId, 120)}` : "",
      body.requestedBuildName ? `requested_build_name:${cleanText(body.requestedBuildName, 180)}` : "",
      body.requestedBuildPrice ? `requested_build_price:${cleanText(body.requestedBuildPrice, 80)}` : "",
      classification.excluded ? `classification:${classification.reason}` : "",
    ].filter(Boolean).join(" | "), 1200),
  };
  const saved = await dbUpsertLead(env, lead);
  if (!classification.excluded) {
    await dbInsertFollowups(env, saved.id, generateFollowUpSequence(saved, env));
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(sendQueuedCustomerFollowups(env, { limit: 1, leadId: saved.id }).catch((error) => {
        console.warn("gptmarketplus immediate customer follow-up failed", {
          message: cleanText(error instanceof Error ? error.message : error, 160),
        });
      }));
    }
  }
  await dbInsertEvent(env, {
    event_name: classification.excluded ? "test_submission" : options.eventName || `${submissionType}_submit`,
    source_page: sourcePage,
    lead_id: saved.id,
    conversation_id: saved.conversation_id,
    properties_json: {
      ...attribution,
      leadTag: effectiveLeadTag,
      packageName,
      agentType: agentRecommendation.agentType,
      requestedPackageId: cleanText(body.requestedPackageId || "", 80),
      requestedBuildId: cleanText(body.requestedBuildId || "", 120),
      availabilityProvided: Boolean(preferredMeetingWindows && meetingTimezone),
      submissionType,
    },
    user_agent: options.request?.headers?.get?.("user-agent") || "",
  });

  if (!classification.excluded && (leadTag === "HOT" || saved.booked_call || saved.quote_requested || saved.purchase_intent)) {
    ctx && ctx.waitUntil && ctx.waitUntil(sendWebhook(env, "hot_lead", { ...saved, summary: saved.transcript_summary }));
    ctx && ctx.waitUntil && ctx.waitUntil(notifyOwnerOfLead(env, saved));
  }

  const response = buildLeadResponse(saved, {
    env,
    message: classification.excluded
      ? "Internal or test submission recorded without a sales notification."
      : options.message || "Received. We’ll follow up with the next step.",
    trackEvent: classification.excluded ? "test_submission" : options.scopeTrackEvent || options.trackEvent || "lead_captured",
    customerBlueprintHtml: options.customerBlueprintHtml || "",
    internalBlueprintJson: options.internalBlueprintJson || null,
  });

  return { ok: true, status: 200, response };
}

function onboardingFieldDefinitions() {
  return [
    { name: "businessName", label: "Business name", placeholder: "Your business name", required: true },
    { name: "websiteUrl", label: "Website URL", type: "url", placeholder: "https://yourbusiness.com", required: true },
    { name: "businessType", label: "Business type", type: "select", options: businessTypeCatalog(), required: true },
    { name: "mainService", label: "Main service or product sold", placeholder: "What do you sell?", required: true },
    { name: "targetCustomers", label: "Target customers", placeholder: "Who do you serve?", required: true },
    { name: "mainProblem", label: "Main problem you want solved", type: "textarea", rows: 4, placeholder: "What should the agent fix first?", required: true },
    { name: "currentLeadProcess", label: "Current lead process", type: "textarea", rows: 4, placeholder: "How do leads come in today?", required: true },
    { name: "currentFollowupProcess", label: "Current follow-up process", type: "textarea", rows: 4, placeholder: "What happens after the lead arrives?", required: true },
    { name: "commonQuestions", label: "Common customer questions", type: "textarea", rows: 4, placeholder: "What do customers ask most often?", required: true },
    { name: "servicesOffered", label: "Services or packages offered", type: "textarea", rows: 4, placeholder: "List your services or packages.", required: true },
    { name: "pricingInformation", label: "Pricing information, if available", type: "textarea", rows: 3, placeholder: "Share the pricing details you want the agent to know.", required: false },
    { name: "businessHours", label: "Business hours", placeholder: "Mon-Fri 9am-5pm", required: true },
    { name: "serviceArea", label: "Service area", placeholder: "City, region, or national", required: true },
    { name: "contactMethods", label: "Contact methods", placeholder: "Email, phone, text, contact form", required: true },
    { name: "bookingProcess", label: "Booking process", type: "textarea", rows: 3, placeholder: "How do people book today?", required: true },
    { name: "toolsUsed", label: "CRM, calendar, email, or software used", type: "textarea", rows: 3, placeholder: "List the tools that need to connect.", required: true },
    { name: "staffAlerts", label: "Staff members who should receive alerts", placeholder: "Owner, office manager, dispatcher...", required: true },
    { name: "tone", label: "Tone the AI agent should use", placeholder: "Professional, direct, warm, etc.", required: true },
    { name: "allowedToSay", label: "What the agent is allowed to say", type: "textarea", rows: 3, placeholder: "Approved language or claims.", required: true },
    { name: "neverToSay", label: "What the agent must never say", type: "textarea", rows: 3, placeholder: "Unapproved claims, sensitive topics, etc.", required: true },
    { name: "escalationRules", label: "Escalation rules", type: "textarea", rows: 3, placeholder: "When should the agent hand off?", required: true },
    { name: "complianceConcerns", label: "Compliance or privacy concerns", type: "textarea", rows: 3, placeholder: "Note any rules we need to respect.", required: true },
    { name: "trainingFiles", label: "Files, FAQs, service lists, scripts, or documents to train the agent", type: "textarea", rows: 4, placeholder: "Paste file names, URLs, or doc titles.", required: true },
    { name: "desiredLaunchDate", label: "Desired launch date", type: "date", required: true },
  ];
}

function renderOnboardingPage(env, context = {}) {
  const dashboardToken = cleanText(context.dashboardToken || "", 180);
  const paypalOrderId = cleanText(context.paypalOrderId || "", 80);
  const paypalAccessToken = cleanText(context.paypalAccessToken || "", 180);
  const packageName = cleanText(context.packageName || "", 120) || "Starter Agent";

  const form = renderLeadForm({
    action: "/api/onboarding",
    formId: "onboarding-form",
    cta: "Generate My AI Agent Build Plan",
    note: "Answer a few questions so we can design the exact AI agent your business needs.",
    turnstileHtml: renderTurnstileWidget(env),
    successId: "onboarding-status",
    dataAttrs: 'data-preview-target="#blueprint-preview"',
    fields: [
      ...onboardingFieldDefinitions(),
      { name: "packageTier", type: "hidden", value: packageName },
      { name: "dashboardToken", type: "hidden", value: dashboardToken },
      { name: "paypalOrderId", type: "hidden", value: paypalOrderId },
      { name: "paypalAccessToken", type: "hidden", value: paypalAccessToken },
    ],
  });

  const confirmation = `
    <section class="hero compact">
      ${renderSectionTitle("Client Onboarding", "Let’s Build Your AI Agent", "Answer a few questions so we can design the exact AI agent your business needs.")}
      <p class="confirmation">Your AI agent setup has started. The next step is to complete your onboarding form so we can design the exact AI agent your business needs. Once submitted, we will generate your AI Agent Build Plan and begin preparing your agent workflow.</p>
      <p class="status-pill">Verified purchase: ${escapeHtml(packageName)}</p>
    </section>
  `;

  const body = `
    ${confirmation}
    <section class="section split-section">
      <div>${form}</div>
      <div class="blueprint-preview" id="blueprint-preview">
        <p class="card-kicker">Preview</p>
        <strong>Your AI Agent Build Plan will appear here after submission.</strong>
        <p>This includes the customer-facing build plan, internal build plan, and the first workflow map.</p>
      </div>
    </section>
    <section class="section">
      ${renderSectionTitle("What the build plan includes", "Your deliverable starts immediately", "")}
      ${renderCardGrid([
        { title: "Customer-facing blueprint", description: "A clear summary of what we are building and what it will do." },
        { title: "Internal technical build plan", description: "Prompt instructions, workflow logic, automation rules, and integrations." },
        { title: "Lead capture structure", description: "Questions, qualification rules, and handoff paths." },
        { title: "Follow-up sequence", description: "A simple five-email follow-up sequence prepared for consented leads." },
      ])}
    </section>
  `;

  return renderShell(env, {
    path: "/onboarding",
    title: "Client Onboarding",
    description: "Collect the business details needed to design the exact AI agent workflow.",
    body,
    robots: "noindex,nofollow",
    bodyClass: "page-onboarding",
    privatePage: true,
  });
}

function renderOnboardingAccessRequiredPage(env) {
  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderPageTitle("Customer access", "A verified purchase is required", "Open the secure onboarding link returned after payment, or purchase an eligible package first.")}
        <div class="button-row">
          <a class="button-primary" href="/pricing">View verified offers</a>
          <a class="button-secondary" href="/contact">Contact support</a>
        </div>
      </div>
    </section>`;
  return renderShell(env, {
    path: "/onboarding",
    title: "Verified Purchase Required",
    description: "Secure customer onboarding requires a verified purchase.",
    body,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-onboarding",
    privatePage: true,
  });
}

function customerAppList(value, maxItems = 12, maxLength = 140) {
  return [...new Set(String(value || "")
    .split(/[\n,|]+/)
    .map((item) => cleanText(item.replace(/^[\u2022*-]\s*/, ""), maxLength))
    .filter(Boolean))].slice(0, maxItems);
}

function firstEmailInText(value) {
  return extractEmailAddress(value);
}

function customerAppOwnerEmail({ purchase, lead, onboarding } = {}) {
  return cleanEmail(purchase?.customer_email || lead?.email || "")
    || firstEmailInText(onboarding?.staff_alerts)
    || firstEmailInText(onboarding?.contact_methods);
}

function customerAppEligibleForOnboarding(onboarding) {
  const packageText = `${onboarding?.package_tier || ""} ${onboarding?.package_name || ""}`.toLowerCase();
  return !packageText.includes("digital_product") && !packageText.includes("launch kit");
}

function customerAppInputFromOnboarding(onboarding, ownerEmail = "") {
  const businessName = cleanText(onboarding?.business_name || "Your business", 160);
  const mainService = cleanText(onboarding?.main_service || "your services", 200);
  const services = customerAppList(onboarding?.services_offered, 12, 140);
  const serviceOptions = services.length ? services : [mainService];
  return {
    tenantId: onboarding.id,
    name: `${businessName} Lead Agent`,
    status: "active",
    publicConfig: {
      title: businessName,
      description: `Contact ${businessName} about ${mainService}.`,
      brandTagline: `Tell us what you need help with ${mainService}.`,
      serviceSummary: serviceOptions.slice(0, 6),
      serviceOptions,
      consentLabel: `I agree that ${businessName} may contact me about this request.`,
      responseTime: onboarding.business_hours
        ? `We typically respond during ${cleanText(onboarding.business_hours, 160)}.`
        : "We will review your request and follow up as soon as possible.",
      fields: { name: true, email: true, phone: true, message: true },
      requiredFields: ["name", "email", "message"],
    },
    privateConfig: {
      onboardingId: onboarding.id,
      purchaseId: cleanText(onboarding.purchase_id || "", 120),
      ownerEmail: cleanEmail(ownerEmail),
      notificationPolicy: "notify_configured_owner_only",
    },
  };
}

async function ensureCustomerLeadApp(env, onboarding, { dashboardToken = "", purchase = null, lead = null } = {}) {
  if (!env.GMP_DB || !onboarding?.id || !dashboardToken || !customerAppEligibleForOnboarding(onboarding)) return null;
  const ownerEmail = customerAppOwnerEmail({ purchase, lead, onboarding });
  const input = customerAppInputFromOnboarding(onboarding, ownerEmail);
  let app = await getCustomerAppByTenantId(env, onboarding.id);
  if (app) {
    const updated = await updateCustomerApp(env, app.id, input);
    if (!updated.ok) return null;
    app = updated.app;
  } else {
    const created = await createCustomerApp(env, input);
    if (!created.ok) return null;
    app = created.app;
  }
  await grantCustomerAppDashboardAccess(env, app.id, dashboardToken);
  return app;
}

async function handleOnboarding(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);
  }

  const rate = await rateLimit(env, request, "onboarding");
  if (!rate.ok) {
    return jsonResponse({ ok: false, error: "Rate limited.", retryAfter: rate.retryAfter }, 429);
  }

  const access = await verifyOnboardingAccess(env, body);
  if (!access.ok) {
    return jsonResponse({ ok: false, error: "A verified paid purchase is required for onboarding." }, 403);
  }

  if (!(await verifyTurnstile(body, request, env))) {
    return jsonResponse({ ok: false, error: "Turnstile verification failed." }, 403);
  }

  const required = [
    "businessName",
    "websiteUrl",
    "businessType",
    "mainService",
    "targetCustomers",
    "mainProblem",
    "currentLeadProcess",
    "currentFollowupProcess",
    "commonQuestions",
    "servicesOffered",
    "businessHours",
    "serviceArea",
    "contactMethods",
    "bookingProcess",
    "toolsUsed",
    "staffAlerts",
    "tone",
    "allowedToSay",
    "neverToSay",
    "escalationRules",
    "complianceConcerns",
    "trainingFiles",
    "desiredLaunchDate",
    "packageTier",
  ];
  const missing = validateRequiredFields(body, required);
  if (missing.length) {
    return jsonResponse({ ok: false, error: `Missing required fields: ${missing.join(", ")}` }, 400);
  }

  const packageName = cleanText(access.packageName || "Starter Agent", 120);
  const businessType = cleanText(body.businessType || "", 120);
  const agentRecommendation = recommendedAgentForBusinessType(businessType);
  const artifacts = buildBlueprintArtifacts({
    businessName: cleanText(body.businessName || "", 160),
    businessType,
    packageName,
    mainProblem: cleanText(body.mainProblem || "", 300),
    desiredAutomation: cleanText(body.currentLeadProcess || body.mainProblem || "", 300),
    allowedToSay: cleanText(body.allowedToSay || "", 500),
    neverToSay: cleanText(body.neverToSay || "", 500),
    escalationRules: cleanText(body.escalationRules || "", 1000),
    tone: cleanText(body.tone || "", 200),
    complianceConcerns: cleanText(body.complianceConcerns || "", 1000),
    recommendedAgentType: agentRecommendation.agentType,
    agentName: agentRecommendation.agentType,
    toolsUsed: cleanText(body.toolsUsed || "", 500),
    dataFields: [
      "Business name",
      "Website URL",
      "Business type",
      "Main service",
      "Target customers",
      "Main problem",
      "Current lead process",
      "Current follow-up process",
      "Common questions",
    ],
    nextAction: "Review the build plan, confirm any missing integrations, and move into implementation.",
  });

  const leadId = cleanText(access.purchase?.lead_id || "", 120);
  const purchaseId = cleanText(access.purchaseId || "", 120);
  const dashboardToken = cleanText(access.dashboardToken || "", 180);
  const buildStatusStage = "blueprint_generated";
  const buildStatusIndex = BUILD_STAGES.indexOf(buildStatusStage);

  const onboarding = await dbUpsertOnboarding(env, {
    lead_id: leadId,
    purchase_id: purchaseId,
    package_tier: packageName,
    business_name: cleanText(body.businessName || "", 160),
    website_url: cleanUrl(body.websiteUrl || ""),
    business_type: businessType,
    main_service: cleanText(body.mainService || "", 200),
    target_customers: cleanText(body.targetCustomers || "", 300),
    main_problem: cleanText(body.mainProblem || "", 300),
    current_lead_process: cleanText(body.currentLeadProcess || "", 300),
    current_followup_process: cleanText(body.currentFollowupProcess || "", 300),
    common_questions: cleanText(body.commonQuestions || "", 1000),
    services_offered: cleanText(body.servicesOffered || "", 1000),
    pricing_information: cleanText(body.pricingInformation || "", 500),
    business_hours: cleanText(body.businessHours || "", 200),
    service_area: cleanText(body.serviceArea || "", 200),
    contact_methods: cleanText(body.contactMethods || "", 300),
    booking_process: cleanText(body.bookingProcess || "", 300),
    tools_used: cleanText(body.toolsUsed || "", 500),
    staff_alerts: cleanText(body.staffAlerts || "", 500),
    tone: cleanText(body.tone || "", 200),
    allowed_to_say: cleanText(body.allowedToSay || "", 500),
    never_to_say: cleanText(body.neverToSay || "", 500),
    escalation_rules: cleanText(body.escalationRules || "", 1000),
    compliance_concerns: cleanText(body.complianceConcerns || "", 1000),
    training_files: cleanText(body.trainingFiles || "", 2000),
    desired_launch_date: cleanText(body.desiredLaunchDate || "", 80),
    build_status_stage: buildStatusStage,
    build_status_index: buildStatusIndex,
    recommended_agent_name: artifacts.agentName,
    recommended_agent_type: artifacts.recommendedAgentType,
    customer_blueprint_html: artifacts.customerBlueprintHtml,
    internal_blueprint_json: artifacts.internalBlueprintJson,
    agent_blueprint_json: { packageName, agentType: artifacts.recommendedAgentType },
    system_prompt_text: artifacts.systemPrompt,
    integration_plan_json: {
      toolsUsed: cleanText(body.toolsUsed || "", 500),
      businessType,
      packageName,
    },
    dashboard_token: dashboardToken,
    launch_notes: "Customer completed onboarding and generated the first build plan.",
  });

  if (leadId) {
    await dbUpsertLead(env, {
      id: leadId,
      onboarding_id: onboarding.id,
      crm_stage: buildStatusStage,
      lead_status: "WARM",
      dashboard_token: dashboardToken,
      lead_score: 60,
      next_action: "Review the build plan and confirm integrations.",
      recommended_package: packageName,
      recommended_agent_type: artifacts.recommendedAgentType,
    });
  }

  if (purchaseId) {
    await env.GMP_DB.prepare(`UPDATE agentid_purchases
      SET fulfillment_status = ?, dashboard_token = ?, onboarding_url = ?, updated_at = datetime('now')
      WHERE id = ? AND status = 'paid'`)
      .bind(buildStatusStage, dashboardToken, `/customer-dashboard?token=${encodeURIComponent(dashboardToken)}`, purchaseId)
      .run();
  }

  await dbInsertEvent(env, {
    event_name: "onboarding_completed",
    source_page: "/onboarding",
    lead_id: leadId,
    properties_json: {
      packageName,
      buildStatusStage,
      recommendedAgentType: artifacts.recommendedAgentType,
    },
    user_agent: request.headers.get("user-agent") || "",
  });

  let customerApp = null;
  try {
    customerApp = await ensureCustomerLeadApp(env, onboarding, {
      dashboardToken,
      purchase: access.purchase,
      lead: leadId ? await dbGetLeadById(env, leadId) : null,
    });
  } catch (error) {
    console.warn("customer lead app provisioning deferred", {
      onboardingId: onboarding.id,
      detail: cleanText(error instanceof Error ? error.message : error, 180),
    });
  }

  ctx && ctx.waitUntil && ctx.waitUntil(sendWebhook(env, "onboarding_completed", onboarding));

  const response = {
    ok: true,
    message: "Your AI Agent Build Plan is ready.",
    leadTag: "WARM",
    recommendedPackage: packageName,
    recommendedAgentType: artifacts.recommendedAgentType,
    summary: `${packageName} build plan generated for ${cleanText(body.businessName || "", 160)}.`,
    nextAction: "Review the build plan, confirm integrations, and move into implementation.",
    dashboardUrl: `/customer-dashboard?token=${encodeURIComponent(dashboardToken)}`,
    customerBlueprintHtml: artifacts.customerBlueprintHtml,
    internalBlueprintJson: artifacts.internalBlueprintJson,
    leadId,
    onboardingId: onboarding.id,
    packageTier: packageName,
    trackEvent: "agent_blueprint_generated",
    ...(customerApp ? {
      customerApp: {
        name: customerApp.name,
        publicUrl: `${siteUrl(env)}/apps/lead-agent?key=${encodeURIComponent(customerApp.publicKey)}`,
        ownerUrl: `${siteUrl(env)}/customer-app/lead-agent?token=${encodeURIComponent(dashboardToken)}`,
        embedUrl: `${siteUrl(env)}/embed/lead-agent.js?key=${encodeURIComponent(customerApp.publicKey)}`,
      },
    } : {}),
  };

  return jsonResponse(response);
}

async function timingSafeStringEqual(candidate, expected) {
  if (!candidate || !expected) return false;
  const encoder = new TextEncoder();
  const [candidateDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(candidate)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const candidateBytes = new Uint8Array(candidateDigest);
  const expectedBytes = new Uint8Array(expectedDigest);
  let diff = 0;
  for (let index = 0; index < expectedBytes.length; index += 1) {
    diff |= candidateBytes[index] ^ expectedBytes[index];
  }
  return diff === 0;
}

async function hasAdminAccess(request, env) {
  const expected = String(env.ADMIN_TOKEN || "").trim();
  if (!expected) return false;
  const header = request.headers.get("authorization") || "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  return timingSafeStringEqual(bearer, expected);
}

function renderLookupPanel({ action, name = "token", placeholder = "Enter your access token", button = "Open Dashboard", note = "" }) {
  return `
    <form class="lookup-form" method="GET" action="${escapeHtml(action)}">
      <input type="text" name="${escapeHtml(name)}" placeholder="${escapeHtml(placeholder)}" required>
      <button class="button-primary" type="submit">${escapeHtml(button)}</button>
      ${note ? `<p class="form-note">${escapeHtml(note)}</p>` : ""}
    </form>`;
}

function renderStageTimeline(stage) {
  const activeIndex = BUILD_STAGES.indexOf(stage);
  return `
    <div class="timeline-grid">
      ${BUILD_STAGES.map((item, index) => `
        <div class="timeline-step ${index <= activeIndex ? "active" : ""}">
          <strong>${escapeHtml(stageLabel(item))}</strong>
          <span>${index <= activeIndex ? "Complete or current" : "Upcoming"}</span>
        </div>
      `).join("")}
    </div>`;
}

function renderKeyValueList(items) {
  return `
    <div class="key-value-list">
      ${items.map((item) => `<div class="kv"><span>${escapeHtml(item.label)}</span><strong>${escapeHtml(item.value || "Not provided")}</strong></div>`).join("")}
    </div>`;
}

function renderRows(rows, columns) {
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr>${columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("")}</tr></thead>
        <tbody>
          ${rows.map((row) => `
            <tr>
              ${columns.map((column) => `<td>${escapeHtml(String(column.value(row) ?? ""))}</td>`).join("")}
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>`;
}



function recommendedPackageAmount(packageName) {
  return packagePriceCents(packageName);
}

function recommendedAgentTypeForPackage(businessType, packageName, desiredAutomation) {
  const base = recommendedAgentForBusinessType(businessType);
  if (packageName === "Business Automation Suite") {
    if (/operations|internal|workflow|staff/.test(String(desiredAutomation || "").toLowerCase())) {
      return "Operations Assistant Agent";
    }
    return base.agentType.includes("Agent") ? base.agentType : "Operations Assistant Agent";
  }
  if (base.agentType) return base.agentType;
  return packageName === "Starter Agent" ? "Website Sales Agent" : "Lead Capture and Booking Agent";
}

function buildAgentPrompt({ businessName, businessType, packageName, mainProblem, desiredAutomation, allowedToSay, neverToSay, escalationRules, tone, complianceConcerns, recommendedAgentType }) {
  return [
    `You are the AI assistant for ${businessName || "the business"}.`,
    `Your job is to help visitors understand the business, answer approved questions, collect lead information, qualify the request, recommend the next step, and notify the business owner when a qualified lead is captured.`,
    `You must be professional, clear, helpful, and sales-focused.`,
    `You must not make unsupported claims, guarantee results, provide regulated advice, or pretend to be human.`,
    `Tone: ${tone || "professional, direct, modern, confident, practical, and sales-focused"}.`,
    `Business type: ${businessType || "not specified"}.`,
    `Primary problem to solve: ${mainProblem || "not specified"}.`,
    `Desired automation: ${desiredAutomation || "not specified"}.`,
    `Recommended agent type: ${recommendedAgentType || "Website Sales Agent"}.`,
    `Package focus: ${packageName || "Starter Agent"}.`,
    allowedToSay ? `You may say: ${allowedToSay}.` : "",
    neverToSay ? `You must never say: ${neverToSay}.` : "",
    escalationRules ? `Escalate when: ${escalationRules}.` : "",
    complianceConcerns ? `Compliance notes: ${complianceConcerns}.` : "",
    `Your main objective is to move the visitor toward booking, a quote request, a deposit, or the correct package.`,
    `If the visitor only wants a basic chatbot but mentions leads, follow-up, missed calls, scheduling, quote requests, CRM, sales problems, or customer intake, recommend the Growth Agent System.`,
    `If the visitor mentions multiple departments, staff workflows, reporting, dashboards, multiple tools, or several agents, recommend the Business Automation Suite.`,
    `Keep responses short, useful, and action-oriented.`,
    `When you have enough information, produce a structured summary of the lead and the next action.`,
  ].filter(Boolean).join("\n");
}

function buildCustomerBlueprint({ businessName, packageName, agentName, agentType, businessType, mainProblem, desiredAutomation, toolsUsed, dataFields, nextAction, complianceNotes }) {
  const sections = [
    {
      title: "1. What We Are Building",
      body: `${agentName} for ${businessName || "your business"}: ${agentType} designed to support ${businessType || "your workflow"} and solve ${mainProblem || "your current bottleneck"}.`,
    },
    {
      title: "2. What Your Agent Will Do",
      body: desiredAutomation || "Answer questions, capture lead details, and move the request forward.",
    },
    {
      title: "3. What Your Agent Will Ask Customers",
      body: "Name, email, phone, business need, timing, and any workflow-specific details required to qualify the request.",
    },
    {
      title: "4. How Leads Will Be Captured",
      body: "The agent will collect structured lead data, create a summary, and route it to your team or CRM.",
    },
    {
      title: "5. How Follow-Up Will Work",
      body: "The system will tag the lead, prepare the follow-up sequence, and surface the next action for the owner.",
    },
    {
      title: "6. What Happens When a Lead Is Hot",
      body: "Hot leads get a fast recommendation, immediate booking or quote guidance, and owner notification.",
    },
    {
      title: "7. What Information We Still Need",
      body: toolsUsed || "A few more integration details and your final workflow preferences if anything is still missing.",
    },
    {
      title: "8. What Tools Need To Be Connected",
      body: "Website forms, email, CRM, calendar, task board, and any other tools listed in onboarding.",
    },
    {
      title: "9. What You Will Receive",
      body: `${packageName || "Starter Agent"} deliverables, agent instructions, lead capture structure, follow-up sequence, and next-step instructions.`,
    },
    {
      title: "10. Next Steps",
      body: nextAction || "Review the build plan, confirm integrations, and move into implementation.",
    },
  ];

  return `
    <section class="blueprint">
      <header>
        <p class="eyebrow">Customer-Facing Blueprint</p>
        <h2>Your AI Agent Build Plan</h2>
        <p>${businessName || "Your business"} will receive a custom build plan designed around the workflow you described.</p>
      </header>
      <div class="blueprint-grid">
        ${sections.map((section) => `
          <article class="blueprint-card">
            <h3>${escapeHtml(section.title)}</h3>
            <p>${escapeHtml(section.body)}</p>
          </article>
        `).join("")}
      </div>
      <div class="blueprint-footer">
        <div><strong>Agent name:</strong> ${escapeHtml(agentName || "AI Agent")}</div>
        <div><strong>Agent type:</strong> ${escapeHtml(agentType || "Website Sales Agent")}</div>
        <div><strong>Compliance notes:</strong> ${escapeHtml(complianceNotes || "No special compliance notes provided.")}</div>
      </div>
    </section>`;
}

function buildInternalBlueprint({ client, packageName, agentType, requiredFeatures, integrations, dataModel, prompt, workflowLogic, automationRules, escalationRules, testingRequirements, deliveryChecklist, supportPlan }) {
  const sections = [
    ["1. Client Details", client],
    ["2. Purchased Package", packageName],
    ["3. Agent Type", agentType],
    ["4. Required Features", requiredFeatures],
    ["5. Required Integrations", integrations],
    ["6. Data Model", dataModel],
    ["7. Prompt Instructions", prompt],
    ["8. Workflow Logic", workflowLogic],
    ["9. Automation Rules", automationRules],
    ["10. Escalation Rules", escalationRules],
    ["11. Testing Requirements", testingRequirements],
    ["12. Delivery Checklist", deliveryChecklist],
    ["13. Support Plan", supportPlan],
  ];

  return {
    generatedAt: new Date().toISOString(),
    sections: sections.map(([title, body]) => ({ title, body })),
  };
}

function buildBlueprintArtifacts(input) {
  const recommendedAgentType = input.recommendedAgentType || recommendedAgentTypeForPackage(input.businessType, input.packageName, input.desiredAutomation);
  const agentName = input.agentName || recommendedAgentType;
  const systemPrompt = buildAgentPrompt({
    businessName: input.businessName,
    businessType: input.businessType,
    packageName: input.packageName,
    mainProblem: input.mainProblem,
    desiredAutomation: input.desiredAutomation,
    allowedToSay: input.allowedToSay,
    neverToSay: input.neverToSay,
    escalationRules: input.escalationRules,
    tone: input.tone,
    complianceConcerns: input.complianceConcerns,
    recommendedAgentType,
  });

  const customerBlueprintHtml = buildCustomerBlueprint({
    businessName: input.businessName,
    packageName: input.packageName,
    agentName,
    agentType: recommendedAgentType,
    businessType: input.businessType,
    mainProblem: input.mainProblem,
    desiredAutomation: input.desiredAutomation,
    toolsUsed: input.toolsUsed,
    dataFields: input.dataFields,
    nextAction: input.nextAction,
    complianceNotes: input.complianceConcerns,
  });

  const internalBlueprintJson = buildInternalBlueprint({
    client: `${input.businessName || "Client"} · ${input.businessType || "Business"}`,
    packageName: input.packageName,
    agentType: recommendedAgentType,
    requiredFeatures: input.requiredFeatures || [
      "Lead capture",
      "Qualification flow",
      "Owner notifications",
      "Analytics events",
    ],
    integrations: input.integrations || [
      "Website",
      "Email",
      "CRM",
      "Calendar",
      "Task board",
    ],
    dataModel: input.dataModel || [
      "Lead record",
      "Onboarding record",
      "Purchase record",
      "Event log",
    ],
    prompt: systemPrompt,
    workflowLogic: input.workflowLogic || [
      "Greet the visitor",
      "Qualify the lead",
      "Recommend the best package",
      "Capture contact details",
      "Route to booking, quote, or deposit",
    ],
    automationRules: input.automationRules || [
      "Hot lead => owner alert",
      "Warm lead => follow-up sequence",
      "Cold lead => education and permission",
    ],
    escalationRules: input.escalationRules || [
      "Escalate sensitive or regulated questions to the owner",
      "Escalate ambiguous requests to a human review",
    ],
    testingRequirements: input.testingRequirements || [
      "Validate forms",
      "Check lead scoring",
      "Verify CTA routing",
      "Confirm analytics events",
    ],
    deliveryChecklist: input.deliveryChecklist || [
      "Customer-facing blueprint",
      "Internal build plan",
      "Agent prompt draft",
      "Follow-up sequence",
    ],
    supportPlan: input.supportPlan || "Launch support, optimization, and update cycles based on the selected package.",
  });

  return {
    packageName: input.packageName,
    agentName,
    recommendedAgentType,
    systemPrompt,
    customerBlueprintHtml,
    internalBlueprintJson,
  };
}

async function loadAgentIdStats(env) {
  if (!env.GMP_DB) {
    return {
      totalLeads: 0,
      hotLeads: 0,
      bookedCalls: 0,
      quoteRequests: 0,
      depositsReceived: 0,
      estimatedPipelineCents: 0,
      conversionRate: 0,
      mostRequestedAutomation: [],
      mostCommonObjections: [],
      activeBuilds: 0,
      awaitingOnboarding: 0,
      readyForReview: 0,
      latestLeads: [],
      latestPurchases: [],
      latestOnboarding: [],
      latestEvents: [],
    };
  }

  await ensureAgentIdSchema(env);
  const [
    totalLeadRow,
    hotLeadRow,
    bookedCallRow,
    quoteRequestRow,
    depositRow,
    awaitingOnboardingRow,
    pipelineRow,
    automationRows,
    objectionRows,
    activeBuildRow,
    reviewRow,
    leads,
    purchases,
    onboarding,
    events,
  ] = await Promise.all([
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_leads WHERE crm_stage <> 'test_record'"),
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_leads WHERE crm_stage <> 'test_record' AND lead_status = 'HOT'"),
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_leads WHERE crm_stage <> 'test_record' AND (booked_call = 1 OR crm_stage = 'strategy_call_booked')"),
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_leads WHERE crm_stage <> 'test_record' AND (quote_requested = 1 OR crm_stage = 'proposal_sent')"),
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_purchases WHERE status = 'paid' AND checkout_type = 'deposit'"),
    queryD1First(
      env,
      `SELECT COUNT(*) AS value
       FROM agentid_purchases
       WHERE status = 'paid'
         AND checkout_type = 'deposit'
         AND id NOT IN (
           SELECT purchase_id
           FROM agentid_onboarding
           WHERE purchase_id IS NOT NULL AND purchase_id != ''
         )`
    ),
    queryD1First(
      env,
      `SELECT SUM(
        CASE recommended_package
          WHEN 'Starter Agent' THEN 49700
          WHEN 'Growth Agent System' THEN 149700
          WHEN 'Business Automation Suite' THEN 350000
          ELSE 0
        END
      ) AS value
      FROM agentid_leads
      WHERE crm_stage NOT IN ('won', 'lost', 'test_record')`
    ),
    queryD1All(
      env,
      `SELECT automation_theme AS label, COUNT(*) AS value
       FROM agentid_leads
       WHERE crm_stage <> 'test_record'
         AND automation_theme IS NOT NULL AND automation_theme != ''
       GROUP BY automation_theme
       ORDER BY value DESC
       LIMIT 5`
    ),
    queryD1All(
      env,
      `SELECT common_objection AS label, COUNT(*) AS value
       FROM agentid_leads
       WHERE crm_stage <> 'test_record'
         AND common_objection IS NOT NULL AND common_objection != ''
       GROUP BY common_objection
       ORDER BY value DESC
       LIMIT 5`
    ),
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_onboarding WHERE build_status_stage NOT IN ('live', 'optimization')"),
    queryD1First(env, "SELECT COUNT(*) AS value FROM agentid_onboarding WHERE build_status_stage = 'client_review'"),
    dbListLeads(env, 12),
    dbListPurchases(env, 12),
    dbListOnboarding(env, 12),
    dbListEvents(env, 12),
  ]);

  const totalLeads = Number(totalLeadRow?.value || 0);
  const hotLeads = Number(hotLeadRow?.value || 0);
  const bookedCalls = Number(bookedCallRow?.value || 0);
  const quoteRequests = Number(quoteRequestRow?.value || 0);
  const depositsReceived = Number(depositRow?.value || 0);
  const awaitingOnboarding = Number(awaitingOnboardingRow?.value || 0);
  const estimatedPipelineCents = Number(pipelineRow?.value || 0);
  const conversionRate = totalLeads ? Math.round(((bookedCalls + depositsReceived) / totalLeads) * 100) / 100 : 0;

  return {
    totalLeads,
    hotLeads,
    bookedCalls,
    quoteRequests,
    depositsReceived,
    estimatedPipelineCents,
    conversionRate,
    mostRequestedAutomation: automationRows.map((row) => ({
      label: row.label || "lead capture",
      value: Number(row.value || 0),
    })),
    mostCommonObjections: objectionRows.map((row) => ({
      label: row.label || "unknown",
      value: Number(row.value || 0),
    })),
    activeBuilds: Number(activeBuildRow?.value || 0),
    awaitingOnboarding,
    readyForReview: Number(reviewRow?.value || 0),
    latestLeads: leads,
    latestPurchases: purchases,
    latestOnboarding: onboarding,
    latestEvents: events,
  };
}

async function loadAttributionHealth(env, requestedDays = 7) {
  const days = Math.max(1, Math.min(90, Math.round(Number(requestedDays) || 7)));
  const windowModifier = `-${days} days`;
  const empty = {
    ok: true,
    generatedAt: new Date().toISOString(),
    windowDays: days,
    status: "no_data",
    statusLabel: "No attribution data yet",
    summary: {
      totalEvents: 0,
      totalSessions: 0,
      taggedEvents: 0,
      taggedSessions: 0,
      referredEvents: 0,
      chatOpens: 0,
      chatPromptViews: 0,
      leadEvents: 0,
      formStarts: 0,
      checkoutStarts: 0,
      purchases: 0,
      taggedCoverageRate: 0,
      coverageBasis: "events",
      firstSeenAt: null,
      latestSeenAt: null,
    },
    channels: [],
    landingPages: [],
    events: [],
    daily: [],
    privacy: "Aggregate counts only. QA traffic, visitor identifiers, user agents, contact details, and raw event properties are excluded.",
  };
  if (!env.GMP_DB) return empty;

  const taggedPredicate = `(
    NULLIF(TRIM(json_extract(properties_json, '$.utm_source')), '') IS NOT NULL
    OR NULLIF(TRIM(json_extract(properties_json, '$.utm_medium')), '') IS NOT NULL
    OR NULLIF(TRIM(json_extract(properties_json, '$.utm_campaign')), '') IS NOT NULL
  )`;
  const internalSourceExpression = "NULLIF(TRIM(json_extract(properties_json, '$.source')), '')";
  const productionPredicate = `COALESCE(LOWER(TRIM(json_extract(properties_json, '$.utm_medium'))), '') <> 'qa'
    AND COALESCE(LOWER(TRIM(json_extract(properties_json, '$.traffic_type'))), '') <> 'internal'
    AND event_name <> 'test_submission'
    AND LOWER(source_page) NOT LIKE '%utm_medium=qa%'
    AND LOWER(source_page) NOT LIKE '%debug_mode=true%'
    AND LOWER(source_page) NOT LIKE '%gtm_debug=%'`;
  const [
    summaryRow,
    channelRows,
    landingRows,
    eventRows,
    dailyRows,
  ] = await Promise.all([
    queryD1First(
      env,
      `SELECT
        COUNT(*) AS total_events,
        COUNT(DISTINCT NULLIF(session_id, '')) AS total_sessions,
        SUM(CASE WHEN ${taggedPredicate} THEN 1 ELSE 0 END) AS tagged_events,
        COUNT(DISTINCT CASE WHEN ${taggedPredicate} THEN NULLIF(session_id, '') END) AS tagged_sessions,
        SUM(CASE WHEN NULLIF(TRIM(json_extract(properties_json, '$.page_referrer')), '') IS NOT NULL THEN 1 ELSE 0 END) AS referred_events,
        SUM(CASE WHEN event_name = 'chat_open' THEN 1 ELSE 0 END) AS chat_opens,
        SUM(CASE WHEN event_name = 'chat_prompt_view' THEN 1 ELSE 0 END) AS chat_prompt_views,
        SUM(CASE WHEN event_name = 'generate_lead' THEN 1 ELSE 0 END) AS lead_events,
        SUM(CASE WHEN event_name = 'form_start' THEN 1 ELSE 0 END) AS form_starts,
        SUM(CASE WHEN event_name = 'begin_checkout' THEN 1 ELSE 0 END) AS checkout_starts,
        SUM(CASE WHEN event_name = 'launch_kit_scenario_select' THEN 1 ELSE 0 END) AS launch_kit_scenario_selections,
        SUM(CASE WHEN event_name = 'purchase'
          AND id LIKE 'paypal:capture:%'
          AND json_extract(properties_json, '$.provider_verified') = 1
          AND json_extract(properties_json, '$.capture_verified') = 1
          THEN 1 ELSE 0 END) AS purchases,
        MIN(created_at) AS first_seen_at,
        MAX(created_at) AS latest_seen_at
       FROM agentid_events
       WHERE datetime(created_at) >= datetime('now', ?)
         AND ${productionPredicate}`,
      [windowModifier],
    ),
    queryD1All(
      env,
      `SELECT
        COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.utm_source')), ''), ${internalSourceExpression}, '(direct / untagged)') AS source,
        COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.utm_medium')), ''), CASE WHEN ${internalSourceExpression} IS NOT NULL THEN 'internal' ELSE '(none)' END) AS medium,
        COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.utm_campaign')), ''), CASE WHEN ${internalSourceExpression} IS NOT NULL THEN 'internal-navigation' ELSE '(none)' END) AS campaign,
        COUNT(*) AS events,
        COUNT(DISTINCT NULLIF(session_id, '')) AS sessions,
        SUM(CASE WHEN event_name = 'chat_open' THEN 1 ELSE 0 END) AS chat_opens,
        SUM(CASE WHEN event_name = 'generate_lead' THEN 1 ELSE 0 END) AS lead_events,
        SUM(CASE WHEN event_name = 'view_item' THEN 1 ELSE 0 END) AS product_views,
        SUM(CASE WHEN event_name = 'checkout_click' THEN 1 ELSE 0 END) AS checkout_clicks,
        SUM(CASE WHEN event_name = 'begin_checkout' THEN 1 ELSE 0 END) AS checkout_starts,
        SUM(CASE WHEN event_name = 'purchase'
          AND id LIKE 'paypal:capture:%'
          AND json_extract(properties_json, '$.provider_verified') = 1
          AND json_extract(properties_json, '$.capture_verified') = 1
          THEN 1 ELSE 0 END) AS purchases,
        MAX(created_at) AS latest_seen_at
       FROM agentid_events
       WHERE datetime(created_at) >= datetime('now', ?)
         AND ${productionPredicate}
       GROUP BY source, medium, campaign
       ORDER BY events DESC, sessions DESC
       LIMIT 20`,
      [windowModifier],
    ),
    queryD1All(
      env,
      `SELECT
        COALESCE(
          NULLIF(TRIM(json_extract(properties_json, '$.landing_host')), ''),
          NULLIF(TRIM(json_extract(properties_json, '$.page_hostname')), ''),
          '(unknown)'
        ) AS hostname,
        CASE
          WHEN instr(COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.landing_page')), ''), source_page, '/'), '?') > 0
          THEN substr(
            COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.landing_page')), ''), source_page, '/'),
            1,
            instr(COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.landing_page')), ''), source_page, '/'), '?') - 1
          )
          ELSE COALESCE(NULLIF(TRIM(json_extract(properties_json, '$.landing_page')), ''), source_page, '/')
        END AS landing_page,
        COUNT(*) AS events,
        COUNT(DISTINCT NULLIF(session_id, '')) AS sessions,
        SUM(CASE WHEN event_name = 'chat_open' THEN 1 ELSE 0 END) AS chat_opens,
        MAX(created_at) AS latest_seen_at
       FROM agentid_events
       WHERE datetime(created_at) >= datetime('now', ?)
         AND ${productionPredicate}
       GROUP BY hostname, landing_page
       ORDER BY events DESC, sessions DESC
       LIMIT 20`,
      [windowModifier],
    ),
    queryD1All(
      env,
      `SELECT
        event_name,
        COUNT(*) AS events,
        COUNT(DISTINCT NULLIF(session_id, '')) AS sessions,
        SUM(CASE WHEN ${taggedPredicate} THEN 1 ELSE 0 END) AS tagged_events,
        MAX(created_at) AS latest_seen_at
       FROM agentid_events
       WHERE datetime(created_at) >= datetime('now', ?)
         AND ${productionPredicate}
       GROUP BY event_name
       ORDER BY events DESC
       LIMIT 30`,
      [windowModifier],
    ),
    queryD1All(
      env,
      `SELECT
        date(created_at) AS day,
        COUNT(*) AS events,
        COUNT(DISTINCT NULLIF(session_id, '')) AS sessions,
        SUM(CASE WHEN ${taggedPredicate} THEN 1 ELSE 0 END) AS tagged_events,
        SUM(CASE WHEN event_name = 'chat_open' THEN 1 ELSE 0 END) AS chat_opens
       FROM agentid_events
       WHERE datetime(created_at) >= datetime('now', ?)
         AND ${productionPredicate}
       GROUP BY day
       ORDER BY day DESC
       LIMIT 90`,
      [windowModifier],
    ),
  ]);

  const summary = {
    totalEvents: Number(summaryRow?.total_events || 0),
    totalSessions: Number(summaryRow?.total_sessions || 0),
    taggedEvents: Number(summaryRow?.tagged_events || 0),
    taggedSessions: Number(summaryRow?.tagged_sessions || 0),
    referredEvents: Number(summaryRow?.referred_events || 0),
    chatOpens: Number(summaryRow?.chat_opens || 0),
    chatPromptViews: Number(summaryRow?.chat_prompt_views || 0),
    leadEvents: Number(summaryRow?.lead_events || 0),
    formStarts: Number(summaryRow?.form_starts || 0),
    checkoutStarts: Number(summaryRow?.checkout_starts || 0),
    launchKitScenarioSelections: Number(summaryRow?.launch_kit_scenario_selections || 0),
    purchases: Number(summaryRow?.purchases || 0),
    taggedCoverageRate: 0,
    coverageBasis: Number(summaryRow?.total_sessions || 0) > 0 ? "sessions" : "events",
    firstSeenAt: summaryRow?.first_seen_at || null,
    latestSeenAt: summaryRow?.latest_seen_at || null,
  };
  const coverageTotal = summary.coverageBasis === "sessions" ? summary.totalSessions : summary.totalEvents;
  const coverageTagged = summary.coverageBasis === "sessions" ? summary.taggedSessions : summary.taggedEvents;
  summary.taggedCoverageRate = coverageTotal
    ? Math.round((coverageTagged / coverageTotal) * 1000) / 10
    : 0;

  let status = "collecting";
  let statusLabel = "Collecting a post-fix baseline";
  if (!summary.totalEvents) {
    status = "no_data";
    statusLabel = "No attribution data yet";
  } else if (summary.totalSessions < 5) {
    status = "collecting";
    statusLabel = "Collecting session-level attribution";
  } else if (summary.taggedCoverageRate >= 60) {
    status = "healthy";
    statusLabel = "Strong tagged attribution coverage";
  } else if (summary.taggedCoverageRate >= 20) {
    status = "mixed";
    statusLabel = "Mixed tagged and untagged traffic";
  } else {
    status = "mostly_untagged";
    statusLabel = "Most tracked sessions remain untagged";
  }

  const numericRow = (row, keys) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, keys.includes(key) ? Number(value || 0) : value])
  );

  const channels = channelRows.map((row) => {
    const channel = numericRow(row, ["events", "sessions", "chat_opens", "lead_events"]);
    const referralNeedsReview = channel.medium === "referral"
      && channel.sessions <= 2
      && channel.lead_events === 0;
    return {
      ...channel,
      trafficReview: referralNeedsReview ? "review_low_volume_referral" : "none",
    };
  });

  return {
    ...empty,
    generatedAt: new Date().toISOString(),
    windowDays: days,
    status,
    statusLabel,
    summary,
    channels,
    landingPages: landingRows.map((row) => numericRow(row, ["events", "sessions", "chat_opens"])),
    events: eventRows.map((row) => numericRow(row, ["events", "sessions", "tagged_events"])),
    daily: dailyRows.map((row) => numericRow(row, ["events", "sessions", "tagged_events", "chat_opens"])),
  };
}

async function publicAgentState(env) {
  const stats = await loadAgentIdStats(env);
  return {
    ok: true,
    stats,
    pages: AGENTID_PUBLIC_PAGES.map((page) => ({ ...page })),
    buildStages: BUILD_STAGES.map((stage) => ({ key: stage, label: stageLabel(stage) })),
  };
}

const AGENTID_PUBLIC_PAGES = [
  { path: "/", title: "AI Agents for Small Business", description: "Start with a $29 AI Agent Launch Kit for a usable first workflow, or request a scoped custom AI agent plan for lead capture, follow-up, and operations." },
  { path: "/products", title: "Auto Dropshipping Agent Team and AI Products", description: "Buy a $49 private Auto Dropshipping Agent Team workspace with supplier checks, margin scenarios, listing drafts, monitoring rules, support drafts, and human approval control." },
  { path: "/services", title: "Services", description: "Custom AI agent services, workflow automation, and AI website buildout." },
  { path: "/ai-agents", title: "AI Agents", description: "The agent types GPTMarketPlus can build for your business." },
  { path: "/pricing", title: "Pricing", description: "Starter, Growth, and Business Automation pricing tiers with deposit options." },
  { path: "/use-cases", title: "Use Cases", description: "Realistic use cases for contractors, real estate, facilities, medical offices, and agencies." },
  { path: "/resources", title: "AI Agent Resources", description: "Practical guides, templates, comparisons, and tools for planning useful business AI agents." },
  ...RESOURCE_PAGES.map((page) => ({ path: page.path, title: page.title, description: page.description })),
  { path: "/tools/ai-automation-roi-calculator", title: "AI Automation ROI Calculator: Estimate Payback and Savings", description: "Estimate time savings, recovered contribution, operating cost, payback, and first-year ROI, then map a bounded first workflow with the $29 Launch Kit." },
  { path: "/ai-agent-launch-kit", title: "AI Agent Launch Kit: Build Your First AI Workflow for $29", description: "Build a usable first AI workflow for $29: private PayPal-gated workspace, launch setup brief, tailored starter prompt, lead intake, follow-up, QA, and 30-day scorecard." },
  { path: "/about", title: "About", description: "Practical AI implementation for real businesses." },
  { path: "/contact", title: "Contact", description: "Request your AI agent plan with a validated lead form." },
  { path: "/book-a-consultation", title: "Book a Consultation", description: "Book a free AI strategy call." },
  { path: "/faq", title: "AI Agent FAQ: Pricing, Security & Setup", description: "Answers about AI agents, the $29 Launch Kit, custom scope, PayPal delivery, privacy, human handoff, and setup." },
  { path: "/onboarding", title: "Client Onboarding", description: "Collect the business details needed to design the exact AI agent workflow." },
  { path: "/customer-dashboard", title: "Customer Dashboard", description: "Track onboarding, blueprint generation, and build progress." },
  { path: "/admin-dashboard", title: "Admin Dashboard", description: "Monitor leads, bookings, purchases, onboarding, and build status." },
  { path: "/privacy", title: "Privacy Policy", description: "Privacy, data usage, and consent terms." },
  { path: "/terms", title: "Terms of Service", description: "Terms and use conditions for GPTMarketPlus." },
  { path: "/refund-policy", title: "Refund Policy", description: "Refund, replacement, and cancellation terms for GPTMarketPlus products and services." },
  { path: "/free-ai-automation-audit-checklist", title: "Free AI Automation Audit Checklist", description: "An ungated checklist that helps businesses find 10 practical automation opportunities this month." },
];

function renderNav(activePath) {
  const items = NAV_LINKS.map((item) => `
    <a class="${normalizePath(activePath) === item.path ? "active " : ""}${item.optional ? "nav-optional" : ""}" href="${item.path}" data-track-event="nav_click" data-track-label="${escapeHtml(item.label)}">${escapeHtml(item.label)}</a>
  `).join("");

  return `
    <header class="site-nav">
      <div class="nav-brand">
        <a href="/" class="brand-mark" aria-label="${escapeHtml(brandName({}))}">${escapeHtml(brandName({}))}</a>
        <span class="brand-sub">Custom AI agents for business</span>
      </div>
      <nav class="nav-links">${items}</nav>
      <a class="nav-cta" href="/ai-agent-launch-kit?source=nav" data-track-event="product_view" data-track-label="Build the $29 Launch Kit">Build the $29 Launch Kit</a>
    </header>`;
}

function renderFooter(env) {
  const currentYear = new Date().getFullYear();
  return `
    <footer class="site-footer">
      <div>
        <strong>${escapeHtml(brandName(env))}</strong>
        <p>Custom AI agents that answer, organize, sell, schedule, follow up, and automate work for your business.</p>
      </div>
      <div>
        <strong>Contact</strong>
        <p><a href="mailto:${escapeHtml(contactEmail(env))}">${escapeHtml(contactEmail(env))}</a></p>
        <p><a href="/contact">Request your AI agent plan</a></p>
      </div>
      <div>
        <strong>Resources</strong>
        <p><a href="/resources">Guides &amp; tools</a></p>
        <p><a href="/tools/ai-automation-roi-calculator">ROI calculator</a></p>
        <p><a href="/ai-agent-launch-kit">Launch kit</a></p>
      </div>
      <div>
        <strong>Company</strong>
        <p><a href="/privacy">Privacy Policy</a></p>
        <p><a href="/terms">Terms of Service</a></p>
        <p><a href="/refund-policy">Refund Policy</a></p>
      </div>
      <small>© ${currentYear} ${escapeHtml(brandName(env))}. All rights reserved.</small>
    </footer>`;
}

export function activeSponsorPlacement(env, now = Date.now()) {
  const id = cleanText(env.ACTIVE_SPONSOR_ID || "", 80);
  const name = cleanText(env.ACTIVE_SPONSOR_NAME || "", 120);
  const copy = cleanText(env.ACTIVE_SPONSOR_COPY || "", 240);
  const destinationUrl = cleanUrl(env.ACTIVE_SPONSOR_URL || "");
  if (!id || !name || !copy || !destinationUrl) return null;

  let parsedDestination;
  try {
    parsedDestination = new URL(destinationUrl);
  } catch {
    return null;
  }
  if (parsedDestination.protocol !== "https:") return null;

  const startsAt = Date.parse(String(env.ACTIVE_SPONSOR_START_AT || ""));
  const endsAt = Date.parse(String(env.ACTIVE_SPONSOR_END_AT || ""));
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || startsAt >= endsAt) return null;
  if (now < startsAt || now >= endsAt) return null;

  return {
    id,
    name,
    copy,
    destinationUrl: parsedDestination.toString(),
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(endsAt).toISOString(),
  };
}

function renderSponsorHouseAd(env, path) {
  if (isAgentIdSite(env)) return "";
  const excluded = new Set([
    "/products",
    "/pricing",
    "/contact",
    "/book-a-consultation",
    "/ai-agent-launch-kit",
    "/dropshipping-agent-team/workspace",
    "/agent-team/workspace",
    "/privacy",
    "/terms",
    "/onboarding",
    "/customer-dashboard",
    "/admin-dashboard",
  ]);
  if (excluded.has(path)) return "";
  const sponsor = activeSponsorPlacement(env);
  if (sponsor) {
    return `
      <aside class="sponsor-house-ad" aria-label="Sponsored placement" data-sponsor-placement="${escapeHtml(sponsor.id)}">
        <div>
          <p class="card-kicker">Sponsored</p>
          <strong>${escapeHtml(sponsor.name)}</strong>
          <span>${escapeHtml(sponsor.copy)}</span>
        </div>
        <a class="button-secondary" href="${escapeHtml(sponsor.destinationUrl)}" target="_blank" rel="sponsored nofollow noopener" data-track-event="sponsor_click" data-track-label="${escapeHtml(sponsor.id)}">Visit sponsor</a>
      </aside>`;
  }
  return `
    <aside class="sponsor-house-ad" aria-label="Advertising opportunity">
      <div>
        <p class="card-kicker">Sponsor placement available</p>
        <strong>Put your AI or business software in front of automation buyers.</strong>
        <span>Apply for a reviewed placement. Billing begins only after relevance, inventory, and fulfillment are confirmed.</span>
      </div>
      <a class="button-secondary" href="/advertise" data-track-event="advertiser_interest" data-track-label="Apply for Sponsor Placement">Apply for review</a>
    </aside>`;
}

function renderShell(env, { path, title, description, body, schema = [], extraHead = "", bodyClass = "", robots = "index,follow,max-image-preview:large", privatePage = false }) {
  const canonical = `${siteUrl(env)}${path}`;
  const ogTitle = `${title} | ${brandName(env)}`;
  const ogDescription = description;
  const ogImage = `${siteUrl(env)}/og-image.svg?title=${encodeURIComponent(title)}&subtitle=${encodeURIComponent(description)}`;
  const schemas = schema.filter(Boolean).map((entry) => `<script type="application/ld+json">${JSON.stringify(entry)}</script>`).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  ${privatePage ? "" : renderMeasurementHead(env)}
  ${privatePage ? "" : renderAdSenseHead(env, path)}
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${path === "/" ? `<meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}">` : ""}
  <title>${escapeHtml(title)} | ${escapeHtml(brandName(env))}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="${escapeHtml(robots)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escapeHtml(brandName(env))}">
  <meta property="og:title" content="${escapeHtml(ogTitle)}">
  <meta property="og:description" content="${escapeHtml(ogDescription)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}">
  <meta name="twitter:description" content="${escapeHtml(ogDescription)}">
  <meta name="theme-color" content="#06111d">
  <meta name="application-name" content="${escapeHtml(brandName(env))}">
  <link rel="stylesheet" href="/styles.css">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  ${schemas}
  ${extraHead}
</head>
<body class="${escapeHtml(bodyClass)}">
  ${privatePage ? "" : renderMeasurementBody(env)}
  ${renderNav(path)}
  <main>
    ${body}
    ${privatePage ? "" : renderAdSenseUnit(env, path)}
    ${renderSponsorHouseAd(env, path)}
  </main>
  ${renderFooter(env)}
  ${privatePage ? "" : renderAnalyticsBootstrap(env)}
  ${renderFormsBootstrap(env)}
  ${privatePage ? "" : renderChatBootstrap(env)}
</body>
</html>`;
}

function renderHeroVisual() {
  return `
    <div class="hero-visual opportunity-scanner" id="opportunity-scanner">
      <div class="scanner-heading">
        <div>
          <p class="visual-label">Free first-party tool</p>
          <h2>Find your best AI opportunity</h2>
        </div>
        <span class="scanner-badge">No signup</span>
      </div>

      <div class="scanner-fields">
        <label>
          <span>Business type</span>
          <select id="scanner-business-type">
            <option value="service">Local or home service</option>
            <option value="professional">Professional service</option>
            <option value="agency">Agency or consultancy</option>
            <option value="ecommerce">E-commerce or retail</option>
            <option value="operations">Operations team</option>
          </select>
        </label>
        <label>
          <span>Monthly inquiries</span>
          <input id="scanner-monthly-leads" type="number" min="0" max="100000" step="1" value="40" inputmode="numeric">
        </label>
        <label>
          <span>Average customer value</span>
          <span class="money-input"><span aria-hidden="true">$</span><input id="scanner-customer-value" type="number" min="0" max="10000000" step="25" value="750" inputmode="decimal"></span>
        </label>
        <label>
          <span>Repetitive admin hours / week</span>
          <input id="scanner-admin-hours" type="number" min="0" max="168" step="1" value="10" inputmode="decimal">
        </label>
      </div>

      <button class="scanner-submit" id="scanner-submit" type="button">Calculate my opportunity <span aria-hidden="true">→</span></button>

      <div class="scanner-results" id="scanner-results" aria-live="polite" hidden>
        <div class="scanner-result-card">
          <span>12% inquiry-value scenario</span>
          <strong id="scanner-opportunity-value">$0</strong>
        </div>
        <div class="scanner-result-card">
          <span>50% admin-time scenario</span>
          <strong id="scanner-hours-value">0 hours / month</strong>
        </div>
        <div class="scanner-recommendation">
          <span>Recommended first build</span>
          <strong id="scanner-agent-value">Lead Capture &amp; Follow-Up Agent</strong>
          <p id="scanner-agent-reason">Respond to inquiries, collect the right details, and keep follow-up moving.</p>
        </div>
        <p class="scanner-disclaimer">Planning scenarios only—not promised revenue, savings, or results. Your actual outcome depends on traffic, close rate, workflow quality, and adoption.</p>
        <div class="scanner-actions">
          <a class="button-primary" href="/ai-agent-launch-kit?source=opportunity-scanner" data-track-event="product_view" data-track-label="Scanner Launch Kit CTA">Build the $29 starter system</a>
          <a class="button-secondary" href="/software-builds/ai-software-opportunity-report?utm_source=opportunity-scanner&amp;utm_medium=owned&amp;utm_campaign=agentid_conversion_bridge&amp;utm_content=opportunity_report" data-track-event="select_offer" data-track-label="Scanner Opportunity Report CTA">Choose what to validate for $24</a>
          <a class="button-secondary" href="/book-a-consultation?source=opportunity-scanner" data-track-event="cta_click" data-track-label="Discuss Scanner Result">Discuss a custom build</a>
        </div>
      </div>
    </div>`;
}

function renderOpportunityScannerBootstrap() {
  return `<script>
    (() => {
      const root = document.getElementById("opportunity-scanner");
      if (!root) return;

      const businessType = document.getElementById("scanner-business-type");
      const monthlyLeads = document.getElementById("scanner-monthly-leads");
      const customerValue = document.getElementById("scanner-customer-value");
      const adminHours = document.getElementById("scanner-admin-hours");
      const submit = document.getElementById("scanner-submit");
      const results = document.getElementById("scanner-results");
      const opportunityOutput = document.getElementById("scanner-opportunity-value");
      const hoursOutput = document.getElementById("scanner-hours-value");
      const agentOutput = document.getElementById("scanner-agent-value");
      const reasonOutput = document.getElementById("scanner-agent-reason");

      const clampNumber = (input, minimum, maximum) => {
        const parsed = Number(input.value);
        if (!Number.isFinite(parsed)) return minimum;
        return Math.min(maximum, Math.max(minimum, parsed));
      };

      const recommendationFor = (type, leads, hours) => {
        if (leads >= 80) return {
          name: "Lead Capture & Follow-Up Agent",
          reason: "Prioritize fast qualification, routing, and consistent follow-up across a higher inquiry volume."
        };
        if (hours >= 15 || type === "operations") return {
          name: "Operations Automation Agent",
          reason: "Start with repetitive internal work, structured handoffs, summaries, and task creation."
        };
        if (type === "ecommerce") return {
          name: "Customer Support & Sales Agent",
          reason: "Answer common product questions, guide buyers, and route exceptions to a person."
        };
        if (type === "professional" || type === "agency") return {
          name: "Client Intake & Scheduling Agent",
          reason: "Collect project details, qualify fit, and move good inquiries toward a scheduled call."
        };
        return {
          name: "Lead Capture & Follow-Up Agent",
          reason: "Respond to inquiries, collect the right details, and keep follow-up moving."
        };
      };

      submit.addEventListener("click", () => {
        const leads = clampNumber(monthlyLeads, 0, 100000);
        const value = clampNumber(customerValue, 0, 10000000);
        const hours = clampNumber(adminHours, 0, 168);
        const opportunityScenario = leads * 0.12 * value;
        const monthlyHoursScenario = hours * 4.33 * 0.5;
        const recommendation = recommendationFor(businessType.value, leads, hours);

        opportunityOutput.textContent = new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0
        }).format(opportunityScenario) + " / month";
        hoursOutput.textContent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(monthlyHoursScenario) + " hours / month";
        agentOutput.textContent = recommendation.name;
        reasonOutput.textContent = recommendation.reason;
        results.hidden = false;
        submit.textContent = "Recalculate opportunity";

        if (window.agentidTrackEvent) {
          window.agentidTrackEvent("opportunity_scan_completed", {
            businessType: businessType.value,
            monthlyLeadsBand: leads < 25 ? "under_25" : leads < 80 ? "25_79" : "80_plus",
            adminHoursBand: hours < 5 ? "under_5" : hours < 15 ? "5_14" : "15_plus",
            recommendedAgent: recommendation.name
          });
        }
      });
    })();
  </script>`;
}

function renderStatCards(stats) {
  const cards = [
    ["Total leads", stats.totalLeads],
    ["Hot leads", stats.hotLeads],
    ["Booked calls", stats.bookedCalls],
    ["Quote requests", stats.quoteRequests],
    ["Deposits received", stats.depositsReceived],
    ["Estimated pipeline", moneyWithCents(stats.estimatedPipelineCents)],
  ];
  return cards
    .map(([label, value]) => `
      <article class="stat-card">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(String(value))}</strong>
      </article>
    `)
    .join("");
}

function renderSectionTitle(eyebrow, title, description = "") {
  return `
    <div class="section-heading">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h2>${escapeHtml(title)}</h2>
      ${description ? `<p>${escapeHtml(description)}</p>` : ""}
    </div>`;
}

function renderPageTitle(eyebrow, title, description = "") {
  return `
    <div class="section-heading page-heading">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h1>${escapeHtml(title)}</h1>
      ${description ? `<p>${escapeHtml(description)}</p>` : ""}
    </div>`;
}

function renderCardGrid(items, ctaLabel = "") {
  return `
    <div class="card-grid">
      ${items.map((item) => `
        <article class="info-card">
          <p class="card-kicker">${escapeHtml(item.kicker || "")}</p>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.description || item.summary || "")}</p>
          ${item.points ? `<ul>${item.points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>` : ""}
          ${ctaLabel && item.href ? `<a class="card-link" href="${escapeHtml(item.href)}" data-track-event="${escapeHtml(item.trackEvent || "resource_click")}" data-track-label="${escapeHtml(item.title)}">${escapeHtml(ctaLabel)}</a>` : ""}
        </article>
      `).join("")}
    </div>`;
}

function renderConversionBridge(source) {
  const sourceValue = encodeURIComponent(source);
  return `
    <section class="section split-section final-cta" data-conversion-bridge="${escapeHtml(source)}">
      <div>
        ${renderSectionTitle("Best next step", "Turn the page you just viewed into one scoped workflow", "The consultation path is the clearest way to match the business problem, handoff rules, integrations, budget, and launch plan before you buy.")}
      </div>
      <div class="cta-box">
        <strong>Choose your next step</strong>
        <p>Build the first usable system yourself for $29, choose what software opportunity to validate for $24, or bring one bottleneck to a free strategy call for implementation help.</p>
        <a class="button-primary" href="/ai-agent-launch-kit?source=${sourceValue}-bridge" data-track-event="product_view" data-track-label="${escapeHtml(source)} Launch Kit Bridge">Build the $29 starter system</a>
        <a class="button-secondary" href="/software-builds/ai-software-opportunity-report?utm_source=${sourceValue}-bridge&amp;utm_medium=owned&amp;utm_campaign=agentid_conversion_bridge&amp;utm_content=opportunity_report" data-track-event="select_offer" data-track-label="${escapeHtml(source)} Opportunity Report Bridge">Choose what to validate for $24</a>
        <a class="button-secondary" href="/book-a-consultation?source=${sourceValue}-bridge" data-track-event="cta_click" data-track-label="${escapeHtml(source)} Conversion Bridge">Book my strategy call</a>
        <a class="button-secondary" href="/pricing?source=${sourceValue}-bridge" data-track-event="cta_click" data-track-label="${escapeHtml(source)} Bridge Pricing">Compare pricing</a>
      </div>
    </section>`;
}

function renderTurnstileWidget(env) {
  const siteKey = String(env.TURNSTILE_SITE_KEY || "").trim();
  if (!siteKey) {
    return `<p class="form-note">Spam protection is enabled with rate limiting and honeypot validation.</p>`;
  }
  return `
    <div class="turnstile-slot">
      <div class="cf-turnstile" data-sitekey="${escapeHtml(siteKey)}"></div>
    </div>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>`;
}

function renderLeadForm({ action, formId, fields, cta, note, turnstileHtml = "", successId = "form-status", dataAttrs = "" }) {
  const fieldMarkup = fields.map((field) => {
    const inferredAutocomplete = {
      name: "name",
      email: "email",
      business: "organization",
      businessName: "organization",
      phone: "tel",
    }[field.name] || "";
    const autocomplete = field.autocomplete || inferredAutocomplete;
    const autocompleteAttr = autocomplete ? ` autocomplete="${escapeHtml(autocomplete)}"` : "";
    if (field.type === "hidden") {
      return `<input type="hidden" name="${escapeHtml(field.name)}" value="${escapeHtml(field.value || "")}">`;
    }
    if (field.type === "select") {
      return `
        <label class="field">
          <span>${escapeHtml(field.label)}</span>
          <select name="${escapeHtml(field.name)}"${autocompleteAttr} ${field.required ? "required" : ""}>
            ${field.options.map((option) => `<option value="${escapeHtml(option)}" ${option === field.value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}
          </select>
        </label>`;
    }
    if (field.type === "textarea") {
      return `
        <label class="field full">
          <span>${escapeHtml(field.label)}</span>
          <textarea name="${escapeHtml(field.name)}"${autocompleteAttr} rows="${field.rows || 4}" placeholder="${escapeHtml(field.placeholder || "")}" ${field.required ? "required" : ""}>${escapeHtml(field.value || "")}</textarea>
        </label>`;
    }
    if (field.type === "checkbox") {
      return `
        <label class="checkbox full">
          <input type="checkbox" name="${escapeHtml(field.name)}" value="1" ${field.required ? "required" : ""}>
          <span>${escapeHtml(field.label)}</span>
        </label>`;
    }
    return `
      <label class="field">
        <span>${escapeHtml(field.label)}</span>
        <input type="${escapeHtml(field.type || "text")}" name="${escapeHtml(field.name)}"${autocompleteAttr} value="${escapeHtml(field.value || "")}" placeholder="${escapeHtml(field.placeholder || "")}" ${field.required ? "required" : ""}>
      </label>`;
  }).join("");

  return `
    <form class="lead-form" id="${escapeHtml(formId)}" data-agentid-form="1" data-endpoint="${escapeHtml(action)}" data-success-target="#${escapeHtml(successId)}" ${dataAttrs}>
      <input type="hidden" name="sourcePage" value="">
      <input type="hidden" name="leadSource" value="">
      <input type="text" name="websiteCheck" tabindex="-1" autocomplete="off" class="honeypot" aria-hidden="true">
      ${fieldMarkup}
      ${turnstileHtml}
      <button class="button-primary" type="submit">${escapeHtml(cta)}</button>
      <p class="form-note">${escapeHtml(note || "")}</p>
      <p class="form-status" id="${escapeHtml(successId)}" aria-live="polite"></p>
    </form>`;
}

function renderMeasurementHead(env) {
  const gatewayPath = stripTrailingSlashes(String(env.GOOGLE_TAG_GATEWAY_PATH || "/gtag").trim()) || "/gtag";
  const tagManagerId = String(env.GOOGLE_TAG_ID || "").trim();
  const analyticsId = String(env.GOOGLE_ANALYTICS_ID || "").trim();
  const snippets = [];
  const measurementConfig = JSON.stringify({
    send_page_view: true,
    cookie_domain: "auto",
    linker: { domains: ["gptmarketplus.com", "agentid.services"] },
    site_variant: isAgentIdSite(env) ? "agentid_services" : "gptmarketplus",
  });

  if (tagManagerId.startsWith("GTM-")) {
    snippets.push(`<script>
${renderGrantedStorageConsentDefault("  ")}
  window.__agentidTrafficType = (function() {
    const storageKey = "agentid.traffic-type.v1";
    const search = new URLSearchParams(location.search);
    const source = String(search.get("utm_source") || "").toLowerCase();
    const medium = String(search.get("utm_medium") || "").toLowerCase();
    const incoming = source === "codex_release" && medium === "qa" ? "internal" : "";
    try {
      if (incoming) sessionStorage.setItem(storageKey, incoming);
      return incoming || sessionStorage.getItem(storageKey) || "";
    } catch {
      return incoming;
    }
  })();
</script>
<script>(function(w,d,s,l,i){w[l]=w[l]||[];if(w.__agentidTrafficType){w[l].push({traffic_type:w.__agentidTrafficType});}w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'${escapeJs(gatewayPath)}/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${escapeJs(tagManagerId)}');</script>`);
  } else if (analyticsId.startsWith("G-")) {
    snippets.push(`<script>
${renderGrantedStorageConsentDefault("  ")}
  window.__agentidTrafficType = (function() {
    const storageKey = "agentid.traffic-type.v1";
    const search = new URLSearchParams(location.search);
    const source = String(search.get("utm_source") || "").toLowerCase();
    const medium = String(search.get("utm_medium") || "").toLowerCase();
    const incoming = source === "codex_release" && medium === "qa" ? "internal" : "";
    try {
      if (incoming) sessionStorage.setItem(storageKey, incoming);
      return incoming || sessionStorage.getItem(storageKey) || "";
    } catch {
      return incoming;
    }
  })();
  gtag("set", "linker", { domains: ${JSON.stringify(GOOGLE_CROSS_DOMAIN_HOSTS)} });
  gtag("js", new Date());
  gtag("config", "${escapeJs(analyticsId)}", Object.assign(${measurementConfig},
    window.__agentidTrafficType ? { traffic_type: window.__agentidTrafficType } : {}));
</script>
<script async src="${escapeHtml(gatewayPath)}/gtag/js?id=${encodeURIComponent(analyticsId)}"></script>`);
  }

  return snippets.join("\n");
}

function renderGrantedStorageConsentDefault(indent = "") {
  return `${indent}window.dataLayer = window.dataLayer || [];
${indent}function gtag(){dataLayer.push(arguments);}
${indent}gtag("consent", "default", {
${indent}  ad_storage: "granted",
${indent}  analytics_storage: "granted",
${indent}});`;
}

function renderMeasurementBody(env) {
  const tagManagerId = String(env.GOOGLE_TAG_ID || "").trim();
  if (!tagManagerId.startsWith("GTM-")) return "";
  const gatewayPath = stripTrailingSlashes(String(env.GOOGLE_TAG_GATEWAY_PATH || "/gtag").trim()) || "/gtag";
  return `<noscript><iframe src="${escapeHtml(gatewayPath)}/ns.html?id=${encodeURIComponent(tagManagerId)}" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>`;
}

function adSenseClientId(env) {
  const raw = String(env.ADSENSE_CLIENT_ID || "").trim();
  if (/^ca-pub-\d{16}$/.test(raw)) return raw;
  if (/^pub-\d{16}$/.test(raw)) return `ca-${raw}`;
  return "";
}

function adSensePublisherId(env) {
  return adSenseClientId(env).replace(/^ca-/, "");
}

function adSenseAdSlot(env) {
  const raw = String(env.ADSENSE_AD_SLOT || "").trim();
  return /^\d{10}$/.test(raw) ? raw : "";
}

function adSenseEnabled(env) {
  // AgentID Services is a separate, ad-free property. Keep this host-level
  // safeguard even if a shared production variable contains the .com publisher ID.
  if (isAgentIdSite(env)) return false;
  return String(env.ADSENSE_ENABLED || "true").trim().toLowerCase() !== "false";
}

function adSenseAllowedPath(path) {
  const normalized = normalizePath(path);
  if (normalized.startsWith("/downloads/")) return false;
  return !new Set([
    "/products",
    "/pricing",
    "/contact",
    "/book-a-consultation",
    "/consultation",
    "/ai-agent-launch-kit",
    "/privacy",
    "/terms",
    "/onboarding",
    "/customer-dashboard",
    "/admin-dashboard",
  ]).has(normalized);
}

function adSenseStatus(env) {
  const clientId = adSenseClientId(env);
  const adSlot = adSenseAdSlot(env);
  const enabled = adSenseEnabled(env);
  return {
    ok: true,
    provider: "google-adsense",
    enabled,
    publisherConfigured: Boolean(clientId) && enabled,
    publisherId: enabled ? clientId || null : null,
    codeInstalled: Boolean(clientId) && enabled,
    adUnitConfigured: Boolean(clientId) && Boolean(adSlot) && enabled,
    adSlotId: adSlot || null,
    adsTxtConfigured: Boolean(clientId) && enabled,
    adsTxtUrl: `${siteUrl(env)}/ads.txt`,
    site: new URL(siteUrl(env)).hostname,
    earningStatus: clientId && enabled
      ? "Ad serving depends on Google site review, Auto ads settings, advertiser demand, and valid traffic."
      : enabled
        ? "Add the AdSense publisher ID after creating or selecting the publisher account."
        : "AdSense is intentionally disabled on this host.",
    policy: {
      selfClicksAllowed: false,
      incentivizedClicksAllowed: false,
      paidOrBotTrafficAllowed: false,
    },
  };
}

function renderAdSenseHead(env, path) {
  const clientId = adSenseClientId(env);
  if (!clientId || !adSenseEnabled(env) || !adSenseAllowedPath(path)) return "";
  return `<meta name="google-adsense-account" content="${escapeHtml(clientId)}">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}" crossorigin="anonymous"></script>`;
}

function renderAdSenseUnit(env, path) {
  const clientId = adSenseClientId(env);
  const adSlot = adSenseAdSlot(env);
  if (!clientId || !adSlot || !adSenseEnabled(env) || !adSenseAllowedPath(path)) return "";
  return `<div class="publisher-ad" aria-label="Advertisement">
<p class="publisher-ad-label">Advertisement</p>
<ins class="adsbygoogle"
     style="display:block"
     data-ad-client="${escapeHtml(clientId)}"
     data-ad-slot="${escapeHtml(adSlot)}"
     data-ad-format="auto"
     data-full-width-responsive="true"></ins>
<script>
     (adsbygoogle = window.adsbygoogle || []).push({});
</script>
</div>`;
}

function renderAnalyticsBootstrap(env) {
  const legacyGoogleAdsConversionId = String(env.GOOGLE_ADS_CONVERSION_ID || "").trim();
  const legacyGoogleAdsConversionLabel = String(env.GOOGLE_ADS_CONVERSION_LABEL || "").trim();
  const googleAdsLeadConversionId = String(env.GOOGLE_ADS_LEAD_CONVERSION_ID || legacyGoogleAdsConversionId).trim();
  const googleAdsLeadConversionLabel = String(env.GOOGLE_ADS_LEAD_CONVERSION_LABEL || legacyGoogleAdsConversionLabel).trim();
  const googleAdsPurchaseConversionId = String(env.GOOGLE_ADS_PURCHASE_CONVERSION_ID || "").trim();
  const googleAdsPurchaseConversionLabel = String(env.GOOGLE_ADS_PURCHASE_CONVERSION_LABEL || "").trim();
  const config = {
    siteUrl: siteUrl(env),
    siteVariant: isAgentIdSite(env) ? "agentid_services" : "gptmarketplus",
    canonicalHost: new URL(siteUrl(env)).hostname,
    googleTagId: String(env.GOOGLE_TAG_ID || "").trim(),
    googleAnalyticsId: String(env.GOOGLE_ANALYTICS_ID || "").trim(),
    googleAdsConversionSendTo: {
      generate_lead: googleAdsLeadConversionId && googleAdsLeadConversionLabel
        ? `${googleAdsLeadConversionId}/${googleAdsLeadConversionLabel}`
        : "",
      purchase: googleAdsPurchaseConversionId && googleAdsPurchaseConversionLabel
        ? `${googleAdsPurchaseConversionId}/${googleAdsPurchaseConversionLabel}`
        : "",
    },
    metaPixelId: String(env.META_PIXEL_ID || "").trim(),
    linkedInInsightId: String(env.LINKEDIN_INSIGHT_ID || "").trim(),
    posthogKey: String(env.POSTHOG_API_KEY || "").trim(),
    posthogHost: String(env.POSTHOG_HOST || "").trim(),
  };

  return `
    <script>
      window.__agentidAnalyticsConfig = ${JSON.stringify(config)};
      window.__agentidSessionId = (function() {
        const sessionKey = "agentid.session.v1";
        try {
          let sessionId = sessionStorage.getItem(sessionKey) || "";
          if (!sessionId) {
            sessionId = crypto.randomUUID();
            sessionStorage.setItem(sessionKey, sessionId);
          }
          return sessionId;
        } catch {
          return crypto.randomUUID();
        }
      })();
      window.__agentidAttribution = (function() {
        const storageKey = "agentid.attribution.v1";
        const search = new URLSearchParams(location.search);
        const incoming = {
          landing_page: location.pathname + location.search,
          landing_host: location.hostname,
          landing_origin: location.origin,
          site_variant: window.__agentidAnalyticsConfig.siteVariant,
          page_referrer: document.referrer || "",
          utm_source: search.get("utm_source") || "",
          utm_medium: search.get("utm_medium") || "",
          utm_campaign: search.get("utm_campaign") || "",
          utm_content: search.get("utm_content") || "",
          utm_term: search.get("utm_term") || "",
          source: search.get("source") || "",
          traffic_type: window.__agentidTrafficType || "",
        };
        const hasCampaign = Boolean(incoming.utm_source || incoming.utm_medium || incoming.utm_campaign);
        let stored = null;
        try {
          stored = JSON.parse(sessionStorage.getItem(storageKey) || "null");
          if (!stored || hasCampaign) {
            stored = incoming;
            sessionStorage.setItem(storageKey, JSON.stringify(stored));
          }
        } catch {
          stored = incoming;
        }
        const attribution = stored || incoming;
        if (incoming.source) attribution.source = incoming.source;
        return attribution;
      })();
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({
        event: "agentid_attribution_ready",
        agentid_session_id: window.__agentidSessionId,
        site_variant: window.__agentidAnalyticsConfig.siteVariant,
        page_hostname: location.hostname,
      }, window.__agentidAttribution));
      window.__agentidGoogleAdsConversionKeys = new Set();
      window.agentidTrackGoogleAdsConversion = function(eventName, properties) {
        const sendTo = window.__agentidAnalyticsConfig.googleAdsConversionSendTo[eventName] || "";
        if (!sendTo || !["generate_lead", "purchase"].includes(eventName)) return false;
        const eventProperties = Object.assign({}, properties || {});
        const transactionId = String(eventProperties.transaction_id || eventProperties.lead_id || "").trim();
        const conversionKey = [sendTo, eventName, transactionId].join("|");
        if (transactionId && window.__agentidGoogleAdsConversionKeys.has(conversionKey)) return false;
        if (transactionId) window.__agentidGoogleAdsConversionKeys.add(conversionKey);
        const conversionProperties = Object.assign({
          send_to: sendTo,
          value: typeof eventProperties.value === "number" ? eventProperties.value : 1,
          currency: eventProperties.currency || "USD",
        }, eventProperties);
        if (window.__agentidAnalyticsConfig.googleTagId.startsWith("GTM-")) {
          window.dataLayer = window.dataLayer || [];
          window.dataLayer.push(Object.assign({
            event: "google_ads_" + eventName,
            google_ads_destination: sendTo,
          }, conversionProperties));
        } else if (typeof window.gtag === "function") {
          window.gtag("event", "conversion", conversionProperties);
        }
        return true;
      };
      window.__agentidOutcomeEventKeys = new Set();
      window.__agentidOutcomeEventSeen = function(eventName, properties) {
        if (!["generate_lead", "purchase"].includes(eventName)) return false;
        const eventId = String(properties?.transaction_id || properties?.lead_id || "").trim();
        if (!eventId) return false;
        const key = [eventName, eventId].join("|");
        if (window.__agentidOutcomeEventKeys.has(key)) return true;
        try {
          const storageKey = "agentid.outcome." + key;
          if (sessionStorage.getItem(storageKey)) return true;
          sessionStorage.setItem(storageKey, "1");
        } catch {}
        window.__agentidOutcomeEventKeys.add(key);
        return false;
      };
      window.agentidTrackEvent = async function(eventName, properties) {
        const eventProperties = Object.assign({
          agentid_session_id: window.__agentidSessionId,
          site_variant: window.__agentidAnalyticsConfig.siteVariant,
          page_hostname: location.hostname,
          page_origin: location.origin,
          page_title: document.title,
        }, window.__agentidAttribution || {}, properties || {});
        if (window.__agentidOutcomeEventSeen(eventName, eventProperties)) return false;
        const payload = {
          eventName,
          sourcePage: location.pathname + location.search,
          sessionId: window.__agentidSessionId,
          properties: eventProperties,
        };
        try {
          if (window.dataLayer && !Array.isArray(eventProperties.items)) {
            window.dataLayer.push(Object.assign({ event: eventName }, eventProperties));
          } else if (Array.isArray(eventProperties.items) && window.__agentidAnalyticsConfig.googleTagId.startsWith("GTM-")) {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({ ecommerce: null });
            const { items, value, currency } = eventProperties;
            window.dataLayer.push(Object.assign({ event: eventName, ecommerce: { items, value, currency } }, eventProperties));
          }
          if (!window.__agentidAnalyticsConfig.googleTagId.startsWith("GTM-")
              && window.__agentidAnalyticsConfig.googleAnalyticsId
              && typeof window.gtag === "function") {
            window.gtag("event", eventName, eventProperties);
          }
          window.agentidTrackGoogleAdsConversion(eventName, eventProperties);
          await fetch("/api/events", {
            method: "POST",
            headers: { "content-type": "application/json" },
            keepalive: true,
            body: JSON.stringify(payload),
          });
          return true;
        } catch (error) {
          console.debug("agentid analytics", error);
          return false;
        }
      };

      function trackScrollDepth() {
        const checkpoints = [25, 50, 75, 90];
        const seen = new Set();
        function evaluate() {
          const doc = document.documentElement;
          const max = Math.max(1, doc.scrollHeight - window.innerHeight);
          const depth = Math.round((window.scrollY / max) * 100);
          checkpoints.forEach((point) => {
            if (depth >= point && !seen.has(point)) {
              seen.add(point);
              window.agentidTrackEvent("scroll_depth", {
                value: point,
                percent_scrolled: point,
                scroll_threshold: point,
                page_path: location.pathname,
              });
            }
          });
        }
        let evaluationPending = false;
        function scheduleEvaluation() {
          if (evaluationPending) return;
          evaluationPending = true;
          requestAnimationFrame(() => {
            setTimeout(() => {
              evaluationPending = false;
              evaluate();
            }, 0);
          });
        }
        window.addEventListener("scroll", scheduleEvaluation, { passive: true });
        scheduleEvaluation();
      }

      function trackFaqOpen() {
        document.querySelectorAll("details[data-track-faq]").forEach((node) => {
          node.addEventListener("toggle", () => {
            if (node.open) {
              window.agentidTrackEvent("faq_open", { question: node.querySelector("summary")?.textContent || "" });
            }
          });
        });
      }

      function trackClicks() {
        document.addEventListener("click", (event) => {
          const target = event.target.closest("[data-track-event],a[href^='tel:'],a[href^='mailto:']");
          if (!target) return;
          if (target.matches("a[href^='tel:']")) {
            window.agentidTrackEvent("phone_click", { href: target.getAttribute("href") || "" });
            return;
          }
          if (target.matches("a[href^='mailto:']")) {
            window.agentidTrackEvent("email_click", { href: target.getAttribute("href") || "" });
            return;
          }
          const eventName = target.getAttribute("data-track-event");
          if (eventName) {
            const trackingRegion = target.closest("[data-conversion-bridge],section,nav,footer");
            window.agentidTrackEvent(eventName, {
              label: target.getAttribute("data-track-label") || target.textContent.trim(),
              href: target.getAttribute("href") || "",
              cta_location: trackingRegion?.getAttribute("data-conversion-bridge")
                || trackingRegion?.id
                || String(trackingRegion?.className || "").split(/\\s+/).filter(Boolean).slice(0, 2).join("_")
                || "page",
            });
          }
        });

        document.querySelectorAll("[data-sponsor-placement]").forEach((placement) => {
          let recorded = false;
          const recordImpression = () => {
            if (recorded) return;
            recorded = true;
            window.agentidTrackEvent("sponsor_impression", {
              sponsorId: placement.getAttribute("data-sponsor-placement") || "",
            });
          };
          if (!("IntersectionObserver" in window)) {
            recordImpression();
            return;
          }
          const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
              recordImpression();
              observer.disconnect();
            }
          }, { threshold: [0.5] });
          observer.observe(placement);
        });
      }

      function trackEngagedVisit() {
        let interactionSeen = false;
        let timeThresholdReached = false;
        let recorded = false;
        const maybeRecord = () => {
          if (recorded || !interactionSeen || !timeThresholdReached || document.visibilityState !== "visible") return;
          recorded = true;
          window.agentidTrackEvent("engaged_visit", {
            page_path: location.pathname,
            engagement_seconds: 10,
            engagement_signal: "time_and_interaction",
          });
        };
        const recordInteraction = () => {
          interactionSeen = true;
          maybeRecord();
        };
        window.addEventListener("scroll", recordInteraction, { passive: true, once: true });
        window.addEventListener("pointerdown", recordInteraction, { passive: true, once: true });
        window.addEventListener("keydown", recordInteraction, { once: true });
        setTimeout(() => {
          timeThresholdReached = true;
          maybeRecord();
        }, 10000);
      }

      document.addEventListener("DOMContentLoaded", () => {
        window.agentidTrackEvent("site_view", { page_path: location.pathname });
        trackScrollDepth();
        trackFaqOpen();
        trackClicks();
        trackEngagedVisit();
      });
    </script>`;
}

function renderChatBootstrap(env) {
  return `
    <script>
      (function() {
        const storageKey = "agentid.chat.v1";
        const page = location.pathname;
        const sourcePage = location.pathname + location.search;
        const isPricingPage = page === "/pricing";
        const greeting = isPricingPage
          ? "How can I help? Tell me what you need to automate and I’ll point you to the best-fit plan."
          : ${JSON.stringify(CHAT_GREET)};
        let state = loadState();
        let mounted = false;
        let root;
        let input;
        let sendButton;
        let cta;
        let summary;
        let badge;
        let openTimer = null;
        let nudge;
        let chatOpenTracked = false;

        function esc(value) {
          return String(value || "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char]);
        }

        function loadState() {
          try {
            return JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
          } catch {
            return {};
          }
        }

        function saveState(next) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(next));
          } catch {}
        }

        function ensureConversation() {
          if (!state.conversationId) {
            state.conversationId = crypto.randomUUID();
            state.messages = [];
            state.step = state.step || 0;
          }
          state.sourcePage = sourcePage;
          saveState(state);
          return state.conversationId;
        }

        function renderMessages() {
          const list = root.querySelector(".agentid-chat-list");
          if (!list) return;
          list.innerHTML = (state.messages || []).map((item) => {
            const sources = Array.isArray(item.meta && item.meta.sources)
              ? item.meta.sources.filter((source) => source && source.uri).slice(0, 3)
              : [];
            const sourceHtml = sources.length
              ? '<div class="chat-sources"><span>Sources:</span> ' + sources.map((source) => {
                return '<a href="' + esc(source.uri) + '" target="_blank" rel="noopener noreferrer">' + esc(source.title || source.uri) + '</a>';
              }).join(" · ") + '</div>'
              : "";
            return '<div class="chat-line ' + esc(item.role) + '"><div class="chat-bubble"><div>' + esc(item.text) + '</div>' + sourceHtml + '</div></div>';
          }).join("");
          requestAnimationFrame(() => {
            list.scrollTop = list.scrollHeight;
          });
        }

        function appendMessage(role, text, meta) {
          state.messages = state.messages || [];
          state.messages.push({ role, text, meta: meta || {}, at: new Date().toISOString() });
          saveState(state);
          renderMessages();
        }

        function quickReplies(items) {
          const box = root.querySelector(".agentid-chat-actions");
          if (!box) return;
          box.innerHTML = (items || []).map((item) => {
            return '<button type="button" class="chat-chip" data-value="' + esc(item.value) + '">' + esc(item.label) + '</button>';
          }).join("");
          box.querySelectorAll("button").forEach((button) => {
            button.addEventListener("click", () => {
              input.value = button.dataset.value || button.textContent.trim();
              sendMessage();
            });
          });
        }

        function openWidget(force, trigger) {
          const wasOpen = root.classList.contains("open");
          if (wasOpen && !force) return;
          root.classList.add("open");
          root.classList.remove("prompting");
          state.dismissed = false;
          saveState(state);
          if (!wasOpen && !chatOpenTracked) {
            chatOpenTracked = true;
            window.agentidTrackEvent && window.agentidTrackEvent("chat_open", {
              page_path: page,
              chat_trigger: trigger || "widget",
            });
          }
        }

        function closeWidget() {
          root.classList.remove("open");
          root.classList.remove("prompting");
          state.dismissed = true;
          saveState(state);
        }

        async function sendMessage() {
          const message = input.value.trim();
          if (!message) return;
          input.value = "";
          ensureConversation();
          appendMessage("user", message);
          sendButton.disabled = true;
          try {
            const response = await fetch("/api/chat", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                conversationId: state.conversationId,
                sourcePage,
                message,
                state,
              }),
            });
            const result = await response.json();
            if (result.state) {
              state = Object.assign(state, result.state);
              saveState(state);
            }
            appendMessage("assistant", result.reply || "Thanks. I’ll help with that.", {
              grounded: Boolean(result.grounded),
              sources: result.sources || [],
            });
            quickReplies(result.quickReplies || []);
            if (result.cta && result.cta.href) {
              cta.href = result.cta.href;
              cta.textContent = result.cta.label || "Book My Free AI Strategy Call";
              cta.style.display = "inline-flex";
            }
            if (result.summary) {
              summary.textContent = result.summary;
            }
            if (result.leadTag) {
              badge.textContent = result.leadTag;
              badge.className = "lead-badge " + String(result.leadTag).toLowerCase();
            }
            if (window.agentidTrackEvent) {
              window.agentidTrackEvent("conversation_started", { conversationId: state.conversationId, pagePath: page });
              if (result.leadCaptured) {
                const leadProperties = {
                  leadTag: result.leadTag || "",
                  package: result.recommendedPackage || "",
                  transaction_id: result.leadId || state.conversationId || "",
                  value: 1,
                  currency: "USD",
                };
                window.agentidTrackEvent("lead_captured", leadProperties);
                window.agentidTrackEvent("generate_lead", leadProperties);
              }
            }
          } catch (error) {
            appendMessage("assistant", "I’m having trouble reaching the server. Please try again or use the contact form.");
          } finally {
            sendButton.disabled = false;
            input.focus();
          }
        }

        function initializeWidget() {
          if (mounted) return;
          mounted = true;
          document.body.insertAdjacentHTML("beforeend", [
            '<div class="agentid-chat" aria-live="polite">',
            '  <button class="agentid-chat-nudge" type="button">How can I help you choose the right plan?</button>',
            '  <button class="agentid-chat-fab" type="button">' + (isPricingPage ? 'Ask about pricing' : 'Ask AI Agent') + '</button>',
            '  <section class="agentid-chat-panel" aria-label="GPTMarketPlus assistant">',
            '    <header>',
            '      <div>',
            '        <strong>GPTMarketPlus assistant</strong>',
            '        <span class="lead-badge">AI assistant</span>',
            '      </div>',
            '      <button type="button" class="chat-close" aria-label="Close chat">×</button>',
            '    </header>',
            '    <div class="agentid-chat-list"></div>',
            '    <div class="agentid-chat-actions"></div>',
            '    <div class="agentid-chat-summary">',
            '      <span class="summary-label">Lead summary</span>',
            '      <p class="summary-text"></p>',
            '    </div>',
            '    <div class="agentid-chat-footer">',
            '      <input id="agentid-chat-message" name="message" type="text" class="chat-input" placeholder="Reply here" aria-label="Type your message" autocomplete="off">',
            '      <button type="button" class="chat-send">Send</button>',
            '    </div>',
            '    <div class="agentid-chat-ctas">',
            '      <a class="button-primary" href="/ai-agent-launch-kit?source=chat" data-track-event="product_view" data-track-label="Chat Launch Kit CTA">Build My $29 Starter System</a>',
            '      <a class="button-secondary" href="/book-a-consultation?source=chat" data-track-event="cta_click" data-track-label="Chat Strategy Call CTA">Book My Free AI Strategy Call</a>',
            '    </div>',
            '  </section>',
            '</div>'
          ].join(""));

          root = document.querySelector(".agentid-chat");
          input = root.querySelector(".chat-input");
          sendButton = root.querySelector(".chat-send");
          cta = root.querySelector(".button-primary");
          summary = root.querySelector(".summary-text");
          badge = root.querySelector(".lead-badge");
          nudge = root.querySelector(".agentid-chat-nudge");

          if (state.messages && state.messages.length) {
            renderMessages();
          } else {
            state.messages = [{ role: "assistant", text: greeting }];
            saveState(state);
            renderMessages();
          }

          root.querySelector(".agentid-chat-fab").addEventListener("click", () => {
            if (root.classList.contains("open")) {
              closeWidget();
            } else {
              openWidget(true, "floating_button");
            }
          });
          nudge.addEventListener("click", () => openWidget(true, "pricing_prompt"));
          root.querySelector(".chat-close").addEventListener("click", closeWidget);
          sendButton.addEventListener("click", sendMessage);
          input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              sendMessage();
            }
          });
          document.querySelectorAll("[data-open-agent-chat]").forEach((button) => {
            button.addEventListener("click", () => openWidget(true, "page_cta"));
          });
        }

        document.addEventListener("DOMContentLoaded", () => {
          initializeWidget();
          if (isPricingPage && !state.dismissed) {
            openTimer = setTimeout(() => {
              root.classList.add("prompting");
              window.agentidTrackEvent && window.agentidTrackEvent("chat_prompt_view", {
                page_path: page,
                prompt_variant: "pricing_help_v1",
              });
            }, 2800);
          }
        });

        window.addEventListener("beforeunload", () => {
          saveState(state);
          if (openTimer) clearTimeout(openTimer);
        });
      })();
    </script>`;
}

function renderFormsBootstrap(env) {
  return `
    <script>
      (function() {
        function esc(value) {
          return String(value || "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char]);
        }

        function leadFormType(form) {
          const explicitType = String(form.dataset.formType || "").trim();
          if (explicitType) return explicitType;
          const endpoint = String(form.getAttribute("data-endpoint") || "");
          if (endpoint === "/api/book-consultation") return "consultation";
          if (endpoint === "/api/contact") return "contact";
          if (endpoint === "/api/lead-magnet") return "lead_magnet";
          return "";
        }

        function isLeadForm(form) {
          return Boolean(leadFormType(form));
        }

        function recordFormStart(form) {
          if (!isLeadForm(form) || form.dataset.formStartRecorded === "1") return;
          form.dataset.formStartRecorded = "1";
          const formType = leadFormType(form);
          const properties = Object.assign({
            form_id: form.id || "lead_form",
            form_name: form.id || formType,
            form_type: formType,
            page_hostname: location.hostname,
          }, window.__agentidAttribution || {});
          if (typeof window.agentidTrackEvent === "function") {
            window.agentidTrackEvent("form_start", properties);
            return;
          }
          fetch("/api/events", {
            method: "POST",
            headers: { "content-type": "application/json" },
            keepalive: true,
            body: JSON.stringify({
              eventName: "form_start",
              sourcePage: location.pathname + location.search,
              sessionId: window.__agentidSessionId || "",
              properties,
            }),
          }).catch(() => {});
        }

        async function submitForm(form) {
          const endpoint = form.getAttribute("data-endpoint");
          const status = form.querySelector(".form-status");
          const button = form.querySelector("button[type='submit']");
          if (!endpoint || !button) return;

          const data = new FormData(form);
          const payload = Object.fromEntries(data.entries());
          const formType = leadFormType(form);
          if (isLeadForm(form)) {
            form.dataset.submissionId = form.dataset.submissionId || crypto.randomUUID();
            payload.leadId = form.dataset.submissionId;
          }
          payload.sourcePage = location.pathname + location.search;
          payload.sourceUrl = location.href;
          payload.leadSource = [
            window.__agentidAttribution?.utm_source || "",
            window.__agentidAttribution?.utm_medium || "",
            window.__agentidAttribution?.utm_campaign || "",
          ].filter(Boolean).join(" / ");
          payload.attribution = Object.assign({}, window.__agentidAttribution || {}, {
            page_hostname: location.hostname,
            traffic_type: window.__agentidTrafficType || "",
          });

          if (String(payload.websiteCheck || "").trim()) {
            if (status) status.textContent = "Submission blocked.";
            return;
          }
          delete payload.websiteCheck;

          const ecommerceItemId = String(form.dataset.ecommerceItemId || "").trim();
          if (ecommerceItemId && window.agentidTrackEvent) {
            const price = Number(form.dataset.ecommerceItemPrice || 0);
            const currency = String(form.dataset.ecommerceCurrency || "USD").toUpperCase();
            form.dataset.checkoutAttemptId = crypto.randomUUID();
            window.agentidTrackEvent("add_to_cart", {
              value: price,
              currency,
              items: [{
                item_id: ecommerceItemId,
                item_name: form.dataset.ecommerceItemName || ecommerceItemId,
                item_category: form.dataset.ecommerceItemCategory || "",
                price,
                quantity: 1,
              }],
            });
            window.agentidTrackEvent("checkout_click", {
              product_id: ecommerceItemId,
              source_page: location.pathname,
              checkout_attempt_id: form.dataset.checkoutAttemptId,
            });
          }

          button.disabled = true;
          if (status) status.textContent = "Sending...";
          let responseStatus = 0;
          try {
            const response = await fetch(endpoint, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(payload),
            });
            responseStatus = response.status;
            const result = await response.json();
            if (!response.ok || result.ok === false) {
              throw new Error(result.error || "Submission failed");
            }
            if (status) {
              status.textContent = result.message || result.summary || "Received. We’ll follow up with the next step.";
              const nextStep = result.nextStep;
              if (nextStep && nextStep.url && nextStep.label) {
                try {
                  const nextUrl = new URL(String(nextStep.url), location.origin);
                  if (nextUrl.origin === location.origin && ["http:", "https:"].includes(nextUrl.protocol)) {
                    const separator = document.createTextNode(" ");
                    const link = document.createElement("a");
                    link.className = "button-secondary form-status-action";
                    link.href = nextUrl.toString();
                    link.textContent = String(nextStep.label);
                    status.append(separator, link);
                  }
                } catch {}
              }
            }
            if (result.customerBlueprintHtml && form.dataset.previewTarget) {
              const preview = document.querySelector(form.dataset.previewTarget);
              if (preview) preview.innerHTML = result.customerBlueprintHtml;
            }
            if (result.internalBlueprintJson && form.dataset.internalTarget) {
              const target = document.querySelector(form.dataset.internalTarget);
              if (target) target.textContent = JSON.stringify(result.internalBlueprintJson, null, 2);
            }
            if (result.dashboardUrl && form.dataset.dashboardTarget) {
              const target = document.querySelector(form.dataset.dashboardTarget);
              if (target) target.innerHTML = '<a class="button-primary" href="' + esc(result.dashboardUrl) + '">Open Customer Dashboard</a>';
            }
            if (result.followUpSequence && form.dataset.sequenceTarget) {
              const target = document.querySelector(form.dataset.sequenceTarget);
              if (target) {
                target.innerHTML = result.followUpSequence.map((item) => '<article class="sequence-card"><strong>Step ' + esc(item.step) + '</strong><h4>' + esc(item.subject) + '</h4><p>' + esc(item.body) + '</p></article>').join("");
              }
            }
            if (result.checkoutUrl) {
              if (window.agentidTrackEvent) {
                const amount = Number(result.product?.amount || 0) / 100;
                const currency = String(result.product?.currency || "USD").toUpperCase();
                window.agentidTrackEvent("begin_checkout", {
                  value: amount,
                  currency,
                  payment_provider: result.provider || "paypal",
                  checkout_id: result.orderId || "",
                  checkout_attempt_id: form.dataset.checkoutAttemptId || "",
                  items: [{
                    item_id: result.product?.id || payload.productId || payload.packageId || "",
                    item_name: result.product?.name || result.product?.id || "Purchase",
                    item_category: form.dataset.ecommerceItemCategory || "",
                    price: amount,
                    quantity: 1,
                  }],
                });
              }
              window.location.href = result.checkoutUrl;
              return;
            }
            if (window.agentidTrackEvent) {
              const trackedEvent = result.trackEvent || "lead_captured";
              const eventProperties = {
                leadTag: result.leadTag || "",
                package: result.recommendedPackage || "",
                sourcePage: location.pathname,
                transaction_id: result.leadId || "",
              };
              if (!result.deduplicated) window.agentidTrackEvent(trackedEvent, eventProperties);
              if (!result.deduplicated && ["contact_submit", "booking_submit", "scope_request_submit"].includes(trackedEvent)) {
                window.agentidTrackEvent("generate_lead", Object.assign({
                  value: 1,
                  currency: "USD",
                  lead_id: result.leadId || "",
                  lead_source: window.__agentidAttribution?.utm_source || "direct",
                  lead_type: trackedEvent === "booking_submit" ? "consultation" : trackedEvent === "scope_request_submit" ? "software_build_scope" : "contact_request",
                  form_name: form.id || formType || "lead_form",
                }, eventProperties));
              }
            }
            form.reset();
            delete form.dataset.submissionId;
            delete form.dataset.formStartRecorded;
          } catch (error) {
            if (ecommerceItemId && typeof window.agentidTrackEvent === "function") {
              window.agentidTrackEvent("checkout_error", {
                product_id: ecommerceItemId,
                source_page: location.pathname,
                checkout_attempt_id: form.dataset.checkoutAttemptId || "",
                error_type: responseStatus ? "server_response" : "network_or_client",
                error_status: responseStatus || 0,
              });
            }
            if (status) status.textContent = error.message || "Submission failed.";
          } finally {
            button.disabled = false;
            if (window.turnstile && typeof window.turnstile.reset === "function") {
              window.turnstile.reset();
            }
          }
        }

        document.addEventListener("DOMContentLoaded", () => {
          document.querySelectorAll("form[data-agentid-form]").forEach((form) => {
            if (isLeadForm(form)) {
              form.addEventListener("focusin", () => recordFormStart(form));
              form.addEventListener("change", () => recordFormStart(form));
            }
            form.addEventListener("submit", (event) => {
              event.preventDefault();
              submitForm(form);
            });
          });
        });
      })();
    </script>`;
}

const AGENTID_PRIVATE_PATHS = new Set([
  "/dropshipping-agent-team/workspace",
  "/agent-team/workspace",
  "/onboarding",
  "/customer-dashboard",
  "/admin-dashboard",
]);
const AGENTID_NON_INDEXABLE_PATHS = new Set([
  "/agents",
  "/agents/playbook",
  "/social",
  "/playbook",
  "/submission-status",
  "/software-builds",
  "/sponsor",
  "/advertise",
  "/ad-network",
]);

function isAgentIdPrivatePath(pathname) {
  return AGENTID_PRIVATE_PATHS.has(normalizePath(pathname));
}

function safeJsonParse(value, fallback = null) {
  if (value == null || value === "") return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function formatDateTime(value) {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return cleanText(value, 80);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatDateShort(value) {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return cleanText(value, 80);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatPercent(value) {
  return `${Math.max(0, Math.min(100, Number(value || 0)))}%`;
}

function formatMoney(value) {
  return moneyWithCents(Number(value || 0));
}

function pageEntriesForSitemap(env) {
  const pages = [
    ...AGENTID_PUBLIC_PAGES,
    { path: "/ai-marketing-automation", title: "AI Marketing Automation for Small Business", description: "AI marketing automation for lead capture, qualification, follow-up, sales handoff, and measurable results, with a $29 Launch Kit path for one bounded workflow." },
    { path: "/ai-lead-generation", title: "AI Lead Generation System", description: "Use bounded AI workflows to score leads, queue follow-up, and move qualified demand into sales conversations." },
    { path: "/small-business-ai-tools", title: "Small Business AI Tools", description: "Practical AI tools for local service businesses, consultants, and creators that need useful revenue workflows." },
    { path: "/ai-receptionist-software", title: "AI Receptionist Software Comparison", description: "Compare AI receptionist software by channel, booking, handoff, compliance, resale, and price, then map a bounded first workflow with the $29 Launch Kit." },
    { path: "/chatgpt-marketing", title: "ChatGPT Marketing Agents", description: "Marketing-agent workflows for useful content, SEO, outreach, conversion, and accountable daily execution." },
    { path: "/ai-sales-funnel", title: "AI Sales Funnel Automation", description: "A seven-stage AI sales funnel for demand, qualification, follow-up, human decisions, payment, and verified attribution, with a $29 Launch Kit path." },
    { path: "/agents/", title: "Autonomous Agent Operations", description: "Operational status and capabilities for GPTMarketPlus automation agents." },
    { path: "/agents/playbook", title: "Growth Playbook", description: "Current public growth priorities and transparent agent operating status." },
    { path: "/software-builds", title: "AI Software Builds", description: "Fixed-scope AI software opportunities and implementation options." },
    { path: "/sponsor", title: "Sponsor GPTMarketPlus", description: "Apply for reviewed sponsor visibility across GPTMarketPlus buyer-intent pages." },
    { path: "/advertise", title: "Advertise with GPTMarketPlus", description: "Review sponsor inventory and apply for an approved placement." },
    { path: "/ad-network", title: "GPTMarketPlus Ad Network", description: "Reviewed advertising inventory for relevant AI and business software." },
    { path: "/software-builds/ai-software-opportunity-report", title: "AI Software Opportunity Report", description: "A fixed-scope report for evaluating an AI software opportunity." },
    { path: "/software-builds/lead-response-and-follow-up-automation", title: "Lead Response Automation", description: "A fixed-scope lead response and follow-up automation build." },
    { path: "/software-builds/paid-reporting-dashboard-builder", title: "Paid Reporting Dashboard Builder", description: "A fixed-scope paid reporting dashboard implementation package." },
    { path: "/software-builds/ai-content-operations-planner", title: "AI Content Operations Planner", description: "A fixed-scope AI content operations planning package." },
    { path: "/software-builds/internal-workflow-automation-console", title: "Internal Workflow Automation Console", description: "A fixed-scope internal workflow automation package." },
    { path: "/software-builds/public-data-monitor-and-alert-service", title: "Public Data Monitor and Alert Service", description: "A fixed-scope public data monitoring and alerting package." },
  ];
  const seen = new Set();
  return pages.filter((page) => {
    const path = normalizePath(page.path);
    const nonIndexable = isAgentIdSite(env)
      && (AGENTID_NON_INDEXABLE_PATHS.has(path)
        || AGENTID_THIN_TRAFFIC_REDIRECTS.has(path)
        || path.startsWith("/software-builds/"));
    return !isAgentIdPrivatePath(path) && !nonIndexable && !seen.has(page.path) && seen.add(page.path);
  });
}

export function agentIdPublicPageEntries(env = {}) {
  return pageEntriesForSitemap(env).map((page) => ({ ...page }));
}

export function agentIdIndexablePaths(env = {}) {
  return agentIdPublicPageEntries(env).map((page) => page.path);
}

function scopedKvKey(env, key) {
  const scope = String(env.STORAGE_SCOPE || "agentid.services").trim().toLowerCase();
  return scope ? `${scope}:${key}` : key;
}

async function verifiedPaypalOrder(env, orderId, accessToken) {
  const normalizedOrderId = cleanText(orderId || "", 80);
  const normalizedAccessToken = cleanText(accessToken || "", 180);
  if (!env.GMP_KV || !normalizedOrderId || !normalizedAccessToken) return null;
  const order = await env.GMP_KV.get(scopedKvKey(env, `paypal:order:${normalizedOrderId}`), "json");
  if (!order || order.status !== "COMPLETED" || !(await timingSafeStringEqual(normalizedAccessToken, order.accessToken))) {
    return null;
  }
  return order;
}

async function verifyOnboardingAccess(env, context = {}) {
  const dashboardToken = cleanText(context.dashboardToken || context.token || "", 180);
  const paypalOrderId = cleanText(context.paypalOrderId || context.orderId || "", 80);
  const paypalAccessToken = cleanText(context.paypalAccessToken || context.accessToken || "", 180);

  if (dashboardToken) {
    const purchase = await dbGetPurchaseByToken(env, dashboardToken);
    if (purchase?.status === "paid") {
      return {
        ok: true,
        provider: "customer_token",
        purchase,
        purchaseId: purchase.id,
        packageName: purchase.package_name,
        dashboardToken: purchase.dashboard_token,
      };
    }
  }

  const paypalOrder = await verifiedPaypalOrder(env, paypalOrderId, paypalAccessToken);
  if (paypalOrder) {
    return {
      ok: true,
      provider: "paypal",
      paypalOrder,
      purchaseId: "",
      packageName: paypalOrder.productName || paypalOrder.packageTier,
      dashboardToken: paypalOrder.accessToken,
      paypalOrderId,
      paypalAccessToken,
    };
  }

  return { ok: false };
}

async function resolveCustomerWorkspace(env, context = {}) {
  const token = cleanText(context.token || "", 120);

  let lead = null;
  let purchase = null;
  let onboarding = null;

  if (token) {
    lead = await dbGetLeadByToken(env, token);
    purchase = await dbGetPurchaseByToken(env, token);
    onboarding = await dbGetOnboardingByToken(env, token);
  }

  if (!lead && purchase?.lead_id) {
    lead = await dbGetLeadById(env, purchase.lead_id);
  }

  if (!lead && purchase?.customer_email) {
    lead = await queryD1First(env, "SELECT * FROM agentid_leads WHERE email = ? ORDER BY datetime(created_at) DESC LIMIT 1", [purchase.customer_email]);
  }

  if (!onboarding) {
    onboarding = lead?.id ? await dbGetOnboardingByLead(env, lead.id) : null;
  }

  if (!onboarding && purchase?.id) {
    onboarding = await dbGetOnboardingByPurchase(env, purchase.id);
  }

  const workspaceToken = token || lead?.dashboard_token || purchase?.dashboard_token || onboarding?.dashboard_token || "";
  const packageName = onboarding?.package_tier || purchase?.package_name || lead?.recommended_package || "Starter Agent";
  const agentType = onboarding?.recommended_agent_type || lead?.recommended_agent_type || recommendedAgentTypeForPackage(lead?.business_type || "", packageName, lead?.desired_automation || lead?.pain_point || "");
  const stage = onboarding?.build_status_stage || purchase?.fulfillment_status || lead?.crm_stage || defaultLeadStage(lead?.lead_status || "COLD");

  return {
    token: workspaceToken,
    lead,
    purchase,
    onboarding,
    packageName,
    agentType,
    stage,
  };
}

const STYLES = `
:root {
  color-scheme: dark;
  --bg: #050b14;
  --bg-alt: #07111d;
  --surface: rgba(8, 18, 31, 0.86);
  --surface-2: rgba(13, 26, 43, 0.92);
  --line: rgba(127, 205, 255, 0.16);
  --line-strong: rgba(127, 205, 255, 0.28);
  --text: #eef6ff;
  --muted: #9cb3cc;
  --muted-2: #7f96b3;
  --accent: #71d6ff;
  --accent-2: #5da0ff;
  --success: #6df0c6;
  --warning: #f3c46f;
  --danger: #ff7e8d;
  --shadow: 0 24px 80px rgba(0, 0, 0, 0.38);
  --radius-xl: 28px;
  --radius-lg: 20px;
  --radius-md: 16px;
  --radius-sm: 12px;
  --content-width: 1180px;
  font-family: "Segoe UI Variable", "Avenir Next", "Helvetica Neue", Arial, sans-serif;
}

* {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
}

body {
  margin: 0;
  min-height: 100vh;
  color: var(--text);
  background:
    radial-gradient(circle at top left, rgba(97, 168, 255, 0.18), transparent 36%),
    radial-gradient(circle at 85% 10%, rgba(88, 217, 255, 0.14), transparent 24%),
    radial-gradient(circle at 50% 0%, rgba(50, 93, 190, 0.16), transparent 40%),
    linear-gradient(180deg, #040914 0%, #060d18 40%, #050b14 100%);
  font-size: 16px;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

body::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(rgba(255, 255, 255, 0.015), rgba(255, 255, 255, 0.015)),
    radial-gradient(circle at 20% 20%, rgba(117, 217, 255, 0.04), transparent 0 24%),
    radial-gradient(circle at 80% 20%, rgba(117, 217, 255, 0.035), transparent 0 20%);
  opacity: 0.8;
}

a {
  color: inherit;
  text-decoration: none;
}

a:focus-visible,
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
summary:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 4px;
}

img,
svg,
iframe {
  max-width: 100%;
}

button,
input,
select,
textarea {
  font: inherit;
}

main {
  width: min(var(--content-width), calc(100% - 32px));
  margin: 0 auto;
  padding: 28px 0 80px;
  position: relative;
  z-index: 1;
}

.site-nav {
  width: min(var(--content-width), calc(100% - 24px));
  margin: 16px auto 0;
  padding: 16px 18px;
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
  border: 1px solid var(--line);
  border-radius: calc(var(--radius-xl) + 4px);
  background: rgba(6, 14, 24, 0.76);
  backdrop-filter: blur(20px);
  box-shadow: var(--shadow);
  position: sticky;
  top: 12px;
  z-index: 30;
}

.nav-brand {
  display: grid;
  gap: 4px;
  min-width: 158px;
}

.brand-mark {
  font-size: 1.05rem;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.brand-sub {
  color: var(--muted);
  font-size: 0.74rem;
}

.nav-links {
  display: flex;
  flex: 1;
  gap: 2px;
  flex-wrap: nowrap;
  justify-content: center;
}

.nav-links a {
  padding: 9px 9px;
  border-radius: 999px;
  color: var(--muted);
  border: 1px solid transparent;
  font-size: 0.88rem;
  white-space: nowrap;
  transition: transform 180ms ease, background 180ms ease, color 180ms ease, border-color 180ms ease;
}

.nav-links a:hover,
.nav-links a.active {
  color: var(--text);
  background: rgba(97, 168, 255, 0.11);
  border-color: rgba(127, 205, 255, 0.22);
  transform: translateY(-1px);
}

.nav-cta,
.button-primary,
.button-secondary,
.nav-links a.active {
  white-space: nowrap;
}

.nav-cta,
.button-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px 18px;
  border-radius: 999px;
  border: 1px solid rgba(112, 214, 255, 0.36);
  background: linear-gradient(135deg, rgba(97, 168, 255, 0.98), rgba(90, 240, 198, 0.9));
  color: #04111e;
  font-weight: 800;
  box-shadow: 0 14px 30px rgba(63, 153, 255, 0.24);
  transition: transform 180ms ease, box-shadow 180ms ease, filter 180ms ease;
}

.nav-cta {
  padding: 11px 14px;
  font-size: 0.9rem;
}

.nav-cta:hover,
.button-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 18px 40px rgba(63, 153, 255, 0.28);
  filter: brightness(1.03);
}

.button-secondary,
.card-link,
.lookup-form button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 18px;
  border-radius: 999px;
  border: 1px solid rgba(127, 205, 255, 0.22);
  background: rgba(10, 20, 34, 0.74);
  color: var(--text);
  font-weight: 700;
  transition: transform 180ms ease, border-color 180ms ease, background 180ms ease;
}

.button-secondary:hover,
.card-link:hover,
.lookup-form button:hover {
  transform: translateY(-1px);
  border-color: rgba(127, 205, 255, 0.4);
  background: rgba(18, 33, 52, 0.84);
}

.hero,
.page-hero,
.split-section,
.dashboard-shell,
.faq-list,
.pricing-grid,
.support-grid,
.deposit-grid,
.card-grid,
.hero-visual,
.lead-form,
.selector-card {
  animation: riseIn 420ms ease both;
}

.hero,
.split-section {
  display: grid;
  gap: 28px;
  grid-template-columns: minmax(0, 1.1fr) minmax(320px, 0.9fr);
  align-items: center;
}

.hero {
  min-height: min(680px, calc(100vh - 138px));
  padding: 34px 0 24px;
}

.hero-copy h1,
.section-heading h2,
.page-heading h1,
.page-hero h2,
.blueprint h2,
.dashboard-title h1 {
  margin: 0;
  line-height: 1.02;
  letter-spacing: -0.03em;
}

.hero-copy h1 {
  font-size: clamp(2.65rem, 4.4vw, 4.15rem);
  max-width: 15ch;
}

.hero-lede {
  color: var(--muted);
  font-size: clamp(1.02rem, 2vw, 1.2rem);
  max-width: 62ch;
}

.eyebrow,
.card-kicker,
.summary-label {
  margin: 0 0 10px;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.18em;
  font-size: 0.74rem;
  font-weight: 800;
}

.trust-line,
.section-heading p,
.page-hero p,
.copy-stack p,
.legal-copy p,
.side-note p,
.about-panel p,
.calendar-placeholder p,
.selector-result p,
.info-card p,
.feature-card span,
.stat-card span,
.support-card span,
.blueprint-card p,
.timeline span,
.kv span {
  color: var(--muted);
}

.cta-row,
.button-row,
.dashboard-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.benefit-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
  padding: 0;
  margin: 24px 0 0;
  list-style: none;
}

.benefit-list li,
.checklist li {
  position: relative;
  padding-left: 24px;
}

.benefit-list li::before,
.checklist li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0.55em;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), var(--success));
  box-shadow: 0 0 0 4px rgba(113, 214, 255, 0.08);
}

.hero-visual {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: calc(var(--radius-xl) + 6px);
  background:
    radial-gradient(circle at top right, rgba(97, 168, 255, 0.18), transparent 28%),
    linear-gradient(180deg, rgba(11, 22, 37, 0.94), rgba(6, 13, 24, 0.92));
  box-shadow: var(--shadow);
  backdrop-filter: blur(20px);
  position: relative;
  overflow: hidden;
}

.opportunity-scanner {
  align-self: center;
}

.scanner-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  position: relative;
  z-index: 1;
}

.scanner-heading h2 {
  margin: 0;
  font-size: clamp(1.45rem, 2.2vw, 2rem);
  letter-spacing: -0.025em;
}

.scanner-badge {
  flex: 0 0 auto;
  padding: 7px 10px;
  border: 1px solid rgba(93, 240, 198, 0.28);
  border-radius: 999px;
  background: rgba(93, 240, 198, 0.08);
  color: var(--success);
  font-size: 0.75rem;
  font-weight: 800;
}

.scanner-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 18px;
  position: relative;
  z-index: 1;
}

.scanner-fields label {
  display: grid;
  gap: 7px;
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 700;
}

.scanner-fields input,
.scanner-fields select {
  width: 100%;
  min-height: 46px;
  padding: 11px 12px;
  border: 1px solid rgba(127, 205, 255, 0.2);
  border-radius: 12px;
  outline: none;
  background: rgba(3, 10, 19, 0.74);
  color: var(--text);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.scanner-fields input:focus,
.scanner-fields select:focus {
  border-color: rgba(113, 214, 255, 0.7);
  box-shadow: 0 0 0 3px rgba(113, 214, 255, 0.1);
}

.money-input {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  border: 1px solid rgba(127, 205, 255, 0.2);
  border-radius: 12px;
  background: rgba(3, 10, 19, 0.74);
  overflow: hidden;
}

.money-input > span {
  padding-left: 12px;
  color: var(--accent);
}

.money-input input {
  border: 0;
  background: transparent;
}

.money-input:focus-within {
  border-color: rgba(113, 214, 255, 0.7);
  box-shadow: 0 0 0 3px rgba(113, 214, 255, 0.1);
}

.scanner-submit {
  width: 100%;
  min-height: 48px;
  margin-top: 14px;
  border: 1px solid rgba(112, 214, 255, 0.36);
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(97, 168, 255, 0.98), rgba(90, 240, 198, 0.9));
  color: #04111e;
  font-weight: 850;
  cursor: pointer;
  box-shadow: 0 14px 30px rgba(63, 153, 255, 0.2);
  position: relative;
  z-index: 1;
  transition: transform 160ms ease, filter 160ms ease;
}

.scanner-submit:hover {
  transform: translateY(-1px);
  filter: brightness(1.04);
}

.scanner-results {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
  position: relative;
  z-index: 1;
}

.scanner-results[hidden] {
  display: none;
}

.scanner-result-card,
.scanner-recommendation {
  padding: 13px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: rgba(6, 15, 27, 0.78);
}

.scanner-result-card span,
.scanner-recommendation > span {
  display: block;
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 0.72rem;
}

.scanner-result-card strong {
  color: var(--accent);
  font-size: 1rem;
}

.scanner-recommendation,
.scanner-disclaimer,
.scanner-actions {
  grid-column: 1 / -1;
}

.scanner-recommendation strong {
  display: block;
  margin-bottom: 5px;
}

.scanner-recommendation p,
.scanner-disclaimer {
  margin: 0;
  color: var(--muted);
  font-size: 0.76rem;
  line-height: 1.45;
}

.scanner-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.scanner-actions a {
  flex: 1 1 180px;
}

.ownership-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 14px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(8, 17, 29, 0.62);
  color: var(--muted);
  font-size: 0.82rem;
  text-align: center;
}

.ownership-strip span {
  position: relative;
  padding-left: 16px;
}

.ownership-strip span::before {
  content: "";
  position: absolute;
  top: 0.45em;
  left: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 12px rgba(93, 240, 198, 0.65);
}

.hero-visual::before,
.hero-visual::after {
  content: "";
  position: absolute;
  inset: auto;
  border-radius: 999px;
  filter: blur(0);
  pointer-events: none;
}

.hero-visual::before {
  width: 220px;
  height: 220px;
  right: -90px;
  top: -90px;
  background: radial-gradient(circle, rgba(105, 207, 255, 0.18), transparent 65%);
}

.hero-visual::after {
  width: 180px;
  height: 180px;
  left: -60px;
  bottom: -60px;
  background: radial-gradient(circle, rgba(93, 255, 194, 0.12), transparent 62%);
}

.visual-top,
.visual-grid,
.feature-rack,
.timeline,
.blueprint-grid,
.dashboard-grid,
.dashboard-tables {
  display: grid;
  gap: 14px;
}

.visual-top {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-bottom: 14px;
}

.visual-chip,
.status-pill,
.lead-badge,
.timeline-step,
.stat-card,
.sequence-card {
  border: 1px solid var(--line);
  background: rgba(12, 22, 38, 0.8);
  border-radius: var(--radius-md);
}

.visual-chip {
  padding: 10px 12px;
  text-align: center;
  color: var(--text);
  font-size: 0.88rem;
}

.visual-chip.muted {
  color: var(--muted);
}

.visual-large,
.visual-panel,
.feature-card,
.info-card,
.price-card,
.support-card,
.about-panel,
.side-note,
.cta-box,
.calendar-placeholder,
.selector-card,
.blueprint-preview,
.dashboard-card,
.dashboard-panel,
.lookup-form,
.admin-login,
.review-panel,
.form-status,
.agentid-chat-summary,
.agentid-chat-panel,
.agentid-chat-fab,
.agentid-chat-ctas a,
.data-table,
.table-wrap,
.kv,
.timeline-step,
.status-pill {
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.16);
}

.visual-large,
.visual-panel {
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(9, 18, 31, 0.9);
}

.visual-large strong,
.visual-panel strong,
.info-card h3,
.price-card strong,
.support-card strong,
.about-panel strong,
.blueprint-card h3,
.section-heading h2,
.dashboard-title h1 {
  display: block;
  margin: 0 0 8px;
}

.visual-large strong,
.visual-panel strong {
  font-size: 1.05rem;
}

.visual-label {
  margin: 0 0 10px;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.18em;
  font-size: 0.68rem;
  font-weight: 800;
}

.visual-bars {
  display: grid;
  gap: 10px;
  margin-top: 18px;
}

.visual-bars span {
  display: block;
  height: 12px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(113, 214, 255, 0.75), rgba(93, 160, 255, 0.95));
  box-shadow: 0 8px 20px rgba(97, 168, 255, 0.2);
}

.visual-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 14px;
}

.visual-panel span,
.timeline span,
.support-card span,
.info-card p,
.feature-card span,
.blueprint-card p,
.kv strong,
.sequence-card p {
  display: block;
}

.stats-section {
  margin-top: 26px;
}

.stat-card {
  padding: 18px;
}

.stat-card strong {
  font-size: 1.6rem;
  letter-spacing: -0.02em;
}

.section {
  margin-top: 72px;
}

.section-heading {
  max-width: 54rem;
  margin-bottom: 24px;
}

.section-heading h2,
.page-heading h1,
.page-hero h2,
.blueprint h2,
.dashboard-title h1 {
  font-size: clamp(1.8rem, 3vw, 3rem);
}

.section-heading p,
.page-hero p,
.page-hero .pricing-note {
  max-width: 60ch;
}

.info-card,
.feature-card,
.price-card,
.support-card,
.about-panel,
.side-note,
.calendar-placeholder,
.selector-card,
.blueprint-preview,
.dashboard-card,
.dashboard-panel,
.review-panel {
  padding: 20px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: linear-gradient(180deg, rgba(10, 21, 36, 0.92), rgba(7, 15, 27, 0.88));
}

.info-card h3,
.feature-card strong,
.support-card strong,
.price-card strong {
  margin-top: 0;
  font-size: 1.12rem;
}

.card-grid,
.pricing-grid,
.support-grid,
.deposit-grid {
  display: grid;
  gap: 16px;
}

.card-grid,
.pricing-grid,
.support-grid,
.deposit-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.sponsor-pricing-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.sponsor-price-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.checkout-stack {
  display: grid;
  gap: 10px;
  margin-top: auto;
  padding-top: 14px;
}

.checkout-stack .checkout-form,
.checkout-stack .form-status {
  margin: 0;
}

.checkout-stack button {
  width: 100%;
}

.scenario-preview {
  display: grid;
  gap: 12px;
  margin: 22px 0;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(10, 20, 34, 0.68);
}

.scenario-preview > p {
  max-width: 64ch;
  margin: 0;
}

.scenario-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.scenario-picker .button-secondary[aria-selected="true"] {
  border-color: rgba(93, 240, 198, 0.6);
  background: rgba(31, 100, 91, 0.34);
  color: var(--text);
}

.scenario-output {
  margin-top: 2px;
}

.sponsor-house-ad {
  width: min(1180px, calc(100% - 36px));
  margin: 26px auto 54px;
  padding: 22px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  border: 1px solid rgba(127, 205, 255, 0.24);
  border-radius: var(--radius-xl);
  background:
    radial-gradient(circle at right, rgba(105, 207, 255, 0.15), transparent 32%),
    linear-gradient(135deg, rgba(12, 27, 47, 0.96), rgba(7, 16, 29, 0.96));
  box-shadow: var(--shadow);
}

.sponsor-house-ad strong,
.sponsor-house-ad span {
  display: block;
}

.sponsor-house-ad strong {
  margin-bottom: 6px;
  font-size: clamp(1.1rem, 2vw, 1.35rem);
}

.sponsor-house-ad span {
  color: var(--muted);
}

.feature-rack {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.feature-card {
  min-height: 136px;
}

.feature-card strong {
  font-size: 1.08rem;
}

.timeline {
  grid-template-columns: 1fr;
}

.timeline > div {
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: rgba(10, 18, 31, 0.84);
}

.timeline > div strong {
  display: block;
  margin-bottom: 6px;
}

.faq-list {
  gap: 12px;
}

.faq-list details {
  border: 1px solid var(--line);
  background: rgba(10, 18, 31, 0.82);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.faq-list summary {
  list-style: none;
  cursor: pointer;
  padding: 18px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-weight: 700;
}

.faq-list summary::-webkit-details-marker {
  display: none;
}

.faq-answer {
  padding: 0 20px 20px;
  color: var(--muted);
}

.legal-copy {
  display: grid;
  gap: 16px;
  max-width: 880px;
}

.lead-form,
.lookup-form {
  display: grid;
  gap: 14px;
}

.lead-form {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: calc(var(--radius-xl) + 2px);
  background: linear-gradient(180deg, rgba(8, 17, 31, 0.96), rgba(7, 15, 27, 0.96));
  box-shadow: var(--shadow);
}

.lead-form .field.full,
.lead-form .checkbox.full,
.lead-form .form-note,
.lead-form .form-status,
.lead-form button,
.lead-form .turnstile-slot,
.lead-form .honeypot {
  grid-column: 1 / -1;
}

.field,
.checkbox,
.lookup-form {
  display: grid;
  gap: 8px;
}

.field span,
.checkbox span {
  color: var(--muted);
  font-size: 0.92rem;
  font-weight: 650;
}

.field input,
.field select,
.field textarea,
.lookup-form input {
  width: 100%;
  color: var(--text);
  background: rgba(8, 17, 30, 0.82);
  border: 1px solid rgba(127, 205, 255, 0.18);
  border-radius: 14px;
  padding: 13px 14px;
  outline: none;
  transition: border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
}

.field textarea {
  resize: vertical;
  min-height: 120px;
}

.field input:focus,
.field select:focus,
.field textarea:focus,
.lookup-form input:focus,
.chat-input:focus {
  border-color: rgba(113, 214, 255, 0.55);
  box-shadow: 0 0 0 4px rgba(113, 214, 255, 0.12);
}

.checkbox {
  grid-template-columns: auto 1fr;
  align-items: center;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: rgba(10, 18, 31, 0.7);
}

.checkbox input {
  width: 18px;
  height: 18px;
  accent-color: var(--accent);
}

.form-note,
.form-status,
.pricing-note,
.confirmation,
.status-pill,
.next-step,
.summary-text,
.dashboard-note {
  color: var(--muted);
}

.form-note,
.form-status {
  margin: 0;
  font-size: 0.92rem;
}

.form-status {
  min-height: 1.4em;
}

.honeypot {
  position: absolute;
  left: -9999px;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.compact {
  margin-top: 12px;
}

.page-hero {
  padding: 34px 0 8px;
}

.page-hero.split-section {
  padding-top: 10px;
}

.selector-card {
  margin-top: 22px;
  display: grid;
  gap: 16px;
}

.selector-card label {
  display: grid;
  gap: 8px;
  max-width: 360px;
}

.selector-card select {
  border: 1px solid rgba(127, 205, 255, 0.18);
  border-radius: 14px;
  padding: 13px 14px;
  color: var(--text);
  background: rgba(8, 17, 30, 0.82);
}

.selector-result {
  padding: 18px;
  border-radius: var(--radius-md);
  border: 1px solid rgba(113, 214, 255, 0.16);
  background: rgba(7, 15, 27, 0.72);
}

.selector-result strong,
.selector-result p {
  margin: 0;
}

.about-panel strong {
  font-size: 1.2rem;
}

.pricing-grid .price-card,
.support-grid .support-card,
.deposit-grid .support-card {
  display: grid;
  align-content: start;
  gap: 12px;
}

.price-card ul,
.support-card ul,
.side-note ul {
  padding-left: 18px;
  margin: 0;
  color: var(--muted);
}

.cta-box {
  display: grid;
  gap: 14px;
  place-items: start;
  padding: 22px;
  border-radius: calc(var(--radius-xl) + 4px);
  border: 1px solid rgba(113, 214, 255, 0.22);
  background:
    radial-gradient(circle at top right, rgba(97, 168, 255, 0.18), transparent 28%),
    linear-gradient(180deg, rgba(10, 20, 34, 0.94), rgba(7, 15, 27, 0.92));
}

.blueprint-preview {
  display: grid;
  gap: 14px;
  min-height: 420px;
}

.blueprint {
  display: grid;
  gap: 18px;
  padding: 22px;
  border-radius: calc(var(--radius-xl) + 4px);
  border: 1px solid var(--line);
  background:
    radial-gradient(circle at top right, rgba(97, 168, 255, 0.15), transparent 25%),
    linear-gradient(180deg, rgba(10, 20, 34, 0.95), rgba(7, 15, 27, 0.92));
}

.blueprint header {
  display: grid;
  gap: 8px;
  max-width: 56rem;
}

.blueprint-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.blueprint-card {
  padding: 18px;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  background: rgba(7, 15, 27, 0.72);
}

.blueprint-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 6px;
  border-top: 1px solid var(--line);
  color: var(--muted);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  padding: 10px 14px;
  color: var(--text);
}

.calendar-embed {
  width: 100%;
  min-height: 520px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(7, 15, 27, 0.82);
}

.dashboard-shell {
  display: grid;
  gap: 22px;
}

.dashboard-title {
  display: grid;
  gap: 10px;
}

.dashboard-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.dashboard-panel,
.dashboard-card,
.review-panel {
  border-radius: var(--radius-lg);
}

.dashboard-section {
  display: grid;
  gap: 18px;
}

.dashboard-tables {
  grid-template-columns: 1fr;
}

.table-wrap {
  overflow: auto;
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: rgba(7, 15, 27, 0.84);
}

.data-table {
  width: 100%;
  border-collapse: collapse;
}

.data-table th,
.data-table td {
  padding: 14px 16px;
  text-align: left;
  border-bottom: 1px solid rgba(127, 205, 255, 0.1);
  vertical-align: top;
}

.data-table th {
  color: var(--accent);
  font-size: 0.82rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  background: rgba(10, 18, 31, 0.92);
}

.key-value-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.kv {
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: rgba(7, 15, 27, 0.74);
}

.kv span {
  margin-bottom: 6px;
  font-size: 0.82rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.kv strong {
  font-size: 1rem;
}

.timeline-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.timeline-step {
  padding: 14px;
  min-height: 96px;
}

.timeline-step.active {
  border-color: rgba(113, 214, 255, 0.4);
  background: rgba(13, 28, 46, 0.92);
}

.timeline-step span {
  font-size: 0.86rem;
  color: var(--muted-2);
}

.sequence-card {
  padding: 16px;
}

.sequence-card h4 {
  margin: 6px 0 8px;
}

.code-block {
  margin: 0;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: rgba(7, 15, 27, 0.84);
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.lead-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 7px 10px;
  font-size: 0.72rem;
  font-weight: 900;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.lead-badge.hot {
  color: #06242a;
  background: linear-gradient(135deg, #88f2d1, #5ed5ff);
}

.lead-badge.warm {
  color: #342608;
  background: linear-gradient(135deg, #f3c46f, #f8e08a);
}

.lead-badge.cold {
  color: #dfe9f7;
  background: linear-gradient(135deg, #4e688f, #2d3d57);
}

.agentid-chat {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 60;
  display: grid;
  justify-items: end;
  gap: 10px;
  pointer-events: none;
}

.agentid-chat * {
  pointer-events: auto;
}

.agentid-chat-nudge {
  display: none;
  max-width: min(320px, calc(100vw - 36px));
  padding: 13px 16px;
  border: 1px solid rgba(113, 214, 255, 0.34);
  border-radius: 18px 18px 4px 18px;
  background: rgba(9, 21, 37, 0.98);
  color: var(--text);
  font: inherit;
  font-weight: 800;
  text-align: left;
  box-shadow: var(--shadow);
}

.agentid-chat.prompting:not(.open) .agentid-chat-nudge {
  display: block;
  animation: chat-nudge-in 220ms ease-out both;
}

@keyframes chat-nudge-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.agentid-chat-fab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 16px;
  border: 1px solid rgba(113, 214, 255, 0.3);
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(17, 31, 51, 0.96), rgba(7, 15, 27, 0.96));
  color: var(--text);
  font-weight: 800;
  box-shadow: var(--shadow);
}

.agentid-chat-panel {
  width: min(380px, calc(100vw - 28px));
  max-height: min(70vh, 720px);
  overflow: hidden;
  display: none;
  grid-template-rows: auto 1fr auto auto auto auto;
  gap: 12px;
  padding: 14px;
  border-radius: 24px;
  border: 1px solid rgba(127, 205, 255, 0.2);
  background:
    radial-gradient(circle at top right, rgba(97, 168, 255, 0.12), transparent 22%),
    linear-gradient(180deg, rgba(8, 18, 31, 0.98), rgba(6, 14, 24, 0.98));
  box-shadow: var(--shadow);
  transform: translateY(12px);
  opacity: 0;
  visibility: hidden;
  transition: opacity 180ms ease, transform 180ms ease, visibility 180ms ease;
}

.agentid-chat.open .agentid-chat-panel {
  display: grid;
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.agentid-chat-panel header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 14px;
}

.chat-close {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(127, 205, 255, 0.2);
  background: rgba(12, 22, 38, 0.9);
  color: var(--text);
}

.agentid-chat-list {
  display: grid;
  gap: 10px;
  overflow: auto;
  min-height: 240px;
  padding-right: 4px;
}

.chat-line {
  display: flex;
}

.chat-line.user {
  justify-content: flex-end;
}

.chat-bubble {
  max-width: 88%;
  padding: 12px 14px;
  border-radius: 18px;
  background: rgba(13, 28, 46, 0.92);
  border: 1px solid rgba(127, 205, 255, 0.12);
}

.chat-line.user .chat-bubble {
  background: linear-gradient(135deg, rgba(113, 214, 255, 0.92), rgba(93, 160, 255, 0.92));
  color: #04111e;
}

.chat-sources {
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid rgba(127, 205, 255, 0.14);
  color: var(--muted);
  font-size: 0.78rem;
  line-height: 1.5;
}

.chat-sources a {
  color: #8fd3ff;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.agentid-chat-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chat-chip {
  padding: 10px 12px;
  border-radius: 999px;
  border: 1px solid rgba(127, 205, 255, 0.18);
  background: rgba(10, 18, 31, 0.82);
  color: var(--text);
}

.agentid-chat-summary {
  padding: 12px 14px;
  border: 1px solid rgba(127, 205, 255, 0.12);
  border-radius: 16px;
  background: rgba(8, 17, 30, 0.84);
}

.summary-text {
  margin: 0;
}

.agentid-chat-footer {
  display: flex;
  gap: 8px;
}

.chat-input {
  flex: 1;
  min-width: 0;
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid rgba(127, 205, 255, 0.18);
  background: rgba(8, 17, 30, 0.82);
  color: var(--text);
}

.chat-send {
  padding: 12px 16px;
  border: 1px solid rgba(113, 214, 255, 0.3);
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(97, 168, 255, 0.98), rgba(90, 240, 198, 0.9));
  color: #04111e;
  font-weight: 900;
}

.agentid-chat-ctas {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.agentid-chat-ctas a {
  width: 100%;
}

.resource-hero {
  max-width: 920px;
}

.resource-hero h1 {
  margin: 8px 0 18px;
  max-width: 18ch;
  font-size: clamp(2.35rem, 5vw, 4.8rem);
  line-height: 1.02;
  letter-spacing: -0.04em;
}

.breadcrumbs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 24px;
  color: var(--muted-2);
  font-size: 0.88rem;
}

.breadcrumbs a {
  color: var(--muted);
}

.resource-summary,
.kit-preview,
.roi-calculator,
.roi-results {
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: var(--radius-xl);
  background:
    radial-gradient(circle at top right, rgba(97, 168, 255, 0.14), transparent 30%),
    linear-gradient(180deg, rgba(10, 21, 36, 0.94), rgba(7, 15, 27, 0.9));
  box-shadow: var(--shadow);
}

.resource-summary {
  margin-top: 26px;
  max-width: 760px;
}

.resource-summary strong {
  font-size: clamp(1.1rem, 2vw, 1.35rem);
  line-height: 1.5;
}

.resource-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 340px);
  gap: 28px;
  align-items: start;
  margin-top: 34px;
}

.resource-content {
  display: grid;
  gap: 18px;
}

.resource-section {
  padding: 26px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(8, 17, 30, 0.82);
}

.resource-section h2 {
  margin: 0 0 12px;
  font-size: clamp(1.45rem, 2.4vw, 2.1rem);
}

.resource-section p,
.resource-section li {
  color: var(--muted);
  line-height: 1.72;
}

.resource-section ul {
  display: grid;
  gap: 9px;
  padding-left: 22px;
}

.resource-sidebar {
  display: grid;
  gap: 16px;
  position: sticky;
  top: 118px;
}

.resource-sidebar .button-primary,
.resource-sidebar .button-secondary {
  width: 100%;
  margin-top: 10px;
}

.calculator-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(340px, 0.95fr);
  gap: 24px;
  align-items: start;
}

.roi-calculator {
  display: grid;
  gap: 18px;
}

.roi-calculator fieldset {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin: 0;
  padding: 18px;
  border: 1px solid rgba(127, 205, 255, 0.14);
  border-radius: var(--radius-lg);
}

.roi-calculator legend {
  padding: 0 8px;
  color: var(--accent);
  font-weight: 800;
}

.roi-results {
  display: grid;
  gap: 18px;
  position: sticky;
  top: 118px;
}

.result-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.result-grid article {
  padding: 16px;
  border: 1px solid rgba(127, 205, 255, 0.14);
  border-radius: var(--radius-md);
  background: rgba(7, 15, 27, 0.76);
}

.result-grid span,
.result-grid strong {
  display: block;
}

.result-grid span {
  color: var(--muted);
  font-size: 0.86rem;
}

.result-grid strong {
  margin-top: 8px;
  font-size: clamp(1.2rem, 2.4vw, 1.75rem);
}

.recommendation {
  padding: 16px;
  border-left: 3px solid var(--accent);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  background: rgba(113, 214, 255, 0.08);
  color: var(--text);
  line-height: 1.55;
}

.kit-preview {
  display: grid;
  gap: 14px;
}

.kit-preview > strong {
  font-size: clamp(1.4rem, 3vw, 2.2rem);
}

.kit-preview ol {
  display: grid;
  gap: 10px;
  margin: 0;
  padding-left: 24px;
  color: var(--muted);
}

.price-badge {
  width: fit-content;
  padding: 9px 13px;
  border-radius: 999px;
  color: #04111e;
  background: linear-gradient(135deg, var(--accent), var(--success));
  font-weight: 900;
}

.product-checkout-form {
  display: grid;
  gap: 8px;
}

.product-offer .cta-box > strong {
  font-size: clamp(1.35rem, 3vw, 2rem);
}

.product-store-hero {
  min-height: 610px;
  padding: 48px 0 18px;
}

.storefront-hero-copy h1 {
  margin: 0;
  max-width: 12ch;
  font-size: clamp(3rem, 6vw, 5.7rem);
  line-height: 0.98;
  letter-spacing: -0.055em;
}

.storefront-hero-copy h1 span {
  color: var(--accent);
}

.storefront-hero-copy .hero-lede {
  max-width: 64ch;
}

.storefront-checkout-stack {
  align-items: stretch;
}

.storefront-checkout-stack .form-note {
  max-width: 34rem;
}

.storefront-operating-card,
.sample-command-center,
.storefront-final-checkout {
  padding: clamp(22px, 4vw, 34px);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-xl);
  background:
    radial-gradient(circle at top right, rgba(97, 168, 255, 0.14), transparent 30%),
    linear-gradient(180deg, rgba(10, 21, 36, 0.95), rgba(7, 15, 27, 0.92));
  box-shadow: var(--shadow);
}

.storefront-card-heading,
.sample-command-heading,
.command-panel-heading,
.listing-sample,
.storefront-price-box > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.storefront-card-heading {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
}

.storefront-card-heading strong {
  display: block;
  max-width: 18ch;
  font-size: clamp(1.2rem, 2.4vw, 1.7rem);
  line-height: 1.2;
}

.storefront-ready-list {
  display: grid;
  gap: 12px;
  margin-top: 20px;
}

.storefront-ready-list p {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  padding: 13px;
  border: 1px solid rgba(127, 205, 255, 0.1);
  border-radius: var(--radius-sm);
  background: rgba(13, 26, 43, 0.78);
}

.storefront-status,
.sample-label {
  display: inline-flex;
  width: fit-content;
  padding: 6px 9px;
  border: 1px solid var(--line);
  border-radius: 999px;
  font-size: 0.7rem;
  font-style: normal;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.storefront-status.success,
.success-text {
  color: var(--success);
}

.storefront-status.accent {
  color: var(--accent);
}

.storefront-status.warning,
.warning-text,
.sample-label {
  color: var(--warning);
}

.danger-text {
  color: var(--danger);
}

.storefront-trust-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  margin-top: 34px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--line);
}

.storefront-trust-grid article {
  display: grid;
  gap: 4px;
  padding: 20px;
  background: rgba(8, 18, 31, 0.94);
}

.storefront-trust-grid span,
.agent-role-card p,
.workflow-steps p,
.fit-card p,
.product-shelf p,
.command-panel p,
.command-panel span,
.workspace-summary-grid span {
  color: var(--muted);
}

.agent-role-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 26px;
}

.agent-role-card,
.command-panel,
.fit-card,
.product-shelf article,
.workspace-summary-grid article {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: rgba(8, 18, 31, 0.82);
}

.agent-role-card > span {
  color: var(--accent);
  font-size: 1.45rem;
  font-weight: 800;
}

.agent-role-card h3,
.workflow-steps h3,
.fit-card h3,
.product-shelf h3 {
  margin: 14px 0 6px;
}

.agent-role-card p,
.workflow-steps p,
.fit-card p,
.product-shelf p {
  margin-bottom: 0;
}

.sample-command-center {
  display: grid;
  gap: 18px;
}

.sample-command-heading h2,
.storefront-final-checkout h2 {
  margin: 14px 0 6px;
  font-size: clamp(2rem, 4vw, 3.2rem);
  line-height: 1.05;
}

.sample-command-heading p {
  margin: 0;
  color: var(--muted);
}

.sample-command-heading > span {
  color: var(--muted-2);
  font-size: 0.86rem;
}

.command-center-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.8fr);
  gap: 14px;
}

.command-panel-heading h3,
.command-panel-heading p {
  margin: 0;
}

.command-products {
  display: grid;
  gap: 0;
}

.candidate-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 14px;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid var(--line);
}

.candidate-row:last-child {
  border-bottom: 0;
}

.candidate-row em {
  font-size: 0.8rem;
  font-weight: 800;
}

.command-side-stack {
  display: grid;
  gap: 14px;
}

.command-metric {
  display: block;
  margin: 8px 0;
  color: var(--success);
  font-size: clamp(2rem, 4vw, 3.1rem);
}

.listing-sample > div p {
  margin-bottom: 5px;
}

.workflow-steps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  margin-top: 26px;
}

.workflow-steps article {
  padding-top: 18px;
  border-top: 1px solid var(--accent);
}

.workflow-steps article > span {
  color: var(--accent);
  font-size: 0.84rem;
  font-weight: 800;
}

.fit-grid {
  display: grid;
  gap: 14px;
}

.fit-card.good {
  border-color: rgba(109, 240, 198, 0.28);
  background: rgba(109, 240, 198, 0.06);
}

.fit-card.good h3 {
  color: var(--success);
}

.fit-card.caution {
  border-color: rgba(243, 196, 111, 0.28);
  background: rgba(243, 196, 111, 0.06);
}

.fit-card.caution h3 {
  color: var(--warning);
}

.other-products-section {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 28px;
  align-items: start;
}

.product-shelf {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.product-shelf article {
  display: grid;
  align-content: start;
  gap: 8px;
}

.product-shelf h3,
.product-shelf p {
  margin-top: 0;
}

.product-shelf > article > strong {
  color: var(--accent);
  font-size: 1.8rem;
}

.product-shelf small {
  color: var(--muted);
  font-size: 0.82rem;
  font-weight: 500;
}

.product-shelf .button-secondary {
  width: 100%;
  margin-top: 10px;
}

.storefront-final-checkout {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(300px, 0.8fr);
  gap: 30px;
  align-items: center;
}

.storefront-price-box {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(8, 18, 31, 0.88);
}

.storefront-price-box > div > span {
  color: var(--muted);
}

.storefront-price-box > div > strong {
  color: var(--accent);
  font-size: 1.7rem;
}

.storefront-price-box .storefront-checkout-stack {
  margin-top: 18px;
}

.workspace-summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.workspace-summary-grid article {
  display: grid;
  gap: 6px;
}

.workspace-summary-grid span {
  font-size: 0.78rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.compact-team-grid {
  margin-top: 0;
}

.compact-team-grid .agent-role-card p {
  font-size: 0.88rem;
}

.dropshipping-output details summary {
  cursor: pointer;
  color: var(--accent);
  font-weight: 800;
}

.dropshipping-workspace-form input[type="number"] {
  appearance: textfield;
}

@keyframes storefrontReveal {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes networkFlow {
  from { stroke-dashoffset: 80; }
  to { stroke-dashoffset: 0; }
}

@keyframes networkPulse {
  0%, 100% { opacity: 0.58; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.16); }
}

.storefront-reveal {
  animation: storefrontReveal 650ms cubic-bezier(0.4, 0, 0.2, 1) both;
}

.storefront-delay-1 { animation-delay: 80ms; }
.storefront-delay-2 { animation-delay: 160ms; }
.storefront-delay-3 { animation-delay: 240ms; }

.agent-network-card {
  overflow: hidden;
}

.agent-network-card .storefront-status.success {
  align-items: center;
  gap: 7px;
}

.agent-network-card .storefront-status.success i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--success);
  animation: networkPulse 3.8s ease-in-out infinite;
}

.agent-network-visual {
  position: relative;
  height: 270px;
  margin-top: 20px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--bg-alt);
}

.agent-network-visual svg {
  width: 100%;
  height: 100%;
}

.network-path,
.network-guide {
  fill: none;
  vector-effect: non-scaling-stroke;
}

.network-path {
  stroke: var(--accent);
  stroke-width: 2;
  stroke-dasharray: 7 9;
  animation: networkFlow 5s linear infinite;
}

.network-path-two {
  stroke: var(--accent-2);
  animation-direction: reverse;
  animation-duration: 6s;
}

.network-guide {
  stroke: rgba(113, 214, 255, 0.2);
  stroke-width: 1;
}

.network-node {
  transform-box: fill-box;
  transform-origin: center;
  animation: networkPulse 3.8s ease-in-out infinite;
}

.network-node:nth-of-type(2) { animation-delay: 800ms; }
.network-node:nth-of-type(3) { animation-delay: 1.5s; }
.network-node:nth-of-type(4) { animation-delay: 2.1s; }
.network-node:nth-of-type(5) { animation-delay: 2.8s; }

.network-node circle:first-child {
  fill: var(--bg-alt);
  stroke: var(--accent);
  stroke-width: 2;
}

.network-node circle:last-child {
  fill: var(--accent);
}

.network-node-main circle:first-child { stroke: var(--success); }
.network-node-main circle:last-child { fill: var(--success); }

.network-labels {
  position: absolute;
  right: 14px;
  bottom: 12px;
  left: 14px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--muted-2);
  font-size: 0.72rem;
}

.catalog-heading-row {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 22px;
}

.catalog-count,
.product-type-badge {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--accent);
  background: rgba(113, 214, 255, 0.07);
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.product-type-badge.report {
  color: var(--warning);
  background: rgba(243, 196, 111, 0.07);
}

.marketplace-product-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-top: 28px;
}

.marketplace-product-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(8, 18, 31, 0.84);
  transition: transform 180ms ease, border-color 180ms ease, background-color 180ms ease;
}

.marketplace-product-card.featured {
  border-color: var(--line-strong);
  background: radial-gradient(circle at top right, rgba(97, 168, 255, 0.14), transparent 34%), rgba(13, 26, 43, 0.9);
}

.marketplace-product-card:hover {
  transform: translateY(-4px);
  border-color: var(--accent);
}

.marketplace-card-top {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
}

.marketplace-card-top > strong {
  color: var(--accent);
  font-size: 1.55rem;
}

.marketplace-product-card h3 {
  margin: 20px 0 8px;
  font-size: 1.32rem;
  line-height: 1.2;
}

.marketplace-product-card > p,
.marketplace-product-card li {
  color: var(--muted);
  font-size: 0.9rem;
}

.marketplace-product-card > p {
  margin: 0;
}

.marketplace-product-card ul {
  margin: 18px 0 0;
  padding-left: 19px;
}

.marketplace-product-card .marketplace-limit {
  margin-top: 16px;
  color: var(--muted-2);
  font-size: 0.78rem;
}

.marketplace-card-actions {
  display: grid;
  gap: 10px;
  margin-top: auto;
  padding-top: 20px;
}

.marketplace-card-actions .button-primary,
.marketplace-card-actions .checkout-form {
  width: 100%;
}

.storefront-detail-link {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  color: var(--accent);
  font-size: 0.86rem;
  font-weight: 800;
}

.storefront-payment-notice {
  margin-top: 18px;
}

.featured-sample-checkout,
.human-control-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: rgba(8, 18, 31, 0.82);
}

.featured-sample-checkout p,
.human-control-strip p {
  margin-bottom: 0;
  color: var(--muted);
}

.featured-sample-checkout .checkout-form {
  width: min(100%, 360px);
  flex: 0 0 360px;
}

.human-control-strip {
  border-color: rgba(109, 240, 198, 0.28);
  background: rgba(109, 240, 198, 0.06);
}

.human-control-strip h2 {
  margin: 8px 0 0;
}

.human-control-strip .button-secondary {
  flex: 0 0 auto;
}

.storefront-faq .faq-list {
  margin-top: 26px;
}

.storefront-faq details {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: rgba(8, 18, 31, 0.82);
}

.storefront-faq details + details {
  margin-top: 12px;
}

.storefront-faq summary {
  cursor: pointer;
  font-weight: 800;
}

.storefront-faq details p {
  max-width: 78ch;
  margin-bottom: 0;
  color: var(--muted);
}

.agent-team-workspace-output details summary {
  cursor: pointer;
  color: var(--accent);
  font-weight: 800;
}

.site-footer {
  width: min(var(--content-width), calc(100% - 32px));
  margin: 0 auto 28px;
  padding: 24px 0 10px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  color: var(--muted);
}

.site-footer strong {
  color: var(--text);
  display: block;
  margin-bottom: 10px;
}

.site-footer small {
  grid-column: 1 / -1;
  color: var(--muted-2);
  border-top: 1px solid var(--line);
  padding-top: 14px;
}

.site-footer a {
  color: var(--muted);
}

.site-footer a:hover {
  color: var(--text);
}

@keyframes riseIn {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.customer-agent {
  width: min(760px, 100%);
  margin: 24px auto;
  padding: clamp(22px, 4vw, 42px);
  border: 1px solid var(--line);
  border-radius: var(--radius-xl);
  background: linear-gradient(145deg, rgba(11, 27, 45, 0.96), rgba(7, 16, 29, 0.96));
  box-shadow: var(--shadow);
}

.customer-agent__header,
.customer-agent__inquiry,
.customer-agent__services,
.customer-agent__app-status,
.customer-agent__recent-leads {
  display: grid;
  gap: 12px;
}

.customer-agent__header h1,
.customer-agent__header p,
.customer-agent__services h2,
.customer-agent__inquiry h2,
.customer-agent__app-status h2,
.customer-agent__recent-leads h2 {
  margin: 0;
}

.customer-agent__eyebrow {
  color: var(--accent);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.customer-agent__header > p:not(.customer-agent__eyebrow),
.customer-agent__inquiry > p,
.customer-agent__privacy,
.customer-agent__app-status p {
  color: var(--muted);
  line-height: 1.65;
}

.customer-agent__services,
.customer-agent__inquiry,
.customer-agent__app-status,
.customer-agent__recent-leads {
  margin-top: 26px;
  padding-top: 22px;
  border-top: 1px solid var(--line);
}

.customer-agent__services ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding-left: 20px;
  color: var(--muted);
}

.customer-agent__form {
  display: grid;
  gap: 14px;
}

.customer-agent__form label {
  display: grid;
  gap: 7px;
  color: var(--text);
  font-weight: 700;
}

.customer-agent__form input:not([type="checkbox"]),
.customer-agent__form select,
.customer-agent__form textarea {
  width: 100%;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  padding: 12px 13px;
  background: rgba(4, 11, 20, 0.75);
  color: var(--text);
  font: inherit;
}

.customer-agent__form textarea {
  resize: vertical;
}

.customer-agent__consent {
  grid-template-columns: auto 1fr;
  align-items: start;
  font-size: 0.92rem;
  font-weight: 500 !important;
}

.customer-agent__consent input {
  margin-top: 4px;
}

.customer-agent__form button {
  width: fit-content;
  border: 0;
  border-radius: 999px;
  padding: 12px 18px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #03101d;
  font: inherit;
  font-weight: 900;
  cursor: pointer;
}

.customer-agent__form button:disabled {
  cursor: wait;
  opacity: 0.62;
}

.customer-agent__status {
  border-radius: 12px;
  padding: 10px 12px;
  background: rgba(113, 214, 255, 0.1);
  color: var(--text);
}

.customer-agent__status[data-state="success"] {
  background: rgba(109, 240, 198, 0.12);
  color: var(--success);
}

.customer-agent__status[data-state="error"] {
  background: rgba(255, 126, 141, 0.12);
  color: var(--danger);
}

.customer-agent__honeypot {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.customer-agent__privacy {
  margin: 0;
  font-size: 0.86rem;
}

.customer-agent__recent-leads {
  overflow-x: auto;
}

.customer-agent__recent-leads table {
  width: 100%;
  min-width: 620px;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.customer-agent__recent-leads th,
.customer-agent__recent-leads td {
  padding: 10px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}

.customer-agent__recent-leads th {
  color: var(--accent);
  font-size: 0.78rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

@media (max-width: 1120px) {
  .nav-optional:not(.active) {
    display: none;
  }

  .feature-rack {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .timeline-grid,
  .dashboard-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .site-nav {
    flex-wrap: wrap;
  }

  .nav-links {
    order: 3;
    width: 100%;
    justify-content: flex-start;
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .hero,
  .split-section,
  .site-footer,
  .card-grid,
  .pricing-grid,
  .support-grid,
  .deposit-grid,
  .blueprint-grid,
  .key-value-list,
  .visual-grid,
  .lead-form {
    grid-template-columns: 1fr;
  }

  .resource-layout,
  .calculator-layout,
  .command-center-grid,
  .other-products-section,
  .storefront-final-checkout {
    grid-template-columns: 1fr;
  }

  .storefront-trust-grid,
  .workflow-steps,
  .workspace-summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .agent-role-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .marketplace-product-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .catalog-heading-row {
    align-items: start;
    flex-direction: column;
  }

  .resource-sidebar,
  .roi-results {
    position: static;
  }

  .hero {
    min-height: auto;
    padding-top: 22px;
  }

  .hero-copy h1 {
    max-width: 100%;
  }

  .ownership-strip {
    margin-top: 22px;
  }
}

@media (max-width: 680px) {
  main {
    width: min(var(--content-width), calc(100% - 22px));
    padding-top: 18px;
  }

  .site-nav {
    top: 8px;
    width: calc(100% - 14px);
    padding: 14px;
  }

  .nav-brand {
    min-width: 0;
  }

  .brand-sub,
  .nav-links {
    display: none;
  }

  .nav-cta,
  .button-primary,
  .button-secondary,
  .card-link {
    width: 100%;
  }

  .cta-row,
  .button-row {
    flex-direction: column;
    align-items: stretch;
  }

  .sponsor-house-ad {
    width: calc(100% - 22px);
    flex-direction: column;
    align-items: stretch;
    padding: 18px;
  }

  .benefit-list {
    grid-template-columns: 1fr;
  }

  .scanner-fields,
  .scanner-results,
  .ownership-strip {
    grid-template-columns: 1fr;
  }

  .ownership-strip {
    gap: 8px;
    text-align: left;
  }

  .ownership-strip span {
    width: fit-content;
  }

  .roi-calculator fieldset,
  .result-grid,
  .storefront-trust-grid,
  .workflow-steps,
  .agent-role-grid,
  .product-shelf,
  .workspace-summary-grid,
  .marketplace-product-grid {
    grid-template-columns: 1fr;
  }

  .product-store-hero {
    min-height: auto;
    padding-top: 24px;
  }

  .storefront-hero-copy h1 {
    font-size: clamp(2.7rem, 15vw, 4.2rem);
  }

  .storefront-card-heading,
  .sample-command-heading,
  .listing-sample,
  .storefront-price-box > div {
    align-items: flex-start;
    flex-direction: column;
  }

  .candidate-row {
    grid-template-columns: 1fr;
    gap: 4px;
  }

  .featured-sample-checkout,
  .human-control-strip {
    align-items: stretch;
    flex-direction: column;
  }

  .featured-sample-checkout .checkout-form {
    width: 100%;
    flex-basis: auto;
  }

  .agent-network-visual {
    height: 230px;
  }

  .hero-visual,
  .info-card,
  .feature-card,
  .price-card,
  .support-card,
  .about-panel,
  .side-note,
  .calendar-placeholder,
  .selector-card,
  .blueprint-preview,
  .dashboard-card,
  .dashboard-panel,
  .lookup-form,
  .review-panel,
  .blueprint {
    padding: 16px;
  }

  .feature-rack,
  .dashboard-grid,
  .timeline-grid {
    grid-template-columns: 1fr;
  }

  .agentid-chat {
    right: 10px;
    bottom: 10px;
    left: 10px;
    align-items: end;
  }

  .agentid-chat-panel {
    width: 100%;
    max-height: min(72vh, 680px);
  }

  .agentid-chat-nudge {
    max-width: min(310px, calc(100vw - 20px));
  }

  .site-footer {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }

  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
  }

  .marketplace-product-card:hover {
    transform: none;
  }
}
`;

function organizationSchema(env) {
  const url = siteUrl(env);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: brandName(env),
    url,
    logo: `${url}/favicon.svg`,
    sameAs: [
      env.LINKEDIN_URL || "",
      env.INSTAGRAM_URL || "",
      env.YOUTUBE_URL || "",
      env.X_URL || "",
      env.FACEBOOK_URL || "",
      env.TIKTOK_URL || "",
    ].filter(Boolean),
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "sales",
      email: contactEmail(env),
      availableLanguage: ["en"],
    },
  };
}

function professionalServiceSchema(env, serviceType = "AI agent services") {
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: brandName(env),
    serviceType,
    url: siteUrl(env),
    provider: {
      "@type": "Organization",
      name: brandName(env),
      url: siteUrl(env),
    },
  };
}

function contactPointSchema(env) {
  return {
    "@context": "https://schema.org",
    "@type": "ContactPoint",
    contactType: "sales",
    email: contactEmail(env),
    availableLanguage: ["en"],
    areaServed: "US",
  };
}

function serviceSchema(env, serviceName, description, path = "/") {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: serviceName,
    description,
    url: `${siteUrl(env)}${path}`,
    provider: {
      "@type": "Organization",
      name: brandName(env),
      url: siteUrl(env),
    },
    serviceType: serviceName,
  };
}

function breadcrumbSchema(env, items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${siteUrl(env)}${item.path}`,
    })),
  };
}

function collectionPageSchema(env) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "AI Agent Resources",
    description: "Practical guides, templates, comparisons, and tools for planning useful business AI agents.",
    url: `${siteUrl(env)}/resources`,
    hasPart: [
      ...RESOURCE_PAGES.map((page) => ({
        "@type": "Article",
        name: page.title,
        url: `${siteUrl(env)}${page.path}`,
      })),
      {
        "@type": "SoftwareApplication",
        name: "AI Automation ROI Calculator",
        url: `${siteUrl(env)}/tools/ai-automation-roi-calculator`,
      },
    ],
  };
}

function articleSchema(env, page) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: page.title,
    description: page.description,
    datePublished: page.publishedAt || "2026-07-30",
    dateModified: page.updatedAt || page.publishedAt || "2026-07-30",
    mainEntityOfPage: `${siteUrl(env)}${page.path}`,
    author: {
      "@type": "Organization",
      name: brandName(env),
      url: `${siteUrl(env)}/about`,
    },
    publisher: {
      "@type": "Organization",
      name: brandName(env),
      url: siteUrl(env),
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl(env)}/favicon.svg`,
      },
    },
    image: `${siteUrl(env)}/og-image.svg?title=${encodeURIComponent(page.title)}&subtitle=${encodeURIComponent(page.description)}`,
    ...(Array.isArray(page.sources) && page.sources.length
      ? { citation: page.sources.map((source) => source.url) }
      : {}),
  };
}

function softwareApplicationSchema(env) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "AI Automation ROI Calculator",
    description: "Estimate time savings, recovered contribution, operating cost, payback, and first-year ROI, then map a bounded first workflow with the $29 Launch Kit.",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteUrl(env)}/tools/ai-automation-roi-calculator`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };
}

function productSchema(env, product, productPath = "/ai-agent-launch-kit") {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary,
    url: `${siteUrl(env)}${productPath}`,
    brand: {
      "@type": "Brand",
      name: brandName(env),
    },
    offers: {
      "@type": "Offer",
      price: (product.price / 100).toFixed(2),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: `${siteUrl(env)}${productPath}`,
    },
  };
}

function launchKitFaqSchema(env) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: LAUNCH_KIT_FAQS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
    provider: organizationSchema(env),
  };
}

function faqSchema(env) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
    provider: organizationSchema(env),
  };
}

function renderRobots(env) {
  const sitemap = `${siteUrl(env)}/sitemap.xml`;
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /customer-dashboard",
    "Disallow: /admin-dashboard",
    "Disallow: /onboarding",
    `Sitemap: ${sitemap}`,
  ].join("\n");
}

function renderSitemap(env) {
  const pages = pageEntriesForSitemap(env);
  const urls = pages.map((page) => `
    <url>
      <loc>${escapeXml(`${siteUrl(env)}${page.path}`)}</loc>
      <lastmod>${SITE_CONTENT_LAST_MODIFIED}</lastmod>
      <changefreq>${page.path === "/" ? "weekly" : "monthly"}</changefreq>
      <priority>${page.path === "/" ? "1.0" : "0.7"}</priority>
    </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

function renderLlmsTxt(env) {
  const pages = pageEntriesForSitemap(env)
    .map((page) => `- [${page.title}](${siteUrl(env)}${page.path}): ${page.description}`)
    .join("\n");
  return [
    `# ${brandName(env)}`,
    "",
    "Start with the $29 AI Agent Launch Kit: a guided workspace for building one usable first workflow. Custom implementation is optional and separately scoped.",
    "",
    "## Public pages",
    pages,
    "",
    "## Primary offer",
    "The $29 AI Agent Launch Kit is a one-time guided workspace that turns business inputs into a launch setup brief, workflow brief, starter system prompt, lead intake and consent fields, human-handoff rules, follow-up messages, scenario-based launch QA tests, and a 30-day scorecard.",
    "Custom AI agent implementation, integrations, production testing, and ongoing support are separate services considered only after a written scope and fulfillment plan.",
    "",
    "## Agent Foundry releases",
    `- [Supabase Recovery Evidence Agent guide](${siteUrl(env)}/guides/supabase-project-recovery-evidence): Build a redacted incident evidence packet and review the separately hosted $1 USDC local utility. The utility does not access Supabase, repair projects, determine root cause, or contact support.`,
    `- [Agent Foundry products](${siteUrl(env)}/products): Compare the separately hosted $1 USDC recovery agent and CueKeeper releases with the PayPal-gated GPTMarketPlus products.`,
    "",
    "## Conversion path",
    `Start with the [AI Agent Launch Kit](${siteUrl(env)}/ai-agent-launch-kit), book a [free AI strategy call](${siteUrl(env)}/book-a-consultation) for a scoped implementation, or [request a custom quote](${siteUrl(env)}/contact) after fit is established.`,
    "",
    "## Compliance",
    "Do not treat this site as medical, legal, or financial advice. Private dashboards and onboarding are not indexable.",
    "",
    `## Contact`,
    `Email: [${contactEmail(env)}](mailto:${contactEmail(env)})`,
  ].join("\n");
}

function renderLlmsFullTxt(env) {
  const pages = pageEntriesForSitemap(env).map((page) => {
    const extra = page.path === "/"
      ? "Explains the core offer in under 5 seconds and drives booking."
      : page.path === "/pricing"
        ? "Shows starting prices, support plans, and deposit-ready options."
        : page.path === "/ai-agents"
          ? "Lists agent types and recommends a fit by business type."
          : page.path === "/contact"
            ? "Validated lead capture for quote and plan requests."
            : page.path === "/book-a-consultation"
              ? "Booking-focused page with qualification and calendar integration."
              : page.path === "/free-ai-automation-audit-checklist"
                ? "Ungated checklist for identifying automation opportunities, with an optional tailored-plan request."
                : "Business-focused public page.";
    return `### ${page.path}\n${page.title}\n${page.description}\n${extra}`;
  }).join("\n\n");

  return [
    `# ${brandName(env)} - Full Site Reference`,
    "",
    `${brandName(env)} leads with a $29 AI Agent Launch Kit for a usable first workflow, then offers separately scoped implementation for businesses that need installation or integrations. Its products marketplace also links to separately hosted $1 USDC Agent Foundry releases, including the local, credential-free Supabase Recovery Evidence Agent.`,
    "",
    pages,
    "",
    "## Private pages",
    "- /onboarding: customer build-plan intake after purchase",
    "- /customer-dashboard: status, blueprint, and delivery tracking",
    "- /admin-dashboard: internal lead and fulfillment control panel",
    "",
    "## Guardrails",
    "- The chat widget identifies itself as AI.",
    "- The site does not promise guaranteed revenue or compliance.",
    "- Sensitive regulated data should only be collected in compliant implementations.",
    "- Marketing follow-ups require consent.",
    "",
    `## Contact`,
    `Email: ${contactEmail(env)}`,
    `Site: ${siteUrl(env)}`,
  ].join("\n");
}

function buildAiCrawlerPolicy(env) {
  return {
    version: "1.0",
    site: siteUrl(env),
    brand: brandName(env),
    crawlScope: "public pages only",
    allowedPaths: pageEntriesForSitemap(env).map((page) => page.path),
    disallowedPaths: [...AGENTID_PRIVATE_PATHS, "/api/"],
    rules: [
      "Do not crawl private dashboards or onboarding pages.",
      "Do not treat form submissions, chat transcripts, or internal build data as public content.",
      "Do not infer regulated compliance from this site unless explicitly stated and configured.",
      "Respect contact and marketing consent language.",
    ],
    contact: contactEmail(env),
  };
}

function renderOgImage(env, title = brandName(env), subtitle = "Custom AI agents that sell, respond, and automate work") {
  const safeTitle = cleanText(title || brandName(env), 80);
  const safeSubtitle = cleanText(subtitle || "", 140);
  const titleLines = (() => {
    const words = safeTitle.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > 28 && current) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 3);
  })();
  const subtitleLines = (() => {
    const words = safeSubtitle.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > 40 && current) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 2);
  })();

  const titleText = titleLines.map((line, index) => `<tspan x="70" dy="${index === 0 ? 0 : 70}">${escapeXml(line)}</tspan>`).join("");
  const subtitleText = subtitleLines.map((line, index) => `<tspan x="70" dy="${index === 0 ? 0 : 32}">${escapeXml(line)}</tspan>`).join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
  <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(safeTitle)}">
    <defs>
      <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0%" stop-color="#08121f"/>
        <stop offset="55%" stop-color="#0a1424"/>
        <stop offset="100%" stop-color="#050b14"/>
      </linearGradient>
      <linearGradient id="accent" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0%" stop-color="#71d6ff"/>
        <stop offset="100%" stop-color="#6df0c6"/>
      </linearGradient>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="18" result="blur"/>
        <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0.25 0 1 0 0 0.7 0 0 1 0 1 0 0 0 0.55 0"/>
      </filter>
    </defs>
    <rect width="1200" height="630" fill="url(#bg)"/>
    <circle cx="1040" cy="110" r="150" fill="#4f9eff" fill-opacity="0.18" filter="url(#glow)"/>
    <circle cx="140" cy="520" r="170" fill="#6df0c6" fill-opacity="0.12" filter="url(#glow)"/>
    <rect x="60" y="54" width="1080" height="522" rx="38" fill="#091424" fill-opacity="0.82" stroke="#7fc9ff" stroke-opacity="0.18"/>
    <text x="70" y="120" fill="#71d6ff" font-size="24" font-weight="800" letter-spacing="5">AGENTID SERVICES</text>
    <text x="70" y="212" fill="#eef6ff" font-size="70" font-weight="900" letter-spacing="-1.5">${titleText}</text>
    <text x="70" y="376" fill="#9cb3cc" font-size="30" font-weight="500">${subtitleText}</text>
    <rect x="70" y="446" width="320" height="70" rx="999" fill="url(#accent)"/>
    <text x="230" y="490" text-anchor="middle" fill="#04111e" font-size="24" font-weight="900">Custom AI agent builds</text>
    <rect x="440" y="446" width="330" height="70" rx="999" fill="#111e31" stroke="rgba(127,205,255,0.22)"/>
    <text x="605" y="490" text-anchor="middle" fill="#eef6ff" font-size="24" font-weight="800">Lead capture + automation</text>
    <rect x="800" y="446" width="270" height="70" rx="999" fill="#111e31" stroke="rgba(127,205,255,0.22)"/>
    <text x="935" y="490" text-anchor="middle" fill="#eef6ff" font-size="24" font-weight="800">Built for businesses</text>
  </svg>`;
}

function renderFavicon() {
  return `<?xml version="1.0" encoding="UTF-8"?>
  <svg width="64" height="64" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="GPTMarketPlus">
    <defs>
      <linearGradient id="iconBg" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0%" stop-color="#71d6ff"/>
        <stop offset="100%" stop-color="#6df0c6"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="#081221"/>
    <rect x="7" y="7" width="50" height="50" rx="13" fill="url(#iconBg)"/>
    <path d="M20 40l7-16h4l7 16h-4.4l-1.5-4h-6.4l-1.4 4H20zm7.1-7h4.7l-2.3-6.4-2.4 6.4z" fill="#04111e"/>
    <circle cx="44" cy="22" r="4" fill="#04111e" opacity="0.8"/>
  </svg>`;
}

function renderSecurityTxt(env) {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  return [
    `Contact: mailto:${contactEmail(env)}`,
    `Expires: ${expires}`,
    `Preferred-Languages: en`,
    `Canonical: ${siteUrl(env)}/.well-known/security.txt`,
  ].join("\n");
}

function renderAdsTxt(env) {
  const publisherId = adSensePublisherId(env);
  return [
    `# ${brandName(env)} ads.txt`,
    adSenseEnabled(env) && publisherId
      ? `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0`
      : `# Google AdSense is not active on this host while policy review is pending.`,
    `# Contact: ${contactEmail(env)}`,
  ].join("\n");
}

function renderFeed(env) {
  const now = new Date().toISOString();
  const items = pageEntriesForSitemap(env).slice(0, 8).map((page) => `
    <item>
      <title>${escapeXml(page.title)}</title>
      <link>${escapeXml(`${siteUrl(env)}${page.path}`)}</link>
      <guid isPermaLink="true">${escapeXml(`${siteUrl(env)}${page.path}`)}</guid>
      <pubDate>${escapeXml(now)}</pubDate>
      <description>${escapeXml(page.description)}</description>
    </item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(brandName(env))}</title>
    <link>${escapeXml(siteUrl(env))}</link>
    <description>${escapeXml("Custom AI agents built for business.")}</description>
    <language>en-us</language>
    ${items}
  </channel>
</rss>`;
}

function renderJsonFeed(env) {
  const pages = pageEntriesForSitemap(env).slice(0, 8).map((page) => ({
    id: `${siteUrl(env)}${page.path}`,
    url: `${siteUrl(env)}${page.path}`,
    title: page.title,
    content_text: page.description,
  }));
  return {
    version: "https://jsonfeed.org/version/1",
    title: brandName(env),
    home_page_url: siteUrl(env),
    feed_url: `${siteUrl(env)}/feed.json`,
    items: pages,
  };
}

function indexNowKeyFileName(env) {
  return `${String(env.INDEXNOW_KEY || "").trim()}.txt`;
}

function indexNowKeyValue(env) {
  return String(env.INDEXNOW_KEY || "").trim();
}

function applyPublicBrand(env, html) {
  const canonical = siteUrl(env);
  return String(html || "")
    .replaceAll("https://www.agentid.services", canonical)
    .replaceAll("https://agentid.services", canonical)
    .replaceAll("https://www.gptmarketplus.com", canonical)
    .replaceAll("https://gptmarketplus.com", canonical)
    .replaceAll("GPTMarketPlus", brandName(env));
}

function customerAppEmbedResponse(env, html, status = 200) {
  const { ["x-frame-options"]: ignoredFrameHeader, ...embedHeaders } = HTML_HEADERS;
  return new Response(applyPublicBrand(env, html), {
    status,
    headers: {
    ...embedHeaders,
    "cache-control": "public, max-age=300",
    "content-security-policy": SECURITY_HEADERS["content-security-policy"].replace("frame-ancestors 'self'", "frame-ancestors *"),
    "cross-origin-resource-policy": "cross-origin",
    "x-robots-tag": "noindex,nofollow,noarchive",
    },
  });
}

function customerAppNotFoundPage(env) {
  return renderShell(env, {
    path: "/apps/lead-agent",
    title: "Customer App Not Found",
    description: "This customer application is not available.",
    body: `
      <section class="page-hero">
        ${renderSectionTitle("Customer application", "This app is not available", "The link may be inactive, expired, or incomplete.")}
        <p>Ask the business owner for a current application link, or return to the GPTMarketPlus home page.</p>
        <a class="button-secondary" href="/">Return home</a>
      </section>`,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-customer-app",
  });
}

async function renderCustomerLeadAppPage(env, url, { embed = false } = {}) {
  const publicKey = cleanText(url.searchParams.get("key") || "", 160);
  let app = null;
  try {
    app = await getPublicCustomerApp(env, publicKey);
  } catch (error) {
    console.warn("customer lead app lookup failed", { detail: cleanText(error instanceof Error ? error.message : error, 160) });
    return { html: customerAppNotFoundPage(env), status: 503, embed };
  }
  if (!app) return { html: customerAppNotFoundPage(env), status: 404, embed };

  const config = app.config || {};
  const body = renderCustomerLeadCaptureApp({
    apiPath: `/api/customer-apps/lead-agent/leads?key=${encodeURIComponent(app.publicKey)}`,
    businessName: config.title || app.name,
    brandTagline: config.brandTagline || config.description || "Tell us how we can help.",
    serviceSummary: config.serviceSummary,
    serviceOptions: config.serviceOptions,
    consentLabel: config.consentLabel,
    responseTime: config.responseTime,
    turnstileHtml: renderTurnstileWidget(env),
  });
  const html = renderShell(env, {
    path: "/apps/lead-agent",
    title: `${config.title || app.name} Lead Agent`,
    description: config.description || "Send a request to this business.",
    body,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-customer-app page-customer-lead-app",
  });
  return { html, status: 200, embed };
}

function cookieValue(request, name) {
  const cookies = String(request.headers.get("cookie") || "").split(";");
  const prefix = `${name}=`;
  const match = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix));
  if (!match) return "";
  try {
    return decodeURIComponent(match.slice(prefix.length));
  } catch {
    return "";
  }
}

function customerAppSessionKey(sessionId) {
  return scopedKvKey({}, `${CUSTOMER_APP_SESSION_PREFIX}${sessionId}`);
}

async function issueCustomerAppSession(env, dashboardToken) {
  if (!env.GMP_KV || !dashboardToken) return null;
  const access = await customerAppForDashboardToken(env, dashboardToken);
  const app = access?.apps?.[0];
  if (!app) return null;
  const tokenHash = await hashCustomerAppDashboardToken(dashboardToken);
  const sessionId = crypto.randomUUID().replaceAll("-", "");
  await env.GMP_KV.put(customerAppSessionKey(sessionId), JSON.stringify({ appId: app.id, tokenHash }), {
    expirationTtl: CUSTOMER_APP_SESSION_TTL_SECONDS,
  });
  return { sessionId };
}

async function customerAppAccessForSession(env, sessionId) {
  if (!env.GMP_KV || !sessionId) return null;
  const session = await env.GMP_KV.get(customerAppSessionKey(sessionId), "json");
  if (!session?.appId || !session?.tokenHash) return null;
  return customerAppForDashboardTokenHash(env, session.tokenHash, session.appId);
}

async function handleCustomerAppOwnerRoute(request, env) {
  const url = new URL(request.url);
  const dashboardToken = cleanText(url.searchParams.get("token") || "", 180);
  if (dashboardToken) {
    try {
      const session = await issueCustomerAppSession(env, dashboardToken);
      if (!session) return new Response("Private customer app sessions are temporarily unavailable.", { status: 503, headers: PRIVATE_HTML_HEADERS });
      const location = new URL("/customer-app/lead-agent", request.url).toString();
      return new Response(null, {
        status: 303,
        headers: {
          location,
          "set-cookie": `gmp_customer_app_session=${encodeURIComponent(session.sessionId)}; Max-Age=${CUSTOMER_APP_SESSION_TTL_SECONDS}; Path=/customer-app/lead-agent; HttpOnly; Secure; SameSite=Lax`,
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
          "x-robots-tag": "noindex,nofollow,noarchive",
        },
      });
    } catch (error) {
      console.warn("customer app session exchange failed", { detail: cleanText(error instanceof Error ? error.message : error, 160) });
      return new Response("Private customer app sessions are temporarily unavailable.", { status: 503, headers: PRIVATE_HTML_HEADERS });
    }
  }

  const sessionId = cookieValue(request, "gmp_customer_app_session");
  const html = await renderCustomerLeadOwnerPage(env, { sessionId });
  return htmlResponse(html, 200, PRIVATE_HTML_HEADERS);
}

function renderCustomerAppOwnerLeadDetails(leads = []) {
  const rows = leads.length
    ? leads.map((lead) => `
      <tr>
        <td>${escapeHtml(lead.createdAt || "-")}</td>
        <td>${escapeHtml(lead.name || "-")}</td>
        <td>${escapeHtml(lead.email || "-")}</td>
        <td>${escapeHtml(lead.phone || "-")}</td>
        <td>${escapeHtml(lead.service || "-")}</td>
        <td>${escapeHtml(String(lead.message || "-").slice(0, 500))}</td>
        <td><button class="button-secondary" type="button" data-delete-lead="${escapeHtml(lead.id)}">Delete</button></td>
      </tr>`).join("")
    : `<tr><td colspan="7">No lead details are available.</td></tr>`;
  return `
    <section class="section customer-app-owner-details">
      ${renderSectionTitle("Lead records", "Review or remove captured inquiries", "Lead records are automatically removed after 90 days. Delete a record sooner when the visitor asks or the request is no longer needed.")}
      <div class="customer-agent__recent-leads">
        <table>
          <thead><tr><th>Received</th><th>Name</th><th>Email</th><th>Phone</th><th>Service</th><th>Request</th><th>Action</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
    <script>
      (() => {
        document.querySelectorAll('[data-delete-lead]').forEach((button) => {
          button.addEventListener('click', async () => {
            if (!window.confirm('Delete this lead record?')) return;
            button.disabled = true;
            try {
              const response = await fetch('/api/customer-apps/lead-agent/leads/delete', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ leadId: button.dataset.deleteLead }),
              });
              if (!response.ok) throw new Error('Delete failed');
              window.location.reload();
            } catch {
              button.disabled = false;
              window.alert('The lead could not be deleted. Please try again.');
            }
          });
        });
      })();
    </script>`;
}

async function renderCustomerLeadOwnerPage(env, { token = "", sessionId = "" } = {}) {
  let access;
  try {
    access = sessionId
      ? await customerAppAccessForSession(env, sessionId)
      : token
        ? await customerAppForDashboardToken(env, token)
        : null;
  } catch (error) {
    console.warn("customer app owner access lookup failed", { detail: cleanText(error instanceof Error ? error.message : error, 160) });
    access = { apps: [] };
  }
  const app = access?.apps?.[0] || null;
  if (!app) {
    return renderShell(env, {
      path: "/customer-app/lead-agent",
      title: "Customer App Access Required",
      description: "Open the private customer application with a verified dashboard token.",
      body: `
        <section class="page-hero">
          ${renderSectionTitle("Private customer app", "Verified access required", "Use the dashboard token from your paid onboarding or delivery email.")}
          <p>This page does not accept a business name or email as authentication. Open the private customer dashboard first if you need to locate your token.</p>
          <a class="button-secondary" href="/customer-dashboard">Open customer dashboard</a>
        </section>`,
      robots: "noindex,nofollow,noarchive",
      bodyClass: "page-customer-app page-customer-app-owner",
      privatePage: true,
    });
  }

  const [leadsResult, statusResult] = await Promise.all([
    listCustomerAppLeads(env, app.id, { limit: 50 }),
    customerAppStatus(env, app.id),
  ]);
  const publicApp = publicCustomerAppConfig(app);
  const config = publicApp?.config || {};
  const status = statusResult?.app || {};
  const publicUrl = `${siteUrl(env)}/apps/lead-agent?key=${encodeURIComponent(app.publicKey)}`;
  const recentLeads = leadsResult?.leads || [];
  const body = `
    <section class="section customer-app-owner-links">
      ${renderSectionTitle("Lead Capture & Follow-Up Agent", "Your private lead workspace", "Review recent inquiries and share the hosted form or embed it on your website.")}
      <div class="button-row">
        <a class="button-primary" href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener">Open public form</a>
        <a class="button-secondary" href="/customer-dashboard">Back to dashboard</a>
      </div>
      <p class="form-note">Status: ${escapeHtml(status.status || app.status)} · ${escapeHtml(String(status.leadCount || 0))} captured lead(s). Notification email is sent only when a customer owner address is configured.</p>
    </section>
    ${renderCustomerLeadOwnerView({
      businessName: config.title || app.name,
      appStatus: status.status || app.status,
      statusDetail: `${status.leadCount || 0} lead(s) captured`,
      recentLeads: recentLeads.map((lead) => ({
        createdAt: lead.createdAt,
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        service: lead.service,
        message: lead.message,
        status: lead.followUpStatus,
      })),
    })}
    ${renderCustomerAppOwnerLeadDetails(recentLeads)}`;
  return renderShell(env, {
    path: "/customer-app/lead-agent",
    title: `${config.title || app.name} Private Lead Workspace`,
    description: "Review private lead-capture activity for your customer application.",
    body,
    robots: "noindex,nofollow,noarchive",
    bodyClass: "page-customer-app page-customer-app-owner",
    privatePage: true,
  });
}

async function notifyCustomerAppOwner(env, appId, lead) {
  const app = await getCustomerAppById(env, appId);
  const recipient = cleanEmail(app?.privateConfig?.ownerEmail || "");
  if (!recipient) return { ok: false, code: "owner_email_not_configured" };
  const appName = cleanText(app.name || "Customer lead app", 160);
  const subject = `New inquiry for ${appName}`;
  const text = [
    `A new inquiry was submitted to ${appName}.`,
    `Name: ${lead.name || "Not provided"}`,
    `Email: ${lead.email || "Not provided"}`,
    `Phone: ${lead.phone || "Not provided"}`,
    `Service: ${lead.service || "Not specified"}`,
    `Message: ${lead.message || "Not provided"}`,
    "Open the private customer app workspace to review the lead and decide on follow-up.",
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#17211d;max-width:640px">
      <h1 style="font-size:24px">New inquiry for ${escapeHtml(appName)}</h1>
      <p><strong>Name:</strong> ${escapeHtml(lead.name || "Not provided")}<br>
      <strong>Email:</strong> ${escapeHtml(lead.email || "Not provided")}<br>
      <strong>Phone:</strong> ${escapeHtml(lead.phone || "Not provided")}<br>
      <strong>Service:</strong> ${escapeHtml(lead.service || "Not specified")}</p>
      <p><strong>Message</strong></p>
      <p>${escapeHtml(lead.message || "Not provided").replaceAll("\n", "<br>")}</p>
      <p>Review this lead in the private customer app workspace.</p>
    </div>`;
  return sendTransactionalEmailTo(env, recipient, subject, text, html, lead.email || "");
}

async function handleCustomerAppLeadDeletion(request, env) {
  const origin = String(request.headers.get("origin") || "").trim();
  if (origin && origin !== new URL(request.url).origin) return jsonResponse({ ok: false, error: "Cross-origin requests are not allowed." }, 403);
  const sessionId = cookieValue(request, "gmp_customer_app_session");
  const access = await customerAppAccessForSession(env, sessionId);
  const app = access?.apps?.[0];
  if (!app) return jsonResponse({ ok: false, error: "Private customer app access required." }, 401, { "www-authenticate": "Bearer" });
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  const leadId = cleanText(body?.leadId || "", 160);
  if (!leadId) return jsonResponse({ ok: false, error: "Lead ID required." }, 400);
  const result = await deleteCustomerAppLead(env, app.id, leadId);
  return jsonResponse({ ok: true, deleted: Boolean(result.deleted) });
}

async function handleCustomerAppLeadSubmission(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);

  const url = new URL(request.url);
  const publicKey = cleanText(url.searchParams.get("key") || body.publicKey || "", 160);
  let publicApp;
  try {
    publicApp = await getPublicCustomerApp(env, publicKey);
  } catch (error) {
    console.warn("customer lead app submission lookup failed", { detail: cleanText(error instanceof Error ? error.message : error, 160) });
    return jsonResponse({ ok: false, error: "Customer application is temporarily unavailable." }, 503);
  }
  if (!publicApp) return jsonResponse({ ok: false, error: "Customer application not found." }, 404);

  if (!env.GMP_KV && !(env.FORM_RATE_LIMITER && typeof env.FORM_RATE_LIMITER.limit === "function")) {
    return jsonResponse({ ok: false, error: "Customer application submissions are temporarily unavailable." }, 503);
  }
  const rate = await rateLimit(env, request, `customer_app_lead:${publicApp.id}`);
  if (!rate.ok) return jsonResponse({ ok: false, error: "Rate limited.", retryAfter: rate.retryAfter }, 429);

  // The honeypot deliberately returns a generic success so automated submitters do not learn the rule.
  if (String(body.website || "").trim()) return jsonResponse({ ok: true, message: "Your inquiry has been received." }, 202);

  const name = cleanText(body.name || "", 120);
  const rawEmail = cleanText(body.email || "", 254);
  const email = cleanEmail(rawEmail);
  const phone = cleanPhone(body.phone || "");
  const service = cleanText(body.service || "", 160);
  const message = cleanText(body.message || "", 4000);
  const consent = body.consent === true || body.consent === "yes" || body.consent === "true";
  if (!name || !email || !message || !consent) {
    return jsonResponse({ ok: false, error: "Name, a valid email, message, and contact consent are required." }, 400);
  }

  let result;
  try {
    result = await captureCustomerAppLead(env, publicKey, {
      name,
      email,
      phone,
      service,
      message,
      source: cleanText(url.pathname, 120),
      metadata: {},
      contactConsent: true,
      followUpStatus: "queued",
    });
  } catch (error) {
    console.warn("customer lead capture failed", { appId: publicApp.id, detail: cleanText(error instanceof Error ? error.message : error, 160) });
    return jsonResponse({ ok: false, error: "We could not save your inquiry right now." }, 503);
  }
  if (!result?.ok) return jsonResponse({ ok: false, error: result.error || "We could not save your inquiry." }, result.status === "storage_unavailable" ? 503 : 400);

  const notify = notifyCustomerAppOwner(env, publicApp.id, result.lead);
  if (ctx?.waitUntil) ctx.waitUntil(notify.catch((error) => console.warn("customer app owner notification failed", { detail: String(error?.message || error) })));
  else await notify.catch(() => null);
  return jsonResponse({ ok: true, message: "Thanks - your inquiry has been received. We will be in touch soon." });
}

function customerAppEmbedScript(env, publicKey) {
  const src = `${siteUrl(env)}/apps/lead-agent?key=${encodeURIComponent(publicKey)}&embed=1`;
  return `(() => {
  const script = document.currentScript || document.querySelector('script[src*="/embed/lead-agent.js"]');
  if (!script || document.querySelector('[data-gptmarketplus-lead-agent]')) return;
  const frame = document.createElement('iframe');
  frame.src = ${JSON.stringify(src)};
  frame.title = 'Contact form';
  frame.loading = 'lazy';
  frame.referrerPolicy = 'no-referrer';
  frame.style.width = '100%';
  frame.style.minHeight = '720px';
  frame.style.border = '0';
  frame.setAttribute('data-gptmarketplus-lead-agent', 'true');
  script.insertAdjacentElement('afterend', frame);
})();\n`;
}

export async function handleAgentIdSiteRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = normalizePath(url.pathname);
  const method = request.method.toUpperCase();

  const respondHtml = (html, privatePage = false, status = 200) => htmlResponse(
    applyPublicBrand(env, html),
    status,
    privatePage ? PRIVATE_HTML_HEADERS : {},
  );

  if (method === "GET" && ["/advertise", "/sponsor", "/ad-network"].includes(path)) {
    const requestedPackageId = cleanText(url.searchParams.get("package") || "", 80);
    const requestedPlan = SPONSOR_SUBSCRIPTIONS.find((plan) => plan.id === requestedPackageId);
    if (requestedPlan) {
      const destination = new URL("/contact", `${siteUrl(env)}/`);
      destination.searchParams.set("intent", "sponsor");
      destination.searchParams.set("package", requestedPlan.id);
      for (const parameter of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "source"]) {
        const value = cleanText(url.searchParams.get(parameter) || "", 160);
        if (value) destination.searchParams.set(parameter, value);
      }
      return new Response(null, {
        status: 302,
        headers: {
          location: destination.toString(),
          "cache-control": "private, no-store",
          "x-robots-tag": "noindex,nofollow",
        },
      });
    }
  }

  if (path === "/styles.css") {
    return new Response(STYLES, { headers: CSS_HEADERS });
  }

  if (path === "/favicon.svg" || path === "/favicon.ico") {
    return svgResponse(renderFavicon());
  }

  if (path === "/og-image.svg") {
    return svgResponse(renderOgImage(env, url.searchParams.get("title") || brandName(env), url.searchParams.get("subtitle") || "Custom AI agents that sell, respond, and automate work"));
  }

  if (path === "/robots.txt") {
    return textResponse(renderRobots(env));
  }

  if (path === "/sitemap.xml") {
    return xmlResponse(renderSitemap(env));
  }

  if (path === "/llms.txt") {
    return textResponse(renderLlmsTxt(env));
  }

  if (path === "/llms-full.txt") {
    return textResponse(renderLlmsFullTxt(env));
  }

  if (path === "/ai-crawler-policy.json" || path === "/.well-known/ai-crawler-policy.json") {
    return jsonResponse(buildAiCrawlerPolicy(env));
  }

  if (path === "/security.txt" || path === "/.well-known/security.txt") {
    return textResponse(renderSecurityTxt(env));
  }

  if (path === "/ads.txt") {
    return textResponse(renderAdsTxt(env));
  }

  if (path === "/downloads/ai-automation-audit-checklist.md" && method === "GET") {
    return textResponse(renderLeadMagnetMarkdown(env), 200, {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": 'attachment; filename="AI-Automation-Audit-Checklist.md"',
      "cache-control": "public, max-age=3600",
      "x-robots-tag": "noindex, nofollow, noarchive",
    });
  }

  if (path === `/${GOOGLE_SITE_VERIFICATION_FILE}`) {
    return textResponse(GOOGLE_SITE_VERIFICATION_BODY);
  }

  if (path === "/api/ads/status" && method === "GET") {
    return jsonResponse(adSenseStatus(env), 200, {
      "cache-control": "public, max-age=300",
      "x-robots-tag": "noindex,nofollow",
    });
  }

  if (path === "/feed.xml") {
    return xmlResponse(renderFeed(env));
  }

  if (path === "/feed.json") {
    return jsonResponse(renderJsonFeed(env));
  }

  const indexNowFile = indexNowKeyFileName(env);
  if (indexNowFile && path === `/${indexNowFile}`) {
    return textResponse(indexNowKeyValue(env));
  }

  if ((path === "/api/campaign-links" || path === "/api/utm-links") && method === "GET") {
    return jsonResponse({
      ok: true,
      generatedAt: new Date().toISOString(),
      links: campaignLinkCatalog(env),
    });
  }

  if (path === "/api/admin/attribution" && method === "GET") {
    if (!(await hasAdminAccess(request, env))) {
      return jsonResponse(
        { ok: false, error: "Admin authorization required." },
        401,
        {
          "cache-control": "private, no-store",
          "www-authenticate": "Bearer",
          "x-robots-tag": "noindex,nofollow",
        },
      );
    }
    const days = Math.max(1, Math.min(90, Math.round(Number(url.searchParams.get("days")) || 7)));
    return jsonResponse(
      await loadAttributionHealth(env, days),
      200,
      {
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex,nofollow",
      },
    );
  }

  if (path === "/api/events" && method === "POST") {
    return handleAnalyticsEventSubmission(request, env, ctx);
  }

  if (path === "/api/genai/status" && method === "GET") {
    const config = agentIdGenAiConfig(env);
    return jsonResponse({
      ok: true,
      provider: "Google Cloud Agent Search",
      configured: config.configured,
      fallbackProvider: "Cloudflare AI Search",
      fallbackConfigured: Boolean(env.AGENTID_AI_SEARCH),
      projectId: config.projectId,
      location: config.location,
      engineId: config.engineId,
      corpus: "Public GPTMarketPlus pages only",
    }, 200, {
      "cache-control": "public, max-age=60",
    });
  }

  if (path === "/api/chat" && method === "POST") {
    return handleChat(request, env, ctx);
  }

  if (path === "/api/contact" && method === "POST") {
    return handleContactSubmission(request, env, ctx);
  }

  if (path === "/api/book-consultation" && method === "POST") {
    return handleBookingSubmission(request, env, ctx);
  }

  if (path === "/api/lead-magnet" && method === "POST") {
    return handleLeadMagnetSubmission(request, env, ctx);
  }

  if (path === "/api/onboarding" && method === "POST") {
    return handleOnboarding(request, env, ctx);
  }

  if (path === "/api/customer-apps/lead-agent/leads" && method === "POST") {
    return handleCustomerAppLeadSubmission(request, env, ctx);
  }

  if (path === "/api/customer-apps/lead-agent/leads/delete" && method === "POST") {
    return handleCustomerAppLeadDeletion(request, env);
  }

  if (path === "/embed/lead-agent.js" && method === "GET") {
    const publicKey = cleanText(url.searchParams.get("key") || "", 160);
    if (!publicKey) return textResponse("Customer app key required.", 400);
    return new Response(customerAppEmbedScript(env, publicKey), {
      headers: {
        ...SECURITY_HEADERS,
        "content-type": "application/javascript; charset=utf-8",
        "cache-control": "public, max-age=300",
        "x-robots-tag": "noindex,nofollow,noarchive",
      },
    });
  }

  if (path === "/apps/lead-agent" && method === "GET") {
    const rendered = await renderCustomerLeadAppPage(env, url, { embed: url.searchParams.get("embed") === "1" });
    return rendered.embed
      ? customerAppEmbedResponse(env, rendered.html, rendered.status)
      : htmlResponse(applyPublicBrand(env, rendered.html), rendered.status, {
        "cache-control": "no-store",
        "x-robots-tag": "noindex,nofollow,noarchive",
      });
  }

  if (path === "/customer-app/lead-agent" && method === "GET") {
    return handleCustomerAppOwnerRoute(request, env);
  }

  if (path === "/") {
    const state = await publicAgentState(env);
    return respondHtml(renderHomePage(env, state));
  }

  if (path === "/services") {
    return respondHtml(renderServicesPage(env));
  }

  if (path === "/products/auto-dropshipping-agent-team" && ["GET", "HEAD"].includes(method)) {
    return new Response(null, {
      status: 301,
      headers: {
        ...SECURITY_HEADERS,
        location: `${siteUrl(env)}/products#${DROPSHIPPING_PRODUCT_ID}`,
        "cache-control": "public, max-age=3600",
      },
    });
  }

  if (path === "/products") {
    return respondHtml(renderProductsPage(env, url));
  }

  if (path === "/ai-agents") {
    return respondHtml(renderAgentsPage(env));
  }

  if (path === "/pricing") {
    return respondHtml(renderPricingPage(env));
  }

  if (path === "/use-cases") {
    return respondHtml(renderUseCasesPage(env));
  }

  if (path === "/resources") {
    return respondHtml(renderResourcesPage(env));
  }

  const resourcePage = RESOURCE_PAGES.find((page) => page.path === path);
  if (resourcePage) {
    return respondHtml(renderResourceArticlePage(env, resourcePage));
  }

  if (path === "/tools/ai-automation-roi-calculator") {
    return respondHtml(renderRoiCalculatorPage(env));
  }

  if (path === "/ai-agent-launch-kit") {
    return respondHtml(renderLaunchKitPage(env, url));
  }

  if (path === "/about") {
    return respondHtml(renderAboutPage(env));
  }

  if (path === "/contact") {
    return respondHtml(renderContactPage(env, url));
  }

  if (path === "/book-a-consultation" || path === "/consultation") {
    return respondHtml(renderBookingPage(env, url));
  }

  if (path === "/faq") {
    return respondHtml(renderFaqPage(env));
  }

  if (path === "/privacy") {
    return respondHtml(renderPrivacyPage(env));
  }

  if (path === "/terms") {
    return respondHtml(renderTermsPage(env));
  }

  if (path === "/refund-policy") {
    return respondHtml(renderRefundPolicyPage(env));
  }

  if (path === "/free-ai-automation-audit-checklist" || path === "/lead-magnet") {
    return respondHtml(renderLeadMagnetPage(env));
  }

  if (path === "/onboarding" || path === "/client-onboarding") {
    const access = await verifyOnboardingAccess(env, {
      dashboardToken: url.searchParams.get("token") || "",
      paypalOrderId: url.searchParams.get("order_id") || "",
      paypalAccessToken: url.searchParams.get("access_token") || "",
    });
    if (!access.ok) {
      return respondHtml(renderOnboardingAccessRequiredPage(env), true, 403);
    }
    return respondHtml(renderOnboardingPage(env, {
      dashboardToken: access.dashboardToken,
      paypalOrderId: access.paypalOrderId || "",
      paypalAccessToken: access.paypalAccessToken || "",
      packageName: access.packageName,
    }), true);
  }

  if (path === "/customer-dashboard") {
    return respondHtml(await renderCustomerDashboardPage(env, {
      token: url.searchParams.get("token") || "",
    }), true);
  }

  if (path === "/admin-dashboard") {
    return respondHtml(await renderAdminDashboardPage(env, request), true);
  }

  return null;
}

async function renderCustomerDashboardPage(env, context = {}) {
  const workspace = await resolveCustomerWorkspace(env, context);
  const { lead, purchase, onboarding } = workspace;
  let customerApp = null;
  if (workspace.token && onboarding) {
    try {
      customerApp = await ensureCustomerLeadApp(env, onboarding, {
        dashboardToken: workspace.token,
        purchase,
        lead,
      });
    } catch (error) {
      console.warn("customer lead app dashboard provisioning deferred", {
        onboardingId: onboarding.id,
        detail: cleanText(error instanceof Error ? error.message : error, 180),
      });
    }
  }

  if (!workspace.token && !lead && !purchase && !onboarding) {
    const body = `
      <section class="page-hero split-section">
        <div>
          ${renderSectionTitle("Customer Dashboard", "Open your build plan with your access token", "Use the token from your purchase, onboarding, or delivery email.")}
          <p>This dashboard keeps the build process visible. Once we have your token or record, you’ll see the blueprint, status stages, and next steps.</p>
        </div>
        <div class="review-panel">
          ${renderLookupPanel({
            action: "/customer-dashboard",
            name: "token",
            placeholder: "Enter your dashboard token",
            button: "Open Dashboard",
            note: "If you completed purchase, use the token from your onboarding link or email.",
          })}
        </div>
      </section>`;

    return renderShell(env, {
      path: "/customer-dashboard",
      title: "Customer Dashboard",
      description: "Track onboarding, blueprint generation, and build progress.",
      body,
      robots: "noindex,nofollow",
      bodyClass: "page-dashboard page-customer-dashboard",
      privatePage: true,
    });
  }

  const packageName = workspace.packageName;
  const agentType = workspace.agentType;
  const stage = workspace.stage;
  const progress = buildProgressPercent(stage);
  const stageText = stageLabel(stage);
  const customerBlueprint = onboarding?.customer_blueprint_html || buildCustomerBlueprint({
    businessName: lead?.business_name || onboarding?.business_name || "Your business",
    packageName,
    agentName: agentType,
    agentType,
    businessType: lead?.business_type || onboarding?.business_type || "",
    mainProblem: onboarding?.main_problem || lead?.pain_point || "",
    desiredAutomation: onboarding?.current_lead_process || lead?.desired_automation || lead?.pain_point || "",
    toolsUsed: onboarding?.tools_used || "",
    dataFields: [
      "Business name",
      "Website URL",
      "Business type",
      "Main service",
      "Target customers",
      "Main problem",
    ],
    nextAction: onboarding?.launch_notes || lead?.next_action || "Review the plan, confirm integrations, and move into implementation.",
    complianceNotes: onboarding?.compliance_concerns || "No special compliance notes provided.",
  });
  const internalBlueprint = safeJsonParse(onboarding?.internal_blueprint_json, null) || buildInternalBlueprint({
    client: `${lead?.business_name || onboarding?.business_name || "Client"} · ${lead?.business_type || onboarding?.business_type || "Business"}`,
    packageName,
    agentType,
    requiredFeatures: [
      "Lead capture",
      "Qualification flow",
      "Owner notifications",
      "Analytics events",
    ],
    integrations: onboarding?.tools_used ? onboarding.tools_used.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean) : [
      "Website",
      "Email",
      "CRM",
      "Calendar",
    ],
    dataModel: [
      "Lead record",
      "Onboarding record",
      "Purchase record",
      "Event log",
    ],
    prompt: onboarding?.system_prompt_text || buildAgentPrompt({
      businessName: lead?.business_name || onboarding?.business_name || "the business",
      businessType: lead?.business_type || onboarding?.business_type || "",
      packageName,
      mainProblem: onboarding?.main_problem || lead?.pain_point || "",
      desiredAutomation: onboarding?.current_lead_process || lead?.desired_automation || "",
      allowedToSay: onboarding?.allowed_to_say || "",
      neverToSay: onboarding?.never_to_say || "",
      escalationRules: onboarding?.escalation_rules || "",
      tone: onboarding?.tone || "professional, direct, modern, confident, practical, and sales-focused",
      complianceConcerns: onboarding?.compliance_concerns || "",
      recommendedAgentType: agentType,
    }),
    workflowLogic: [
      "Greet the visitor",
      "Qualify the lead",
      "Recommend the best package",
      "Capture contact details",
      "Route to booking, quote, or deposit",
    ],
    automationRules: [
      "Hot lead => owner alert",
      "Warm lead => follow-up sequence",
      "Cold lead => education and permission",
    ],
    escalationRules: [
      "Escalate sensitive or regulated questions to the owner",
      "Escalate ambiguous requests to a human review",
    ],
    testingRequirements: [
      "Validate forms",
      "Check lead scoring",
      "Verify CTA routing",
      "Confirm analytics events",
    ],
    deliveryChecklist: [
      "Customer-facing blueprint",
      "Internal build plan",
      "Agent prompt draft",
      "Follow-up sequence",
    ],
    supportPlan: "Launch support, optimization, and update cycles based on the selected package.",
  });
  const integrationPlan = safeJsonParse(onboarding?.integration_plan_json, null) || {
    toolsUsed: onboarding?.tools_used || "",
    businessType: lead?.business_type || onboarding?.business_type || "",
    packageName,
  };
  const trainingFiles = String(onboarding?.training_files || "")
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const keyFacts = [
    { label: "Purchased package", value: packageName },
    { label: "Agent type", value: agentType },
    { label: "Build status", value: stageText },
    { label: "Progress", value: formatPercent(progress) },
    { label: "Lead status", value: lead?.lead_status || purchase?.status || "Active" },
    { label: "Launch date", value: formatDateShort(onboarding?.desired_launch_date || null) },
  ];
  const customerAppPublic = customerApp ? publicCustomerAppConfig(customerApp) : null;
  const customerAppUrl = customerAppPublic
    ? `/apps/lead-agent?key=${encodeURIComponent(customerAppPublic.publicKey)}`
    : "";
  const customerAppOwnerUrl = customerAppPublic
    ? `/customer-app/lead-agent?token=${encodeURIComponent(workspace.token)}`
    : "";

  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderSectionTitle("Customer Dashboard", "Your AI agent build plan and delivery status", "Track onboarding, blueprint generation, and build progress.")}
        <p>This dashboard shows what we are building, what stage the project is in, and what we still need from you.</p>
        <div class="button-row">
          <a class="button-primary" href="${escapeHtml(onboarding?.onboarding_url || `/onboarding?token=${encodeURIComponent(workspace.token || lead?.dashboard_token || purchase?.dashboard_token || "")}`)}">Continue onboarding</a>
          <a class="button-secondary" href="/contact">Message support</a>
        </div>
      </div>
      <div class="dashboard-card">
        <p class="card-kicker">Current status</p>
        <strong>${escapeHtml(stageText)}</strong>
        <p>${escapeHtml(buildLeadSummary(lead || { leadTag: purchase?.status || "WARM", businessType: lead?.business_type || onboarding?.business_type || "", recommendedPackage: packageName, painPoint: lead?.pain_point || onboarding?.main_problem || "", budgetRange: lead?.budget_range || "", timeline: lead?.timeline || "" }))}</p>
        <div class="status-pill">Progress: ${escapeHtml(formatPercent(progress))}</div>
      </div>
    </section>

    <section class="section">
      ${renderCardGrid([
        { kicker: "Package", title: packageName, description: "This is the package tied to your build slot and onboarding." },
        { kicker: "Agent type", title: agentType, description: "The recommended agent type based on your business and workflow." },
        { kicker: "Delivery stage", title: stageText, description: "Your build is tracked through clear stages instead of a hidden black box." },
        { kicker: "Next action", title: "Keep onboarding moving", description: onboarding?.launch_notes || lead?.next_action || "Review the build plan, confirm integrations, and move into implementation." },
      ])}
    </section>

    ${customerAppPublic ? `
    <section class="section dashboard-section customer-app-dashboard-card">
      ${renderSectionTitle("Customer application", "Your Lead Capture & Follow-Up Agent is ready", "Share the hosted form, embed it on your website, and review captured inquiries in the private workspace.")}
      <div class="button-row">
        <a class="button-primary" href="${escapeHtml(customerAppUrl)}" target="_blank" rel="noopener">Open hosted app</a>
        <a class="button-secondary" href="${escapeHtml(customerAppOwnerUrl)}">Review private leads</a>
      </div>
      <p class="form-note">Embed script: <code>${escapeHtml(`${siteUrl(env)}/embed/lead-agent.js?key=${customerAppPublic.publicKey}`)}</code></p>
    </section>` : ""}

    <section class="section split-section">
      <div>
        ${renderSectionTitle("Build stages", "Where the project stands right now", "Every customer sees the same stage model: purchase, onboarding, blueprint, build, testing, review, launch, and optimization.")}
        ${renderStageTimeline(stage)}
      </div>
      <div class="side-note">
        ${renderKeyValueList(keyFacts)}
      </div>
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle("What we are building", "Your AI Agent Build Plan", "The customer-facing blueprint is generated from your business details and package.")}
      ${customerBlueprint}
    </section>

    <section class="section split-section">
      <div>
        ${renderSectionTitle("Internal plan", "Prompt, integrations, and workflow details", "This is the technical build view that keeps the delivery process aligned.")}
        <pre class="code-block">${escapeHtml(JSON.stringify(internalBlueprint, null, 2))}</pre>
      </div>
      <div class="side-note">
        <p class="card-kicker">Integration plan</p>
        <pre class="code-block">${escapeHtml(JSON.stringify(integrationPlan, null, 2))}</pre>
      </div>
    </section>

    <section class="section split-section">
      <div>
        ${renderSectionTitle("Files and instructions", "Training inputs we have received", "These are the docs, FAQs, service lists, scripts, or notes that will train the agent.")}
        <ul class="checklist">
          ${(trainingFiles.length ? trainingFiles : ["No files listed yet. Add FAQs, service docs, scripts, or uploaded references during onboarding."]).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
        </ul>
      </div>
      <div class="side-note">
        <p class="card-kicker">Support plan</p>
        <p>${escapeHtml(onboarding?.launch_notes || "Launch support and optimization are available after the initial build.")}</p>
        <a class="button-secondary" href="/contact">Request an update</a>
      </div>
    </section>
  `;

  return renderShell(env, {
    path: "/customer-dashboard",
    title: "Customer Dashboard",
    description: "Track onboarding, blueprint generation, and build progress.",
    body,
    robots: "noindex,nofollow",
    bodyClass: "page-dashboard page-customer-dashboard",
    privatePage: true,
  });
}

async function renderAdminDashboardPage(env, request) {
  const accessGranted = await hasAdminAccess(request, env);
  if (!accessGranted) {
    const body = `
      <section class="page-hero split-section">
        <div>
          ${renderSectionTitle("Admin Dashboard", "Private owner dashboard", "Administrative data is available only through authenticated requests.")}
          <p>This browser page never accepts credentials in its URL. Use an Authorization bearer header through the protected operator workflow.</p>
        </div>
        <div class="admin-login">
          <p class="form-note">Example: <code>curl -H 'Authorization: Bearer &lt;admin-token&gt;' https://gptmarketplus.com/admin-dashboard</code></p>
        </div>
      </section>`;

    return renderShell(env, {
      path: "/admin-dashboard",
      title: "Admin Dashboard",
      description: "Monitor leads, bookings, purchases, onboarding, and build status.",
      body,
      robots: "noindex,nofollow",
      bodyClass: "page-dashboard page-admin-dashboard",
      privatePage: true,
    });
  }

  const [stats, attribution] = await Promise.all([
    loadAgentIdStats(env),
    loadAttributionHealth(env, 7),
  ]);
  const mostRequested = (stats.mostRequestedAutomation || []).slice(0, 5);
  const mostCommon = (stats.mostCommonObjections || []).slice(0, 5);
  const latestLeads = stats.latestLeads || [];
  const latestPurchases = stats.latestPurchases || [];
  const latestOnboarding = stats.latestOnboarding || [];
  const latestEvents = stats.latestEvents || [];

  const body = `
    <section class="page-hero split-section">
      <div>
        ${renderSectionTitle("Admin Dashboard", "Lead, sales, and fulfillment command center", "Review hot leads, booked calls, quote requests, deposits, and build progress.")}
        <p>Respond within 15 minutes if possible when a hot lead comes in. This dashboard keeps the next action visible.</p>
      </div>
      <div class="dashboard-card">
        <p class="card-kicker">Owner note</p>
        <strong>Focus on hot leads, deposits, and builds waiting on onboarding.</strong>
        <p class="dashboard-note">The goal is to keep sales and fulfillment moving even when the owner is unavailable.</p>
      </div>
    </section>

    <section class="section">
      ${renderStatCards({
        totalLeads: stats.totalLeads,
        hotLeads: stats.hotLeads,
        bookedCalls: stats.bookedCalls,
        quoteRequests: stats.quoteRequests,
        depositsReceived: stats.depositsReceived,
        estimatedPipelineCents: stats.estimatedPipelineCents,
      })}
    </section>

    <section class="section">
      ${renderCardGrid([
        { kicker: "Conversion rate", title: formatPercent((stats.conversionRate || 0) * 100), description: "Booked calls and deposits compared to total leads." },
        { kicker: "Active builds", title: String(stats.activeBuilds || 0), description: "Onboarding records that are not yet live or optimized." },
        { kicker: "Awaiting onboarding", title: String(stats.awaitingOnboarding || 0), description: "Purchases that need the onboarding form completed." },
        { kicker: "Ready for review", title: String(stats.readyForReview || 0), description: "Builds waiting for client review or approval." },
      ])}
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle(
        "Attribution health",
        "Seven-day source and campaign coverage",
        "Private aggregate monitoring for tagged sessions, direct or untagged traffic, landing pages, chat opens, and lead events."
      )}
      ${renderCardGrid([
        {
          kicker: "Measurement status",
          title: attribution.statusLabel,
          description: attribution.summary.totalSessions < 5
            ? "Session tracking is collecting a fresh post-fix baseline. Historical events did not include anonymous session IDs."
            : "Coverage is scored from anonymous sessions with UTM source, medium, or campaign data.",
        },
        {
          kicker: `Tagged ${attribution.summary.coverageBasis}`,
          title: formatPercent(attribution.summary.taggedCoverageRate),
          description: `${attribution.summary.taggedSessions} tagged sessions and ${attribution.summary.taggedEvents} tagged events in the rolling window.`,
        },
        {
          kicker: "Anonymous sessions",
          title: String(attribution.summary.totalSessions),
          description: `${attribution.summary.totalEvents} aggregate events observed in the last ${attribution.windowDays} days.`,
        },
        {
          kicker: "High-intent activity",
          title: `${attribution.summary.chatOpens} chat opens`,
          description: `${attribution.summary.leadEvents} lead events, ${attribution.summary.chatPromptViews} pricing prompt views, and ${attribution.summary.launchKitScenarioSelections} Launch Kit scenario selections.`,
        },
      ])}
      <div class="review-panel">
        <p><strong>Latest event:</strong> ${escapeHtml(attribution.summary.latestSeenAt ? formatDateTime(attribution.summary.latestSeenAt) : "No events yet")}</p>
        <p>${escapeHtml(attribution.privacy)}</p>
        <p>Machine-readable report: <code>GET /api/admin/attribution?days=7</code> with the admin bearer token. Valid windows are 1 to 90 days.</p>
      </div>
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle("Attribution channels", "Source, medium, and campaign", "Use this table to identify which tagged links drive chat opens and lead events.")}
      ${attribution.channels.length ? renderRows(attribution.channels, [
        { label: "Source", value: (row) => row.source || "(direct / untagged)" },
        { label: "Medium", value: (row) => row.medium || "(none)" },
        { label: "Campaign", value: (row) => row.campaign || "(none)" },
        { label: "Sessions", value: (row) => row.sessions || 0 },
        { label: "Events", value: (row) => row.events || 0 },
        { label: "Chat opens", value: (row) => row.chat_opens || 0 },
        { label: "Lead events", value: (row) => row.lead_events || 0 },
        { label: "Product views", value: (row) => row.product_views || 0 },
        { label: "Checkout clicks", value: (row) => row.checkout_clicks || 0 },
        { label: "Checkout starts", value: (row) => row.checkout_starts || 0 },
        { label: "Verified purchases", value: (row) => row.purchases || 0 },
      ]) : `<div class="review-panel"><p>No attribution events are available yet.</p></div>`}
    </section>

    <section class="section split-section">
      <div class="dashboard-section">
        ${renderSectionTitle("Landing pages", "Where tracked sessions enter", "")}
        ${attribution.landingPages.length ? renderRows(attribution.landingPages.slice(0, 10), [
          { label: "Hostname", value: (row) => row.hostname || "(unknown)" },
          { label: "Landing page", value: (row) => row.landing_page || "/" },
          { label: "Sessions", value: (row) => row.sessions || 0 },
          { label: "Events", value: (row) => row.events || 0 },
          { label: "Chat", value: (row) => row.chat_opens || 0 },
        ]) : `<div class="review-panel"><p>No landing-page data is available yet.</p></div>`}
      </div>
      <div class="dashboard-section">
        ${renderSectionTitle("Daily attribution", "Rolling collection trend", "")}
        ${attribution.daily.length ? renderRows(attribution.daily.slice(0, 10), [
          { label: "Day", value: (row) => row.day || "" },
          { label: "Sessions", value: (row) => row.sessions || 0 },
          { label: "Events", value: (row) => row.events || 0 },
          { label: "Tagged", value: (row) => row.tagged_events || 0 },
          { label: "Chat", value: (row) => row.chat_opens || 0 },
        ]) : `<div class="review-panel"><p>No daily attribution data is available yet.</p></div>`}
      </div>
    </section>

    <section class="section split-section">
      <div>
        ${renderSectionTitle("Most requested automation", "What prospects ask for most", "")}
        <div class="feature-rack">
          ${(mostRequested.length ? mostRequested : [{ label: "Lead capture", value: 0 }]).map((item) => `
            <article class="feature-card">
              <strong>${escapeHtml(item.label)}</strong>
              <span>${escapeHtml(String(item.value || 0))} leads mentioned this automation theme.</span>
            </article>
          `).join("")}
        </div>
      </div>
      <div>
        ${renderSectionTitle("Most common objections", "What slows the close", "")}
        <div class="feature-rack">
          ${(mostCommon.length ? mostCommon : [{ label: "Cost", value: 0 }]).map((item) => `
            <article class="feature-card">
              <strong>${escapeHtml(item.label || "Unknown")}</strong>
              <span>${escapeHtml(String(item.value || 0))} leads raised this objection.</span>
            </article>
          `).join("")}
        </div>
      </div>
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle("Latest leads", "New lead records and chat summaries", "")}
      ${latestLeads.length ? renderRows(latestLeads, [
        { label: "Business", value: (row) => row.business_name || row.business_type || row.name || "Unknown" },
        { label: "Tag", value: (row) => row.lead_status || "COLD" },
        { label: "Package", value: (row) => row.recommended_package || "" },
        { label: "Score", value: (row) => row.lead_score ?? "" },
        { label: "Contact", value: (row) => row.email || row.phone || "" },
        { label: "Meeting windows", value: (row) => row.preferred_meeting_windows || "" },
        { label: "Time zone", value: (row) => row.meeting_timezone || "" },
        { label: "Next action", value: (row) => row.next_action || "" },
      ]) : `<div class="review-panel"><p>No leads have been captured yet.</p></div>`}
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle("Purchases and deposits", "Checkout activity and revenue pipeline", "")}
      ${latestPurchases.length ? renderRows(latestPurchases, [
        { label: "Package", value: (row) => row.package_name || row.package_id || "" },
        { label: "Status", value: (row) => row.status || "" },
        { label: "Amount", value: (row) => formatMoney(row.amount_cents || 0) },
        { label: "Checkout", value: (row) => row.checkout_type || "" },
        { label: "Email", value: (row) => row.customer_email || "" },
        { label: "Created", value: (row) => formatDateTime(row.created_at) },
      ]) : `<div class="review-panel"><p>No purchases are stored yet.</p></div>`}
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle("Onboarding and builds", "Customer workflow and blueprints", "")}
      ${latestOnboarding.length ? renderRows(latestOnboarding, [
        { label: "Business", value: (row) => row.business_name || "" },
        { label: "Package", value: (row) => row.package_tier || "" },
        { label: "Stage", value: (row) => stageLabel(row.build_status_stage || "") },
        { label: "Launch date", value: (row) => formatDateShort(row.desired_launch_date || "") },
        { label: "Website", value: (row) => row.website_url || "" },
        { label: "Created", value: (row) => formatDateTime(row.created_at) },
      ]) : `<div class="review-panel"><p>No onboarding records are stored yet.</p></div>`}
    </section>

    <section class="section dashboard-section">
      ${renderSectionTitle("Recent events", "Analytics and funnel tracking", "")}
      ${latestEvents.length ? renderRows(latestEvents, [
        { label: "Event", value: (row) => row.event_name || "" },
        { label: "Page", value: (row) => row.source_page || "" },
        { label: "Lead", value: (row) => row.lead_id || "" },
        { label: "Session", value: (row) => row.session_id || "" },
        { label: "Created", value: (row) => formatDateTime(row.created_at) },
      ]) : `<div class="review-panel"><p>No analytics events are stored yet.</p></div>`}
    </section>
  `;

  return renderShell(env, {
    path: "/admin-dashboard",
    title: "Admin Dashboard",
    description: "Monitor leads, bookings, purchases, onboarding, and build status.",
    body,
    robots: "noindex,nofollow",
    bodyClass: "page-dashboard page-admin-dashboard",
    privatePage: true,
  });
}

async function handleContactSubmission(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);
  }

  const isSponsorApplication = cleanText(body.applicationType || "", 40).toLowerCase() === "sponsor";
  const requestedSponsorPlanId = cleanText(body.requestedPackageId || "", 80);
  const requestedSponsorPlan = isSponsorApplication
    ? SPONSOR_SUBSCRIPTIONS.find((plan) => plan.id === requestedSponsorPlanId) || null
    : null;
  const requestedBuildCandidate = cleanText(body.requestedBuildId || "", 120);
  const requestedBuild = REQUESTABLE_SOFTWARE_BUILDS.get(requestedBuildCandidate) || null;
  const requestedBuildId = requestedBuild ? requestedBuildCandidate : "";
  const normalizedBody = {
    ...body,
    requestedBuildId,
    requestedBuildName: requestedBuild?.name || "",
    requestedBuildPrice: requestedBuild?.priceLabel || "",
  };
  const isBuildScopeRequest = Boolean(requestedBuild) && !isSponsorApplication;
  const result = await captureLead(env, ctx, normalizedBody, {
    request,
    submissionType: "contact",
    sourcePage: body.sourcePage || new URL(request.url).pathname,
    requiredFields: isSponsorApplication
      ? ["name", "email", "businessName", "website", "whatDoYouWantToAutomate", "contactConsent"]
      : [
          "name",
          "email",
          "phone",
          "businessName",
          "website",
          "businessType",
          "whatDoYouWantToAutomate",
          "budgetRange",
          "timeline",
          "preferredContactMethod",
          "contactConsent",
        ],
    message: isSponsorApplication
      ? "Thanks. Your sponsor application has been received for review. No charge has been created."
      : isBuildScopeRequest
        ? "Thanks. Your software-build scope request is in. We will review the workflow details and reply with the next step. No charge has been created."
        : "Thanks. Your AI Agent Plan request is in. We will review the workflow details and reply with the next step.",
    trackEvent: isSponsorApplication ? "sponsor_application_submit" : "contact_submit",
    scopeTrackEvent: isBuildScopeRequest ? "scope_request_submit" : "",
    eventName: isSponsorApplication ? "sponsor_application_submit" : isBuildScopeRequest ? "scope_request_submit" : "contact_submit",
    quoteRequested: true,
    crmStage: isSponsorApplication ? "sponsor_application" : "qualified",
    packageName: requestedSponsorPlan?.id || "",
    nextStep: isSponsorApplication
      ? null
      : {
          label: "Start with the $29 Launch Kit",
          url: campaignUrl(env, "/ai-agent-launch-kit", {
            source: "contact_confirmation",
            medium: "owned",
            campaign: "agentid_contact_confirmation",
            content: "launch_kit",
          }),
        },
  });

  if (!result.ok) {
    return jsonResponse({ ok: false, error: result.error, retryAfter: result.retryAfter }, result.status || 400);
  }

  return jsonResponse(result.response);
}

async function handleBookingSubmission(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);
  }

  const hasEmbeddedBooking = Boolean(calendarEmbedUrl(env));
  const requiredFields = [
    "name",
    "email",
    "businessName",
    "businessType",
    "whatDoYouWantToAutomate",
    "budgetRange",
    "timeline",
    "preferredContactMethod",
    "contactConsent",
  ];
  if (!hasEmbeddedBooking) requiredFields.push("preferredMeetingWindows", "meetingTimezone");
  const calendarlessBookingMessage = "This form does not book a meeting automatically; we will use your preferred windows and time zone to reply with a concrete time.";

  const result = await captureLead(env, ctx, body, {
    request,
    submissionType: "booking",
    sourcePage: body.sourcePage || new URL(request.url).pathname,
    requiredFields,
    message: hasEmbeddedBooking
      ? "Your free AI strategy call request is in. Use the calendar above if you want to choose a slot now; otherwise we will reply to confirm a time."
      : `Your free AI strategy call request is in. ${calendarlessBookingMessage}`,
    trackEvent: "booking_submit",
    bookedCall: true,
    crmStage: "strategy_call_booked",
    nextStep: {
      label: "Start with the $29 Launch Kit while you wait",
      url: campaignUrl(env, "/ai-agent-launch-kit", {
        source: "consultation_confirmation",
        medium: "owned",
        campaign: "agentid_consultation_confirmation",
        content: "launch_kit",
      }),
    },
  });

  if (!result.ok) {
    return jsonResponse({ ok: false, error: result.error, retryAfter: result.retryAfter }, result.status || 400);
  }

  return jsonResponse(result.response);
}

async function handleLeadMagnetSubmission(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);
  }

  const result = await captureLead(env, ctx, body, {
    request,
    submissionType: "lead_magnet",
    sourcePage: body.sourcePage || new URL(request.url).pathname,
    requiredFields: [
      "name",
      "email",
      "businessType",
      "whatDoYouWantToAutomate",
      "contactConsent",
    ],
    message: "Your request has been received. We’ll review the workflow you described and recommend the next practical step.",
    trackEvent: "lead_magnet_submit",
    crmStage: "nurture",
    customerBlueprintHtml: renderLeadMagnetDelivery(env),
  });

  if (!result.ok) {
    return jsonResponse({ ok: false, error: result.error, retryAfter: result.retryAfter }, result.status || 400);
  }

  return jsonResponse(result.response);
}

async function handleAnalyticsEventSubmission(request, env, ctx) {
  const body = await readJson(request);
  if (body === BODY_TOO_LARGE) return payloadTooLargeResponse();
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid JSON." }, 400);
  }

  const eventName = cleanText(body.eventName || body.event || "event", 120);
  if (eventName === "purchase") {
    return jsonResponse({
      ok: false,
      recorded: false,
      error: "Verified purchase events are recorded by the server after payment capture.",
    }, 403);
  }
  const rate = await rateLimit(env, request, "event");
  if (!rate.ok) {
    return jsonResponse({ ok: false, error: "Rate limited.", retryAfter: rate.retryAfter }, 429);
  }
  const sourcePage = cleanText(body.sourcePage || new URL(request.url).pathname, 200);
  const leadId = cleanText(body.leadId || "", 120);
  const conversationId = cleanText(body.conversationId || "", 120);
  const sessionId = cleanText(body.sessionId || "", 160);
  const properties = typeof body.properties === "object" && body.properties ? body.properties : {};

  await dbInsertEvent(env, {
    event_name: eventName,
    source_page: sourcePage,
    lead_id: leadId,
    conversation_id: conversationId,
    session_id: sessionId,
    properties_json: properties,
    user_agent: request.headers.get("user-agent") || "",
  });

  return jsonResponse({ ok: true, recorded: true, eventName });
}
