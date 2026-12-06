import { config } from '../config/config.js';

/**
 * Returns configured Canteen UPI merchant details from backend environment config.
 * Never hardcode UPI IDs or payee names in frontend code.
 */
export const getCanteenUpiConfig = () => {
  const upiId = (config.canteenUpiId || process.env.CANTEEN_UPI_ID || '').trim();
  const upiName = (config.canteenUpiName || process.env.CANTEEN_UPI_NAME || '').trim();

  if (!upiId || !upiName) {
    const err = new Error('Canteen UPI configuration is missing on the server (CANTEEN_UPI_ID / CANTEEN_UPI_NAME).');
    err.status = 500;
    throw err;
  }

  return { upiId, upiName };
};

/**
 * Formats an INR monetary amount to exact 2-decimal string suitable for UPI `am` param.
 */
export const formatInrAmount = (amount) => {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new Error(`Invalid UPI payment amount: ${amount}`);
  }
  return numeric.toFixed(2);
};

/**
 * Encodes a UPI VPA while keeping `@` unencoded per the NPCI UPI Linking specification.
 */
const encodeUpiVpa = (vpa) => encodeURIComponent(String(vpa || '').trim()).replace(/%40/g, '@');

/**
 * Builds a standard UPI deep link URI with RFC-3986 percent encoding (%20 for spaces)
 * and literal `@` in the `pa` VPA field for maximum UPI app compatibility.
 * Format: upi://pay?pa=<upiId>&pn=<encodedName>&am=<2-decimal>&cu=INR&tn=<orderCode>
 */
export const buildUpiPaymentUri = ({ upiId, upiName, amount, orderCode }) => {
  const formattedAmount = formatInrAmount(amount);
  const note = String(orderCode || '').trim();
  const payeeVpa = String(upiId || '').trim();
  const payeeName = String(upiName || '').trim();

  if (!payeeVpa || !payeeName) {
    throw new Error('Payee UPI ID and display name are required.');
  }
  if (!note) {
    throw new Error('Order code is required to construct UPI payment URI.');
  }

  const query = [
    `pa=${encodeUpiVpa(payeeVpa)}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `am=${encodeURIComponent(formattedAmount)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(note)}`,
  ].join('&');

  return `upi://pay?${query}`;
};

/**
 * Builds the payment metadata payload returned by order endpoints for the payment page.
 */
export const buildOrderPaymentPayload = ({ orderCode, totalAmount }) => {
  const { upiId, upiName } = getCanteenUpiConfig();
  const amount = formatInrAmount(totalAmount);
  const upiUri = buildUpiPaymentUri({
    upiId,
    upiName,
    amount,
    orderCode,
  });

  return {
    upiId,
    upiName,
    upiUri,
    amount,
    numericAmount: Number(amount),
    currency: 'INR',
    orderCode,
    transactionNote: orderCode,
  };
};
