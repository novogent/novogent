# Attack classes

## Choose and split classes from Phase 1

Select attack classes relevant to the application type. Not every class applies to every codebase. The list below is a starting point; add application-specific classes from Phase 1 and split large codebases per subsystem. Frame work as finding, validating, fixing and prioritizing vulnerabilities. Keep validation to source review and bounded local fixtures; do not develop payload chains, test availability on live services or take action in shared environments. Every class runs in a worker. [The audit map](novogent-map.md#controls-by-class) names the Novogent control each class should find on the path.

Use `confirmed` only when source evidence and bounded validation establish the full boundary and a meaningful result. Use `needs_validation` when a specific deployment, provider, platform, identity or runtime fact is unavailable; state the missing fact and the safe owner-observed or local check that resolves it.

> **Native, binary and kernel targets** (C, C++, unsafe Rust, kernel modules, parsers and decoders, FFI, concurrent runtimes, binary loaders, JITs, firmware): use the memory-safety, integer and ABI, concurrency, binary-loader and privileged-interface classes in [memory safety and binary](memory-safety-and-binary.md).
>
> **AI, LLM and agent targets** (chatbots, RAG, persistent memory, tool-calling agents, MCP servers and clients, prompt assembly, or model-controlled actions): use the context, memory-poisoning, action-binding, tool-schema, MCP-identity and output classes in [AI and LLM](ai-and-llm.md).
>
> **HTTP, web and identity targets** (ordinary web apps, APIs, reverse proxies, CDNs, gateways, custom HTTP parsers, sessions, CSRF, JWT, OAuth and OIDC, SAML, MFA, passkeys, account recovery and linking, API keys, or mTLS): use [web protocol and auth](web-protocol-and-auth.md).
>
> **Client-side and browser targets** (SPAs, browser extensions, embedded webviews, service workers, browser storage, cross-window messaging, CORS, WebSockets, or DOM rendering): use [client side](client-side.md).
>
> **Supply-chain and release targets** (dependency resolution, generated inputs, CI, release, signing and promotion, updates, plugins, or extensions): use [supply chain and release](supply-chain-and-release.md).
>
> **Cloud and deployment targets** (IAM, infrastructure as code, containers and Kubernetes, service mesh, serverless and edge, ingress, provider events, or runtime configuration): use [cloud and deployment](cloud-and-deployment.md).
>
> **Protocol, RPC and messaging targets** (gRPC, GraphQL transports, Protobuf, Cap'n Proto, Thrift, custom protocols, queues, brokers, pub/sub, webhooks, or streaming RPC): use [protocols, RPC and messaging](protocols-rpc-and-messaging.md).
>
> **Resource-exhaustion and availability targets** (untrusted work can consume shared CPU, memory, disk, connections, workers, queues, quotas or operator-owned spend): use [resource exhaustion and availability](resource-exhaustion-and-availability.md).
>
> **Data-isolation and lifecycle targets** (multi-tenant stores, caches and search, object links, analytics, export and backup, migration, deletion, retention, or restore): use [data isolation and lifecycle](data-isolation-and-lifecycle.md).
>
> **Desktop, mobile and local-IPC targets** (native apps, deep links, webview bridges, exported components, privileged helpers, local daemons, Unix sockets, XPC, Binder, D-Bus): use [desktop, mobile and local IPC](desktop-mobile-and-local-ipc.md).

**Injection** Trace untrusted input from entry point to dangerous sink. What counts as a dangerous sink depends on the application:

- Web apps: SQL queries, HTML output, shell commands, template engines, file paths, HTTP redirects, deserialization
- Libraries: any function that processes caller-supplied data without validation, such as buffer operations, parsers and format strings
- CLI tools: shell command construction, file path handling, environment variable interpolation
- Services: query construction, message serialization, log injection, LDAP and XPath queries
- Client-side (browser and JS): DOM XSS, prototype pollution, `postMessage` and origin trust, and the other browser-side classes the [client side](client-side.md) companion blocks cover when selected

Do not stop at the obvious direct paths. Look for indirect injection: data stored safely, then retrieved and used in a dangerous context by different code. Look for injection through field names, keys, headers and metadata, not only values. Look for injection into secondary systems (logs, caches, search indexes, analytics).

**Access control** Verify that a caller cannot do something outside its authority. Go beyond checking whether permission checks exist, and verify they check the _right_ permission for the _right_ resource through the _right_ mechanism:

- Is there a path to the same state change that checks a different (weaker) permission?
- Can a field in the request body override what the permission system intended to restrict?
- Are there endpoints that gate on authentication but forget authorization?
- Does the same resource have multiple access paths with inconsistent checks?
- Do bulk, batch, export and import operations enforce per-item permissions?

For complex access models, split into separate agents for authentication bypass and authorization logic.

**Resource and file handling**

- Path traversal (reading or writing outside intended directories), including through symlinks, encoded sequences and null bytes
- SSRF (making the application fetch attacker-controlled URLs), including through redirects, DNS rebinding and URL parser differentials
- Unsafe deserialization, archive extraction (zip slip), temp file handling
- Memory safety (if applicable): buffer overflows, use-after-free, integer overflow
- Race conditions on file operations (TOCTOU between check and use)

**Cryptography and secrets**

- Weak randomness for security-critical values (tokens, keys, nonces)
- Hardcoded secrets, secrets in logs, error messages, URLs or client-visible responses
- Broken key derivation, missing HMAC verification, nonce reuse
- Timing side channels on secret comparison
- Misuse of crypto primitives (ECB mode, unauthenticated encryption, static IVs)
- What happens when crypto operations fail? Does the error path fall back to no crypto?

**Business logic** Hunt logic errors by hand: standard scanners cannot find them, and they yield high-impact findings. For each major workflow:

- **State machine violations.** Can you skip steps, go backwards or reach an invalid state? What happens if you replay a completed flow? On partial failure, if step 2 of 3 fails, is step 1 rolled back?
- **Race conditions with business impact.** Concurrent operations that produce invalid states (double spend, double approve, lost updates). Focus on operations that check, then act, non-atomically.
- **Numeric and quantity manipulation.** Negative values, zero values, overflow, precision loss, type coercion between string and number.
- **Access boundary violations.** Ask whether the check is the right one for the business rule, not only whether a permission check exists. Can input to one operation bypass a restriction enforced on a different operation for the same effect?
- **Implicit trust assumptions.** Data from storage, configuration, other components or plugins assumed safe because it was validated on the way in. What if a different code path wrote it?
- **Time-based logic.** Expiry checks, scheduling, rate windows, clock skew. What happens at exact boundary moments? What about timezone differences between components?
- **Default and fallback behavior.** What is the security posture when configuration is missing, when a feature flag is off, when a dependency is unavailable, or when the system is mid-migration?

**Feature abuse and data leakage** Legitimate features used for unintended purposes. Look for bugs in the design, not only in the code:

- **Export and backup as exfiltration.** Can a low-privilege user trigger an export, snapshot or backup that includes data above their access level? Can they export other users' data? Does the export include deleted, draft or private content, or revision history that was supposed to be pruned?
- **Import and restore as injection.** Can import overwrite existing data? Can it create records that bypass normal validation, or inject content into collections the user has no write access to? Does it respect the same permission model as the UI?
- **Search, filter and sort as oracle.** Can search queries reveal whether content exists that the user cannot directly access? Do filter parameters let users probe statuses, roles or fields they should not know about? Does sorting by a hidden field reveal its values through result ordering?
- **Enumeration through side effects.** Do error messages differ between "does not exist" and "no access"? Do response times, response sizes or HTTP status codes differ? Can you enumerate users through password reset, invite or registration flows?
- **Preview, draft and staging leakage.** Are preview tokens scoped to one item, or do they unlock broader access? Can draft content be discovered through search, RSS feeds, sitemaps or API listing endpoints? Can cache headers cause a CDN to serve private content publicly?
- **Notification and webhook as SSRF.** Can a user set a notification, webhook or callback URL that the server fetches? Is it validated against internal networks, including after a redirect?

**Chained vulnerabilities and trust boundaries** Individually allowed or contained behavior can become a vulnerability when another component or lifecycle step relies on a stronger guarantee:

- **Multi-step boundary failures.** Map what a low-privilege principal may read, write, invoke and retain, then connect only concrete outputs to later trust decisions. Confirm each prerequisite and do not assume a downstream effect.
- **Cross-component trust gaps.** Component A validates input and passes it to component B. Compare the exact guarantee A produces with what B assumes, including truncation, type coercion, normalization, tenant scope, and plugin or extension access.
- **Second-order use.** Data that is safe when stored may become dangerous in a later context. A field name becomes a JSON path, a slug becomes a file path, escaped text enters raw rendering, or a stored string becomes a URL, regex, template or policy expression.
- **Scope and capability growth.** Token, API-key, plugin, OAuth, MCP or AI capabilities become broader after delegation, refresh, caching, role change or composition. Name the concrete operation the resulting principal should not have.
- **Timing and ordering.** Review setup, migration, soft delete, revoke and cache expiry, check and use, and validate and consume windows. Confirm stale state is accepted before reporting.
- **Rollback and recovery.** Undelete, restore, revision rollback and cancellation must apply current ownership, validation and authorization. Confirm which invalid state is restored.

**Wildcard** You are not given a category. Find vulnerabilities outside the standard classes already assigned.

Read code that looks boring or disconnected from security. Follow incomplete, experimental, compatibility and fallback features, but keep the same concrete boundary and validation requirements as every other class.

Use these starting points, without limiting yourself to them:

- What is the strangest code in the codebase? Why does it exist? What happens if it is abused?
- Are there features that feel half-finished, experimental or bolted on? They have the weakest security because they got the least review.
- What happens if you use the API in a way the frontend never would? The UI constrains users, but the API does not. Which API calls are possible but never made by the client?
- Are there hidden or undocumented endpoints, parameters, headers or features? Look at route registrations, middleware and configuration for things that are not in the docs.
- What happens when you mix features that were not designed to work together? Localization with preview and caching. Import with plugins and webhooks. OAuth with impersonation and API keys.
- Is there anything interesting in the git history? Reverted security fixes, commented-out auth checks, secrets that were committed then removed (still in history).
- Which valid-account actions affect other users, shared integrity, availability or operator-owned cost? Verify containment, quotas, authorization and recovery around those actions.
- Which operations are irreversible or require elevated confirmation? Bind authorization and approval to the final principal, action and resource.
- What does the code assume about the environment? That the database is local, the clock is accurate, DNS is trustworthy, or the filesystem is case-sensitive?
- Look at the test files. What are they **not** testing? Compare the edge cases the developer thought about (tests exist) with the ones they did not (no tests).

Pursue anomalies inside your assigned scope until the invariant is settled. If something looks strange, read it until you can state whether it is safe. If a function has a comment explaining why it is safe, verify the explanation. If a variable is named `temp`, `hack` or `legacy`, read it closely.

**Obvious things** Other agents hunt subtle bugs. This agent checks the basic exposures that are easy to overlook because everyone assumes someone else already checked them:

- Are there hardcoded passwords, API keys, tokens or secrets in the source? (Search for `password`, `secret`, `apikey`, `token`, `Bearer`, `-----BEGIN` and common default passwords.)
- Are there TODO, FIXME, HACK or XXX comments that reference security? (`TODO: add auth`, `FIXME: validate input`, `HACK: skip permission check`)
- Is debug or dev mode properly gated? Can it be enabled in production through an environment variable, query parameter or header?
- Are there test, example or seed credentials that work in production?
- Is there an unprotected `/debug`, `/admin`, `/test`, `/status`, `/health`, `/metrics`, `/env`, `/.env` or `/config` endpoint?
- Are any `.env`, `.env.local`, `credentials.json`, `*.pem` or `*.key` files checked into the repository?
- Does `.gitignore` cover secrets, uploads and local configuration?
- Are dependencies pinned? Are there known CVEs in the dependency tree? (Check lockfiles.)
- Is there any `eval()`, `exec()`, `child_process`, `Function()`, `vm.runInContext` or `import()` with dynamic input?
- Are CORS headers set to `*` or overly permissive? Is `Access-Control-Allow-Credentials` combined with a wildcard origin?
- Are cookies missing `HttpOnly`, `Secure` or `SameSite` attributes?
- Are there open redirects? (Parameters named `redirect`, `return`, `next`, `url`, `goto` or `continue` that feed into redirects without validation.)
- Is TLS enforced? Are there HTTP-only endpoints?
- Do production error responses return stack traces, internal paths or SQL errors?

This agent needs thoroughness and literal reading, not creativity. Check every item and report each result.

**Important**: for any finding this agent reports, it must verify the full code path, not only its surface appearance. If a cookie is missing `HttpOnly`, check whether the cookie carries security-sensitive data and whether JavaScript needs to read it by design. If an error message contains a field name, check whether the field is ever populated with sensitive data. A flag is not a finding; trace the impact before reporting.
