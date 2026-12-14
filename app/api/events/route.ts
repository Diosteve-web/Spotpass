import { revalidatePath } from "next/cache";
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

const ALLOWED_THEMES = new Set(["crimson", "amber", "emerald", "violet"]);
const ALLOWED_TICKET_PERKS = new Set([
  "Priority Entry",
  "VIP Lounge",
  "Free Drink",
  "Merch Pack",
]);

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
  const locationType = body.locationType;
  const virtualUrl = typeof body.virtualUrl === "string" ? body.virtualUrl.trim() : "";
  const ticketMode = body.ticketMode;
  const serviceFeePayer = body.serviceFeePayer;
  const theme = body.theme;
  const isPublic = body.isPublic;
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
  if (locationType !== "IN_PERSON" && locationType !== "VIRTUAL") {
    return NextResponse.json({ error: "Choose an event location format." }, { status: 400 });
  }
  if (
    (locationType === "VIRTUAL" && virtualUrl &&
      (!URL.canParse(virtualUrl) || new URL(virtualUrl).protocol !== "https:")) ||
    (locationType === "VIRTUAL" && virtualUrl.length > 1000)
  ) {
    return NextResponse.json(
      { error: "Virtual event links must be valid HTTPS URLs." },
      { status: 400 },
    );
  }
  if (
    (ticketMode !== "FREE" && ticketMode !== "PAID" && ticketMode !== "MIXED") ||
    (serviceFeePayer !== "BUYER" && serviceFeePayer !== "ORGANIZER") ||
    typeof theme !== "string" ||
    !ALLOWED_THEMES.has(theme) ||
    typeof isPublic !== "boolean"
  ) {
    return NextResponse.json({ error: "Ticket, fee, or event display settings are invalid." }, { status: 400 });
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

  let selectedPlace: PlaceSelection | null = null;
  if (locationType === "IN_PERSON" && !isRecord(body.place)) {
    return NextResponse.json(
      { error: "Choose a location from the search results before saving." },
      { status: 400 },
    );
  }

  if (locationType === "IN_PERSON") {
    const place = body.place;
    if (
      !isRecord(place) ||
      typeof place.placeId !== "string" ||
      typeof place.name !== "string" ||
      typeof place.address !== "string" ||
      typeof place.latitude !== "number" ||
      typeof place.longitude !== "number" ||
      typeof place.selectionToken !== "string"
    ) {
      return NextResponse.json({ error: "The selected location is invalid." }, { status: 400 });
    }

    selectedPlace = place as PlaceSelection;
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
  }

  if (!Array.isArray(body.tickets) || body.tickets.length < 1 || body.tickets.length > 20) {
    return NextResponse.json(
      { error: "Add between 1 and 20 ticket tiers." },
      { status: 400 },
    );
  }

  const tickets = [];
  for (const ticket of body.tickets) {
    if (
      !isRecord(ticket) ||
      typeof ticket.name !== "string" ||
      ticket.name.trim().length < 2 ||
      ticket.name.trim().length > 80 ||
      typeof ticket.price !== "number" ||
      !Number.isFinite(ticket.price) ||
      ticket.price < 0 ||
      ticket.price > 99_999_999.99 ||
      Math.round(ticket.price * 100) !== ticket.price * 100 ||
      typeof ticket.quantity !== "number" ||
      !Number.isInteger(ticket.quantity) ||
      ticket.quantity < 1 ||
      ticket.quantity > 100_000 ||
      typeof ticket.description !== "string" ||
      ticket.description.length > 300 ||
      !Array.isArray(ticket.perks) ||
      ticket.perks.some(
        (perk) => typeof perk !== "string" || !ALLOWED_TICKET_PERKS.has(perk),
      )
    ) {
      return NextResponse.json({ error: "One or more ticket tiers are invalid." }, { status: 400 });
    }
    tickets.push({
      name: ticket.name.trim(),
      description: ticket.description.trim() || null,
      price: ticket.price,
      quantity: ticket.quantity,
      perks: [...new Set(ticket.perks as string[])],
    });
  }

  const prices = tickets.map((ticket) => ticket.price);
  if (
    (ticketMode === "FREE" && prices.some((price) => price !== 0)) ||
    (ticketMode === "PAID" && prices.some((price) => price <= 0))
  ) {
    return NextResponse.json(
      { error: "Ticket prices do not match the selected ticket mode." },
      { status: 400 },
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
        location: selectedPlace?.address ?? "Virtual event",
        venuePlaceId: selectedPlace?.placeId ?? null,
        latitude: selectedPlace?.latitude ?? null,
        longitude: selectedPlace?.longitude ?? null,
        coverImageUrl,
        coverImagePublicId,
        locationType,
        virtualUrl: locationType === "VIRTUAL" ? virtualUrl || null : null,
        isPublic,
        theme,
        ticketMode,
        serviceFeePayer,
        startsAt,
        endsAt,
        ticketTiers: { create: tickets },
      },
      select: { id: true, title: true },
    });

    revalidatePath("/explore");
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error("Event creation failed.", error);
    return NextResponse.json({ error: "Could not create the event right now." }, { status: 500 });
  }
}
