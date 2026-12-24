import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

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
 * Idempotently marks an order PAID, increments tier sold count, and issues ticket codes.
 */
export async function fulfillPaidOrder(reference: string, paymentChannel?: string) {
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

    if (order.status !== "PENDING" && order.status !== "AWAITING_VERIFICATION") {
      throw new Error("Order is not eligible for payment fulfillment.");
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

    const qty = order.quantity;
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error("Order has an invalid ticket quantity.");
    }

    const tierUpdate = await tx.ticketTier.updateMany({
      where: {
        id: tier.id,
        sold: { lte: tier.quantity - qty },
      },
      data: { sold: { increment: qty } },
    });
    if (tierUpdate.count !== 1) {
      throw new Error("Ticket tier sold out before payment could be fulfilled.");
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: "PAID",
        ...(paymentChannel ? { paymentChannel } : {}),
      },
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

  const { order } = result;
  return order;
}
