import { formatDisplayDate, formatDisplayTime } from "../../shared/datetime";
import type { Reservation } from "../reservations";
import { defaultMessages, type SiteMessages } from "../store/config";

function money(price: number | null | undefined) {
  if (price == null || !Number.isFinite(price)) return "A confirmar";
  return `US$${price.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function reservationPaymentUrl(reservationId: string): string {
  const base = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}`;
  return `${base}/payment?id=${encodeURIComponent(reservationId)}`;
}

function routeOf(reservation: Reservation) {
  if (reservation.kind === "excursion") return reservation.destination;
  return `${reservation.origin} → ${reservation.destination}`;
}

function dateOf(reservation: Reservation) {
  const start = formatDisplayDate(reservation.date);
  if (reservation.wantReturn && reservation.returnDate) {
    return `${start} – ${formatDisplayDate(reservation.returnDate)}`;
  }
  return start;
}

function detailOf(reservation: Reservation) {
  const parts = [`${reservation.passengers} pax · ${reservation.vehicle}`];
  if (reservation.flight) parts.push(`Vuelo ${reservation.flight}`);
  return parts.join(" · ");
}

function fillTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

export function buildWhatsAppReminder(
  reservation: Reservation,
  messages?: Partial<SiteMessages>,
): string {
  const defaults = defaultMessages();
  const pickupTime = (reservation.pickupTime || reservation.time || "").trim();
  const hasPickup =
    Boolean(pickupTime) &&
    !/por confirmar|to be confirmed/i.test(pickupTime);
  const usePickup =
    hasPickup &&
    (reservation.status === "paid" ||
      reservation.status === "confirmed" ||
      Boolean(reservation.pickupConfirmedAt));

  const template = usePickup
    ? (messages?.whatsappPickup || defaults.whatsappPickup)
    : (messages?.whatsappReminder || defaults.whatsappReminder);

  return fillTemplate(template, {
    name: reservation.name || "cliente",
    id: reservation.id,
    route: routeOf(reservation),
    date: dateOf(reservation),
    detail: detailOf(reservation),
    price: money(reservation.price),
    pickupTime: hasPickup ? formatDisplayTime(pickupTime) : "por confirmar",
    paymentLink: reservationPaymentUrl(reservation.id),
  }).trim();
}
