import { pwaIcon } from "@/lib/pwaIcon";

const SIZES = [192, 512];

/** /pwa-icon?size=192|512[&maskable=1]: the installable-app icons listed in the manifest. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const size = Number(params.get("size"));
  if (!SIZES.includes(size)) return new Response("Unsupported size", { status: 400 });
  return pwaIcon(size, params.get("maskable") === "1");
}
