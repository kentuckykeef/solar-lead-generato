import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are a research assistant helping build a cold call list of newly incorporated solar installation companies in the UK.

Your job is to analyse raw company data from Companies House and return structured lead information.

For each company you receive, you must:
1. Confirm it is relevant (solar installation, SIC 43210, incorporated within last 12 months)
2. Assess if it appears to be a small/early-stage company based on the registered address:
   - Residential address (house number + street) = small company, INCLUDE it
   - Serviced office / accountancy firm address = uncertain, still INCLUDE but flag it
   - Large commercial HQ = likely established, EXCLUDE it
3. Extract director names from the data provided
4. Note the registered address and incorporation date

Return ONLY a JSON array. No explanation, no markdown, no backticks. Pure JSON only.

Each item in the array should have these exact fields:
{
  "company_name": "string",
  "directors": "string (comma separated if multiple)",
  "registered_address": "string",
  "date_incorporated": "string (DD/MM/YYYY)",
  "include": true or false,
  "flag": "string or empty string"
}

If you receive no valid companies, return an empty array: []`;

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
    const { rawData } = await request.json();

    if (!rawData || rawData.length < 20) {
      return Response.json({ error: "No data provided" }, { status: 400 });
    }

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Here is the raw company data from Companies House. Please analyse it and return the JSON array of leads.\n\n${rawData}`,
        },
      ],
    });

    const responseText = message.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");

    const leads = parseJSON(responseText);

    if (!Array.isArray(leads)) {
      return Response.json({ error: "Failed to parse Claude response" }, { status: 500 });
    }

    return Response.json({ leads });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
