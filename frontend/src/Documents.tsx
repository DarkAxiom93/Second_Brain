import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";

import { getSourceDocument, ingestSourceFile, ingestSourceText, isSourceId, listSourceChunks, SourceDocumentNotFoundError, type SourceChunkRead, type SourceDocumentRead } from "./api/client";
import { ExtractionPanel } from "./ExtractionPanel";
import { activeLanguage } from "./i18n";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime, formatNumber } from "./i18n/format";

const MAX_UPLOAD_BYTES = 20_000_000;
const MAX_TEXT_BYTES = 5_000_000;
const CHUNK_PAGE_SIZE = 20;
type Format = "json" | "txt" | "pdf";
type IngestError = "enterText" | "textTooLarge" | "invalidFilename" | "chooseFile" | "invalidFile" | "emptyFile" | "fileTooLarge" | "ingestFailed";

export function DocumentIngestion() {
  const { t } = useTranslation();
  const { sourceId = "" } = useParams();
  const [format, setFormat] = useState<Format>("json");
  const [text, setText] = useState("");
  const [filename, setFilename] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<IngestError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const formatRef = useRef<HTMLSelectElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const navigate = useNavigate();
  useEffect(() => () => active.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !isSourceId(sourceId)) return;
    setError(null);
    if (format === "json") {
      const bytes = new TextEncoder().encode(text.replace(/\r\n?/g, "\n")).length;
      if (!text.trim()) {
        setError("enterText");
        textRef.current?.focus();
        return;
      }
      if (bytes > MAX_TEXT_BYTES) {
        setError("textTooLarge");
        textRef.current?.focus();
        return;
      }
      if (filename.trim().length > 255 || /[/\\\0]/.test(filename) || [".", ".."].includes(filename.trim())) {
        setError("invalidFilename");
        textRef.current?.focus();
        return;
      }
    } else {
      if (!file) {
        setError("chooseFile");
        fileRef.current?.focus();
        return;
      }
      const extension = file.name.toLowerCase().split(".").pop();
      const valid = format === "txt" ? extension === "txt" && ["", "text/plain"].includes(file.type) : extension === "pdf" && ["", "application/pdf"].includes(file.type);
      if (!valid) {
        setError("invalidFile");
        fileRef.current?.focus();
        return;
      }
      if (file.size === 0) {
        setError("emptyFile");
        fileRef.current?.focus();
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setError("fileTooLarge");
        fileRef.current?.focus();
        return;
      }
    }
    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setSubmitting(true);
    try {
      const document =
        format === "json"
          ? await ingestSourceText(
              sourceId,
              {
                text,
                original_filename: filename.trim() || null,
                chunk_size: 2000,
                chunk_overlap: 200,
              },
              controller.signal,
            )
          : await ingestSourceFile(
              sourceId,
              (() => {
                const data = new FormData();
                data.append("file", file as File);
                data.append("chunk_size", "2000");
                data.append("chunk_overlap", "200");
                return data;
              })(),
              controller.signal,
            );
      navigate(`/source-documents/${document.id}`);
    } catch {
      if (!controller.signal.aborted) {
        setError("ingestFailed");
        setSubmitting(false);
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  if (!isSourceId(sourceId))
    return (
      <section className="panel">
        <h2>{t("documents.invalidSourceTitle")}</h2>
        <p>{t("documents.invalidSourceDescription")}</p>
        <Link to="/sources">{t("documents.backToSources")}</Link>
      </section>
    );
  const formatLabel = format.toUpperCase();
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{t("documents.ingestEyebrow")}</p>
        <h1>{t("documents.ingestTitle")}</h1>
        <p>{t("documents.ingestDescription")}</p>
      </header>
      <section className="panel">
        <form onSubmit={submit} noValidate>
          <label htmlFor="document-format">{t("documents.format")}</label>
          <select
            ref={formatRef}
            id="document-format"
            value={format}
            disabled={submitting}
            onChange={(event) => {
              setFormat(event.target.value as Format);
              setFile(null);
              setError(null);
            }}
          >
            <option value="json">{t("documents.jsonText")}</option>
            <option value="txt">{t("documents.txtFile")}</option>
            <option value="pdf">{t("documents.pdfFile")}</option>
          </select>
          {format === "json" ? (
            <>
              <label htmlFor="document-text">{t("documents.documentText")}</label>
              <textarea ref={textRef} id="document-text" value={text} disabled={submitting} onChange={(event) => setText(event.target.value)} />
              <label htmlFor="original-filename">
                {t("documents.originalFilename")} <span>({t("documents.optional")})</span>
              </label>
              <input id="original-filename" value={filename} disabled={submitting} onChange={(event) => setFilename(event.target.value)} />
            </>
          ) : (
            <>
              <label htmlFor="document-file">{t("documents.fileLabel", { format: formatLabel })}</label>
              <input ref={fileRef} id="document-file" type="file" accept={format === "txt" ? ".txt,text/plain" : ".pdf,application/pdf"} disabled={submitting} onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </>
          )}
          {error && (
            <p className="field-error" role="alert">
              {t(`documents.${error}`, { format: formatLabel })}
            </p>
          )}
          <button type="submit" disabled={submitting}>
            {t(submitting ? "documents.ingesting" : "documents.ingest")}
          </button>
        </form>
        <Link className="back-link" to={`/sources/${sourceId}`}>
          {t("documents.backToSource")}
        </Link>
      </section>
    </>
  );
}

export function SourceDocumentDetail() {
  const { t } = useTranslation();
  const { documentId = "" } = useParams();
  const valid = isSourceId(documentId);
  const [document, setDocument] = useState<SourceDocumentRead | null>(null);
  const [chunks, setChunks] = useState<SourceChunkRead[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "missing" | "invalid">(valid ? "loading" : "invalid");
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!valid) {
      setState("invalid");
      return;
    }
    const controller = new AbortController();
    setState("loading");
    Promise.all([getSourceDocument(documentId, controller.signal), listSourceChunks(documentId, CHUNK_PAGE_SIZE, offset, controller.signal)])
      .then(([item, page]) => {
        setDocument(item);
        setChunks(page);
        setState("ready");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState(error instanceof SourceDocumentNotFoundError ? "missing" : "error");
      });
    return () => controller.abort();
  }, [documentId, valid, offset, attempt]);
  const language = activeLanguage();
  const date = (value: string | null) => (value ? formatDateTime(value, language) : t("documents.notAvailable"));
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{t("documents.detailEyebrow")}</p>
        <h1>{t("documents.detailTitle")}</h1>
      </header>
      <section className="panel" aria-live="polite" aria-busy={state === "loading"}>
        {state === "loading" && <p>{t("documents.loading")}</p>}
        {state === "invalid" && (
          <>
            <h2>{t("documents.invalidTitle")}</h2>
            <p>{t("documents.invalidDescription")}</p>
          </>
        )}
        {state === "missing" && (
          <>
            <h2>{t("documents.missingTitle")}</h2>
            <p>{t("documents.missingDescription")}</p>
          </>
        )}
        {state === "error" && (
          <>
            <h2>{t("documents.unavailableTitle")}</h2>
            <p>{t("documents.unavailableDescription")}</p>
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>
              {t("documents.retry")}
            </button>
          </>
        )}
        {state === "ready" && document && (
          <>
            <dl className="detail-list">
              <div>
                <dt>{t("documents.id")}</dt>
                <dd>
                  <TechnicalText>{document.id}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("documents.mediaType")}</dt>
                <dd>
                  <TechnicalText>{document.media_type}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("documents.originalFilenameLabel")}</dt>
                <dd>{document.original_filename ? <BidiText>{document.original_filename}</BidiText> : t("documents.notSupplied")}</dd>
              </div>
              <div>
                <dt>{t("documents.size")}</dt>
                <dd>
                  {document.byte_size === null ? (
                    t("documents.notAvailable")
                  ) : (
                    <TechnicalText>
                      {t("documents.bytes", {
                        value: formatNumber(document.byte_size, language),
                      })}
                    </TechnicalText>
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("documents.extractionStatus")}</dt>
                <dd>
                  <TechnicalText>{document.ingestion_status}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("documents.extracted")}</dt>
                <dd>
                  <TechnicalText>{date(document.extracted_at)}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("documents.created")}</dt>
                <dd>
                  <TechnicalText>{date(document.created_at)}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("documents.updated")}</dt>
                <dd>
                  <TechnicalText>{date(document.updated_at)}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("documents.chunks")}</dt>
                <dd>
                  <TechnicalText>{formatNumber(document.chunk_count, language)}</TechnicalText>
                </dd>
              </div>
            </dl>
            <section aria-labelledby="chunks-heading">
              <h2 id="chunks-heading">{t("documents.extractedChunks")}</h2>
              {chunks.length === 0 ? (
                <p>{t("documents.noChunks")}</p>
              ) : (
                <ol className="chunk-list" start={offset + 1}>
                  {chunks.map((chunk) => (
                    <li key={chunk.id}>
                      <p className="chunk-meta">
                        {t("documents.chunkLabel")} <TechnicalText>{formatNumber(chunk.chunk_index, language)}</TechnicalText>
                        {chunk.locator && (
                          <>
                            {" "}
                            <span aria-hidden="true">·</span> <BidiText>{chunk.locator}</BidiText>
                          </>
                        )}{" "}
                        <span aria-hidden="true">·</span> {t("documents.characters")} <TechnicalText>{`${formatNumber(chunk.char_start, language)}–${formatNumber(chunk.char_end, language)}`}</TechnicalText>
                      </p>
                      <pre>
                        <BidiText>{chunk.content}</BidiText>
                      </pre>
                    </li>
                  ))}
                </ol>
              )}
              <nav className="pagination" aria-label={t("documents.chunkPages")}>
                <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - CHUNK_PAGE_SIZE))}>
                  {t("documents.previous")}
                </button>
                <span>
                  {t("documents.page", {
                    page: formatNumber(offset / CHUNK_PAGE_SIZE + 1, language),
                  })}
                </span>
                <button type="button" disabled={chunks.length < CHUNK_PAGE_SIZE} onClick={() => setOffset(offset + CHUNK_PAGE_SIZE)}>
                  {t("documents.next")}
                </button>
              </nav>
            </section>
            <Link className="back-link" to={`/sources/${document.source_id}`}>
              {t("documents.backToSource")}
            </Link>
          </>
        )}
        {state === "ready" && document && <ExtractionPanel document={document} />}
        {!document && (
          <Link className="back-link" to="/sources">
            {t("documents.backToSources")}
          </Link>
        )}
      </section>
    </>
  );
}
