import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const query = String(body.query || "").trim();

    if (!query) {
      return NextResponse.json(
        {
          error: "Search query is required.",
        },
        { status: 400 }
      );
    }

    const prompt = `
You are the search interpretation engine for an application called AI Vault.

The user has saved websites, apps, games, books and tools.

Interpret the user's search query and convert it into useful search concepts.

USER QUERY:
${query}

Return ONLY valid JSON in exactly this structure:

{
  "keywords": ["keyword1", "keyword2"],
  "categories": ["category1"],
  "types": ["Website"],
  "intent": "short description of what the user is looking for"
}

Rules:

- Extract the important concepts from the query.
- Add useful synonyms where appropriate.
- Do not invent unrelated concepts.
- categories must contain only likely categories.
- types must contain only relevant item types.
- Valid item types are:
  Website, App, Game, Book, Tool
- Keep keywords concise.
- If a category or type cannot be determined, return an empty array.
- Return only JSON.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            keywords: {
              type: "ARRAY",
              items: {
                type: "STRING",
              },
            },
            categories: {
              type: "ARRAY",
              items: {
                type: "STRING",
              },
            },
            types: {
              type: "ARRAY",
              items: {
                type: "STRING",
              },
            },
            intent: {
              type: "STRING",
            },
          },
          required: [
            "keywords",
            "categories",
            "types",
            "intent",
          ],
        },
      },
    });

    const text = response.text;

    if (!text) {
      return NextResponse.json(
        {
          error: "Gemini returned an empty response.",
        },
        { status: 502 }
      );
    }

    let result;

    try {
      result = JSON.parse(text);
    } catch {
      console.error(
        "Invalid search JSON returned by Gemini:",
        text
      );

      return NextResponse.json(
        {
          error: "Gemini returned invalid JSON.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error(
      "AI search interpretation failed:",
      error
    );

    return NextResponse.json(
      {
        error: "Unable to interpret search query.",
      },
      { status: 500 }
    );
  }
}