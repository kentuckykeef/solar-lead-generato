import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const PHONE_SYSTEM_PROMPT = `You are a research assistant finding UK business phone numbers.

You will be given a company name and address. Use your web_search tool to search for their phone number.

Search strategy (try in this order):
1. "<company name> <town> solar phone number"
2. "<company name> site:checkatrade.com OR site:trustatrader.com OR site:yell.com"
3. "site:mcscertified.com <company name>"
4. "<company name> contact"

Return ONLY a JSON object. No markdown, no explanation, pure JSON only:
{
  "phone_number": "string or empty string if not found",
  "source": "string describing where number was found, or empty string",
  "found": true or false
}`;

function parseJSON(text) {
  try {
    const clean = text.replace(/```json/gi, "").replace(/```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return null;
  }
}

export async function POST(request) {
  try {
    const { company_name, registered_address } = await request.json();

    let messages = [
      {
        role: "user",
        content: `Find the phone number for this UK solar company:\n\nName: ${company_name}\nAddress: ${registered_address}\n\nSearch thoroughly and return the JSON result.`,
      },
    ];

    // Agentic loop — Claude may call web_search multiple times
    for (let turn = 0; turn < 8; turn++) {
      const response = await client.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: PHONE_SYSTEM_PROMPT,
        tools: [{ type: "web_search_20250305", name: "web_search" }],
        messages,
      });

      const toolUseBlocks = response.content.filter((b) => b.type === "tool_use");
      const textBlocks = response.content.filter((b) => b.type === "text");

      if (response.stop_reason === "end_turn" || toolUseBlocks.length === 0) {
        const text = textBlocks.map((b) => b.text).join("");
        const parsed = parseJSON(text);
        if (parsed && typeof parsed === "object") {
          return Response.json({
            phone_number: parsed.phone_number || "",
            source: parsed.source || "",
            found: !!parsed.found,
          });
        }
        return Response.json({ phone_number: "", source: "", found: false });
      }

      messages.push({ role: "assistant", content: response.content });

      const toolResults = toolUseBlocks.map((toolUse) => ({
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: JSON.stringify({ query: toolUse.input?.query || company_name }),
      }));

      messages.push({ role: "user", content: toolResults });
    }

    return Response.json({ phone_number: "", source: "", found: false });
  } catch (err) {
    return Response.json({ error: err.message, phone_number: "", source: "", found: false }, { status: 500 });
  }
}
