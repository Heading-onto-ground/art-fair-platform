import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { localPreviewFile } from "@/lib/gallery/localPreviewArtworks";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse(null, { status: 404 });
  }
  const file = localPreviewFile(params.id);
  if (!file) return new NextResponse(null, { status: 404 });
  const bytes = await readFile(file.filePath);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
