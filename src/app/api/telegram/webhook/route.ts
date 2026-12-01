import { NextResponse } from "next/server";

/**
 * Webhook-route voor de acquisitie-bot. Fase 1 is eenrichtingsverkeer
 * (Neighbuur → Telegram via sendTelegramNotification in src/lib/telegram.ts) —
 * deze route bevestigt alleen dat updates van jouw eigen chat_id aankomen,
 * en onderneemt bewust nog geen actie. Inline-knoppen (goedkeuren/afwijzen
 * direct vanuit Telegram) zijn een latere, nog niet gebouwde fase 2.
 *
 * Elk bericht van een ander chat_id dan TELEGRAM_ADMIN_CHAT_ID wordt
 * genegeerd — dit is jouw persoonlijke kanaal, geen publieke bot.
 */
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const header = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || header !== secret) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const update = await request.json().catch(() => null);
  const chatId = update?.message?.chat?.id;
  const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;

  if (!chatId || !adminChatId || String(chatId) !== String(adminChatId)) {
    return NextResponse.json({ ok: true });
  }

  // Fase 1: bewust geen verwerking van binnenkomende berichten.
  return NextResponse.json({ ok: true });
}
