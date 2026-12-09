---
title: "Spell Out Your Business Details on Your Home Page"
seoTitle: "Local Business Structured Data in Plain Words | Grid Pulse Media"
description: "A short block of code on your home page tells Google your business name, address, phone and hours in a form it reads without guessing. Here is what goes in it, how to add it, and how to test it in about 30 minutes."
date: "2026-12-09"
topic: found
minutes: 30
keywords: "schema, structured data, local business markup, json-ld, rich results test, ai search, chatgpt, home page code"
type: how-to
updated: "2026-12-09"
takeaways: ["Google's local business format needs two details: your business name and your address.", "Add your phone, website and hours too, written exactly as they are on your Google listing.", "Test your home page with Google's Rich Results Test before and after you add it.", "Google says it does not guarantee this changes how you show up, and that its AI answers do not require it. Do it so your site and your listing say the same thing in every form."]
faqs: [{"question": "Will this get my business named in AI answers?", "answer": "Nobody can promise that. Google says structured data is not required for its AI features, and that it does not guarantee features that use structured data will show up. What it does is state your details in one exact, readable place that has to match your Google listing."}, {"question": "Do I need to know how to code?", "answer": "No. Fill in the block in Step 3 with your own details and hand it to whoever runs your website. Adding it is a copy and paste for them."}, {"question": "What if I have more than one location?", "answer": "Give each location its own page on your website, and put a block with that location's own address, phone, hours and page link on that page."}, {"question": "How do I know if my site already has it?", "answer": "Put your home page address into Google's Rich Results Test. If it finds a local business item, check that the name, address and phone match your Google listing exactly. Our free check looks for it too."}]
---

# Spell Out Your Business Details on Your Home Page

Your home page shows people your name, address, phone and hours. A short block of code, called structured data, says the same things in a form Google reads without having to guess what each line is. When we checked 50 property management firms, 76% of the websites we could read either did not have this block, left out the phone or address, or gave details that differ from the firm's Google listing ([see the study](/guides/property-management-firms-online-study/)). This takes about 30 minutes, plus however long your website person takes to paste it in.

**You need:** your Google listing open next to you, your home page address, and the name of whoever can edit your website.

## Step 1. Check what your home page says now

Open Google's [Rich Results Test](https://search.google.com/test/rich-results), paste in your home page address and run it. Look for a local business item in the results.

- **Nothing found:** your home page does not have the block yet. Go to Step 2.
- **A local business item found:** open it and compare the name, address and phone to your Google listing, character by character. If anything differs, fix it in Step 3.

You can also run our [free check](/check/). It looks for the same block and tells you if the phone or address in it differs from your Google listing.

## Step 2. Gather your details exactly as your Google listing has them

Write these down the way your Google listing shows them, so the two match:

- Business name
- Street address, city, state and ZIP
- Phone number, with the country code (for the US, +1)
- Your website address
- Your hours for each day

Google's page on local business structured data lists the name and address as required, and the phone, website link and hours among the recommended details ([Google's local business structured data page](https://developers.google.com/search/docs/appearance/structured-data/local-business)). If your details are not the same everywhere yet, do [Make Your Name, Address and Phone Number Match Everywhere](/guides/make-your-name-address-and-phone-match/) first.

## Step 3. Fill in the block

Copy this and replace everything in square brackets with your own details. Keep the quotation marks and commas where they are. Delete a day's line from the hours if you are closed that day.

```
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "name": "[Your business name]",
  "url": "[https://www.yourwebsite.com/]",
  "telephone": "[+1-555-555-0100]",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "[123 Main St]",
    "addressLocality": "[City]",
    "addressRegion": "[State, like AZ]",
    "postalCode": "[ZIP]",
    "addressCountry": "US"
  },
  "openingHoursSpecification": [
    { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "[09:00]", "closes": "[17:00]" },
    { "@type": "OpeningHoursSpecification", "dayOfWeek": "Saturday", "opens": "[10:00]", "closes": "[14:00]" }
  ]
}
</script>
```

Write hours in 24 hour time, so 5 PM is 17:00.

## Step 4. Add it to your home page

Send the filled-in block to whoever runs your website and ask them to paste it into your home page's code, inside the head section. Most site builders have a place for custom code on a page. If you run the site yourself, search your site builder's help pages for "add code to page header" for the exact clicks.

If you have more than one location, each location's page gets its own block with that location's details and its own page address in the url line.

## Step 5. Test it again

Run the [Rich Results Test](https://search.google.com/test/rich-results) on your home page again. You want a local business item with no errors, showing the same name, address and phone as your Google listing. If it shows an error, send the message to your website person.

## Step 6. Change it whenever your listing changes

New phone number, new hours, a move: change this block the same day you change your Google listing. A block that says your old hours is worse than none, because it disagrees with everything else.

## What this does and does not do

Google says local business structured data lets you tell it details such as your hours, and that it does not guarantee features that use structured data will show up in its results ([Google's local business structured data page](https://developers.google.com/search/docs/appearance/structured-data/local-business)). Google also says structured data is not required for its AI features, and that keeping your Business Profile accurate and up to date can help your business show up in its AI responses as well as its regular results ([Google's page on AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)).

So this is not a trick for getting picked. It is one more place where your details are stated exactly, and it has to agree with your listing, your website text and your directories.

## Use AI to fill in the block

Any AI chat tool works, such as ChatGPT, Claude or Gemini. Use this, and check every line it gives back against your Google listing:

> Fill in this local business structured data block using only the details below. Do not add anything I did not give you. If a detail is missing, leave its line out and tell me which ones you left out. Details: [paste your name, address, phone with country code, website and hours]. Block: [paste the block from Step 3].

## Check your work

- The Rich Results Test finds a local business item on your home page with no errors.
- Its name, address and phone match your Google listing exactly.
- You have a note to change it the same day you change your listing.

## If you would rather hand this off

We build and run our clients' websites, and we keep this block in step with your Google listing along with everything else. See [what we run for you](/services/), or [get started](https://www.gridpulsemedia.com/start/).
