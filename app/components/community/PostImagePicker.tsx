"use client";

import { useEffect, useRef, useState } from "react";
import { COMMUNITY_IMAGE_LIMIT } from "@/lib/community/imageLimit";
import { colors, F } from "@/lib/design";

const MAX_EDGE = 1600;

function pickerCopy(lang: string) {
  if (lang === "ko") return { title: "사진 첨부", hint: "클릭하거나 사진을 드래그하세요. JPG, PNG, WEBP · 최대 10장", remove: "삭제", earlier: "앞으로", later: "뒤로", tooMany: "사진은 10장까지 첨부할 수 있습니다.", unsupported: "JPG, PNG, WEBP만 첨부할 수 있습니다.", failed: "사진을 읽지 못했습니다." };
  if (lang === "ja") return { title: "写真を添付", hint: "クリックまたはドラッグ。JPG、PNG、WEBP · 最大10枚", remove: "削除", earlier: "前へ", later: "次へ", tooMany: "写真は10枚までです。", unsupported: "JPG、PNG、WEBPのみ添付できます。", failed: "写真を読み込めませんでした。" };
  if (lang === "zh-Hans") return { title: "添加照片", hint: "点击或拖放。JPG、PNG、WEBP · 最多10张", remove: "删除", earlier: "前移", later: "后移", tooMany: "最多添加10张照片。", unsupported: "仅支持 JPG、PNG、WEBP。", failed: "无法读取照片。" };
  if (lang === "zh-Hant") return { title: "附加照片", hint: "點擊或拖放。JPG、PNG、WEBP · 最多10張", remove: "刪除", earlier: "前移", later: "後移", tooMany: "最多附加10張照片。", unsupported: "僅支援 JPG、PNG、WEBP。", failed: "無法讀取照片。" };
  if (lang === "fr") return { title: "Ajouter des photos", hint: "Cliquez ou déposez. JPG, PNG, WEBP · 10 maximum", remove: "Retirer", earlier: "Avant", later: "Après", tooMany: "10 photos maximum.", unsupported: "JPG, PNG et WEBP seulement.", failed: "La photo n'a pas pu être lue." };
  return { title: "Attach photos", hint: "Click or drop photos. JPG, PNG, WEBP · up to 10", remove: "Remove", earlier: "Earlier", later: "Later", tooMany: "You can attach up to 10 photos.", unsupported: "Use JPG, PNG, or WEBP.", failed: "The photo could not be read." };
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

async function compressCommunityImage(file: File): Promise<string> {
  const type = file.type.toLowerCase();
  if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) {
    throw new Error("unsupported");
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("failed");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob || blob.size > 1_400_000) throw new Error("failed");
  return readBlob(blob);
}

export default function PostImagePicker({
  images,
  onChange,
  lang,
}: {
  images: string[];
  onChange: (images: string[]) => void;
  lang: string;
}) {
  const copy = pickerCopy(lang);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  async function addFiles(files: File[]) {
    setError("");
    const room = COMMUNITY_IMAGE_LIMIT - images.length;
    if (room <= 0) {
      setError(copy.tooMany);
      return;
    }
    const next = [...images];
    for (const file of files.slice(0, room)) {
      try {
        next.push(await compressCommunityImage(file));
      } catch (reason) {
        setError(reason instanceof Error && reason.message === "unsupported" ? copy.unsupported : copy.failed);
      }
    }
    if (files.length > room) setError(copy.tooMany);
    onChange(next);
  }

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.files || []).filter((file) => file.type.startsWith("image/"));
      if (files.length === 0) return;
      event.preventDefault();
      void addFiles(files);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [images]);

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  }

  return (
    <div>
      <div style={{ fontFamily: F, fontSize: 13, marginBottom: 6 }}>{copy.title}</div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          void addFiles(Array.from(event.dataTransfer.files || []));
        }}
        onPaste={(event) => {
          const files = Array.from(event.clipboardData?.files || []);
          if (files.length === 0) return;
          event.preventDefault();
          void addFiles(files);
        }}
        style={{
          width: "100%",
          minHeight: 88,
          border: `1px dashed ${dragOver ? colors.textPrimary : colors.border}`,
          background: dragOver ? colors.bgSecondary : "transparent",
          color: colors.textMuted,
          fontFamily: F,
          fontSize: 13,
          lineHeight: 1.5,
          cursor: "pointer",
          padding: 16,
        }}
      >
        {copy.hint}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        onChange={(event) => {
          void addFiles(Array.from(event.target.files || []));
          event.target.value = "";
        }}
        style={{ display: "none" }}
      />
      {images.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8, marginTop: 10 }}>
          {images.map((url, index) => (
            <div
              key={`${index}-${url.slice(0, 32)}`}
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragIndex == null || dragIndex === index) return;
                const next = [...images];
                const [item] = next.splice(dragIndex, 1);
                next.splice(index, 0, item);
                setDragIndex(null);
                onChange(next);
              }}
              style={{ border: `1px solid ${colors.border}`, background: colors.bgSecondary }}
            >
              <img src={url} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover" }} />
              <div style={{ display: "flex", justifyContent: "space-between", gap: 4, padding: 4 }}>
                <button type="button" onClick={() => move(index, -1)} aria-label={copy.earlier} style={{ border: "none", background: "transparent", fontFamily: F, fontSize: 11, cursor: "pointer" }}>{copy.earlier}</button>
                <button type="button" onClick={() => move(index, 1)} aria-label={copy.later} style={{ border: "none", background: "transparent", fontFamily: F, fontSize: 11, cursor: "pointer" }}>{copy.later}</button>
                <button type="button" onClick={() => onChange(images.filter((_, item) => item !== index))} aria-label={copy.remove} style={{ border: "none", background: "transparent", fontFamily: F, fontSize: 11, cursor: "pointer" }}>{copy.remove}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <p style={{ fontFamily: F, fontSize: 12, color: colors.error }}>{error}</p>}
    </div>
  );
}
