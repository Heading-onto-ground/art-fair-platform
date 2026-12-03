"use client";

import { FormEvent, useEffect, useState } from "react";
import { usePublicHref } from "@/app/components/history/LocaleUrl";

type Result = { slug: string; canonicalName: string; nativeName: string | null };

type Props = {
  label: string;
  placeholder: string;
  empty: string;
  unavailable: string;
  inputId?: string;
};

export default function ArtistSearch({ label, placeholder, empty, unavailable, inputId = "artist-search" }: Props) {
  const publicHref = usePublicHref();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    const q = query.trim();
    const controller = new AbortController();
    if (!q) return () => controller.abort();
    const timer = window.setTimeout(() => {
      fetch(`/api/history/search?q=${encodeURIComponent(q)}`, { signal: controller.signal, cache: "no-store" })
        .then((response) => response.json().then((data) => ({ ok: response.ok, data })))
        .then(({ ok, data }) => {
          if (controller.signal.aborted) return;
          if (!ok || !data || data.unavailable || data.error) {
            setResults([]);
            setNote(unavailable);
            return;
          }
          const found = Array.isArray(data.results) ? data.results as Result[] : [];
          setResults(found);
          setNote(found.length === 0 ? empty : "");
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults([]);
            setNote(unavailable);
          }
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [empty, query, unavailable]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const first = query.trim() ? results[0] : undefined;
    if (first) window.location.assign(publicHref(`/artists/${first.slug}`));
  }

  const shown = query.trim() ? results : [];
  const message = query.trim() ? note : "";

  return (
    <form className="af-search" role="search" onSubmit={onSubmit}>
      <label htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
      />
      {message ? <p className="af-note">{message}</p> : null}
      {shown.length > 0 ? (
        <ul>
          {shown.slice(0, 6).map((artist) => (
            <li key={artist.slug}>
              <a href={publicHref(`/artists/${artist.slug}`)}>
                {artist.canonicalName}
                {artist.nativeName && artist.nativeName !== artist.canonicalName ? <span>{artist.nativeName}</span> : null}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
