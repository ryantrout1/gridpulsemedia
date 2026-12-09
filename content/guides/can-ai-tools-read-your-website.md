---
title: "Can AI Tools Read Your Website? Check in Five Minutes"
seoTitle: "Can ChatGPT and Google Read Your Site? Check robots.txt | Grid Pulse Media"
description: "One small file on your website tells search engines and AI tools whether they may read it. Here is how to open it, which names to look for, what each one does by its maker's own words, and how to fix a block you did not mean."
date: "2026-12-09"
topic: found
minutes: 5
keywords: "robots.txt, ai crawlers, gptbot, oai-searchbot, claudebot, perplexitybot, google-extended, block ai, chatgpt can't see my site"
type: how-to
updated: "2026-12-09"
takeaways: ["Open your website address with /robots.txt on the end to see the file that tells bots what they may read.", "Look for the search names: Googlebot, OAI-SearchBot, Claude-SearchBot and PerplexityBot. A Disallow: / under one of them shuts that tool out.", "The training names (GPTBot, ClaudeBot, Google-Extended) are separate, and their makers say blocking them does not stop search.", "If you find a block you did not mean, ask your website person to remove those lines, then check again."]
faqs: [{"question": "What if my site has no robots.txt file?", "answer": "Then the address shows a not found page, and no bot is being turned away by it. That is fine for most small business sites."}, {"question": "Should I block AI tools from training on my site?", "answer": "That is your call. OpenAI, Anthropic and Google each list their training bot separately from their search bot, so you can say no to training and still allow search."}, {"question": "Does allowing these bots get my business named in AI answers?", "answer": "No one can promise that. Allowing them only means the tools are not told to stay away. What they say still depends on everything else about your business online."}, {"question": "Can a bot read my site even if robots.txt says no?", "answer": "Some can. OpenAI says robots.txt rules may not apply to fetches a ChatGPT user asks for, and Perplexity says its user fetcher generally ignores robots.txt. The file controls the automatic crawlers."}]
---

# Can AI Tools Read Your Website? Check in Five Minutes

Every website can have a small file called robots.txt that tells search engines and AI tools which pages they may read. A line or two in it can shut out a tool your customers use. When we checked 50 property management firms, 1 of the 43 websites we could read told at least one search or AI tool to stay away ([see the study](/guides/property-management-firms-online-study/)). Checking yours takes about five minutes.

**You need:** your website address.

## Step 1. Open your robots.txt file

In your browser, type your website address with /robots.txt on the end, for example www.yourbusiness.com/robots.txt.

- **A page of plain text appears:** that is the file. Go to Step 2.
- **A not found page appears:** your site has no robots.txt, so nothing is turned away by one. You are done.

## Step 2. Look for these names

The file is made of short groups. Each group starts with a User-agent line naming a bot, followed by Allow or Disallow lines. A group that says `Disallow: /` tells that bot to stay off the whole site. A group for `User-agent: *` applies to every bot that does not have its own group.

Look for groups for these names:

| Name | Whose | What its maker says it does |
| --- | --- | --- |
| Googlebot | Google | Crawls for Google Search, including its search features ([Google's list of its crawlers](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers)) |
| OAI-SearchBot | OpenAI | Search in ChatGPT; OpenAI recommends allowing it so your site can appear in search results ([OpenAI's crawler page](https://developers.openai.com/api/docs/bots)) |
| Claude-SearchBot | Anthropic | Improves Claude's search results; Anthropic says blocking it may reduce your site's visibility ([Anthropic's crawler page](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)) |
| PerplexityBot | Perplexity | Surfaces and links websites in Perplexity's results, and is not used to train AI models ([Perplexity's crawler page](https://docs.perplexity.ai/guides/bots)) |
| GPTBot | OpenAI | Training; OpenAI says it is set separately from OAI-SearchBot |
| ClaudeBot | Anthropic | Training; Anthropic says blocking it keeps your future pages out of its training data |
| Google-Extended | Google | A setting for Google's Gemini AI; Google says it does not affect inclusion in Google Search ([Google's Google-Extended page](https://developers.google.com/crawling/docs/google-extended)) |

## Step 3. Decide what you want

For most local businesses the choice is simple:

- **The search names** (Googlebot, OAI-SearchBot, Claude-SearchBot, PerplexityBot): if you want those tools to be able to read your site when they answer a customer, none of them should have `Disallow: /`. Check the `User-agent: *` group too, since it covers any bot without its own group.
- **The training names** (GPTBot, ClaudeBot, Google-Extended): your choice. Their makers list them separately from search, so blocking them is not the same as blocking search.

## Step 4. Fix a block you did not mean

Robots.txt is usually set by whoever built your website, or by a setting in your site builder. Send your website person the lines you found and ask them to remove the `Disallow: /` lines under the search names. If you run the site yourself, search your site builder's help pages for "robots.txt" for the exact steps.

OpenAI says a change can take about 24 hours to show in its search ([OpenAI's crawler page](https://developers.openai.com/api/docs/bots)).

## Step 5. Check again

Open your robots.txt again after the change and read the groups once more. You can also run our [free check](/check/), which reads your robots.txt and tells you if it turns away Google, ChatGPT search, Claude or Perplexity.

## What robots.txt does not do

It is a request, not a lock. OpenAI says robots.txt rules may not apply to pages a ChatGPT user asks it to open, and Perplexity says its user fetcher generally ignores robots.txt ([OpenAI's crawler page](https://developers.openai.com/api/docs/bots), [Perplexity's crawler page](https://docs.perplexity.ai/guides/bots)). And allowing every tool does not mean any of them will name you. It only means they are not told to stay away. For the rest, see [Check If ChatGPT and Google's AI Name Your Business](/guides/check-if-ai-tools-name-your-business/).

## Check your work

- You opened your robots.txt, or found that your site has none.
- None of Googlebot, OAI-SearchBot, Claude-SearchBot or PerplexityBot has `Disallow: /`, unless you chose that.
- The `User-agent: *` group does not have `Disallow: /`.

## If you would rather hand this off

We build and run our clients' websites, including this file, and we check it for you. See [what we run for you](/services/), or [get started](https://www.gridpulsemedia.com/start/).
