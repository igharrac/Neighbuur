/**
 * Eenrichtings-melding naar jouw persoonlijke Telegram-commandocentrum
 * (fase 1: alleen sturen, geen acties vanuit Telegram zelf). Faalt
 * stil (loggen, niet throwen) als de bot nog niet geconfigureerd is —
 * dit mag nooit een Hermes-/admin-actie laten mislukken.
 */
export async function sendTelegramNotification(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID;

  if (!token || !chatId) {
    console.warn("Telegram niet geconfigureerd — melding niet verstuurd:", text);
    return;
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    if (!response.ok) {
      console.error("Telegram-melding mislukt:", response.status, await response.text());
    }
  } catch (err) {
    console.error("Telegram-melding mislukt:", err);
  }
}
