/** IPv4 and IPv6 maths: subnets, CIDR splits, ranges to CIDR, and address formats. BigInt throughout. */

export type Family = 4 | 6;

export interface Ip {
  family: Family;
  value: bigint;
}

const BITS = (f: Family) => (f === 4 ? 32 : 128);
const MAX = (f: Family) => (1n << BigInt(BITS(f))) - 1n;

export function parseIpv4(s: string): bigint {
  const t = s.trim();
  const parts = t.split(".");
  if (parts.length !== 4) throw new Error(`"${t}" isn't an IPv4 address (four numbers 0–255 separated by dots).`);
  let v = 0n;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p) || Number(p) > 255) throw new Error(`"${p}" in ${t} isn't a number from 0 to 255.`);
    if (p.length > 1 && p.startsWith("0")) throw new Error(`"${p}" has a leading zero, which some systems read as octal. Write ${Number(p)}.`);
    v = (v << 8n) | BigInt(p);
  }
  return v;
}

export function parseIpv6(s: string): bigint {
  let t = s.trim().replace(/^\[|\]$/g, "");
  const zone = t.indexOf("%");
  if (zone >= 0) t = t.slice(0, zone);
  if (!/^[0-9a-f:.]+$/i.test(t) || !t.includes(":")) throw new Error(`"${s.trim()}" isn't an IPv6 address.`);
  // An embedded IPv4 tail (::ffff:192.0.2.1).
  let tail: bigint | null = null;
  const v4 = t.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    tail = parseIpv4(v4[2]);
    t = `${v4[1]}0:0`;
  }
  const halves = t.split("::");
  if (halves.length > 2) throw new Error("An IPv6 address can only contain one ::.");
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - rest.length;
  if ((halves.length === 1 && missing !== 0) || missing < 0 || (halves.length === 2 && missing < 1)) throw new Error("An IPv6 address has eight groups of up to four hex digits.");
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  let v = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) throw new Error(`"${g}" isn't a group of one to four hex digits.`);
    v = (v << 16n) | BigInt(parseInt(g, 16));
  }
  if (tail !== null) v = (v & ~0xffffffffn) | tail;
  return v;
}

export function parseIp(s: string): Ip {
  const t = s.trim();
  if (t.includes(":")) return { family: 6, value: parseIpv6(t) };
  // A single integer is accepted as an IPv4 address (3232235777 → 192.168.1.1).
  if (/^\d+$/.test(t) && BigInt(t) <= MAX(4)) return { family: 4, value: BigInt(t) };
  if (/^0x[0-9a-f]+$/i.test(t) && BigInt(t) <= MAX(4)) return { family: 4, value: BigInt(t) };
  return { family: 4, value: parseIpv4(t) };
}

export const formatIpv4 = (v: bigint) => [24n, 16n, 8n, 0n].map((s) => String((v >> s) & 255n)).join(".");

/** RFC 5952: lower case, leading zeros dropped, the longest run of zero groups as ::. */
export function formatIpv6(v: bigint, o: { compress?: boolean; full?: boolean } = {}): string {
  const groups = Array.from({ length: 8 }, (_, i) => Number((v >> BigInt((7 - i) * 16)) & 0xffffn));
  if (o.full) return groups.map((g) => g.toString(16).padStart(4, "0")).join(":");
  const hex = groups.map((g) => g.toString(16));
  if (o.compress === false) return hex.join(":");
  let best = -1;
  let bestLen = 1;
  for (let i = 0; i < 8; ) {
    if (groups[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === 0) j++;
    if (j - i > bestLen) {
      best = i;
      bestLen = j - i;
    }
    i = j;
  }
  if (best < 0) return hex.join(":");
  return `${hex.slice(0, best).join(":")}::${hex.slice(best + bestLen).join(":")}`;
}

export const formatIp = (ip: Ip) => (ip.family === 4 ? formatIpv4(ip.value) : formatIpv6(ip.value));

export interface Cidr {
  family: Family;
  network: bigint;
  prefix: number;
  /** The address as typed (may have host bits set). */
  address: bigint;
}

/** "192.168.1.10/24", "10.0.0.0 255.255.0.0", "2001:db8::/32", or a bare address (/32, /128). */
export function parseCidr(s: string): Cidr {
  const t = s.trim();
  if (!t) throw new Error("Enter an address with a prefix, like 192.168.1.0/24.");
  let [addr, pre] = t.split(/\s*\/\s*|\s+/);
  const ip = parseIp(addr);
  const bits = BITS(ip.family);
  let prefix = bits;
  if (pre !== undefined && pre !== "") {
    if (ip.family === 4 && pre.includes(".")) prefix = maskToPrefix(parseIpv4(pre));
    else {
      if (!/^\d+$/.test(pre) || Number(pre) > bits) throw new Error(`The prefix must be a number from 0 to ${bits}.`);
      prefix = Number(pre);
    }
  }
  const mask = prefixMask(ip.family, prefix);
  return { family: ip.family, network: ip.value & mask, prefix, address: ip.value };
}

export const prefixMask = (f: Family, prefix: number) => (prefix === 0 ? 0n : (MAX(f) >> BigInt(BITS(f) - prefix)) << BigInt(BITS(f) - prefix));

export function maskToPrefix(mask: bigint): number {
  const bin = mask.toString(2).padStart(32, "0");
  if (!/^1*0*$/.test(bin)) throw new Error(`${formatIpv4(mask)} isn't a valid subnet mask: its ones must be followed only by zeros.`);
  return bin.indexOf("0") < 0 ? 32 : bin.indexOf("0");
}

export const cidrSize = (c: { family: Family; prefix: number }) => 1n << BigInt(BITS(c.family) - c.prefix);
export const lastOf = (c: Cidr) => c.network + cidrSize(c) - 1n;
export const cidrText = (c: Cidr) => `${formatIp({ family: c.family, value: c.network })}/${c.prefix}`;

export interface Ipv4Class {
  label: string;
  note?: string;
}

const RANGES4: [string, string][] = [
  ["0.0.0.0/8", "“This network” (not routable)"],
  ["10.0.0.0/8", "Private (RFC 1918)"],
  ["100.64.0.0/10", "Carrier-grade NAT (shared address space)"],
  ["127.0.0.0/8", "Loopback (this computer)"],
  ["169.254.0.0/16", "Link-local (no DHCP answer)"],
  ["172.16.0.0/12", "Private (RFC 1918)"],
  ["192.0.0.0/24", "IETF protocol assignments"],
  ["192.0.2.0/24", "Documentation (TEST-NET-1)"],
  ["192.168.0.0/16", "Private (RFC 1918)"],
  ["198.18.0.0/15", "Benchmark testing"],
  ["198.51.100.0/24", "Documentation (TEST-NET-2)"],
  ["203.0.113.0/24", "Documentation (TEST-NET-3)"],
  ["224.0.0.0/4", "Multicast"],
  ["240.0.0.0/4", "Reserved"],
  ["255.255.255.255/32", "Broadcast"],
];
const RANGES6: [string, string][] = [
  ["::1/128", "Loopback"],
  ["::/128", "Unspecified"],
  ["::ffff:0:0/96", "IPv4-mapped"],
  ["64:ff9b::/96", "IPv4/IPv6 translation (NAT64)"],
  ["2001:db8::/32", "Documentation"],
  ["2001::/32", "Teredo tunnelling"],
  ["2002::/16", "6to4"],
  ["fc00::/7", "Unique local (private)"],
  ["fe80::/10", "Link-local"],
  ["ff00::/8", "Multicast"],
  ["2000::/3", "Global unicast (public internet)"],
];

export function addressType(ip: Ip): string {
  for (const [c, label] of ip.family === 4 ? RANGES4 : RANGES6) {
    const r = parseCidr(c);
    if (r.family === ip.family && ip.value >= r.network && ip.value <= lastOf(r)) return label;
  }
  return ip.family === 4 ? "Public" : "Reserved or unassigned";
}

export const ipv4Class = (v: bigint) => {
  const first = Number(v >> 24n);
  return first < 128 ? "A" : first < 192 ? "B" : first < 224 ? "C" : first < 240 ? "D (multicast)" : "E (reserved)";
};

export interface SubnetInfo {
  cidr: string;
  network: string;
  broadcast?: string;
  first: string;
  last: string;
  total: bigint;
  usable: bigint;
  mask?: string;
  wildcard?: string;
  prefix: number;
  type: string;
  ipClass?: string;
  hostBitsSet: boolean;
  binaryMask?: string;
  reverseZone: string;
}

export function subnetInfo(input: string): SubnetInfo {
  const c = parseCidr(input);
  const f = c.family;
  const size = cidrSize(c);
  const last = lastOf(c);
  const fmt = (v: bigint) => formatIp({ family: f, value: v });
  const info: SubnetInfo = {
    cidr: cidrText(c),
    network: fmt(c.network),
    first: fmt(c.network),
    last: fmt(last),
    total: size,
    usable: size,
    prefix: c.prefix,
    type: addressType({ family: f, value: c.address }),
    hostBitsSet: c.address !== c.network,
    reverseZone: reverseZone(c),
  };
  if (f === 4) {
    const mask = prefixMask(4, c.prefix);
    info.mask = formatIpv4(mask);
    info.wildcard = formatIpv4(~mask & MAX(4));
    info.broadcast = fmt(last);
    info.ipClass = ipv4Class(c.address);
    info.binaryMask = mask.toString(2).padStart(32, "0").replace(/(.{8})(?!$)/g, "$1.");
    // /31 (point-to-point, RFC 3021) and /32 have no network or broadcast address to set aside.
    if (c.prefix <= 30) {
      info.first = fmt(c.network + 1n);
      info.last = fmt(last - 1n);
      info.usable = size - 2n;
    }
  }
  return info;
}

function reverseZone(c: Cidr): string {
  if (c.family === 4) {
    const octets = Math.max(1, Math.floor(c.prefix / 8));
    return `${formatIpv4(c.network).split(".").slice(0, octets).reverse().join(".")}.in-addr.arpa`;
  }
  const nibbles = Math.max(1, Math.floor(c.prefix / 4));
  return `${c.network.toString(16).padStart(32, "0").slice(0, nibbles).split("").reverse().join(".")}.ip6.arpa`;
}

/** Splits a network into subnets of a new prefix, or into N equal parts. */
export function splitCidr(input: string, by: { prefix?: number; count?: number; hosts?: number }, max = 4096): { subnets: Cidr[]; prefix: number; total: bigint } {
  const c = parseCidr(input);
  const bits = BITS(c.family);
  let prefix = by.prefix ?? c.prefix;
  if (by.count) prefix = c.prefix + Math.ceil(Math.log2(Math.max(1, by.count)));
  if (by.hosts) {
    // Smallest subnet with at least that many usable hosts (IPv4 loses two to network and broadcast).
    const need = BigInt(by.hosts) + (c.family === 4 ? 2n : 0n);
    let p = bits;
    while (p > 0 && cidrSize({ family: c.family, prefix: p }) < need) p--;
    prefix = p;
  }
  if (prefix < c.prefix) throw new Error(`/${prefix} is bigger than the network you're splitting (/${c.prefix}). Choose /${c.prefix} or longer.`);
  if (prefix > bits) throw new Error(`An IPv${c.family} prefix can be at most /${bits}.`);
  const total = 1n << BigInt(prefix - c.prefix);
  const step = cidrSize({ family: c.family, prefix });
  const subnets: Cidr[] = [];
  for (let i = 0n; i < total && i < BigInt(max); i++) {
    const n = c.network + i * step;
    subnets.push({ family: c.family, network: n, prefix, address: n });
  }
  return { subnets, prefix, total };
}

/** The fewest CIDR blocks that cover exactly first…last. */
export function rangeToCidrs(first: Ip, last: Ip): Cidr[] {
  if (first.family !== last.family) throw new Error("Both ends of the range must be the same IP version.");
  if (first.value > last.value) throw new Error("The start address is after the end address.");
  const f = first.family;
  const bits = BITS(f);
  const out: Cidr[] = [];
  let cur = first.value;
  while (cur <= last.value) {
    // Largest block aligned at cur…
    let size = cur === 0n ? bits : 0;
    if (cur !== 0n) {
      let v = cur;
      while ((v & 1n) === 0n && size < bits) {
        v >>= 1n;
        size++;
      }
    }
    // …that doesn't run past the end.
    while (size > 0 && cur + (1n << BigInt(size)) - 1n > last.value) size--;
    out.push({ family: f, network: cur, prefix: bits - size, address: cur });
    cur += 1n << BigInt(size);
    if (out.length > 10000) throw new Error("That range needs more than 10,000 blocks.");
  }
  return out;
}

export function parseRange(s: string): [Ip, Ip] {
  const t = s.trim();
  const m = t.split(/\s*(?:-|–|to|\s)\s*/).filter(Boolean);
  if (m.length === 2) return [parseIp(m[0]), parseIp(m[1])];
  if (t.includes("/")) {
    const c = parseCidr(t);
    return [
      { family: c.family, value: c.network },
      { family: c.family, value: lastOf(c) },
    ];
  }
  throw new Error("Enter a range like 192.168.1.10 - 192.168.1.75.");
}

/** Merges overlapping and adjacent CIDRs into the smallest list. */
export function mergeCidrs(list: Cidr[]): Cidr[] {
  const byFam = [4, 6].map((f) =>
    list
      .filter((c) => c.family === f)
      .map((c) => [c.network, lastOf(c)] as [bigint, bigint])
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
  );
  const out: Cidr[] = [];
  byFam.forEach((ranges, idx) => {
    const f = (idx === 0 ? 4 : 6) as Family;
    const merged: [bigint, bigint][] = [];
    for (const r of ranges) {
      const prev = merged[merged.length - 1];
      if (prev && r[0] <= prev[1] + 1n) prev[1] = r[1] > prev[1] ? r[1] : prev[1];
      else merged.push([r[0], r[1]]);
    }
    for (const [a, b] of merged) out.push(...rangeToCidrs({ family: f, value: a }, { family: f, value: b }));
  });
  return out;
}

// ── Formats ──────────────────────────────────────────────────────────────

export interface IpFormats {
  dotted: string;
  decimal: string;
  hex: string;
  binary: string;
  octal?: string;
  mapped6?: string;
  sixToFour?: string;
  full6?: string;
  compressed6?: string;
  mapped4?: string;
  reverse: string;
}

export function ipFormats(ip: Ip): IpFormats {
  const v = ip.value;
  if (ip.family === 4) {
    const octets = formatIpv4(v).split(".").map(Number);
    return {
      dotted: formatIpv4(v),
      decimal: v.toString(),
      hex: `0x${v.toString(16).padStart(8, "0").toUpperCase()}`,
      binary: v.toString(2).padStart(32, "0").replace(/(.{8})(?!$)/g, "$1."),
      octal: octets.map((o) => `0${o.toString(8)}`).join("."),
      mapped6: `::ffff:${formatIpv4(v)}`,
      sixToFour: `${formatIpv6((0x2002n << 112n) | (v << 80n))}/48`,
      reverse: `${octets.reverse().join(".")}.in-addr.arpa`,
    };
  }
  const isMapped = v >> 32n === 0xffffn;
  return {
    dotted: formatIpv6(v),
    decimal: v.toString(),
    hex: `0x${v.toString(16).padStart(32, "0")}`,
    binary: v.toString(2).padStart(128, "0").replace(/(.{16})(?!$)/g, "$1:"),
    full6: formatIpv6(v, { full: true }),
    compressed6: formatIpv6(v),
    mapped4: isMapped ? formatIpv4(v & 0xffffffffn) : undefined,
    reverse: `${v.toString(16).padStart(32, "0").split("").reverse().join(".")}.ip6.arpa`,
  };
}

/** EUI-64 interface ID from a MAC address (for SLAAC addresses). */
export function eui64(mac: string): string {
  const hex = mac.replace(/[^0-9a-f]/gi, "");
  if (hex.length !== 12) throw new Error("A MAC address has 12 hex digits, like 00:1A:2B:3C:4D:5E.");
  const b = hex.match(/../g)!.map((h) => parseInt(h, 16));
  b[0] ^= 0x02;
  const id = [...b.slice(0, 3), 0xff, 0xfe, ...b.slice(3)];
  return id
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")
    .match(/.{4}/g)!
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}

export const bigStr = (n: bigint) => {
  if (n < 10n ** 15n) return Number(n).toLocaleString("en-US");
  const s = n.toString();
  return `${s[0]}.${s.slice(1, 4)} × 10^${s.length - 1}`;
};
