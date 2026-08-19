import { NextRequest, NextResponse } from "next/server";

function getMetaContent(
  html: string,
  attribute: string,
  value: string
) {
  const regex = new RegExp(
    `<meta[^>]+${attribute}=["']${value}["'][^>]+content=["']([^"']*)["'][^>]*>`,
    "i"
  );

  const match = html.match(regex);

  return match?.[1]?.trim() || "";
}

function getTitle(html: string) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  return match?.[1]?.trim() || "";
}

function getFavicon(html: string, baseUrl: string) {
  const match = html.match(
    /<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>/i
  );

    if (!match?.[1] || match[1].startsWith("data:")) {
    return new URL("/favicon.ico", baseUrl).toString();
    }

  try {
    return new URL(match[1], baseUrl).toString();
  } catch {
    return new URL("/favicon.ico", baseUrl).toString();
  }
}

export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl.searchParams.get("url");

    if (!url) {
      return NextResponse.json(
        { error: "URL is required." },
        { status: 400 }
      );
    }

    let targetUrl: URL;

    try {
      targetUrl = new URL(url);
    } catch {
      return NextResponse.json(
        { error: "Invalid URL." },
        { status: 400 }
      );
    }

    if (!["http:", "https:"].includes(targetUrl.protocol)) {
      return NextResponse.json(
        { error: "Only HTTP and HTTPS URLs are supported." },
        { status: 400 }
      );
    }

    const response = await fetch(targetUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AI-Vault/1.0)",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          error: `Website returned HTTP ${response.status}.`,
        },
        { status: 502 }
      );
    }

    const html = await response.text();

    const title =
      getMetaContent(html, "property", "og:title") ||
      getMetaContent(html, "name", "twitter:title") ||
      getTitle(html);

    const description =
      getMetaContent(html, "property", "og:description") ||
      getMetaContent(html, "name", "description") ||
      getMetaContent(html, "name", "twitter:description");

    const image =
      getMetaContent(html, "property", "og:image") ||
      getMetaContent(html, "name", "twitter:image");

    const favicon = getFavicon(
      html,
      targetUrl.toString()
    );

    return NextResponse.json({
      url: targetUrl.toString(),
      title,
      description,
      image,
      favicon,
      domain: targetUrl.hostname,
    });
  } catch (error) {
    console.error("Metadata fetch failed:", error);

    return NextResponse.json(
      {
        error:
          "Unable to retrieve metadata from this website.",
      },
      { status: 500 }
    );
  }
}