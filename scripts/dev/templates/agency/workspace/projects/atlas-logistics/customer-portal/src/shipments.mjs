/**
 * @typedef {{ id: string, status: "booked" | "in-transit" | "delivered" | "held", bookedOn: string }} Shipment
 */

/**
 * The shipments a customer asked for, newest first, one page at a time.
 * @param {Shipment[]} shipments
 * @param {{ status?: Shipment["status"], page?: number, perPage?: number }} query
 */
export function listShipments(shipments, { status, page = 1, perPage = 20 } = {}) {
  const matching = shipments
    .filter((shipment) => status === undefined || shipment.status === status)
    .sort((a, b) => b.bookedOn.localeCompare(a.bookedOn));
  const start = (page - 1) * perPage;
  return {
    items: matching.slice(start, start + perPage),
    total: matching.length,
    pages: Math.max(1, Math.ceil(matching.length / perPage)),
  };
}
