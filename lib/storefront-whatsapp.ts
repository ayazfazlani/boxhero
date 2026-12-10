export interface StorefrontWhatsAppOrderItem {
  name: string;
  options: string[];
  quantity: number;
  unitPrice: number;
  currency: string;
}

export interface StorefrontWhatsAppOrder {
  phone: string;
  storeName: string;
  items: StorefrontWhatsAppOrderItem[];
  subtotal: number;
  currency: string;
  locationName?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  deliveryInstructions?: string;
}

function cleanText(value: string | undefined): string {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

export function buildStorefrontWhatsAppOrderUrl(order: StorefrontWhatsAppOrder): string | null {
  const phone = order.phone.replace(/\D/g, "");
  if (phone.length < 8 || phone.length > 15 || order.items.length === 0) return null;

  const lines = [
    `Hello ${cleanText(order.storeName)}, I’d like to place an order:`,
    "",
    ...order.items.map((item) => {
      const options = item.options.map(cleanText).filter(Boolean).join(", ");
      const variant = options ? ` (${options})` : "";
      return `• ${item.quantity} × ${cleanText(item.name)}${variant} — ${item.currency} ${item.unitPrice.toLocaleString()} each`;
    }),
    "",
    `Subtotal (before delivery/tax): ${order.currency} ${order.subtotal.toLocaleString()}`,
  ];

  const locationName = cleanText(order.locationName);
  const customerName = cleanText(order.customerName);
  const customerPhone = cleanText(order.customerPhone);
  const customerEmail = cleanText(order.customerEmail);
  const deliveryInstructions = cleanText(order.deliveryInstructions);

  if (locationName) lines.push(`Selected location: ${locationName}`);
  if (customerName) lines.push(`Name: ${customerName}`);
  if (customerPhone) lines.push(`Phone: ${customerPhone}`);
  if (customerEmail) lines.push(`Email: ${customerEmail}`);
  if (deliveryInstructions) lines.push(`Delivery instructions: ${deliveryInstructions}`);
  lines.push("", "Please confirm availability, delivery or pickup arrangements, and payment method.");

  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`;
}
