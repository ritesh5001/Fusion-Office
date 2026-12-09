/** User-agent strings: browser, engine, OS, device and bots, from pattern matching (no lookup service). */

export interface UaInfo {
  browser: string;
  browserVersion: string;
  engine: string;
  os: string;
  osVersion: string;
  device: "Desktop" | "Mobile" | "Tablet" | "TV" | "Console" | "Bot" | "Unknown";
  vendor?: string;
  model?: string;
  bot?: string;
  notes: string[];
}

const BOTS: [RegExp, string][] = [
  [/Googlebot(?:-[A-Za-z]+)?/, "Googlebot"],
  [/Google-InspectionTool/, "Google Inspection Tool"],
  [/Google-Extended/, "Google-Extended"],
  [/AdsBot-Google/, "Google Ads bot"],
  [/bingbot/i, "Bingbot"],
  [/DuckDuckBot/, "DuckDuckBot"],
  [/YandexBot/, "YandexBot"],
  [/Baiduspider/, "Baiduspider"],
  [/Applebot(-Extended)?/, "Applebot"],
  [/GPTBot/, "GPTBot (OpenAI)"],
  [/ChatGPT-User/, "ChatGPT-User (OpenAI)"],
  [/OAI-SearchBot/, "OAI-SearchBot (OpenAI)"],
  [/ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai/, "Claude (Anthropic)"],
  [/PerplexityBot|Perplexity-User/, "Perplexity"],
  [/CCBot/, "Common Crawl"],
  [/Bytespider/, "Bytespider (ByteDance)"],
  [/meta-externalagent|facebookexternalhit|Facebot/i, "Meta crawler"],
  [/Twitterbot/, "X (Twitter) card bot"],
  [/LinkedInBot/, "LinkedIn bot"],
  [/Slackbot/, "Slack link preview"],
  [/Discordbot/, "Discord link preview"],
  [/TelegramBot/, "Telegram link preview"],
  [/WhatsApp/, "WhatsApp link preview"],
  [/AhrefsBot/, "AhrefsBot"],
  [/SemrushBot/, "SemrushBot"],
  [/MJ12bot/, "Majestic"],
  [/PetalBot/, "PetalBot (Huawei)"],
  [/Amazonbot/, "Amazonbot"],
  [/UptimeRobot/, "UptimeRobot"],
  [/HeadlessChrome/, "Headless Chrome (automation)"],
  [/PhantomJS/, "PhantomJS"],
  [/curl\//, "curl"],
  [/Wget\//, "Wget"],
  [/python-requests|Python-urllib|aiohttp|httpx/, "Python HTTP client"],
  [/axios\//, "axios"],
  [/node-fetch|undici/, "Node.js fetch"],
  [/Go-http-client/, "Go HTTP client"],
  [/okhttp/, "OkHttp (Android/Java)"],
  [/PostmanRuntime/, "Postman"],
  [/insomnia/, "Insomnia"],
  [/Java\//, "Java HTTP client"],
  [/bot|crawler|spider|crawl|slurp/i, "Bot"],
];

const ver = (ua: string, re: RegExp) => ua.match(re)?.[1]?.replace(/_/g, ".") ?? "";

const MAC_NAMES: Record<string, string> = { "10.15": "Catalina or later", "10.14": "Mojave", "10.13": "High Sierra", "10.12": "Sierra" };
const WIN_NT: Record<string, string> = { "10.0": "10 or 11", "6.3": "8.1", "6.2": "8", "6.1": "7", "6.0": "Vista", "5.1": "XP" };

export function parseUserAgent(ua: string): UaInfo {
  const s = ua.trim();
  const notes: string[] = [];
  const info: UaInfo = { browser: "Unknown", browserVersion: "", engine: "", os: "Unknown", osVersion: "", device: "Unknown", notes };
  if (!s) return info;

  for (const [re, name] of BOTS) {
    if (re.test(s)) {
      info.bot = name;
      info.device = "Bot";
      break;
    }
  }

  // Operating system.
  if (/Windows NT/.test(s)) {
    info.os = "Windows";
    const nt = ver(s, /Windows NT (\d+\.\d+)/);
    info.osVersion = WIN_NT[nt] ?? nt;
    if (nt === "10.0") notes.push("Windows 11 reports itself as Windows NT 10.0, so 10 and 11 look the same here. Client Hints (Sec-CH-UA-Platform-Version) tell them apart.");
  } else if (/iPhone|iPad|iPod/.test(s)) {
    info.os = /iPad/.test(s) ? "iPadOS" : "iOS";
    info.osVersion = ver(s, /OS (\d+[_.]\d+(?:[_.]\d+)?)/);
  } else if (/Android/.test(s)) {
    info.os = "Android";
    info.osVersion = ver(s, /Android (\d+(?:\.\d+)*)/);
    if (/Android 10; K\)/.test(s)) notes.push('Chrome on Android now sends a fixed "Android 10; K" for privacy, so the real version and model are hidden.');
  } else if (/CrOS/.test(s)) {
    info.os = "ChromeOS";
    info.osVersion = ver(s, /CrOS \S+ (\d+(?:\.\d+)*)/);
  } else if (/Mac OS X|Macintosh/.test(s)) {
    info.os = "macOS";
    const v = ver(s, /Mac OS X (\d+[_.]\d+(?:[_.]\d+)?)/);
    info.osVersion = MAC_NAMES[v.split(".").slice(0, 2).join(".")] ? `${v} (${MAC_NAMES[v.split(".").slice(0, 2).join(".")]})` : v;
    if (v.startsWith("10.15.7")) notes.push("Browsers freeze the macOS version at 10.15.7, so the real version can't be read from this string.");
  } else if (/Linux/.test(s)) info.os = /Ubuntu/.test(s) ? "Ubuntu Linux" : /Fedora/.test(s) ? "Fedora Linux" : "Linux";
  else if (/PlayStation/.test(s)) info.os = "PlayStation";
  else if (/Xbox/.test(s)) info.os = "Xbox";
  else if (/Tizen/.test(s)) info.os = "Tizen";
  else if (/Web0S|webOS/.test(s)) info.os = "webOS";
  else if (/HarmonyOS/.test(s)) info.os = "HarmonyOS";
  else if (/KaiOS/.test(s)) info.os = "KaiOS";

  // Browser (order matters: most specific first, since many include "Chrome" and "Safari").
  const browsers: [RegExp, string, RegExp][] = [
    [/Edg(?:e|A|iOS)?\//, "Microsoft Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/],
    [/OPR\/|Opera/, "Opera", /(?:OPR|Opera)\/([\d.]+)/],
    [/SamsungBrowser/, "Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    [/UCBrowser/, "UC Browser", /UCBrowser\/([\d.]+)/],
    [/YaBrowser/, "Yandex Browser", /YaBrowser\/([\d.]+)/],
    [/Vivaldi/, "Vivaldi", /Vivaldi\/([\d.]+)/],
    [/Brave/, "Brave", /Brave\/([\d.]+)/],
    [/DuckDuckGo\//, "DuckDuckGo", /DuckDuckGo\/([\d.]+)/],
    [/FxiOS/, "Firefox", /FxiOS\/([\d.]+)/],
    [/CriOS/, "Chrome", /CriOS\/([\d.]+)/],
    [/Firefox\//, "Firefox", /Firefox\/([\d.]+)/],
    [/FBAN|FBAV/, "Facebook in-app browser", /FBAV\/([\d.]+)/],
    [/Instagram/, "Instagram in-app browser", /Instagram ([\d.]+)/],
    [/; wv\)/, "Android WebView", /Chrome\/([\d.]+)/],
    [/HeadlessChrome/, "Headless Chrome", /HeadlessChrome\/([\d.]+)/],
    [/Chrome\//, "Chrome", /Chrome\/([\d.]+)/],
    [/Version\/[\d.]+.*Safari/, "Safari", /Version\/([\d.]+)/],
    [/MSIE|Trident/, "Internet Explorer", /(?:MSIE |rv:)([\d.]+)/],
  ];
  for (const [test, name, v] of browsers) {
    if (test.test(s)) {
      info.browser = name;
      info.browserVersion = ver(s, v);
      break;
    }
  }
  if (info.browser === "Unknown" && info.bot) {
    info.browser = info.bot;
    info.browserVersion = ver(s, /\/([\d.]+)/);
  }
  if (/iPhone|iPad|iPod/.test(s) && info.browser !== "Safari" && !info.bot) notes.push("Every browser on iPhone and iPad uses Apple's WebKit engine, so it renders like Safari.");

  info.engine = /Trident/.test(s) ? "Trident" : /Gecko\/\d/.test(s) && /Firefox/.test(s) ? "Gecko" : /iPhone|iPad|iPod/.test(s) ? "WebKit" : /AppleWebKit/.test(s) && /Chrome|Chromium|Edg|OPR/.test(s) ? "Blink" : /AppleWebKit/.test(s) ? "WebKit" : "";

  // Device.
  if (!info.bot) {
    if (/iPad|Tablet|SM-T\d|Tab\b|Kindle|Silk/.test(s) || (/Android/.test(s) && !/Mobile/.test(s))) info.device = "Tablet";
    else if (/Mobile|iPhone|iPod|Android.*Mobile|Windows Phone|KaiOS/.test(s)) info.device = "Mobile";
    else if (/SmartTV|SMART-TV|Tizen|Web0S|webOS|AppleTV|CrKey|AFT[A-Z]|BRAVIA|HbbTV/.test(s)) info.device = "TV";
    else if (/PlayStation|Xbox|Nintendo/.test(s)) info.device = "Console";
    else if (/Windows|Macintosh|X11|CrOS|Linux/.test(s)) info.device = "Desktop";
    if (/Macintosh/.test(s) && /Version\/\d+.*Safari/.test(s)) notes.push("iPads in desktop mode send a Mac user agent, so this could also be an iPad.");
  }
  if (/iPhone/.test(s)) {
    info.vendor = "Apple";
    info.model = "iPhone";
  } else if (/iPad/.test(s)) {
    info.vendor = "Apple";
    info.model = "iPad";
  } else if (/Android/.test(s)) {
    const m = s.match(/Android [\d.]+;(?: [a-z]{2}-[a-z]{2};)? ([^;)]+?)(?: Build\/[^;)]+)?\)/i);
    const model = m?.[1]?.trim();
    if (model && model !== "K" && !/^wv$/.test(model)) {
      info.model = model;
      info.vendor = /^SM-|Galaxy/i.test(model) ? "Samsung" : /^Pixel/i.test(model) ? "Google" : /^(Redmi|Mi |M2|POCO|Xiaomi)/i.test(model) ? "Xiaomi" : /^(CPH|OPPO)/i.test(model) ? "OPPO" : /^(RMX|realme)/i.test(model) ? "realme" : /^(V\d{4}|vivo)/i.test(model) ? "vivo" : /^(ONEPLUS|[A-Z]{2}\d{4})/i.test(model) && /oneplus/i.test(s) ? "OnePlus" : /^moto|^XT\d/i.test(model) ? "Motorola" : /Nokia/i.test(model) ? "Nokia" : undefined;
    }
  }
  return info;
}

export const SAMPLE_UAS: { label: string; ua: string }[] = [
  { label: "Chrome on Windows", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
  { label: "Safari on iPhone", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" },
  { label: "Chrome on Android", ua: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  { label: "Samsung Internet", ua: "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36" },
  { label: "Firefox on Mac", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0" },
  { label: "Edge", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0" },
  { label: "Googlebot", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/131.0.6778.69 Safari/537.36" },
  { label: "GPTBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot" },
  { label: "curl", ua: "curl/8.7.1" },
];
