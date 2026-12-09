/**
 * HTTP status codes: the registered codes in common use, with what each means
 * and what to check. Sources: RFC 9110 (HTTP semantics) unless noted.
 */

export type StatusClass = "1xx" | "2xx" | "3xx" | "4xx" | "5xx";

export interface HttpStatus {
  code: number;
  name: string;
  meaning: string;
  /** What to check or do when you get it. */
  tip?: string;
  /** Defining document, when not RFC 9110. */
  spec?: string;
}

export const STATUS_CLASSES: { id: StatusClass; label: string; blurb: string }[] = [
  { id: "1xx", label: "1xx Informational", blurb: "The request was received; the final response follows." },
  { id: "2xx", label: "2xx Success", blurb: "The request worked." },
  { id: "3xx", label: "3xx Redirection", blurb: "Go somewhere else, or use your cached copy." },
  { id: "4xx", label: "4xx Client error", blurb: "Something is wrong with the request." },
  { id: "5xx", label: "5xx Server error", blurb: "The server failed to handle a valid request." },
];

export const classOf = (code: number) => `${Math.floor(code / 100)}xx` as StatusClass;

export const HTTP_STATUS: HttpStatus[] = [
  { code: 100, name: "Continue", meaning: "The server has the request headers and the client can send the body.", tip: "Sent when a client asks with Expect: 100-continue before uploading a large body." },
  { code: 101, name: "Switching Protocols", meaning: "The server is switching to the protocol the client asked for in the Upgrade header.", tip: "Normal at the start of a WebSocket connection." },
  { code: 102, name: "Processing", meaning: "The server is still working on the request; no response yet.", spec: "RFC 2518 (WebDAV)" },
  { code: 103, name: "Early Hints", meaning: "Preliminary headers, usually Link preloads, sent before the final response so the browser can start fetching.", spec: "RFC 8297" },

  { code: 200, name: "OK", meaning: "The request succeeded. The body holds the result." },
  { code: 201, name: "Created", meaning: "The request created a new resource. The Location header usually points to it.", tip: "Typical reply to a successful POST that creates something." },
  { code: 202, name: "Accepted", meaning: "The request was accepted for processing, but the work isn't finished.", tip: "Used for queued or background jobs; check the job's status later." },
  { code: 203, name: "Non-Authoritative Information", meaning: "Success, but a proxy changed the response from the origin server." },
  { code: 204, name: "No Content", meaning: "Success, with nothing to send back.", tip: "Common for DELETE and for saves that don't return data. The response has no body." },
  { code: 205, name: "Reset Content", meaning: "Success; the client should reset the form or view that sent the request." },
  { code: 206, name: "Partial Content", meaning: "Here is the part of the file you asked for with a Range header.", tip: "Normal for video streaming and resumable downloads." },
  { code: 207, name: "Multi-Status", meaning: "The body holds separate statuses for several resources.", spec: "RFC 4918 (WebDAV)" },
  { code: 208, name: "Already Reported", meaning: "These members were already listed earlier in the same multi-status response.", spec: "RFC 5842 (WebDAV)" },
  { code: 226, name: "IM Used", meaning: "The response is the result of instance manipulations (such as a delta) applied to the resource.", spec: "RFC 3229" },

  { code: 300, name: "Multiple Choices", meaning: "There are several representations; the client should pick one." },
  { code: 301, name: "Moved Permanently", meaning: "The resource has a new permanent address, given in the Location header.", tip: "Search engines transfer ranking to the new URL. Browsers may change POST to GET when following it; use 308 to prevent that." },
  { code: 302, name: "Found", meaning: "The resource is temporarily at another address (Location header).", tip: "Keep using the original URL in future. Browsers may change POST to GET; 307 keeps the method." },
  { code: 303, name: "See Other", meaning: "Get the result from another address with a GET request.", tip: "The usual redirect after a form POST, so refreshing doesn't resubmit the form." },
  { code: 304, name: "Not Modified", meaning: "Your cached copy is still current; no body is sent.", tip: "A reply to If-None-Match or If-Modified-Since. It saves bandwidth; it isn't an error." },
  { code: 305, name: "Use Proxy", meaning: "Deprecated. Browsers ignore it for security reasons." },
  { code: 307, name: "Temporary Redirect", meaning: "Temporarily at another address; repeat the same request (same method and body) there." },
  { code: 308, name: "Permanent Redirect", meaning: "Permanently at another address; repeat the same request (same method and body) there." },

  { code: 400, name: "Bad Request", meaning: "The server can't process the request because something in it is malformed.", tip: "Check the body (invalid JSON is a common cause), query parameters and headers." },
  { code: 401, name: "Unauthorized", meaning: "Authentication is needed, or the credentials sent were wrong or expired.", tip: "Check the Authorization header or token, and whether it has expired. Despite the name, it means not authenticated." },
  { code: 402, name: "Payment Required", meaning: "Reserved for future use. Some APIs use it when a plan or quota needs payment." },
  { code: 403, name: "Forbidden", meaning: "The server understood who you are but won't allow this request.", tip: "Logging in again won't help: the account lacks permission, or the server blocks the IP, folder or file." },
  { code: 404, name: "Not Found", meaning: "Nothing exists at this address (or the server won't say whether it does).", tip: "Check the URL for typos, a missing path segment or a wrong ID." },
  { code: 405, name: "Method Not Allowed", meaning: "This address doesn't accept this method (for example POST where only GET works).", tip: "The Allow header lists the methods it does accept." },
  { code: 406, name: "Not Acceptable", meaning: "The server can't produce a response in any format the Accept headers allow." },
  { code: 407, name: "Proxy Authentication Required", meaning: "Like 401, but the proxy between you and the server needs credentials." },
  { code: 408, name: "Request Timeout", meaning: "The client took too long to send the request, so the server closed the connection.", tip: "Often a slow or interrupted upload. Retrying usually works." },
  { code: 409, name: "Conflict", meaning: "The request conflicts with the resource's current state.", tip: "Typical for edit conflicts, duplicate records or version mismatches. Fetch the latest version and try again." },
  { code: 410, name: "Gone", meaning: "The resource was here but has been removed for good.", tip: "Search engines drop a 410 page faster than a 404." },
  { code: 411, name: "Length Required", meaning: "The server needs a Content-Length header." },
  { code: 412, name: "Precondition Failed", meaning: "A condition in the request headers (such as If-Match) wasn't met.", tip: "Someone else changed the resource since you read it." },
  { code: 413, name: "Content Too Large", meaning: "The request body is bigger than the server accepts.", tip: "Upload a smaller file or raise the server's limit (for example client_max_body_size in nginx). Formerly Payload Too Large." },
  { code: 414, name: "URI Too Long", meaning: "The URL is longer than the server will handle.", tip: "Move large data from the query string into a POST body." },
  { code: 415, name: "Unsupported Media Type", meaning: "The server doesn't accept the body's format.", tip: "Check the Content-Type header, for example application/json." },
  { code: 416, name: "Range Not Satisfiable", meaning: "The requested Range is outside the file." },
  { code: 417, name: "Expectation Failed", meaning: "The server can't meet the Expect header's requirement." },
  { code: 418, name: "I'm a teapot", meaning: "An April Fools' joke code from 1998. Some servers use it to turn away unwanted requests.", spec: "RFC 2324" },
  { code: 421, name: "Misdirected Request", meaning: "The request went to a server that can't answer for this host name.", tip: "Can happen when HTTP/2 reuses a connection across domains." },
  { code: 422, name: "Unprocessable Content", meaning: "The request is well-formed, but the data in it isn't valid.", tip: "Common for form and API validation errors; the body usually lists which fields are wrong." },
  { code: 423, name: "Locked", meaning: "The resource is locked.", spec: "RFC 4918 (WebDAV)" },
  { code: 424, name: "Failed Dependency", meaning: "The request failed because a request it depended on failed.", spec: "RFC 4918 (WebDAV)" },
  { code: 425, name: "Too Early", meaning: "The server won't process a request that might be replayed (TLS early data).", spec: "RFC 8470" },
  { code: 426, name: "Upgrade Required", meaning: "Switch to another protocol, named in the Upgrade header, and try again." },
  { code: 428, name: "Precondition Required", meaning: "The server requires a conditional request (such as If-Match) to prevent lost updates.", spec: "RFC 6585" },
  { code: 429, name: "Too Many Requests", meaning: "You've sent too many requests in a given time (rate limiting).", tip: "Wait and retry. The Retry-After header, if present, says how long.", spec: "RFC 6585" },
  { code: 431, name: "Request Header Fields Too Large", meaning: "The headers are too large, often because of a big cookie.", tip: "Clear the site's cookies and try again.", spec: "RFC 6585" },
  { code: 451, name: "Unavailable For Legal Reasons", meaning: "The resource is blocked for legal reasons, such as a court order or government demand.", spec: "RFC 7725" },

  { code: 500, name: "Internal Server Error", meaning: "Something went wrong on the server, and it has no more specific code to report.", tip: "Not caused by your request's format. The server's error log has the real reason." },
  { code: 501, name: "Not Implemented", meaning: "The server doesn't support what the request needs, such as an unknown method." },
  { code: 502, name: "Bad Gateway", meaning: "A gateway or proxy got an invalid response from the server behind it.", tip: "The app behind the proxy (nginx, a load balancer, Cloudflare) crashed, restarted or isn't listening." },
  { code: 503, name: "Service Unavailable", meaning: "The server can't handle requests right now: overloaded or down for maintenance.", tip: "Usually temporary. Retry-After may say when to try again." },
  { code: 504, name: "Gateway Timeout", meaning: "A gateway or proxy didn't get a response from the server behind it in time.", tip: "The app is too slow for this request, or the proxy's timeout is too short." },
  { code: 505, name: "HTTP Version Not Supported", meaning: "The server doesn't support the HTTP version used." },
  { code: 506, name: "Variant Also Negotiates", meaning: "A server configuration error in content negotiation.", spec: "RFC 2295" },
  { code: 507, name: "Insufficient Storage", meaning: "The server has no room to store what's needed to complete the request.", spec: "RFC 4918 (WebDAV)" },
  { code: 508, name: "Loop Detected", meaning: "The server found an infinite loop while processing the request.", spec: "RFC 5842 (WebDAV)" },
  { code: 510, name: "Not Extended", meaning: "Further extensions to the request are required. Obsolete.", spec: "RFC 2774" },
  { code: 511, name: "Network Authentication Required", meaning: "You need to log in to the network first, for example on hotel or airport Wi-Fi.", spec: "RFC 6585" },
];
