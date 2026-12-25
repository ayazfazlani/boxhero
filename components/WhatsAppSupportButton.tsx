import { IconWhatsApp } from "@/components/icons/PublicIcons";
import { supportWhatsAppUrl } from "@/lib/support-contact";

export function WhatsAppSupportButton() {
  return (
    <a
      className="whatsapp-support-float"
      href={supportWhatsAppUrl("Hello POS for Shops support, I need help with: ")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with POS for Shops support on WhatsApp"
    >
      <IconWhatsApp size={22} aria-hidden="true" />
      <span>WhatsApp support</span>
    </a>
  );
}
