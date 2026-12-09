"use client";

/** Subnet, CIDR and IP address calculators (lib/tools/engines/network.ts). BigInt keeps IPv6 exact. */
import * as N from "@/lib/tools/engines/network";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented, TextArea, TextInput } from "../controls";
import { CalcShell, PresetChips } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { CopyButton, DownloadButton, KeyValues, Panel, ResultCard } from "../shells/parts";

function attempt<T>(f: () => T): { v?: T; error?: string } {
  try {
    return { v: f() };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

const Err = ({ msg }: { msg: string }) => <p className="text-[14px] text-fg-muted">{msg}</p>;

function CidrList({ items, filename }: { items: string[]; filename: string }) {
  const text = items.join("\n");
  return (
    <Panel
      title={`${items.length.toLocaleString("en-IN")} block${items.length === 1 ? "" : "s"}`}
      actions={
        <div className="flex gap-2">
          <CopyButton text={text} />
          <DownloadButton data={text} filename={filename} />
        </div>
      }
    >
      <ol className="grid max-h-[420px] gap-x-6 gap-y-1 overflow-y-auto font-mono text-[13px] text-fg sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
    </Panel>
  );
}

// ── Subnet calculator ────────────────────────────────────────────────────

function Subnet() {
  const [s, set, reset] = useHashState({ cidr: "192.168.10.37/26" });
  const r = attempt(() => N.subnetInfo(s.cidr));
  const i = r.v;
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="Address with prefix or mask" value={s.cidr} onChange={(cidr) => set({ cidr })} placeholder="10.0.0.0/16 or 10.0.0.0 255.255.0.0" />
          <PresetChips label="Try" items={["192.168.1.0/24", "10.0.0.0/8", "172.16.5.4/20", "203.0.113.9/30", "100.64.0.1/10", "2001:db8:abcd::/48"].map((x) => ({ label: x, value: x }))} onPick={(cidr) => set({ cidr })} />
        </>
      }
      results={
        !i ? (
          <Err msg={r.error!} />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <ResultCard label="Network" value={<span className="font-mono">{i.cidr}</span>} emphasis />
              <ResultCard label="Usable hosts" value={N.bigStr(i.usable)} hint={`${N.bigStr(i.total)} addresses in all`} />
            </div>
            <KeyValues
              mono
              rows={(
                [
                  ["Network address", i.network],
                  ["Broadcast", i.broadcast ?? ""],
                  ["First usable", i.first],
                  ["Last usable", i.last],
                  ["Subnet mask", i.mask ?? ""],
                  ["Wildcard (ACL)", i.wildcard ?? ""],
                  ["Mask in binary", i.binaryMask ?? ""],
                  ["Address type", i.type],
                  ["Class", i.ipClass ?? ""],
                  ["Reverse DNS zone", i.reverseZone],
                ] as [string, string][]
              ).filter(([, v]) => v)}
            />
            {i.hostBitsSet && <p className="text-[13.5px] text-amber-300">The address you typed has host bits set, so it was rounded down to the network {i.network}.</p>}
            {i.prefix >= 31 && i.prefix <= 32 && i.mask && <p className="text-[13.5px] text-fg-muted">{i.prefix === 31 ? "A /31 has no network or broadcast address: both are usable on a point-to-point link (RFC 3021)." : "A /32 is a single host, as used for loopbacks and firewall rules."}</p>}
          </div>
        )
      }
    />
  );
}

// ── Subnet splitter ──────────────────────────────────────────────────────

function Splitter() {
  const [s, set, reset] = useHashState({ cidr: "10.20.0.0/16", by: "count", n: "8" });
  const num = Math.max(1, Math.round(Number(s.n) || 1));
  const r = attempt(() => N.splitCidr(s.cidr, s.by === "prefix" ? { prefix: num } : s.by === "hosts" ? { hosts: num } : { count: num }));
  const v = r.v;
  const list = v?.subnets.map(N.cidrText) ?? [];
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="Network to split" value={s.cidr} onChange={(cidr) => set({ cidr })} placeholder="10.0.0.0/16" />
          <Segmented<string>
            label="Split into"
            value={s.by}
            onChange={(by) => set({ by })}
            options={[
              { value: "count", label: "Number of subnets" },
              { value: "hosts", label: "Hosts per subnet" },
              { value: "prefix", label: "New prefix" },
            ]}
          />
          <TextInput label={s.by === "count" ? "How many subnets" : s.by === "hosts" ? "Usable hosts each" : "Prefix length (/n)"} value={s.n} onChange={(n) => set({ n: n.replace(/[^\d]/g, "") })} type="text" />
        </>
      }
      results={
        !v ? (
          <Err msg={r.error!} />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <ResultCard label="Each subnet" value={<span className="font-mono">/{v.prefix}</span>} emphasis hint={`${N.bigStr(N.cidrSize({ family: v.subnets[0].family, prefix: v.prefix }))} addresses each`} />
              <ResultCard label="Subnets" value={N.bigStr(v.total)} hint={v.total > BigInt(list.length) ? `First ${list.length.toLocaleString("en-IN")} listed` : undefined} />
            </div>
          </div>
        )
      }
    >
      {v && <CidrList items={list} filename="subnets.txt" />}
    </CalcShell>
  );
}

// ── Range to CIDR ────────────────────────────────────────────────────────

function RangeToCidr() {
  const [s, set, reset] = useHashState({ range: "192.168.1.10 - 192.168.1.100", merge: "" });
  const mode = s.merge.trim() ? "merge" : "range";
  const r = attempt(() => {
    if (mode === "merge")
      return N.mergeCidrs(
        s.merge
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(N.parseCidr),
      ).map(N.cidrText);
    const [a, b] = N.parseRange(s.range);
    return N.rangeToCidrs(a, b).map(N.cidrText);
  });
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="IP range" value={s.range} onChange={(range) => set({ range })} placeholder="10.0.0.5 - 10.0.0.200" hint="Two addresses separated by a dash" />
          <PresetChips label="Try" items={["192.168.1.10 - 192.168.1.100", "10.0.0.0 - 10.0.255.255", "203.0.113.7-203.0.113.20", "2001:db8::1 - 2001:db8::ff"].map((x) => ({ label: x, value: x }))} onPick={(range) => set({ range, merge: "" })} />
          <TextArea label="Or merge a list of blocks" value={s.merge} onChange={(merge) => set({ merge })} rows={4} placeholder={"10.0.0.0/25\n10.0.0.128/25\n10.0.1.0/24"} hint="Overlapping and adjacent blocks are combined" />
        </>
      }
      results={r.error ? <Err msg={r.error} /> : <ResultCard label={mode === "merge" ? "Merged into" : "Smallest set of blocks"} value={`${r.v!.length} CIDR block${r.v!.length === 1 ? "" : "s"}`} emphasis />}
    >
      {r.v && <CidrList items={r.v} filename="cidrs.txt" />}
    </CalcShell>
  );
}

// ── IPv6 calculator ──────────────────────────────────────────────────────

function Ipv6() {
  const [s, set, reset] = useHashState({ ip: "2001:0db8:0000:0042:0000:8a2e:0370:7334/64", mac: "" });
  const r = attempt(() => {
    const c = N.parseCidr(s.ip.includes("/") ? s.ip : `${s.ip}/128`);
    if (c.family !== 6) throw new Error("That's an IPv4 address. Use the subnet calculator for IPv4.");
    const ip: N.Ip = { family: 6, value: c.address };
    return { c, f: N.ipFormats(ip), info: N.subnetInfo(N.cidrText(c)), type: N.addressType(ip) };
  });
  const eui = s.mac.trim() ? attempt(() => N.eui64(s.mac)) : null;
  const v = r.v;
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="IPv6 address (prefix optional)" value={s.ip} onChange={(ip) => set({ ip })} placeholder="2001:db8::1/64" />
          <PresetChips label="Try" items={["2001:db8::/32", "fe80::1ff:fe23:4567:890a/64", "::ffff:192.0.2.128", "fd12:3456:789a::/48", "::1"].map((x) => ({ label: x, value: x }))} onPick={(ip) => set({ ip })} />
          <TextInput label="MAC address for EUI-64 (optional)" value={s.mac} onChange={(mac) => set({ mac })} placeholder="00:1A:2B:3C:4D:5E" />
        </>
      }
      results={
        !v ? (
          <Err msg={r.error!} />
        ) : (
          <div className="space-y-4">
            <ResultCard label="Compressed (RFC 5952)" value={<span className="break-all font-mono text-[20px]">{v.f.compressed6}</span>} emphasis />
            <KeyValues
              mono
              rows={(
                [
                  ["Expanded", v.f.full6 ?? ""],
                  ["Type", v.type],
                  ["Network", v.c.prefix < 128 ? v.info.cidr : ""],
                  ["First address", v.c.prefix < 128 ? v.info.first : ""],
                  ["Last address", v.c.prefix < 128 ? v.info.last : ""],
                  ["Addresses", v.c.prefix < 128 ? N.bigStr(v.info.total) : ""],
                  ["/64 subnets inside", v.c.prefix < 64 ? N.bigStr(1n << BigInt(64 - v.c.prefix)) : ""],
                  ["Embedded IPv4", v.f.mapped4 ?? ""],
                  ["Integer", v.f.decimal],
                  ["Reverse DNS", v.f.reverse],
                ] as [string, string][]
              ).filter(([, x]) => x)}
            />
            {eui && <p className="text-[14px] text-fg">{eui.error ?? <>EUI-64 interface ID: <span className="font-mono">{eui.v}</span></>}</p>}
          </div>
        )
      }
    />
  );
}

// ── IP converter ─────────────────────────────────────────────────────────

function IpConverter() {
  const [s, set, reset] = useHashState({ ip: "192.168.1.1" });
  const r = attempt(() => {
    const t = s.ip.trim();
    // parseIp reads integers and 0x… hex up to 32 bits; bigger ones are IPv6.
    if (/^(\d+|0x[0-9a-f]+)$/i.test(t) && BigInt(t) > 0xffffffffn) return N.ipFormats({ family: 6, value: BigInt(t) });
    return N.ipFormats(N.parseIp(t));
  });
  const f = r.v;
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="IP address, integer or hex" value={s.ip} onChange={(ip) => set({ ip })} placeholder="192.168.1.1, 3232235777 or 0xC0A80101" />
          <PresetChips label="Try" items={["192.168.1.1", "3232235777", "0x08080808", "127.0.0.1", "2001:db8::1"].map((x) => ({ label: x, value: x }))} onPick={(ip) => set({ ip })} />
        </>
      }
      results={
        !f ? (
          <Err msg={r.error!} />
        ) : (
          <div className="space-y-4">
            <ResultCard label="Address" value={<span className="break-all font-mono">{f.dotted}</span>} emphasis />
            <KeyValues
              mono
              rows={(
                [
                  ["Integer", f.decimal],
                  ["Hex", f.hex],
                  ["Binary", f.binary],
                  ["Octal", f.octal ?? ""],
                  ["IPv4-mapped IPv6", f.mapped6 ?? ""],
                  ["6to4 prefix", f.sixToFour ?? ""],
                  ["Expanded IPv6", f.full6 ?? ""],
                  ["Compressed IPv6", f.compressed6 ?? ""],
                  ["Embedded IPv4", f.mapped4 ?? ""],
                  ["Reverse DNS", f.reverse],
                ] as [string, string][]
              )
                .filter(([, x]) => x)
                .map(([k, x]) => [
                  k,
                  <span key={k} className="flex items-center justify-between gap-2">
                    <span className="break-all">{x}</span>
                    <CopyButton text={x} label="" />
                  </span>,
                ])}
            />
          </div>
        )
      }
    />
  );
}

const VIEWS: Record<string, () => React.JSX.Element> = {
  "subnet-calculator": Subnet,
  "cidr-splitter": Splitter,
  "ip-range-to-cidr": RangeToCidr,
  "ipv6-calculator": Ipv6,
  "ip-converter": IpConverter,
};

export default function NetworkTools({ tool }: { tool: ToolDef }) {
  const View = VIEWS[tool.slug];
  return View ? <View /> : null;
}
