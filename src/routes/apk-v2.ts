import { createFileRoute } from "@tanstack/react-router";

// Public short link (/apk-v2) to the v2 APK, which reopens itself after an accidental exit.
// The original APK stays on /apk and its own apk-latest release.
const APK_URL = "https://github.com/petersonmorais4/telahub/releases/download/apk-v2/telahub-v2.apk";

export const Route = createFileRoute("/apk-v2")({
  server: {
    handlers: {
      GET: async () =>
        new Response(null, {
          status: 302,
          headers: { Location: APK_URL, "Cache-Control": "no-store" },
        }),
    },
  },
});
