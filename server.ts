import "dotenv/config";
import express from "express";
import { createServer as createViteServer } from "vite";
import axios from "axios";
import { HttpsProxyAgent } from "https-proxy-agent";
import * as cheerio from "cheerio";
import cors from "cors";
import path from "path";
import fs from "fs";

let proxyList: string[] = [];

let workingDomains = {
  hollywood: 'https://vegamovies.mq',
  bollywood: 'https://rogmovies.club'
};

async function updateWorkingDomains() {
  try {
    console.log("Checking for updated working domains from vglist.top...");
    
    // Fetch Hollywood Redirect Site
    try {
      const resH = await axios.get('https://vglist.top/?re=vegamovies', { timeout: 15000 });
      const $h = cheerio.load(resH.data);
      const linkH = $h('a[href^="http"]').last().attr('href');
      if (linkH && linkH.includes('http')) {
        const url = new URL(linkH).origin;
        if (url !== workingDomains.hollywood) {
          console.log(`Detected new Hollywood domain: ${url}`);
          workingDomains.hollywood = url;
        }
      }
    } catch (e) {
      console.error("Failed to update Hollywood domain:", e.message);
    }

    // Fetch Bollywood Redirect Site
    try {
      const resB = await axios.get('https://vglist.top/?re=rogmovies', { timeout: 15000 });
      const $b = cheerio.load(resB.data);
      const linkB = $b('a[href^="http"]').last().attr('href');
      if (linkB && linkB.includes('http')) {
        const url = new URL(linkB).origin;
        if (url !== workingDomains.bollywood) {
          console.log(`Detected new Bollywood domain: ${url}`);
          workingDomains.bollywood = url;
        }
      }
    } catch (e) {
      console.error("Failed to update Bollywood domain:", e.message);
    }

    console.log("Current working domains:", workingDomains);
  } catch (err) {
    console.error('Failed to fetch domain updates:', err);
  }
}

async function fetchProxies() {
  try {
    const res = await axios.get('https://raw.githubusercontent.com/dpangestuw/Free-Proxy/main/http_proxies.txt');
    proxyList = res.data.split('\n').map((p: string) => p.trim()).filter((p: string) => p.length > 0);
    console.log(`Loaded ${proxyList.length} HTTP proxies.`);
  } catch (err) {
    console.error('Failed to fetch proxy list:', err);
  }
}

// Fetch proxies initially and refresh every hour
fetchProxies();
setInterval(fetchProxies, 60 * 60 * 1000);

// Initialize domains and refresh every 24 hours
updateWorkingDomains();
setInterval(updateWorkingDomains, 24 * 60 * 60 * 1000);

function getRandomProxy(): HttpsProxyAgent<string> | undefined {
  if (proxyList.length === 0) return undefined;
  const proxyStr = proxyList[Math.floor(Math.random() * proxyList.length)];
  return new HttpsProxyAgent(`http://${proxyStr}`);
}

async function fetchWithProxyRetry(url: string, retries = 3, maxContentLength = 10 * 1024 * 1024): Promise<any> {
  try {
    console.log(`Fetching ${url}`);
    return await axios.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
      timeout: 10000,
      maxContentLength,
    });
  } catch (e: any) {
    if (retries <= 0 || !axios.isAxiosError(e) || e.response?.status === 404) {
      throw e;
    }

    console.log(`Failed fetching ${url}, retrying... (${retries} left). Reason: ${e.message}`);

    // Fallback 1: Googlebot Simulator
    if (retries === 3) {
      try {
        console.log(`Trying Googlebot UA for ${url}`);
        return await axios.get(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
          timeout: 10000,
          maxContentLength,
        });
      } catch (err) {
        return fetchWithProxyRetry(url, retries - 1, maxContentLength);
      }
    } else if (retries === 2) {
      // Fallback 2: Codetabs proxy
      try {
        console.log(`Trying codetabs proxy for ${url}`);
        const res = await axios.get('https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(url), { timeout: 15000, maxContentLength });
        if (res.request && res.request.res) {
          res.request.res.responseUrl = url;
        } else {
          res.request = { res: { responseUrl: url } };
        }
        return res;
      } catch (err) {
        return fetchWithProxyRetry(url, retries - 1, maxContentLength);
      }
    } else if (retries === 1) {
      // Fallback 3: Allorigins proxy
      try {
        console.log(`Trying allorigins proxy for ${url}`);
        const res = await axios.get('https://api.allorigins.win/get?url=' + encodeURIComponent(url), { timeout: 15000, maxContentLength: maxContentLength * 1.5 }); // allorigins wraps it, maybe allow more
        return { data: res.data.contents, request: { res: { responseUrl: url } } };
      } catch (err) {
        return fetchWithProxyRetry(url, retries - 1, maxContentLength);
      }
    } else {
      const httpsAgent = getRandomProxy();
      try {
        console.log(`Trying free IP proxy for ${url}`);
        const res = await axios.get(url, {
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" },
          timeout: 15000,
          httpsAgent,
          maxContentLength,
        });
        return res;
      } catch (proxyError) {
        return fetchWithProxyRetry(url, retries - 1, maxContentLength);
      }
    }
  }
}

// Removed Firebase imports and initialization

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // Helper to check for excluded domains
  const isExcludedUrl = (href: string) => {
    // Exclude common static assets
    if (href.match(/\.(css|js|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|otf|map)$/i)) return true;
    
    const excludedDomains = [
      "vegamovies-apk.com",
      "vegamovies.run",
      "telegram.me",
      "t.me",
      "facebook.com",
      "twitter.com",
      "instagram.com",
      "youtube.com",
      "whatsapp.com",
      "pinterest.com",
      "linkedin.com",
      "discord.gg",
      "apk-download",
      "play.google.com",
      "apps.apple.com",
      "fastestvpn.com",
      "nordvpn.com",
      "expressvpn.com",
      "surfshark.com",
      "1xbet",
      "sbobet",
      "betway",
      "hostinger",
      "wpengine",
      "amazon.in",
      "flipkart.com",
      "onrender.com",
      "render.com",
      "t.co"
    ];
    return excludedDomains.some(domain => href.toLowerCase().includes(domain.toLowerCase()));
  };

  const getCleanTitle = (title: string) => {
    let clean = title.replace(/^Download\s+/i, '');
    const yearMatch = clean.match(/\s*(?:\(\d{4}\)|\[\d{4}\])/);
    if (yearMatch && yearMatch.index !== undefined) {
      clean = clean.substring(0, yearMatch.index).trim();
    } else {
      clean = clean.split(/\s+(Blu-Ray|480p|720p|1080p|2160p|Dual Audio|WEB-DL|HDRip|HDTV|CAMRip|x264|x265)/i)[0].trim();
    }
    return clean;
  };

  // Helper to extract movie details from a single page
  const extractMovieDetails = async ($: cheerio.CheerioAPI, url: string, baseUrl: string) => {
    // 1. Precise Title Extraction
    const title = $("h1.post-title").text().trim() || $("h1.entry-title").text().trim() || $("title").text().trim();
    const cleanTitle = getCleanTitle(title);
    
    // 2. Poster Extraction
    let poster = "";
    try {
      const jsonLd = $('script[type="application/ld+json"]');
      jsonLd.each((_, el) => {
        const content = JSON.parse($(el).html() || "{}");
        const graph = content["@graph"] || [content];
        const article = graph.find((item: any) => 
          item["@type"] === "BlogPosting" || 
          item["@type"] === "Article" || 
          item["@type"] === "Movie" ||
          item["@type"] === "VideoObject"
        );
        if (article?.image?.url) poster = article.image.url;
        else if (article?.image) {
          if (typeof article.image === 'string') poster = article.image;
          else if (Array.isArray(article.image)) poster = article.image[0];
        }
      });
    } catch (e) {}

    if (!poster) {
      poster = $('meta[property="og:image"]').attr('content') || 
               $('meta[name="twitter:image"]').attr('content') || 
               $('link[rel="image_src"]').attr('href') || "";
    }
    
    if (!poster) {
      const posterImg = $(".wp-post-image, .attachment-post-thumbnail, .featured-image img, .post-thumbnail img").first();
      poster = posterImg.attr("src") || posterImg.attr("data-src") || "";
    }

    if (!poster) {
      const firstImg = $(".page-body img, .entry-content img, article img").first();
      poster = firstImg.attr("src") || firstImg.attr("data-src") || "";
    }

    if (poster && !poster.startsWith("http") && !poster.startsWith("data:")) {
      poster = new URL(poster, baseUrl).href;
    }
    
    // 3. Metadata Extraction
    const info: Record<string, string> = {};
    
    const metadataSelectors = [
      ".page-body p", ".entry-content p", ".page-body li", ".entry-content li",
      ".mvic-info p", ".movie-info p", ".info-split p", ".imdb-info p",
      "div[class*='info'] p", "div[class*='info'] li",
      ".elementor-widget-text-editor p", ".elementor-widget-text-editor li",
      ".post-content p", ".post-content li", ".article-content p", ".article-content li"
    ].join(", ");

    $(metadataSelectors).each((_, el) => {
      // Skip if this element is inside a comments section
      if ($(el).closest('[class*="comment"], [id*="comment"], .reply').length > 0) return;

      let text = $(el).text().trim();
      
      // Sometimes labels are in strong/b tags, ensure we have a clean string
      text = text.replace(/\s+/g, ' ');

      if ((text.includes(":") || text.includes(" - ") || text.toLowerCase().startsWith("genre")) && text.length < 200 && !text.toLowerCase().includes("http")) {
        let separator = text.includes(":") ? ":" : " - ";
        
        // Handle cases where "Genre Action, Drama" might not have a colon
        if (!text.includes(":") && !text.includes(" - ") && text.toLowerCase().startsWith("genre")) {
           text = text.replace(/genre/i, "Genre:");
           separator = ":";
        }

        const parts = text.split(separator);
        const key = parts[0].trim().replace(/[^a-zA-Z\s]/g, "");
        const value = parts.slice(1).join(separator).trim();
        
        if (key && value && key.length >= 2 && key.length < 40 && value.length < 300) {
          const genericKeys = ["download", "links", "click", "here", "watch", "online", "note", "says", "reply"];
          if (!genericKeys.some(gk => key.toLowerCase().includes(gk))) {
            // Capitalize first letter of key for consistency
            const cleanKey = key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
            info[cleanKey] = value;
          }
        }
      }
    });

    // Fallback specifically for Genre if it wasn't found
    if (!info["Genre"] && !info["Genres"]) {
      $("div, p, li, span").each((_, el) => {
        const text = $(el).text().trim().replace(/\s+/g, ' ');
        if (text.toLowerCase().startsWith("genre") && text.length < 100) {
          const value = text.replace(/^genres?\s*[:\-]?\s*/i, "").trim();
          if (value && value.length > 2) {
            info["Genre"] = value;
          }
        }
      });
    }

    // 4. Download Links
    const downloadLinks: { label: string; url: string }[] = [];
    const hostname = new URL(url).hostname;
    
    const rawLinks: { label: string; url: string }[] = [];

    $("a").each((_, el) => {
      const href = $(el).attr("href");
      if (!href || !href.startsWith("http") || href.includes(hostname)) return;

      const text = $(el).text().trim();
      const btn = $(el).find("button");
      const btnText = btn.text().trim();
      
      const isDownload = href.includes("drive") || href.includes("link") || href.includes("nexdrive") ||
                        href.includes("gdtot") || href.includes("hubcloud") || href.includes("katdrive") ||
                        href.includes("sharer") || href.includes("vcloud") || 
                        (btn.length > 0 && (btnText.toLowerCase().includes("download") || btnText.toLowerCase().includes("cloud") || btnText.toLowerCase().includes("drive") || btnText.toLowerCase().includes("link"))) ||
                        text.toLowerCase().includes("download") || btnText.toLowerCase().includes("download") ||
                        text.toLowerCase().includes("direct") || text.toLowerCase().includes("cloud");

      const isRelatedPost = Boolean(href.match(/\/[a-z0-9]*(-[a-z0-9]+){4,}\/?$/i)) || 
                            href.includes("vegamovies") || href.includes("rogmovies") || 
                            href.includes("dotmovies") || href.includes("uhdmovies");

      if (isDownload && !isExcludedUrl(href) && !isRelatedPost) {
        let label = text || btnText || "Download Link";
        
        let quality = "";
        let size = "";
        let episode = "";
        
        const extractInfo = (textToParse: string) => {
          if (!textToParse) return;
          const qMatch = textToParse.match(/\b(480p|720p|1080p|2160p|4K|HEVC|10Bit|x264|x265|HDR)\b/i);
          const sMatch = textToParse.match(/\[\d+(?:\.\d+)?\s*(?:MB|GB)(?:\/E)?\]/i);
          const eMatch = textToParse.match(/\b(Season\s*\d+|S\d+|Episode\s*\d+|EP\s*\d+|S\d+E\d+|Pack|Batch)\b/i);
          
          if (qMatch && !quality) quality = qMatch[0].toUpperCase();
          if (sMatch && !size) size = sMatch[0].toUpperCase();
          if (eMatch && !episode) episode = eMatch[0].toUpperCase();
        };

        extractInfo(label);
        
        let current = $(el);
        for (let p = 0; p < 5; p++) {
          if (quality && size && episode) break;
          
          const parent = current.parent();
          if (parent.length) {
            const clone = parent.clone();
            clone.children().remove();
            extractInfo(clone.text().trim());
          }
          
          let prev = current.prev();
          let siblingCount = 0;
          while (prev.length && siblingCount < 10) {
            extractInfo(prev.text().trim());
            if (quality && size && episode) break;
            prev = prev.prev();
            siblingCount++;
          }
          
          current = current.parent();
          if (!current.length || current.is("body")) break;
        }

        const prefixParts = [episode, quality, size].filter(Boolean);
        const prefix = prefixParts.join(" - ");
        
        if (label.toLowerCase().includes("download") || label.length < 5 || label.toLowerCase() === "click here") {
          label = prefix ? prefix : label;
        } else {
          label = prefix ? `${prefix} - ${label}` : label;
        }

        // Clean up redundant info in label
        let cleanLabel = label.replace(/[^\x00-\x7F]/g, "").replace(/\s+/g, " ").trim();
        
        // Exclude specific unwanted labels like G-Direct
        const isExcludedLabel = cleanLabel.toLowerCase().includes("g-direct");

        if (!isExcludedLabel && !rawLinks.find(l => l.url === href)) {
          rawLinks.push({ label: cleanLabel || "Download Link", url: href });
        }
      }
    });

    // Resolve protector links (like nexdrive.pro -> vcloud.zip -> direct link)
    const resolvedDownloadLinks: { label: string; url: string; originalUrl: string; vcloudUrl?: string }[] = [];
    
    for (const link of rawLinks) {
      let finalUrl = link.url;
      let solved = false;
      let vcloudUrlStr: string | undefined = undefined;
      
      // Native Resolver for Nexdrive and V-Cloud
      let vcloudLinks: string[] = [];
      if (finalUrl.includes("nexdrive.pro") || finalUrl.includes("vcloud.zip")) {
        try {
          console.log(`Resolving native link: ${finalUrl}`);
          let htmlData = "";
          
          // Use our robust internal fetcher
          const res = await fetchWithProxyRetry(finalUrl, 2);
          htmlData = res.data;
          
          if (finalUrl.includes("nexdrive.pro")) {
            const $sub = cheerio.load(htmlData);
            $sub('a[href*="vcloud.zip"]').each((_, el) => {
              const h = $sub(el).attr("href");
              if (h && !vcloudLinks.includes(h)) vcloudLinks.push(h);
            });
            
            if (vcloudLinks.length === 0) {
              const fallbackMatch = htmlData.match(/https:\/\/vcloud\.zip\/[a-zA-Z0-9]+/);
              if (fallbackMatch) vcloudLinks.push(fallbackMatch[0]);
            }
          } else if (finalUrl.includes("vcloud.zip")) {
            vcloudLinks.push(finalUrl);
          }
        } catch (e: any) {
          console.error(`Failed native resolution for ${finalUrl}:`, e.message);
        }
      }
      
      if (vcloudLinks.length > 0) {
        for (let i = 0; i < vcloudLinks.length; i++) {
          const vUrlStr = vcloudLinks[i];
          let epLabel = link.label;
          if (vcloudLinks.length > 1) {
             epLabel = `${link.label} - Episode ${i + 1}`;
          }
          // Intentionally keep finalUrl as the vcloudUrlStr instead of resolving it immediately
          // This prevents scraping timeouts and speeds up load times.
          // The frontend will resolve the stream via /api/url when the user clicks 'Fast Download' or 'Stream'
          resolvedDownloadLinks.push({ label: epLabel, url: vUrlStr, originalUrl: link.url, vcloudUrl: vUrlStr });
        }
      } else {
        resolvedDownloadLinks.push({ label: link.label, url: finalUrl, originalUrl: link.url });
      }
    }

    delete info["Source"];

    // Clean up V-Cloud [Resumable] from labels
    resolvedDownloadLinks.forEach(l => {
      l.label = l.label
        .replace(/V-Cloud\s*\[?Resumable\]?\s*[-|:]?\s*/gi, "")
        .replace(/V\s*Cloud\s*Resumable\s*[-|:]?\s*/gi, "")
        .replace(/^-\s*/, "")
        .trim();
    });

    return { title, cleanTitle, poster, info, downloadLinks: resolvedDownloadLinks };
  };

  // API Route for Smart Search (search websites directly)
  app.get("/api/movies/search", async (req, res) => {
    const query = req.query.q as string;
    const category = req.query.category as string; // 'hollywood' or 'bollywood'

    if (!query) {
      return res.status(400).json({ error: "Query parameter 'q' is required" });
    }

    try {
      // Search websites directly
      const variations = new Set<string>();
      variations.add(query);
      if (!/\d$/.test(query)) {
        variations.add(query + " 2");
        variations.add(query + " 3");
      }
      const tokens = query.trim().split(/\s+/);
      if (tokens.length > 1) variations.add(tokens.slice(0, -1).join(' '));
      if (tokens.length > 2) variations.add(tokens.slice(0, -2).join(' '));

      const queries = Array.from(variations);
      const allResults: any[] = [];
      const seenUrls = new Set<string>();

      const fetchWebsiteResults = async (origin: string) => {
        try {
          const fetchPromises = queries.map(async (q) => {
            const searchApiUrl = `${origin}/search.php?q=${encodeURIComponent(q)}`;
            const searchRes = await fetchWithProxyRetry(searchApiUrl, 3);
            return searchRes.data?.hits || [];
          });
          
          const resultsNested = await Promise.allSettled(fetchPromises);
          
          for (const pRes of resultsNested) {
            if (pRes.status === 'fulfilled' && Array.isArray(pRes.value)) {
              for (const hit of pRes.value) {
                const doc = hit.document;
                let itemUrl = doc.permalink;
                if (itemUrl && !itemUrl.startsWith("http")) {
                  try { itemUrl = new URL(itemUrl, origin).href; } catch(e) {}
                }
                if (itemUrl && !seenUrls.has(itemUrl)) {
                  seenUrls.add(itemUrl);
                  allResults.push({
                    title: doc.post_title,
                    cleanTitle: doc.post_title,
                    thumbnail: doc.post_thumbnail || `https://picsum.photos/seed/${encodeURIComponent(doc.post_title)}/300/450`,
                    url: itemUrl,
                    isFromDb: false
                  });
                }
              }
            }
          }
        } catch (err: any) {
          console.error(`Website Search Error (${origin}):`, err.message);
        }
      };

      const fetchTasks = [];
      if (!category || category === 'hollywood') {
        fetchTasks.push(fetchWebsiteResults(workingDomains.hollywood));
      }
      if (!category || category === 'bollywood') {
        fetchTasks.push(fetchWebsiteResults(workingDomains.bollywood));
      }

      await Promise.all(fetchTasks);

      res.json({
        title: `Website Search Results for "${query}"`,
        description: `Found ${allResults.length} expanded results on websites`,
        url: `Search: ${query}`,
        results: allResults,
        source: 'website'
      });

    } catch (err: any) {
      console.error("Search API Error:", err);
      res.status(500).json({ error: "Search failed", details: err.message });
    }
  });

  // API Route for Auto Scrape Search
  app.get("/api/movies/search-scrape", async (req, res) => {
    const query = req.query.q as string;
    const category = req.query.category as string;

    if (!query) {
      return res.status(400).json({ error: "Query parameter 'q' is required" });
    }

    try {
      // Search websites directly
      const variations = new Set<string>();
      variations.add(query);
      if (!/\d$/.test(query)) {
        variations.add(query + " 2");
        variations.add(query + " 3");
      }
      const tokens = query.trim().split(/\s+/);
      if (tokens.length > 1) variations.add(tokens.slice(0, -1).join(' '));
      if (tokens.length > 2) variations.add(tokens.slice(0, -2).join(' '));

      const queries = Array.from(variations);
      const allResults: any[] = [];
      const seenUrls = new Set<string>();

      const fetchWebsiteResults = async (origin: string) => {
        try {
          const fetchPromises = queries.map(async (q) => {
            const searchApiUrl = `${origin}/search.php?q=${encodeURIComponent(q)}`;
            const searchRes = await fetchWithProxyRetry(searchApiUrl, 3);
            return searchRes.data?.hits || [];
          });
          
          const resultsNested = await Promise.allSettled(fetchPromises);
          
          for (const pRes of resultsNested) {
            if (pRes.status === 'fulfilled' && Array.isArray(pRes.value)) {
              for (const hit of pRes.value) {
                const doc = hit.document;
                let itemUrl = doc.permalink;
                if (itemUrl && !itemUrl.startsWith("http")) {
                  try { itemUrl = new URL(itemUrl, origin).href; } catch(e) {}
                }
                if (itemUrl && !seenUrls.has(itemUrl)) {
                  seenUrls.add(itemUrl);
                  allResults.push({
                    title: doc.post_title,
                    cleanTitle: doc.post_title,
                    thumbnail: doc.post_thumbnail || `https://picsum.photos/seed/${encodeURIComponent(doc.post_title)}/300/450`,
                    url: itemUrl,
                    baseUrl: origin
                  });
                }
              }
            }
          }
        } catch (err: any) {
          console.error(`Website Search Error (${origin}):`, err.message);
        }
      };

      const fetchTasks = [];
      if (!category || category === 'hollywood') {
        fetchTasks.push(fetchWebsiteResults(workingDomains.hollywood));
      }
      if (!category || category === 'bollywood') {
        fetchTasks.push(fetchWebsiteResults(workingDomains.bollywood));
      }

      await Promise.all(fetchTasks);
      
      const topResults = allResults.slice(0, 10);
      
      const deepScrapedResults = await Promise.all(topResults.map(async (item) => {
        try {
          const subRes = await fetchWithProxyRetry(item.url, 2);
          const sub$ = cheerio.load(subRes.data);
          const details = await extractMovieDetails(sub$, item.url, item.baseUrl || workingDomains.hollywood);
          return { ...item, ...details };
        } catch (e) {
          return item;
        }
      }));

      res.json({
        title: `Deep Search Results for "${query}"`,
        description: `Found ${deepScrapedResults.length} detailed results on websites`,
        url: `Search: ${query}`,
        results: deepScrapedResults,
        source: 'website-deep'
      });

    } catch (err: any) {
      console.error("Search Scrape API Error:", err);
      res.status(500).json({ error: "Search scrape failed", details: err.message });
    }
  });

  // API Route for Scraping
  app.post("/api/scrape", async (req, res) => {
    const { url, fullPage = false } = req.body;

    if (!url) {
      return res.status(400).json({ error: "URL is required" });
    }

    try {
      new URL(url);
    } catch (e) {
      return res.status(400).json({ error: "Invalid URL format. Please enter a valid URL starting with http:// or https://" });
    }

    try {
      // Special handling for vegamovies search API
      let targetUrl = url;
      if ((url.includes("vegamovies.") || url.includes("rogmovies.")) && (url.includes("/search.html") || url.includes("/search.php") || url.includes("/?s="))) {
        const urlObj = new URL(url);
        const searchQuery = urlObj.searchParams.get("q");
        if (searchQuery) {
          const variations = new Set<string>();
          variations.add(searchQuery);
          
          if (!/\d$/.test(searchQuery)) {
            variations.add(searchQuery + " 2");
            variations.add(searchQuery + " 3");
          }

          const tokens = searchQuery.trim().split(/\s+/);
          if (tokens.length > 1) {
            variations.add(tokens.slice(0, -1).join(' '));
          }
          if (tokens.length > 2) {
            variations.add(tokens.slice(0, -2).join(' '));
          }

          const queries = Array.from(variations);
          
          try {
            const fetchPromises = queries.map(async (q) => {
              const searchApiUrl = `${urlObj.origin}/search.php?q=${encodeURIComponent(q)}`;
              const searchRes = await fetchWithProxyRetry(searchApiUrl, 3);
              return searchRes.data?.hits || [];
            });
            
            const resultsNested = await Promise.allSettled(fetchPromises);
            
            const allResults: any[] = [];
            const seenUrls = new Set<string>();
            
            for (const pRes of resultsNested) {
              if (pRes.status === 'fulfilled' && Array.isArray(pRes.value)) {
                for (const hit of pRes.value) {
                  const doc = hit.document;
                  let itemUrl = doc.permalink;
                  if (itemUrl && !itemUrl.startsWith("http")) {
                    try { itemUrl = new URL(itemUrl, urlObj.origin).href; } catch(e) {}
                  }
                  
                  if (itemUrl && !seenUrls.has(itemUrl)) {
                    seenUrls.add(itemUrl);
                    allResults.push({
                      title: doc.post_title,
                      cleanTitle: doc.post_title,
                      thumbnail: doc.post_thumbnail || `https://picsum.photos/seed/${encodeURIComponent(doc.post_title)}/300/450`,
                      url: itemUrl
                    });
                  }
                }
              }
            }
            
            if (allResults.length > 0) {
              return res.json({
                title: `Combined Search Results for "${searchQuery}"`,
                description: `Found ${allResults.length} expanded results`,
                url: url,
                results: allResults
              });
            }
          } catch(err: any) {
            console.error("Vegamovies Multi-Search API error:", err.message);
          }
        }
      }

      const response = await fetchWithProxyRetry(targetUrl, 3);

      const finalUrl = response.request?.res?.responseUrl || url;
      const $ = cheerio.load(response.data);
      const baseUrl = new URL(finalUrl).origin;

      // 1. Check if this is a list page (home, category, search) or a single post
      const isSinglePost = $("body").hasClass("single") || $("body").hasClass("single-post") || $("h1.post-title").length > 0 || $("h1.entry-title").length > 0 || url.includes("-movie-download") || url.includes("/download-");
      
      const results: any[] = [];
      
      // If it's a list page, extract multiple items
      if (!isSinglePost) {
        const selectors = ["article", ".post-item", ".blog-post", ".recent-post-item", ".movie-item", ".post-card", ".type-post", ".post", "figure"];
        
        selectors.forEach(selector => {
          $(selector).each((_, el) => {
            const linkEl = $(el).find("a").first();
            const imgEl = $(el).find("img").first();
            
            let title = linkEl.text().trim() || imgEl.attr("alt") || imgEl.attr("title") || $(el).find("h2, h3, .title, .post-title").first().text().trim() || "";
            let itemUrl = linkEl.attr("href");
            
            if (itemUrl && !itemUrl.startsWith("http")) {
              try { itemUrl = new URL(itemUrl, baseUrl).href; } catch(e) {}
            }

            let thumbnail = imgEl.attr("src") || imgEl.attr("data-src") || imgEl.attr("data-lazy-src") || 
                            imgEl.attr("data-original") || imgEl.attr("srcset")?.split(" ")[0];
            
            if (!thumbnail) {
              const style = $(el).find(".post-thumbnail, .thumb, .image").attr("style");
              if (style && style.includes("url(")) {
                const match = style.match(/url\(['"]?([^'"]+)['"]?\)/);
                if (match) thumbnail = match[1];
              }
            }

            if (thumbnail && !thumbnail.startsWith("http") && !thumbnail.startsWith("data:")) {
              try { thumbnail = new URL(thumbnail, baseUrl).href; } catch(e) {}
            }
            
            title = title.replace(/\s+/g, ' ').trim();

            const isBaseUrl = itemUrl.replace(/\/$/, '') === baseUrl.replace(/\/$/, '');
            const isLogo = thumbnail && (thumbnail.toLowerCase().includes('logo') || thumbnail.toLowerCase().includes('banner') || thumbnail.toLowerCase().includes('favicon'));
            const isGenericTitle = title.toLowerCase().includes("download bollywood");

            if (itemUrl && itemUrl.startsWith("http") && title && title.length > 2 && !isExcludedUrl(itemUrl)) {
              if (!isBaseUrl && !isLogo && !isGenericTitle && !results.find(r => r.url === itemUrl) && itemUrl !== url) {
                results.push({
                  title,
                  cleanTitle: getCleanTitle(title),
                  thumbnail: thumbnail || `https://picsum.photos/seed/${encodeURIComponent(title)}/300/450`,
                  url: itemUrl
                });
              }
            }
          });
        });

        // Fallback if selectors didn't catch anything
        if (results.length === 0) {
          $("a:has(img)").each((_, el) => {
            let itemUrl = $(el).attr("href");
            if (!itemUrl) return;
            if (!itemUrl.startsWith("http")) {
              try { itemUrl = new URL(itemUrl, baseUrl).href; } catch(e) {}
            }
            if (!itemUrl.startsWith("http") || isExcludedUrl(itemUrl) || itemUrl === url) return;
            
            const imgEl = $(el).find("img").first();
            let title = imgEl.attr("alt") || imgEl.attr("title") || $(el).attr("title") || $(el).parent().find("h2, h3, .title").text().trim() || "";
            title = title.replace(/\s+/g, ' ').trim();
            
            let thumbnail = imgEl.attr("src") || imgEl.attr("data-src") || imgEl.attr("data-lazy-src") || imgEl.attr("data-original");
            
            if (thumbnail && !thumbnail.startsWith("http") && !thumbnail.startsWith("data:")) {
              try { thumbnail = new URL(thumbnail, baseUrl).href; } catch(e) {}
            }

            const isBaseUrl = itemUrl.replace(/\/$/, '') === baseUrl.replace(/\/$/, '');
            const isLogo = thumbnail && (thumbnail.toLowerCase().includes('logo') || thumbnail.toLowerCase().includes('banner') || thumbnail.toLowerCase().includes('favicon'));
            const isGenericTitle = title.toLowerCase().includes("download bollywood");

            if (title && title.length > 2 && !isBaseUrl && !isLogo && !isGenericTitle) {
              if (!results.find(r => r.url === itemUrl)) {
                results.push({
                  title,
                  cleanTitle: getCleanTitle(title),
                  thumbnail: thumbnail || `https://picsum.photos/seed/${encodeURIComponent(title)}/300/450`,
                  url: itemUrl
                });
              }
            }
          });
        }

        // DEEP SCRAPE: If fullPage is true and we have results, fetch details for each
        if (fullPage && results.length > 0) {
          // Limit to first 18 results to avoid extreme latency
          const topResults = results.slice(0, 18);
          const deepResults = await Promise.all(topResults.map(async (item) => {
            try {
              const subRes = await fetchWithProxyRetry(item.url, 2);
              const sub$ = cheerio.load(subRes.data);
              const details = await extractMovieDetails(sub$, item.url, baseUrl);
              return { ...item, ...details };
            } catch (e) {
              return item; // Fallback to basic info on error
            }
          }));
          
          // Replace results with deep results
          results.splice(0, topResults.length, ...deepResults);
        }
      }

      // 2. Extract details for the main URL
      const mainDetails = await extractMovieDetails($, finalUrl, baseUrl);
      
      // 4. Pagination Extraction
      let nextPageUrl = null;
      
      // Try standard WordPress/Common pagination selectors
      let nextLink = $("a.next, a.next-page, a.page-numbers.next, a.next-btn, .pagination-next a, .next-posts-link, .nextpostslink, a[rel='next']").first();
      
      if (!nextLink.length) {
        // Fallback 1: Search for links containing exactly "Next", "Older", or "»" text to avoid matching movie titles with the word 'next'
        $("a").each((_, el) => {
          const linkText = $(el).text().trim().toLowerCase();
          const href = $(el).attr("href");
          if (href && (linkText === "next" || linkText === "next »" || linkText === "next page" || linkText === "older" || linkText === "older posts" || linkText === "»" || linkText === ">")) {
            if (!href.includes("/download-")) { // Safety check: typical movie slugs start with download-
              nextLink = $(el);
              return false; // break loop
            }
          }
        });
      }

      if (nextLink.length) {
        const nextHref = nextLink.attr("href");
        if (nextHref && nextHref.startsWith("http") && !isExcludedUrl(nextHref)) {
          nextPageUrl = nextHref;
        }
      }

      // Fallback 2: If still not found, look for numeric pagination (e.g., if we are on page 1, look for page 2)
      if (!nextPageUrl) {
        const currentUrl = url.endsWith("/") ? url : url + "/";
        const pageMatch = currentUrl.match(/\/page\/(\d+)\/?$/);
        const currentPage = pageMatch ? parseInt(pageMatch[1]) : 1;
        const nextPage = currentPage + 1;
        
        const targetPattern = pageMatch 
          ? currentUrl.replace(/\/page\/\d+\/?$/, `/page/${nextPage}/`)
          : currentUrl + `page/${nextPage}/`;

        // Check if any link on the page matches this next page pattern
        $("a").each((_, el) => {
          const href = $(el).attr("href");
          if (href && (href === targetPattern || href === targetPattern.replace(/\/$/, ""))) {
            nextPageUrl = href;
            return false;
          }
        });
      }
      
      if (nextPageUrl) {
        console.log(`Found next page: ${nextPageUrl}`);
      }

      // 3. Full Page Extraction (Metadata only)
      let fullContent = null;
      if (fullPage) {
        const allLinks: { text: string; href: string }[] = [];
        $("a").each((_, el) => {
          const href = $(el).attr("href");
          if (href && href.startsWith("http") && !isExcludedUrl(href)) {
            allLinks.push({ text: $(el).text().trim() || "No Text", href });
          }
        });

        const allImages: string[] = [];
        $("img").each((_, el) => {
          const src = $(el).attr("src") || $(el).attr("data-src");
          if (src) allImages.push(src);
        });

        const allText: string[] = [];
        $("p, h1, h2, h3, h4, h5, h6, li").each((_, el) => {
          const text = $(el).text().trim();
          if (text.length > 20) allText.push(text);
        });

        fullContent = {
          links: allLinks,
          images: [...new Set(allImages)],
          text: allText,
          html: response.data.substring(0, 50000),
        };
      }

      res.json({
        ...mainDetails,
        url: finalUrl,
        fullContent,
        nextPageUrl,
        results: results.slice(0, 40),
      });

    } catch (error: any) {
      console.error("Scraping error:", error.message);
      
      let errorMessage = "Failed to scrape the website.";
      let statusCode = 500;

      if (axios.isAxiosError(error)) {
        if (error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN') {
          errorMessage = "The website could not be reached. Please check the URL or ensure the site is online.";
          statusCode = 404;
        } else if (error.code === 'ECONNABORTED') {
          errorMessage = "The request timed out. The website might be down or loading too slowly.";
          statusCode = 408;
        } else if (error.response) {
          statusCode = error.response.status;
          if (statusCode === 404) {
            errorMessage = "The requested page was not found on the server (404).";
          } else if (statusCode === 403 || statusCode === 401) {
            errorMessage = `Access forbidden (${statusCode}). The site might be using Cloudflare or blocking automated scrapers.`;
          } else if (statusCode >= 500) {
            errorMessage = `The target website encountered a server error (${statusCode}).`;
          } else {
            errorMessage = `The website returned an error (${statusCode}).`;
          }
        } else if (error.request) {
          errorMessage = "No response received from the website. It might be blocking automated requests or your network is down.";
        }
      }

      res.status(statusCode).json({ 
        error: errorMessage, 
        details: error.message 
      });
    }
  });

  // API Route to manually trigger domain refresh
  app.post("/api/admin/refresh-domains", async (req, res) => {
    await updateWorkingDomains();
    res.json({ success: true, workingDomains });
  });

  // API Route to get current config
  app.get("/api/config", (req, res) => {
    res.json({ workingDomains });
  });

  // Dedicated API for vcloud link extraction (Mirroring Faroffbot/Piratedplayer)
  app.all("/api/extract", async (req, res) => {
    try {
      const url = req.method === 'GET' ? req.query.url : req.body.url;
      if (!url || typeof url !== 'string') {
        return res.status(400).json({ error: "URL is required" });
      }

      const dlUrl = await extractVcloudUrl(url);
      return res.json({ url: dlUrl });
    } catch (error: any) {
      console.error(error);
      return res.status(error.message?.includes("Could not find any stream servers") ? 404 : 500)
                .json({ error: error.message || "Failed to extract vcloud link" });
    }
  });

  // Direct redirect service for streams
  app.get(["/api/url", "/api/url/*"], async (req, res) => {
    try {
      let url = req.query.url as string;
      if (!url && req.params[0]) {
         // Handle /api/url/https://... format
         url = req.params[0];
         if (req.params[0].startsWith('http')) {
           url = req.params[0];
         } else {
           // Might be missing : after http
           url = req.params[0].replace('http/', 'http://').replace('https/', 'https://');
         }
      }
      
      if (!url || typeof url !== 'string') {
        return res.status(400).send("URL parameter or path is required (e.g. /api/url?url=... or /api/url/https://...)");
      }

      const dlUrl = await extractVcloudUrl(url);
      return res.redirect(dlUrl);
    } catch (error: any) {
      console.error(error);
      return res.status(500).send(error.message || "Failed to resolve stream URL");
    }
  });

    // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

// Helper to extract direct link from vcloud.zip
async function extractVcloudUrl(vcloudUrl: string): Promise<string> {
  try {
    // If the input URL is already a piratedplayer link, extract the real target URL first
    if (vcloudUrl.includes('piratedplayer.onrender.com')) {
      try {
        const urlParam = new URL(vcloudUrl).searchParams.get('url');
        if (urlParam) {
          console.log(`Self-resolving piratedplayer input URL: ${urlParam}`);
          vcloudUrl = urlParam;
        }
      } catch (e) {}
    }

    // Check if the URL is already a direct download link or a known file server
    const lowerUrl = vcloudUrl.toLowerCase();
    if (lowerUrl.includes('/hub.') || lowerUrl.includes('.direct.') || lowerUrl.includes('/dl.') || lowerUrl.match(/\.(mkv|mp4|avi|zip|rar|7z)$/)) {
      console.log(`URL seems to be a direct link, skipping extraction: ${vcloudUrl}`);
      return vcloudUrl;
    }

    console.log(`Native resolving vcloud link: ${vcloudUrl}`);
    // Use the robust internal fetcher with a 5MB limit for HTML pages
    const res1 = await fetchWithProxyRetry(vcloudUrl, 2, 5 * 1024 * 1024);
    const text1 = res1.data;
    
    // Pattern from Faroffbot/Piratedplayer: var url = '...'
    const tokenMatch = text1.match(/var\s+url\s*=\s*'([^']+)'/);
    if (!tokenMatch) {
       // Check for hubcloud or vcloud if we are stuck on a redirect
       const fallbackMatch = text1.match(/https?:\/\/(?:hubcloud|vcloud|nexdrive)\.[a-z]+\/[^\s'"]+/i);
       if (fallbackMatch && fallbackMatch[0] !== vcloudUrl) return fallbackMatch[0];
       throw new Error("Could not find token URL in vcloud page");
    }
    
    let tokenUrl = tokenMatch[1];
    if (!tokenUrl.startsWith('http')) {
      tokenUrl = new URL(tokenUrl, vcloudUrl).toString();
    }

    // If tokenUrl looks like a direct link, don't fetch it
    const lowerTokenUrl = tokenUrl.toLowerCase();
    if (lowerTokenUrl.includes('/hub.') || lowerTokenUrl.includes('.direct.') || lowerTokenUrl.includes('/dl.')) {
        return tokenUrl;
    }

    // Fetch token page
    console.log(`Fetching vcloud token page: ${tokenUrl}`);
    const res2 = await fetchWithProxyRetry(tokenUrl, 2, 5 * 1024 * 1024);
    const text2 = res2.data;

    let resultUrl = "";

    // Look for the fsl button (high priority)
    const fslMatch = text2.match(/href="([^"]+)"[^>]*id="fsl"/i);
    if (fslMatch) {
       resultUrl = fslMatch[1];
    } else {
      // Fallback: look for generic high speed / server download links
      const otherMatch = text2.match(/href="([^"]+)"[^>]*>.*?Download \[Server.*\]/i);
      if (otherMatch) {
          resultUrl = otherMatch[1];
      } else {
        // Another fallback: look for direct links in scripts
        const directMatch = text2.match(/https?:\/\/[\w.-]+\.direct\.[\w.-]+\/[^\s'"]+/i);
        if (directMatch) resultUrl = directMatch[0];
      }
    }

    if (!resultUrl) throw new Error("Could not find any stream servers on the page.");

    // Clean up result if it still contains intermediary player URLs
    if (resultUrl.includes('piratedplayer.onrender.com')) {
      try {
        const urlParam = new URL(resultUrl).searchParams.get('url');
        if (urlParam) {
           console.log(`Cleaned up intermediary player URL from result: ${urlParam}`);
           resultUrl = urlParam;
        }
      } catch (e) {}
    }

    return resultUrl;
  } catch (e: any) {
    console.error(`Error extracting vcloud url: ${e.message}`);
    throw e;
  }
}

startServer();
