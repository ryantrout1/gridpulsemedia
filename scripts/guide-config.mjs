// Shared by scripts/build-guides.mjs and the tests. Plain words only: no em or en dashes in anything here.
//
// A guide picks its topic with one line of front matter:  topic: reviews
// and says how long it takes with:                        minutes: 20   (a whole number, about how long to read and do it)
// A guide with no topic, or a topic that is not listed here, appears under "More guides" until someone sets it.
// To add a topic, add one entry below. Sections show in this order, and a topic with no guides is not shown.
// "short" is the shorter name on the topic chips above the list (optional, up to 20 characters; the label is used without it).
export const TOPICS = [
  { id: "google-profile", label: "Your Google profile", short: "Google profile", blurb: "Claim it, fill it in and keep it right." },
  { id: "found", label: "Getting found nearby", short: "Getting found", blurb: "What helps people near you find you on Google." },
  { id: "reviews", label: "Reviews", short: "Reviews", blurb: "Ask for them, answer them and make it a habit." },
  { id: "posting", label: "Posting and content", short: "Posting", blurb: "What to post, how often, and how to keep it going." },
  { id: "measure", label: "Plan and check your results", short: "Your results", blurb: "A simple plan, and a quick way to see what is working." },
  { id: "industry", label: "For your type of business", short: "By business type", blurb: "Plans for restaurants, salons and home service pros." },
  { id: "hiring", label: "Before you spend money", short: "Before you pay", blurb: "What things cost, and what to ask before you pay anyone." },
  { id: "property-management", label: "For property management firms", short: "Property management", blurb: "Get found by property owners, show them what you do, and earn reviews from owners and residents." },
];

// What kind of guide it is, set with one line of front matter:  type: how-to
// The label is the tag shown on the guide and its card. A guide with no type shows no tag; an unknown type stops the build.
export const TYPES = [
  { id: "how-to", label: "How-to" },
  { id: "explainer", label: "Explainer" },
  { id: "comparison", label: "Comparison" },
  { id: "statistics", label: "Statistics" },
];

// The time chips above the list. A chip means "up to": the 60 chip shows guides of 60 minutes or less.
// A guide with no minutes is hidden while a time chip is on. Keep them in order, smallest first.
export const TIME_CHIPS = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "An hour" },
  { minutes: 180, label: "An afternoon" },
];

// "About 20 minutes", "About an hour", "About 2 and a half hours".
export function timeLabel(minutes) {
  if (minutes === 60) return "About an hour";
  if (minutes < 120) return `About ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.round(minutes / 30) / 2;
  return Number.isInteger(hours) ? `About ${hours} hours` : `About ${Math.floor(hours)} and a half hours`;
}

// "6 steps, about 3 hours". With no total (some step has no minutes) it is just "6 steps".
export function pathLabel(steps, minutes) {
  const n = `${steps} ${steps === 1 ? "step" : "steps"}`;
  return minutes ? `${n}, ${timeLabel(minutes).replace(/^About/, "about")}` : n;
}

// Learning paths: a few guides in a set order, with a page of their own at /guides/paths/<id>/.
// "steps" are guide slugs (the file name in content/guides, without .md), in the order to do them.
// The featured guide that opens /guides/ (Miloe plan claude/gpm-compete-citevantage-plan.md, Phase 5b): a slug in
// content/guides, the stat shown big (as the guide states it) and the words after it. A slug with no guide stops the
// build. null shows no featured block.
export const FEATURED = {
  slug: "property-management-firms-online-study",
  stat: "75%",
  label: "of the property management firms we checked had no Google post in the last 30 days",
};

// A guide can be in one path only. The time shown for a path is the sum of its guides' minutes, so every step needs minutes.
// A new guide does not have to be in a path. To add it to one, put its slug in the list. To add a path, add an entry here.
// A slug that has no guide, or a guide already in an earlier path, is left out and named in the build log.
export const PATHS = [
  {
    id: "get-found",
    title: "Get found on Google",
    blurb: "Claim your listing, fill it in, add photos and check how it shows up.",
    steps: [
      "claim-and-verify-your-google-business-profile",
      "choose-your-google-categories-services-and-service-area",
      "write-your-google-business-description",
      "photos-that-get-you-found-on-google",
      "make-your-name-address-and-phone-match",
      "check-how-your-business-shows-up-on-google-and-fix-it",
    ],
  },
  {
    id: "review-habit",
    title: "Build a review habit",
    blurb: "Ask for reviews, get more of them and answer every one.",
    steps: [
      "get-more-google-reviews",
      "ask-for-reviews-without-feeling-awkward",
      "how-to-answer-a-google-review",
    ],
  },
  {
    id: "posting-habit",
    title: "Start a posting habit you can keep",
    blurb: "Give every post a job, pick a pace you can hold, know what to post and plan your first 90 days.",
    steps: [
      "give-every-post-one-job",
      "social-media-posting-frequency",
      "what-to-post-when-you-have-nothing-to-say",
      "what-to-post-on-your-google-profile",
      "90-day-posting-plan-you-can-copy",
    ],
  },
  {
    id: "before-you-hire",
    title: "Before you hire anyone",
    blurb: "Know what marketing costs and what to ask before you pay.",
    steps: [
      "what-marketing-really-costs",
      "what-an-seo-audit-is-and-what-to-ask-before-you-pay",
      "local-seo-in-plain-words",
    ],
  },
  {
    id: "win-more-doors",
    title: "Win more doors",
    blurb: "For property management firms: see what owners see, show up when they search, write for them and earn their reviews.",
    steps: [
      "property-management-firms-online-study",
      "how-property-owners-choose-a-manager-online",
      "show-up-when-owners-search-property-management",
      "write-an-owner-page",
      "get-reviews-from-owners-and-residents",
      "one-google-listing-per-community",
    ],
  },
];
