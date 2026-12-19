// Platform commission rate (10%). Can be made configurable.
const COMMISSION_RATE = 0.10;

function computeCommission(amount) {
  return Math.round(amount * COMMISSION_RATE * 100) / 100;
}

module.exports = { COMMISSION_RATE, computeCommission };