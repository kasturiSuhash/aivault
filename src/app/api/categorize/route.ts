import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      title = "",
      url = "",
      description = "",
      notes = "",
    } = body;

    if (!title && !url && !description && !notes) {
      return NextResponse.json(
        {
          error: "No item information was provided.",
        },
        { status: 400 }
      );
    }

    const prompt = `
You are the organization engine for an application called AI Vault.

Analyze the following saved item and return useful organizational information.

TITLE:
${title}

URL:
${url}

WEBSITE DESCRIPTION:
${description}

USER NOTES:
${notes}

Return ONLY valid JSON in exactly this structure:

{
  "category": "one short category name",
  "tags": ["tag1", "tag2", "tag3"],
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "summary": "one short sentence describing the item"
}

Rules:
- Choose one clear and useful category.
- Provide 3 to 6 relevant tags.
- Provide 3 to 8 useful keywords.
- Keep the summary concise.
- Do not use markdown.
- Do not add explanations outside the JSON.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            category: {
              type: "STRING",
            },
            tags: {
              type: "ARRAY",
              items: {
                type: "STRING",
              },
            },
            keywords: {
              type: "ARRAY",
              items: {
                type: "STRING",
              },
            },
            summary: {
              type: "STRING",
            },
          },
          required: [
            "category",
            "tags",
            "keywords",
            "summary",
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
        "Invalid JSON returned by Gemini:",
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
      "AI categorization failed:",
      error
    );

    return NextResponse.json(
      {
        error: "Unable to analyze this item.",
      },
      { status: 500 }
    );
  }
}