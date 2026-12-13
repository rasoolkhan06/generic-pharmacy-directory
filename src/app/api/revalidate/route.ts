import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Called by the monthly import job once new data is in the database, so cached directory pages
 * refresh now instead of when their cache lifetime runs out. Needs `Authorization: Bearer $REVALIDATE_SECRET`.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || secret.length < 32) {
    return NextResponse.json({ error: "revalidation is not configured" }, { status: 503 });
  }
  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Every public read is tagged "directory"; serve the old pages while the new ones render.
  revalidateTag("directory", "max");
  return NextResponse.json({ revalidated: true, at: new Date().toISOString() });
}
