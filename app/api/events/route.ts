import { NextResponse } from "next/server";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";
import { verifyPlaceSelection, type PlaceSelection } from "@/lib/geoapify";
import { prisma } from "@/lib/prisma";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cloudinaryImageIsValid(urlValue: string, publicId: string) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName || !/^spotpass\/events\/event-[\da-f-]{36}$/.test(publicId)) {
    return false;
  }

  try {
    const url = new URL(urlValue);
    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com" &&
      url.pathname.startsWith(`/${cloudName}/image/upload/`)
    );
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to create an event." }, { status: 401 });
  }
  if (!canManageEvents(user.role)) {
    return NextResponse.json(
      { error: "Only event organizers can create events." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: "Invalid event details." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const startsAtValue = typeof body.startsAt === "string" ? body.startsAt : "";
  const endsAtValue =
    typeof body.endsAt === "string" ? body.endsAt : body.endsAt === null ? null : undefined;

  if (title.length < 3 || title.length > 120) {
    return NextResponse.json(
      { error: "Event title must be between 3 and 120 characters." },
      { status: 400 },
    );
  }
  if (description.length > 2000) {
    return NextResponse.json(
      { error: "Event description must be 2,000 characters or fewer." },
      { status: 400 },
    );
  }

  const startsAt = new Date(startsAtValue);
  const endsAt = endsAtValue ? new Date(endsAtValue) : null;
  if (!startsAtValue || !Number.isFinite(startsAt.getTime())) {
    return NextResponse.json({ error: "Choose a valid event start time." }, { status: 400 });
  }
  if (
    endsAtValue === undefined ||
    (endsAtValue !== null &&
      (typeof endsAtValue !== "string" ||
        !endsAt ||
        !Number.isFinite(endsAt.getTime()))) ||
    (endsAt && endsAt <= startsAt)
  ) {
    return NextResponse.json({ error: "Choose an end time after the start time." }, { status: 400 });
  }

  if (!isRecord(body.place)) {
    return NextResponse.json(
      { error: "Choose a location from the search results before saving." },
      { status: 400 },
    );
  }

  const place = body.place;
  if (
    typeof place.placeId !== "string" ||
    typeof place.name !== "string" ||
    typeof place.address !== "string" ||
    typeof place.latitude !== "number" ||
    typeof place.longitude !== "number" ||
    typeof place.selectionToken !== "string"
  ) {
    return NextResponse.json({ error: "The selected location is invalid." }, { status: 400 });
  }

  const selectedPlace = place as PlaceSelection;
  try {
    if (!verifyPlaceSelection(selectedPlace)) {
      return NextResponse.json(
        { error: "Please search for and select this location again." },
        { status: 400 },
      );
    }
  } catch (error) {
    console.error("Place selection verification failed.", error);
    return NextResponse.json(
      { error: "Location verification is not configured." },
      { status: 503 },
    );
  }

  let coverImageUrl: string | null = null;
  let coverImagePublicId: string | null = null;
  if (body.coverImage !== undefined && body.coverImage !== null) {
    if (
      !isRecord(body.coverImage) ||
      typeof body.coverImage.url !== "string" ||
      typeof body.coverImage.publicId !== "string" ||
      !cloudinaryImageIsValid(body.coverImage.url, body.coverImage.publicId)
    ) {
      return NextResponse.json({ error: "The uploaded event poster is invalid." }, { status: 400 });
    }
    coverImageUrl = body.coverImage.url;
    coverImagePublicId = body.coverImage.publicId;
  }

  try {
    const event = await prisma.event.create({
      data: {
        organizerId: user.id,
        title,
        description: description || null,
        location: selectedPlace.address,
        venuePlaceId: selectedPlace.placeId,
        latitude: selectedPlace.latitude,
        longitude: selectedPlace.longitude,
        coverImageUrl,
        coverImagePublicId,
        startsAt,
        endsAt,
      },
      select: { id: true, title: true },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error("Event creation failed.", error);
    return NextResponse.json({ error: "Could not create the event right now." }, { status: 500 });
  }
}
