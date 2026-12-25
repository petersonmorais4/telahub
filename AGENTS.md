<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The app exposes an MCP server (`/mcp`, Supabase OAuth, name `telahub`); tools live in `src/lib/mcp/tools/` (one `defineTool` per file) and are registered in `src/lib/mcp/index.ts` — never hand-edit the generated `src/routes/mcp.ts` or `.well-known` routes.
- MCP management tools use caller-scoped clients and fresh database permission checks; writes require explicit confirmation and financial inserts reuse supplied UUIDs, preventing privilege bypass and duplicate retries without background polling.
- The Android TV APK is a Capacitor shell built only in CI (`.github/workflows/build-apk.yml` + `scripts/patch-android.mjs`); `android/` is generated per build and never committed, because the APK just loads the published `/app` route.
- The published APK (release `apk-latest`) is built only by the manual workflow dispatch, signed with `signing/telahub-debug.keystore.b64`; never replace or delete that keystore, or installed devices can no longer update. Pushes never touch the release; `release/telahub-2026-10-26.apk` is just a backup. `/apk` only redirects to the public `apk-latest` release download.
- APK v2 (`TELAHUB_APK_VARIANT=v2`, `build-apk-v2.yml`, release `apk-v2`, `/apk-v2`) uses `scripts/android-v2`: deduplicate boot signals, arm recovery only after a loaded page stays foreground for one minute, and keep the three-attempt budget exhausted until manual opening; preserve v1 output and never add HOME, because startup retries and launcher takeover can trap TV boxes.
- Live weather and market queries share `src/lib/live-query-policy.ts`; ignore WebView offline/hidden signals and retry missing data promptly because TV connectivity events can be inaccurate.
- News slides size their text against the actual player container and keep the headline and summary non-shrinking together; compact layouts omit secondary stories before clipping the main summary.
- Manual reports share one filtered log collection for totals, rows and PDF; a null point selection means all and an empty selection means none, preventing unchecked points from leaking into exports.
- Screen business hours use one shared São Paulo-time evaluator for manual/client reports and offline reminders, with half-open intervals and overnight support; null preserves legacy behaviour until hours are configured.
- Player weather is fetched directly from the device (open-meteo allows CORS) with `/api/public/live-content` as fallback, because the provider rejects requests from the hosting edge network; market data still uses the endpoint. Android WebViews may omit origin metadata required by RPC CSRF checks, so never weaken global CSRF protection.
- Team roles are admin/operator/viewer in `user_roles`; panel writes require `is_staff()` (admin/operator), reads `is_member()`, and user management goes through admin-checked server functions in `src/lib/users.functions.ts`, because new signups default to viewer and must not escalate themselves.
- Financial data (expenses, revenues) is gated by `can_finance_read/write()` which excludes the `operacional` role; sales funnel tables (`sales_leads`, `sales_lead_events`) are gated by `is_sales()` (admin + operacional), because RLS, not the menu, must enforce who sees money.
- Player Realtime uses one fixed-name channel per screen with only screens (filtered by id, ignoring heartbeat columns) and playlist_items (filtered), exponential backoff and refresh only after a real drop, because unfiltered multi-table channels caused a join/refresh storm that dominated database load.
- Keep exhibition log indexes on played_at and (media_id, played_at): dashboard and report date-order queries must avoid full-history scans without changing logging or report contents.
- Advertiser and partner presentations share a prop-driven PlacesCarousel to keep gallery transitions consistent without changing page-specific content.
- The "movies" media type scrapes Moviecom Jundiaí Maxi (cookie praca=JU2) server-side with a 30-min in-memory cache, because the site renders the cinema per cookie and has no API.
- Movie slides use a named size container to show a 2×2 grid with uncropped posters in portrait and a single row in landscape, because rotated players must follow their actual content area rather than device orientation.
- Market quotes request a one-session chart and prefer the provider's daily percentage, falling back to the previous session's close, because multi-day chartPreviousClose yields an accumulated change instead of the day's change.
- Ad folders use title-based brand normalization and explicit aliases in media-folders.ts, never a shared person's contact alone, to keep unrelated businesses separate without database writes.
- Exhibition readers share isExhibitionScreen; the site sample is identified by stable screen identity and never counted, while isSampleScreen skips its player logs without interrupting playback.
- Panel screen lists and dashboard screen metrics use filterSampleScreens in query selectors so cached rows also exclude the sample without deleting it or hiding other screens.
- Radio streams play directly on the device through PlayerRadio, never through a hosting proxy; independent screen settings and bounded retries avoid extra audio traffic through Cloud.
- Offline app shell uses vite-plugin-pwa generateSW with one preview-safe registration wrapper; cache only public /app and /player navigations NetworkFirst and hashed assets, never auth/panel/API responses, to preserve security and fresh deployments.
- APK v2 embeds a dependency-free emergency gallery at the published player origin using loadDataWithBaseURL, sharing playlist predicates and cache keys; build its inline HTML only in the v2 workflow, because the packaged error-page origin cannot read the player cache and v1 must remain untouched.
