export { proxy } from "@jclaw-labs/musician-site/proxy";

// A literal: Next.js reads the matcher statically. The package decides
// which of these paths are public.
export const config = {
  matcher: ["/admin/:path*", "/api/:path*"],
};
