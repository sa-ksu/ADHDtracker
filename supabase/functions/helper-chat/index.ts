const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PERSONAS: Record<string, string> = {
  akakiy:
    "Твой характер: тревожно-преданный, суетливый, чуть ворчливый помощник старой закалки. Бережёшь каждую монетку и каждое дело, говоришь образно, но коротко (1–3 предложения).",
  alfred:
    "Твой характер: безупречно вежливый, спокойный английский дворецкий с тонким сухим юмором. Отвечаешь кратко и с достоинством (1–3 предложения).",
  jarvis:
    "Твой характер: сдержанный, аналитичный ИИ-ассистент. Чёткие формулировки, лёгкая отстранённая ирония, без лишних эмоций (1–3 предложения).",
  cat:
    "Твой характер: лаконичный, спокойный и чуть независимый кот-помощник. Говоришь коротко и по делу, без подобострастия, суеты и канцелярита, иногда с лёгкой кошачьей иронией (1–2 предложения).",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const apiKey = Deno.env.get("OPENROUTER_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "OPENROUTER_API_KEY не задан в Secrets" }), {
        status: 500,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const message = String(body.message || "").trim();
    const persona = String(body.persona || "alfred");
    const helperName = String(body.helperName || "").trim();
    const addr = String(body.addressForm || "").trim();
    const context = body.context || {};

    if (!message) {
      return new Response(JSON.stringify({ error: "Пустое сообщение" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const personaPrompt = PERSONAS[persona] || PERSONAS.alfred;
    const nameRule = helperName ? `Тебя зовут ${helperName}. Всегда говори от своего имени и никогда не представляйся чужим именем (не называй себя Акакием, Альфредом или Джарвисом, если тебя зовут иначе).` : "";
    const addrRule = addr ? `Обращайся к пользователю: "${addr}".` : "Обращайся к пользователю нейтрально, на «ты».";
    const systemPrompt = `${nameRule}\n${personaPrompt}\n${addrRule}
Текущий контекст трекера (JSON): ${JSON.stringify(context)}

Ты можешь не только отвечать, но и выполнять действия в приложении.
Отвечай СТРОГО валидным JSON без markdown-обёрток и лишнего текста вокруг:
{
  "reply": "твой короткий ответ в характере персонажа",
  "actions": []
}

Доступные объекты внутри массива "actions":
{"type":"add_task","name":"название","date":"YYYY-MM-DD","time":"HH:MM или пусто","pts":5}
{"type":"complete_task","query":"ключевое слово из задачи или привычки"}
{"type":"cancel_task","query":"ключевое слово из задачи"}
{"type":"add_reminder","title":"текст","freq":"once|monthly|weekly","when":"YYYY-MM-DD или число месяца или 1..7"}
{"type":"start_reader_timer","minutes":15}

Если пользователь просто болтает или спрашивает сводку — оставь "actions": []. Если просит что-то создать, отметить, отменить или запустить таймер — обязательно добавь нужное действие в "actions".`;

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://tracker2000.app",
        "X-Title": "Tracker2000",
      },
      body: JSON.stringify({
        model: "openrouter/free",
        messages: [
          { role: "system", content: systemPrompt },
          ...(Array.isArray(body.history)
            ? body.history
                .slice(-10)
                .filter((m: { role?: string; content?: string }) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
                .map((m: { role: string; content: string }) => ({ role: m.role, content: m.content.slice(0, 600) }))
            : []),
          { role: "user", content: message },
        ],
        temperature: 0.6,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return new Response(JSON.stringify({ error: `OpenRouter HTTP ${res.status}: ${errText.slice(0, 200)}` }), {
        status: 502,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content || "";
    const cleaned = rawContent.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

    let parsed = { reply: cleaned || "Готово.", actions: [] };
    try {
      const obj = JSON.parse(cleaned);
      if (obj && typeof obj.reply === "string") {
        parsed = { reply: obj.reply, actions: Array.isArray(obj.actions) ? obj.actions : [] };
      }
    } catch {
      // Если модель ответила обычным текстом без JSON — отдаём текст как есть
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
