/** One loyalty point per 10 dollars spent; 100 points take 10 dollars off. Amounts are in cents. */
const CENTS_PER_POINT = 1000;
const POINTS_PER_DISCOUNT = 100;
const DISCOUNT_CENTS = 1000;

/**
 * The amount to charge for an order and the points it earns.
 * @param {{ priceCents: number, quantity: number }[]} lines
 * @param {number} redeemPoints points the customer spends on this order
 */
export function checkout(lines, redeemPoints = 0) {
  const subtotal = lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
  const discounts = Math.floor(redeemPoints / POINTS_PER_DISCOUNT);
  const discount = Math.min(subtotal, discounts * DISCOUNT_CENTS);
  const total = subtotal - discount;
  return {
    totalCents: total,
    pointsSpent: Math.ceil(discount / DISCOUNT_CENTS) * POINTS_PER_DISCOUNT,
    pointsEarned: Math.floor(total / CENTS_PER_POINT),
  };
}
