import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary image uploads are not configured.");
  }
  return { cloudName, apiKey, apiSecret };
}

function signParameters(parameters: Record<string, string | number>, apiSecret: string) {
  const serialized = Object.entries(parameters)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return createHash("sha1").update(`${serialized}${apiSecret}`).digest("hex");
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  try {
    const user = await getAuthenticatedAppUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in to upload an event poster." }, { status: 401 });
    }
    if (!canManageEvents(user.role)) {
      return NextResponse.json(
        { error: "Only event organizers can upload event posters." },
        { status: 403 },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("type" in body) ||
      body.type !== "event"
    ) {
      return NextResponse.json({ error: "Unsupported upload type." }, { status: 400 });
    }

    const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
    const folder = "spotpass/events";
    const publicId = `event-${randomUUID()}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signParameters({ folder, public_id: publicId, timestamp }, apiSecret);

    return NextResponse.json({ cloudName, apiKey, folder, publicId, timestamp, signature });
  } catch (error) {
    console.error("Cloudinary signature creation failed.", error);
    const message =
      error instanceof Error && error.message === "Cloudinary image uploads are not configured."
        ? error.message
        : "Could not prepare the event poster upload.";
    const status = message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
