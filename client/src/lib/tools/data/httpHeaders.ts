/** HTTP headers people look up: what each does, where it's sent, and an example value. */

export interface HttpHeader {
  name: string;
  dir: "request" | "response" | "both";
  group: "general" | "caching" | "auth" | "cors" | "security" | "content" | "cookies" | "conditional" | "client-hints" | "proxy" | "other";
  meaning: string;
  example: string;
  tip?: string;
}

export const HEADER_GROUPS: { id: HttpHeader["group"]; label: string }[] = [
  { id: "general", label: "General" },
  { id: "content", label: "Content" },
  { id: "caching", label: "Caching" },
  { id: "conditional", label: "Conditional" },
  { id: "auth", label: "Authentication" },
  { id: "cookies", label: "Cookies" },
  { id: "cors", label: "CORS" },
  { id: "security", label: "Security" },
  { id: "proxy", label: "Proxies" },
  { id: "client-hints", label: "Client hints" },
  { id: "other", label: "Other" },
];

export const HTTP_HEADERS: HttpHeader[] = [
  { name: "Host", dir: "request", group: "general", meaning: "The domain (and port) the request is for. Required in HTTP/1.1; HTTP/2 and 3 use the :authority pseudo-header instead.", example: "Host: www.example.com" },
  { name: "User-Agent", dir: "request", group: "general", meaning: "The browser or program making the request, with its version and platform.", example: "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) …", tip: "Easily faked; don't rely on it for security." },
  { name: "Accept", dir: "request", group: "content", meaning: "Media types the client can handle, with optional preference weights (q).", example: "Accept: application/json, text/plain;q=0.8" },
  { name: "Accept-Language", dir: "request", group: "content", meaning: "Languages the user prefers, in order.", example: "Accept-Language: en-IN, en;q=0.9, hi;q=0.8" },
  { name: "Accept-Encoding", dir: "request", group: "content", meaning: "Compression the client understands.", example: "Accept-Encoding: gzip, deflate, br, zstd" },
  { name: "Content-Type", dir: "both", group: "content", meaning: "The media type of the body, and its character set or multipart boundary.", example: "Content-Type: application/json; charset=utf-8", tip: "A wrong Content-Type is the most common reason an API rejects a valid body." },
  { name: "Content-Length", dir: "both", group: "content", meaning: "Size of the body in bytes.", example: "Content-Length: 348" },
  { name: "Content-Encoding", dir: "both", group: "content", meaning: "Compression applied to the body.", example: "Content-Encoding: br" },
  { name: "Content-Disposition", dir: "response", group: "content", meaning: "Whether to show the body in the browser (inline) or download it as a file, and the file name.", example: 'Content-Disposition: attachment; filename="invoice-0042.pdf"', tip: "Use filename* with UTF-8 encoding for non-English file names." },
  { name: "Content-Language", dir: "response", group: "content", meaning: "The language of the content for its intended audience.", example: "Content-Language: en-IN" },
  { name: "Transfer-Encoding", dir: "both", group: "content", meaning: "How the body is framed over the connection. HTTP/1.1 only; not allowed in HTTP/2.", example: "Transfer-Encoding: chunked" },
  { name: "Range", dir: "request", group: "content", meaning: "Ask for only part of a resource, for resuming downloads and video seeking.", example: "Range: bytes=0-1023" },
  { name: "Content-Range", dir: "response", group: "content", meaning: "Which part of the resource a 206 Partial Content response holds.", example: "Content-Range: bytes 0-1023/146515" },
  { name: "Accept-Ranges", dir: "response", group: "content", meaning: "Whether the server supports range requests.", example: "Accept-Ranges: bytes" },
  { name: "Location", dir: "response", group: "general", meaning: "Where to go next: the target of a 3xx redirect, or the new resource after 201 Created.", example: "Location: https://www.example.com/orders/1042" },
  { name: "Retry-After", dir: "response", group: "general", meaning: "How long to wait before retrying, after 429 Too Many Requests or 503 Service Unavailable.", example: "Retry-After: 120" },
  { name: "Allow", dir: "response", group: "general", meaning: "Methods the resource supports. Required with 405 Method Not Allowed.", example: "Allow: GET, POST, OPTIONS" },
  { name: "Server", dir: "response", group: "general", meaning: "Software running the server.", example: "Server: nginx", tip: "Leave out version numbers so attackers learn less." },
  { name: "Date", dir: "both", group: "general", meaning: "When the message was sent, in GMT.", example: "Date: Wed, 09 Dec 2026 10:15:00 GMT" },
  { name: "Connection", dir: "both", group: "general", meaning: "Whether to keep the connection open after this request (HTTP/1.1 only).", example: "Connection: keep-alive" },
  { name: "Upgrade", dir: "both", group: "general", meaning: "Switch the connection to another protocol, mostly WebSocket.", example: "Upgrade: websocket" },
  { name: "Link", dir: "response", group: "general", meaning: "Related resources: preload hints, pagination, canonical URL.", example: 'Link: </fonts/inter.woff2>; rel=preload; as=font; crossorigin' },

  { name: "Cache-Control", dir: "both", group: "caching", meaning: "Caching rules: how long a response may be stored and reused, and by whom.", example: "Cache-Control: public, max-age=31536000, immutable", tip: "no-cache means revalidate before reuse; no-store means never store." },
  { name: "Expires", dir: "response", group: "caching", meaning: "Date after which the response is stale. Ignored when Cache-Control max-age is present.", example: "Expires: Thu, 10 Dec 2026 10:15:00 GMT" },
  { name: "Age", dir: "response", group: "caching", meaning: "Seconds the response has been in a shared cache such as a CDN.", example: "Age: 3600" },
  { name: "Vary", dir: "response", group: "caching", meaning: "Request headers that change the response, so caches store separate copies.", example: "Vary: Accept-Encoding, Accept-Language" },
  { name: "ETag", dir: "response", group: "conditional", meaning: "A version identifier for the resource, for conditional requests.", example: 'ETag: "33a64df551425fcc55e4d42a148795d9f25f89d4"' },
  { name: "Last-Modified", dir: "response", group: "conditional", meaning: "When the resource last changed.", example: "Last-Modified: Tue, 08 Dec 2026 18:30:00 GMT" },
  { name: "If-None-Match", dir: "request", group: "conditional", meaning: "Send the resource only if its ETag has changed; otherwise the server answers 304 Not Modified.", example: 'If-None-Match: "33a64df551425fcc55e4d42a148795d9f25f89d4"' },
  { name: "If-Modified-Since", dir: "request", group: "conditional", meaning: "Send the resource only if it changed after this date.", example: "If-Modified-Since: Tue, 08 Dec 2026 18:30:00 GMT" },
  { name: "If-Match", dir: "request", group: "conditional", meaning: "Only apply this change if the resource still has this ETag (prevents lost updates).", example: 'If-Match: "33a64df5"', tip: "The server answers 412 Precondition Failed if someone else changed it first." },
  { name: "If-Unmodified-Since", dir: "request", group: "conditional", meaning: "Only apply the request if the resource hasn't changed since this date.", example: "If-Unmodified-Since: Tue, 08 Dec 2026 18:30:00 GMT" },

  { name: "Authorization", dir: "request", group: "auth", meaning: "Credentials for the request: a bearer token, Basic user and password, or another scheme.", example: "Authorization: Bearer eyJhbGciOiJIUzI1NiIs…", tip: "Never log it, and remove it before sharing HAR files or screenshots." },
  { name: "WWW-Authenticate", dir: "response", group: "auth", meaning: "Sent with 401 Unauthorized: which authentication scheme to use.", example: 'WWW-Authenticate: Bearer realm="api", error="invalid_token"' },
  { name: "Proxy-Authorization", dir: "request", group: "auth", meaning: "Credentials for a proxy server.", example: "Proxy-Authorization: Basic dXNlcjpwYXNz" },
  { name: "X-API-Key", dir: "request", group: "auth", meaning: "An API key, by a common convention (not a standard).", example: "X-API-Key: sk_test_51H…" },

  { name: "Cookie", dir: "request", group: "cookies", meaning: "Cookies the browser has stored for this site.", example: "Cookie: session=abc123; theme=dark" },
  { name: "Set-Cookie", dir: "response", group: "cookies", meaning: "Ask the browser to store a cookie, with its lifetime and security flags.", example: "Set-Cookie: session=abc123; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400", tip: "Session cookies should be Secure, HttpOnly and SameSite=Lax or Strict." },

  { name: "Origin", dir: "request", group: "cors", meaning: "The site a cross-origin or POST request comes from.", example: "Origin: https://app.example.com" },
  { name: "Access-Control-Allow-Origin", dir: "response", group: "cors", meaning: "Which origins may read this response from JavaScript.", example: "Access-Control-Allow-Origin: https://app.example.com", tip: "* can't be combined with credentials; echo a checked origin instead, and add Vary: Origin." },
  { name: "Access-Control-Allow-Methods", dir: "response", group: "cors", meaning: "Methods allowed for cross-origin requests (in the preflight answer).", example: "Access-Control-Allow-Methods: GET, POST, PUT, DELETE" },
  { name: "Access-Control-Allow-Headers", dir: "response", group: "cors", meaning: "Request headers allowed for cross-origin requests.", example: "Access-Control-Allow-Headers: Content-Type, Authorization" },
  { name: "Access-Control-Allow-Credentials", dir: "response", group: "cors", meaning: "Whether cookies and auth headers may be sent and the response read.", example: "Access-Control-Allow-Credentials: true" },
  { name: "Access-Control-Expose-Headers", dir: "response", group: "cors", meaning: "Response headers JavaScript may read beyond the safe defaults.", example: "Access-Control-Expose-Headers: X-Request-Id, Content-Disposition" },
  { name: "Access-Control-Max-Age", dir: "response", group: "cors", meaning: "Seconds the browser may cache a preflight answer.", example: "Access-Control-Max-Age: 7200" },
  { name: "Access-Control-Request-Method", dir: "request", group: "cors", meaning: "Sent in a preflight OPTIONS request: the method the real request will use.", example: "Access-Control-Request-Method: PUT" },
  { name: "Access-Control-Request-Headers", dir: "request", group: "cors", meaning: "Sent in a preflight: the headers the real request will carry.", example: "Access-Control-Request-Headers: content-type, authorization" },

  { name: "Strict-Transport-Security", dir: "response", group: "security", meaning: "HSTS: the browser must use HTTPS for this site from now on.", example: "Strict-Transport-Security: max-age=63072000; includeSubDomains; preload" },
  { name: "Content-Security-Policy", dir: "response", group: "security", meaning: "Which scripts, styles, images and frames the page may load. The main defence against XSS.", example: "Content-Security-Policy: default-src 'self'; img-src 'self' data:; frame-ancestors 'none'" },
  { name: "X-Content-Type-Options", dir: "response", group: "security", meaning: "Stops browsers guessing a different content type than the one sent.", example: "X-Content-Type-Options: nosniff" },
  { name: "X-Frame-Options", dir: "response", group: "security", meaning: "Whether other sites may show this page in a frame (clickjacking protection). CSP frame-ancestors replaces it.", example: "X-Frame-Options: DENY" },
  { name: "Referrer-Policy", dir: "response", group: "security", meaning: "How much of the current URL is sent as Referer when following links.", example: "Referrer-Policy: strict-origin-when-cross-origin" },
  { name: "Permissions-Policy", dir: "response", group: "security", meaning: "Which browser features (camera, microphone, location) the page and its frames may use.", example: "Permissions-Policy: camera=(), microphone=(), geolocation=()" },
  { name: "Cross-Origin-Opener-Policy", dir: "response", group: "security", meaning: "Isolates the page from windows it opens or is opened by.", example: "Cross-Origin-Opener-Policy: same-origin" },
  { name: "Cross-Origin-Embedder-Policy", dir: "response", group: "security", meaning: "Only load cross-origin resources that opt in. Needed with COOP for SharedArrayBuffer.", example: "Cross-Origin-Embedder-Policy: require-corp" },
  { name: "Cross-Origin-Resource-Policy", dir: "response", group: "security", meaning: "Which sites may embed this resource.", example: "Cross-Origin-Resource-Policy: same-site" },
  { name: "Referer", dir: "request", group: "security", meaning: "The page that linked to or requested this resource. (Spelled with one r since HTTP/1.0.)", example: "Referer: https://www.example.com/pricing" },
  { name: "Sec-Fetch-Site", dir: "request", group: "security", meaning: "Whether the request comes from the same origin, same site, another site, or the user directly.", example: "Sec-Fetch-Site: cross-site" },
  { name: "Sec-Fetch-Mode", dir: "request", group: "security", meaning: "The request mode: navigate, cors, no-cors or same-origin.", example: "Sec-Fetch-Mode: cors" },
  { name: "Sec-Fetch-Dest", dir: "request", group: "security", meaning: "What the response will be used as: document, image, script, empty (fetch)…", example: "Sec-Fetch-Dest: empty" },

  { name: "X-Forwarded-For", dir: "request", group: "proxy", meaning: "The client IP address chain, added by proxies and load balancers.", example: "X-Forwarded-For: 203.0.113.7, 10.0.0.2", tip: "Trust only the entries your own proxies add; clients can send fake ones." },
  { name: "X-Forwarded-Proto", dir: "request", group: "proxy", meaning: "The protocol the client used to reach the proxy (http or https).", example: "X-Forwarded-Proto: https" },
  { name: "X-Forwarded-Host", dir: "request", group: "proxy", meaning: "The Host the client originally asked for.", example: "X-Forwarded-Host: www.example.com" },
  { name: "Forwarded", dir: "request", group: "proxy", meaning: "The standard replacement for the X-Forwarded-* headers.", example: "Forwarded: for=203.0.113.7;proto=https;host=www.example.com" },
  { name: "Via", dir: "both", group: "proxy", meaning: "Proxies the message passed through.", example: "Via: 1.1 varnish, 1.1 cloudfront" },
  { name: "X-Real-IP", dir: "request", group: "proxy", meaning: "The client IP, set by nginx and some proxies.", example: "X-Real-IP: 203.0.113.7" },
  { name: "CF-Connecting-IP", dir: "request", group: "proxy", meaning: "The visitor's IP address as seen by Cloudflare.", example: "CF-Connecting-IP: 203.0.113.7" },

  { name: "Sec-CH-UA", dir: "request", group: "client-hints", meaning: "Browser brand and major version (user-agent client hint).", example: 'Sec-CH-UA: "Chromium";v="131", "Google Chrome";v="131"' },
  { name: "Sec-CH-UA-Mobile", dir: "request", group: "client-hints", meaning: "Whether the browser is on a mobile device.", example: "Sec-CH-UA-Mobile: ?1" },
  { name: "Sec-CH-UA-Platform", dir: "request", group: "client-hints", meaning: "The operating system.", example: 'Sec-CH-UA-Platform: "Android"' },
  { name: "Accept-CH", dir: "response", group: "client-hints", meaning: "Client hints the server would like on later requests.", example: "Accept-CH: Sec-CH-UA-Platform-Version, Sec-CH-UA-Model" },
  { name: "Save-Data", dir: "request", group: "client-hints", meaning: "The user turned on data saving; send lighter pages and images.", example: "Save-Data: on" },

  { name: "X-Request-ID", dir: "both", group: "other", meaning: "An ID to trace one request across services and logs (a convention).", example: "X-Request-ID: 7f3c2a1e-9b0d-4c55-8a11-2f6e9c8d4b10" },
  { name: "Idempotency-Key", dir: "request", group: "other", meaning: "A unique key so a retried POST (like a payment) isn't applied twice.", example: "Idempotency-Key: 9f1c6c2e-4d55-4a7e-b0e5-1c2d3e4f5a6b" },
  { name: "RateLimit-Limit", dir: "response", group: "other", meaning: "Requests allowed in the current window. Many APIs use X-RateLimit-Limit.", example: "RateLimit-Limit: 100" },
  { name: "RateLimit-Remaining", dir: "response", group: "other", meaning: "Requests left in the current window.", example: "RateLimit-Remaining: 42" },
  { name: "RateLimit-Reset", dir: "response", group: "other", meaning: "Seconds until the window resets.", example: "RateLimit-Reset: 30" },
  { name: "X-Robots-Tag", dir: "response", group: "other", meaning: "Search engine rules (noindex, nofollow) for files that can't carry a robots meta tag, like PDFs.", example: "X-Robots-Tag: noindex, nofollow" },
  { name: "Server-Timing", dir: "response", group: "other", meaning: "Server-side timings that show up in the browser's dev tools.", example: "Server-Timing: db;dur=53, app;dur=47.2" },
  { name: "Alt-Svc", dir: "response", group: "other", meaning: "The same site is also available on another protocol, such as HTTP/3.", example: 'Alt-Svc: h3=":443"; ma=86400' },
  { name: "DNT", dir: "request", group: "other", meaning: "Do Not Track. Deprecated and ignored by most sites; Global Privacy Control (Sec-GPC) replaced it.", example: "DNT: 1" },
  { name: "Sec-GPC", dir: "request", group: "other", meaning: "Global Privacy Control: the user doesn't want their data sold or shared.", example: "Sec-GPC: 1" },
];
