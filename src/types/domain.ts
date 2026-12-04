// Domain resource types derived from the mirenai frontend-integration spec §9.
// Datetime fields are ISO strings in container-local time (no offset — do not treat as UTC).

import type { OkEnvelope } from "@/types/api";

// ---- Policies ----
export type PolicyAction = "forward" | "override" | "deny" | "blocklist";
// Actions the resolver can record in the query log; only PolicyAction values are valid for policies.
export type LoggedAction = PolicyAction | "nodata" | "local" | "forward-cache" | "servfail";

export interface Policy {
  id: number;
  client: string; // IP or "*"
  domain: string; // exact | "*.suffix" | "*"
  action: PolicyAction;
  override_response: string | null; // comma-separated IP(s)
  override_ttl: number;
  enabled: boolean;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyCreate {
  client: string;
  domain: string;
  action: PolicyAction;
  override_response?: string | null;
  override_ttl?: number; // default 300
  enabled?: boolean; // default true
  description?: string | null;
}
export type PolicyUpdate = Partial<PolicyCreate>;

// ---- Upstreams ----
export type UpstreamProtocol = "udp" | "tcp";

export interface Upstream {
  id: number;
  name: string | null;
  address: string;
  port: number;
  protocol: UpstreamProtocol;
  use_tls: boolean;
  tls_server_name: string | null;
  enabled: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface UpstreamCreate {
  address: string;
  name?: string | null;
  port?: number; // default 853 with TLS, otherwise 53; preserved on update if omitted
  protocol?: UpstreamProtocol; // default "udp"
  use_tls?: boolean; // default false
  tls_server_name?: string | null; // required when use_tls is true
  enabled?: boolean; // default true
  priority?: number; // default 100
}
export type UpstreamUpdate = Partial<UpstreamCreate>;

// ---- Blocklists ----
export interface Blocklist {
  id: number;
  name: string;
  url: string;
  update_interval_hours: number;
  enabled: boolean;
  domain_count: number; // read-only
  last_downloaded_at: string | null; // read-only
  last_status: string | null; // read-only
  created_at: string;
  updated_at: string;
}

export interface BlocklistCreate {
  name: string;
  url: string;
  update_interval_hours?: number; // default 24, >= 1
  enabled?: boolean; // default true
}
export type BlocklistUpdate = Partial<BlocklistCreate>;

// A domain matched by the blocklist search, plus which blocklist contains it.
export interface BlocklistMatch {
  domain: string;
  blocklist_id: number;
  blocklist_name: string | null; // null only if the config row is gone
}

// ---- Blocklist overrides (allowlist) ----
// Exempted domains stripped from every blocklist at download time (not at
// query time) — a reload/refresh is required for changes to take effect.
export interface BlocklistOverride {
  id: number;
  domain: string;
  created_at: string;
  updated_at: string;
}

export interface BlocklistOverrideCreate {
  domain: string;
}

// ---- Trusted networks ----
// Source subnets the resolver accepts queries from. With none configured the
// resolver answers everyone (opt-in). CIDR is validated and canonicalized
// server-side (10.2.10.5/24 → 10.2.10.0/24); duplicates return 409.
export interface TrustedNetwork {
  id: number;
  cidr: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrustedNetworkCreate {
  cidr: string;
  description?: string | null;
}

// ---- Foreign clients ----
// Source IPs outside every trusted network whose queries were denied before
// parsing, with a running hit count. Read-only; served by GET /foreign-clients,
// ordered by last_seen desc.
export interface ForeignClient {
  id: number;
  ip: string;
  hits: number;
  first_seen: string; // ISO, container-local wall-clock (no offset)
  last_seen: string;
}

// ---- Query log ----
export interface QueryLog {
  id: number;
  client: string;
  domain: string;
  qtype: string;
  count: number;
  last_action: LoggedAction | null;
  blocked?: boolean; // true = domain is on a blocklist
  first_seen: string;
  domain_first_seen: string; // Retained per-client/domain history, shared across query types.
  last_seen: string;
}

// ---- Top blocked domains ----
// Aggregated per-domain block stats served by GET /queries/top-blocked, ranked
// by blocked-query count (highest first).
export interface TopBlockedClient {
  client: string; // source IP
  count: number; // blocked queries from this client for the domain
}

export interface TopBlockedMatch {
  blocklist_id: number;
  blocklist_name: string;
  matched_domain: string; // the rule that matched (may be a wildcard parent)
}

export interface TopBlockedDomain {
  domain: string;
  count: number; // total blocked queries across all clients
  clients: TopBlockedClient[];
  first_seen: string;
  last_seen: string;
  blocklists: TopBlockedMatch[]; // blocklists whose rules matched the domain
}

export interface TopPolicyDeniedClient {
  client: string;
  count: number;
}

// GET /queries/top-denied: domains ranked by historical policy denials across query types.
export interface TopPolicyDeniedDomain {
  domain: string;
  count: number;
  clients: TopPolicyDeniedClient[];
  first_seen: string;
  last_seen: string;
}

// ---- Clients ----
// The client roster is the device inventory from /hosts (one entry per host) —
// see services/clients.ts.
export interface ClientSummary {
  client: string; // IP address
  total_queries: number; // sum of QueryLog.count
  queries_500h: number; // queries in the last 500h (Host "500h_queries"); client-list denominator
  domain_count: number; // distinct domains seen
  last_seen: string | null; // most recent last_seen across the client's rows
}

// Client response mode — GET/PUT /clients/{ip}/mode (flat, non-enveloped response).
// GET may report "override" (advanced per-domain rule); PUT only accepts the settable modes.
export type ClientMode = "forward" | "deny" | "blocklist" | "default" | "override";
export type SettableClientMode = Exclude<ClientMode, "override">;

export interface ClientModeState {
  status: "ok";
  client: string;
  mode: ClientMode;
  policy_id: number | null;
}

// ---- Hosts ----
// Server-recorded device rows, one per client IP. device_name and icon are writable.
export interface Host {
  id: number;
  ip: string;
  mac_address: string | null; // read-only; auto-recorded like ip
  device_name: string | null;
  icon: string | null; // icon key (e.g. "TV"); null until set
  excluded_from_blocklist: boolean; // writable via PUT /hosts/{id}; true = bypass the blocklist
  flag_new_domains: boolean; // writable; true = include this client's new domains in monitoring
  new_domain_monitoring: boolean; // writable; shared flag for the newly-seen feed and Discord alerts
  query_count: number; // read-only
  "500h_queries": number; // read-only; queries seen in the last 500 hours
  first_seen: string; // read-only
  last_seen: string; // read-only
}

// Per-hour result breakdown shared by the site and per-client traffic charts.
export interface HourlyResultStat {
  hour_start: string; // ISO hour bucket, container-local wall-clock (no offset)
  forwarded: number;
  cached: number;
  overridden: number;
  denied: number;
  blocked: number;
  servfail: number;
  local: number; // queries answered from local zone records
  foreign: number; // queries sourced from outside the trusted networks
}

// Site-wide hourly totals across all clients. Served by GET /stats/site.
export interface SiteHourlyStat extends HourlyResultStat {
  total: number;
  clients: number;
}

// Per-client hourly stats. Served by GET /stats?client=<ip>&hours=<n>.
export interface ClientStat extends HourlyResultStat {
  id: number;
  client: string;
  total: number;
}

// Per-client hourly count of newly-seen ("new") domains — one row per (hour, client).
// Served by GET /stats/new-domains[?client=<ip>]; powers the client-list alert bars.
export interface NewDomainStat {
  hour_start: string; // ISO hour bucket, container-local wall-clock (no offset)
  client: string;
  new_domains: number;
}

// A recently first-seen (client, domain) pair — qtypes (A/AAAA/…) collapsed into
// one row via min(first_seen). Served by GET /stats/new-domains/recent.
export interface RecentNewDomain {
  client: string;
  domain: string;
  first_seen: string; // ISO, container-local wall-clock (no offset)
  last_action: LoggedAction | null; // action taken (forward=Allow, deny=Block, …); null = default/none
  last_qtype: string | null; // query type of the row that supplied last_action; null = no query-log row
  blocked?: boolean; // true = domain is on a blocklist
}

// Current resolver runtime counters for the dashboard stat banner. Served by GET /stats/runtime.
export interface RuntimeStats {
  cache_size: number;
  cache_capacity: number;
  blocklist_domains: number;
  upstreams: number;
  policies: number;
}

// Per-upstream hourly RTT stats for the upstreams RTT chart. Served by
// GET /stats/upstreams?hours=<n>; one dense row per (hour, address), null-filled.
export interface UpstreamRttStat {
  hour_start: string; // ISO hour bucket, container-local wall-clock (no offset)
  address: string;
  samples: number;
  avg_ms: number | null; // null when samples === 0
  max_ms: number | null; // null when samples === 0
}

// Hourly total count of domains across all blocklists, for the blocklists-page
// size chart. Served by GET /blocklists/size-history.
export interface BlocklistSizeStat {
  hour_start: string; // ISO hour bucket, container-local wall-clock (no offset)
  domains: number; // total blocklisted domains across all sources at that hour
}

// A domain recently added to a blocklist, for the "new blocklist entries" table.
// Served by GET /blocklists/recent.
export interface RecentBlocklistEntry {
  domain: string;
  blocklist_id: number;
  blocklist_name: string | null; // null only if the config row is gone
  first_seen: string; // ISO, container-local wall-clock (no offset)
}

// ---- Settings ----
export interface Settings {
  cache_enabled: boolean;
  cache_max_ttl: number;
  cache_min_ttl: number;
  cache_max_entries: number;
  forward_timeout: number;
  default_action: "deny" | "forward";
  ipv6_enabled: boolean;
  negative_cache_ttl: number;
  refresh_seconds: number;
  query_flush_seconds: number;
  log_queries: boolean;
  drop_private_ptr: boolean;
  discord_notifications_enabled: boolean;
  discord_webhook_url: string;
  discord_query_types: Record<string, boolean>;
}
export type SettingsUpdate = Partial<Settings>;

// ---- Cache ----
// One cached DNS answer currently held by the resolver. Served by GET /cache.
// Datetimes are container-local wall-clock (no offset — do not treat as UTC).
export interface CacheEntry {
  domain: string;
  qtype: string;
  qclass: string;
  response: string;
  answers: number;
  ttl: number;
  remaining_ttl: number;
  expires_at: string;
  updated_at: string;
}

// Why a forwarded answer could not be cached. Five "miss" buckets; the
// cache-outcomes feed adds "cached" (answer stored) on top of these.
export type CacheMissReason = "nxdomain" | "error" | "nodata" | "zero-ttl" | "upstream-failure";
export type CacheOutcomeReason = "cached" | CacheMissReason;

// One aggregated uncacheable (client, domain, qtype, reason) row, highest-hits
// first. Served by GET /cache/uncacheable.
export interface UncacheableRow {
  id: number;
  client: string; // source IP that made the uncacheable request
  domain: string;
  qtype: string;
  reason: CacheMissReason;
  last_ttl: number | null; // only "zero-ttl" carries a number (0); otherwise null
  hits: number;
  first_seen: string; // ISO, container-local wall-clock (no offset)
  last_seen: string;
}

// One (hour, reason) forwarded-outcome bucket. Served by GET /stats/cache-outcomes;
// hours mode returns a dense series (6 reasons per hour, zero-filled, newest first).
export interface CacheOutcomeStat {
  hour_start: string; // ISO hour bucket, container-local wall-clock (no offset)
  reason: CacheOutcomeReason;
  hits: number;
}

// ---- Local DNS zones ----
// A remote zone file (GitHub page, raw .txt, ...) whose DNS records are loaded
// into the resolver. record_count / last_* are server-computed; the server also
// derives `name` from the source. Served by /local-zones.
export interface LocalZone {
  id: number;
  name: string;
  url: string;
  update_interval_seconds: number;
  enabled: boolean;
  record_count: number; // read-only
  last_downloaded_at: string | null; // read-only
  last_status: string | null; // read-only, e.g. "ok: 3 records"
  created_at: string;
  updated_at: string;
}

export interface LocalZoneCreate {
  name: string;
  url: string;
  update_interval_seconds: number;
  enabled?: boolean; // default true
}

// Merged DNS record across all local zones, tagged with its source zone name.
// Served by GET /local-records (optional ?search= / ?type= filters).
export interface LocalRecord {
  id: number;
  zone_id: number;
  zone_name: string;
  name: string;
  type: string;
  value: string;
  ttl: number;
}

// ---- Single-resource + collection responses ----
export type PolicyResponse = OkEnvelope & { policy: Policy };
export type PolicyList = OkEnvelope & { policies: Policy[]; total: number };

export type UpstreamResponse = OkEnvelope & { upstream: Upstream };
export type UpstreamList = OkEnvelope & { upstreams: Upstream[]; total: number };
// POST /upstreams/{id}/check — sample DNS query through the upstream; round-trip time in ms.
export type UpstreamCheckResponse = OkEnvelope & { rtt_ms: number };

export type BlocklistResponse = OkEnvelope & { blocklist: Blocklist };
export type BlocklistList = OkEnvelope & { blocklists: Blocklist[]; total: number };
// GET /blocklists/search?q=<substring> — stored domains containing q, each annotated with its blocklist.
export type BlocklistSearchResponse = OkEnvelope & { matches: BlocklistMatch[]; total: number };

export type BlocklistOverrideResponse = OkEnvelope & { override: BlocklistOverride };
export type BlocklistOverrideList = OkEnvelope & { overrides: BlocklistOverride[]; total: number };

export type TrustedNetworkResponse = OkEnvelope & { trusted_network: TrustedNetwork };
export type TrustedNetworkList = OkEnvelope & { trusted_networks: TrustedNetwork[]; total: number };

export type ForeignClientList = OkEnvelope & { foreign_clients: ForeignClient[]; total: number };

export type HostResponse = OkEnvelope & { host: Host };
export type HostList = OkEnvelope & { hosts: Host[]; total: number };

export type DomainList = OkEnvelope & { domains: string[]; total: number };

export type QueryList = OkEnvelope & { queries: QueryLog[]; total: number };

export type TopBlockedList = OkEnvelope & { domains: TopBlockedDomain[]; total: number };

export type TopPolicyDeniedList = OkEnvelope & { domains: TopPolicyDeniedDomain[]; total: number };

export type SettingsResponse = OkEnvelope & { settings: Settings };

export type HealthResponse = OkEnvelope & { service: string };

// POST /cache/flush — records a flush request; the worker clears its cache on its next poll.
export type CacheFlushResponse = OkEnvelope & { requested_at: string };

// GET /cache — current resolver cache contents plus a snapshot timestamp.
export type CacheEntriesResponse = OkEnvelope & {
  entries: CacheEntry[];
  total: number;
  updated_at: string;
};

// GET /cache/uncacheable — forwarded answers that couldn't be cached, per (domain, qtype, reason).
export type UncacheableList = OkEnvelope & { uncacheable: UncacheableRow[]; total: number };

// GET /stats/cache-outcomes — hourly forwarded-outcome breakdown (long format, one row per hour+reason).
export type CacheOutcomeStatsResponse = OkEnvelope & { stats: CacheOutcomeStat[]; total: number };

// GET/POST /local-zones, GET/PUT/DELETE /local-zones/{id}, POST /local-zones/{id}/refresh.
export type LocalZoneResponse = OkEnvelope & { local_zone: LocalZone };
export type LocalZoneList = OkEnvelope & { local_zones: LocalZone[]; total: number };

// GET /local-records — merged records across all zones (each tagged with zone_name).
export type LocalRecordList = OkEnvelope & { records: LocalRecord[]; total: number };

// GET /stats?client=<ip>&hours=<n> — per-client hourly stats.
export type ClientStatsResponse = OkEnvelope & {
  stats: ClientStat[];
  total: number;
};

// GET /stats/site — site-wide hourly totals (newest hour first, paginated).
export type SiteStatsResponse = OkEnvelope & {
  stats: SiteHourlyStat[];
  total: number;
};

// GET /stats/new-domains[?client=<ip>] — per-client hourly new-domain counts.
export type NewDomainStatsResponse = OkEnvelope & {
  stats: NewDomainStat[];
  total: number;
};

// GET /stats/new-domains/recent[?limit=<n>] — most recently first-seen (client, domain) pairs.
export type RecentNewDomainsResponse = OkEnvelope & {
  domains: RecentNewDomain[];
  total: number;
};

// GET /blocklists/size-history — hourly total blocklisted-domain counts (newest hour first).
export type BlocklistSizeStatsResponse = OkEnvelope & {
  size_history: BlocklistSizeStat[];
  total: number;
};

// GET /blocklists/recent — most recently first-seen blocklist domains.
export type RecentBlocklistEntriesResponse = OkEnvelope & {
  domains: RecentBlocklistEntry[];
  total: number;
};

// GET /stats/runtime — current cache/blocklist/upstream/policy counters plus a snapshot timestamp.
export type RuntimeStatsResponse = OkEnvelope & {
  stats: RuntimeStats;
  updated_at: string;
};

// GET /stats/upstreams?hours=<n> — dense per-upstream hourly RTT series.
export type UpstreamRttStatsResponse = OkEnvelope & {
  stats: UpstreamRttStat[];
  total: number;
};

// A paginated slice returned by list services.
export interface Page<T> {
  items: T[];
  total: number;
}
