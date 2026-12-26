export function calculateCodDeliveryFee(bookCount) {
  const n = Math.max(0, Number(bookCount) || 0);
  if (n === 0) return 0;
  if (n === 1) return 250;
  if (n === 2) return 350;
  if (n === 3) return 450;
  if (n === 4) return 600;
  return 800 + (n - 5) * 200;
}
