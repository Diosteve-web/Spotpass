import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { broadcastRealtime } from "@/lib/realtime";

export function calculateServiceFee(subtotal: number, payer: "BUYER" | "ORGANIZER") {
  if (subtotal <= 0 || payer === "ORGANIZER") return 0;
  return Math.round(subtotal * 0.035 + 100);
}

export function generateTicketCode() {
  return `SP-${randomBytes(5).toString("hex").toUpperCase()}`;
}

export function generateOrderReference() {
  return `SP-${Date.now()}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/**
 * Idempotently marks an order PAID, increments tier sold count, issues Ticket QR
 * codes, and broadcasts live payment + chat alerts to organizer & event channels.
 */
export async function fulfillPaidOrder(reference: string) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "reference" = ${reference} FOR UPDATE`;

    const order = await tx.order.findUnique({
      where: { reference },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            organizerId: true,
          },
        },
        tickets: {
          select: {
            id: true,
            code: true,
            status: true,
            tierId: true,
          },
        },
      },
    });

    if (!order) return null;

    if (order.status === "PAID" && order.tickets.length > 0) {
      return { order, alreadyFulfilled: true, tierName: null as string | null };
    }

    const tierId = order.tierId;
    if (!tierId) {
      throw new Error("Order is missing ticket tier.");
    }

    const tier = await tx.ticketTier.findUnique({
      where: { id: tierId },
      select: { id: true, name: true, quantity: true, sold: true },
    });

    if (!tier) {
      throw new Error("Ticket tier not found.");
    }

    const qty = Math.max(1, order.quantity);

    await tx.order.update({
      where: { id: order.id },
      data: { status: "PAID" },
    });

    await tx.ticketTier.update({
      where: { id: tier.id },
      data: { sold: { increment: qty } },
    });

    const createdTickets = [];
    for (let i = 0; i < qty; i += 1) {
      const ticket = await tx.ticket.create({
        data: {
          orderId: order.id,
          tierId: tier.id,
          code: generateTicketCode(),
          status: "VALID",
        },
        select: {
          id: true,
          code: true,
          status: true,
          tierId: true,
        },
      });
      createdTickets.push(ticket);
    }

    const updatedOrder = { ...order, status: "PAID" as const, tickets: createdTickets };
    return { order: updatedOrder, alreadyFulfilled: false, tierName: tier.name };
  });

  if (!result || result.alreadyFulfilled) {
    return result?.order ?? null;
  }

  const { order, tierName } = result;
  const alertPayload = {
    id: order.id,
    reference: order.reference,
    eventId: order.eventId,
    eventTitle: order.event.title,
    attendeeName: order.attendeeName || "Guest",
    attendeeEmail: order.attendeeEmail || "",
    amount: Number(order.total),
    paymentMethod: order.paymentMethod,
    status: "PAID",
    tierName: tierName || "Ticket",
    quantity: order.quantity,
    createdAt: new Date().toISOString(),
  };

  await Promise.all([
    broadcastRealtime(`payment-alerts-${order.event.organizerId}`, "payment", alertPayload),
    broadcastRealtime(`payment-alerts-event-${order.eventId}`, "payment", alertPayload),
    broadcastRealtime(`event-chat-${order.eventId}`, "message", {
      id: `sys-${order.id}`,
      eventId: order.eventId,
      senderId: order.userId,
      senderName: order.attendeeName || "Guest",
      role: "SYSTEM",
      content: `${order.attendeeName || "Someone"} just got ${tierName || "a ticket"}`,
      createdAt: new Date().toISOString(),
    }),
  ]);

  return order;
}
