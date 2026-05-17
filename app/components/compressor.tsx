"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import {
  CheckCircle2,
  Download,
  FileArchive,
  ImagePlus,
  Loader2,
  RefreshCcw,
  Settings2,
  Sparkles,
  UploadCloud,
  XCircle
} from "lucide-react";

type Result = {
  id: string;
  originalName: string;
  originalSize: number;
  url: string;
  name: string;
  size: number;
  frames: string;
  width: string;
  height: string;
};

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function resultName(file: File) {
  return `${file.name.replace(/\.[^/.]+$/, "") || "compressed"}-compressed.webp`;
}

function fileId(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function isWebp(file: File) {
  return file.name.toLowerCase().endsWith(".webp") || file.type.includes("webp");
}

export function Compressor() {
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState("");
  const [quality, setQuality] = useState(70);
  const [effort, setEffort] = useState(4);
  const [resizePercent, setResizePercent] = useState(100);
  const [lossless, setLossless] = useState(false);
  const [smartSubsample, setSmartSubsample] = useState(true);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const primaryFile = files[0] ?? null;

  useEffect(() => {
    if (!primaryFile) {
      setPreviewUrl("");
      return;
    }

    const nextUrl = URL.createObjectURL(primaryFile);
    setPreviewUrl(nextUrl);

    return () => URL.revokeObjectURL(nextUrl);
  }, [primaryFile]);

  const totalOriginalSize = useMemo(() => files.reduce((sum, file) => sum + file.size, 0), [files]);
  const totalCompressedSize = useMemo(() => results.reduce((sum, result) => sum + result.size, 0), [results]);
  const totalReduction = totalOriginalSize && totalCompressedSize ? Math.max(0, Math.round((1 - totalCompressedSize / totalOriginalSize) * 100)) : null;

  function clearResults() {
    setResults((current) => {
      current.forEach((result) => {
        if (result.url.startsWith("blob:")) {
          URL.revokeObjectURL(result.url);
        }
      });
      return [];
    });
  }

  function selectFiles(nextFiles: FileList | File[]) {
    const list = Array.from(nextFiles);
    if (!list.length) return;

    setError("");
    setProgress("");
    clearResults();

    const validFiles = list.filter(isWebp);
    const invalidCount = list.length - validFiles.length;

    if (!validFiles.length) {
      setFiles([]);
      setError("WebP 파일만 업로드할 수 있어요.");
      return;
    }

    setFiles(validFiles);

    if (invalidCount > 0) {
      setError(`WebP가 아닌 파일 ${invalidCount}개는 제외했습니다.`);
    }
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) selectFiles(event.target.files);
  }

  async function compressFile(file: File) {
    const source = await upload(`uploads/${file.name}`, file, {
      access: "public",
      contentType: file.type || "image/webp",
      handleUploadUrl: "/api/upload",
      multipart: file.size > 4 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => {
        setProgress(`업로드 중: ${file.name} ${Math.round(percentage)}%`);
      }
    });

    const response = await fetch("/api/compress", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        sourceUrl: source.url,
        fileName: file.name,
        originalSize: file.size,
        quality,
        effort,
        resizePercent,
        lossless,
        smartSubsample,
        stripMetadata
      })
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(data?.error ?? `${file.name} 압축에 실패했습니다.`);
    }

    return {
      id: fileId(file),
      originalName: file.name,
      originalSize: file.size,
      url: data.url,
      name: data.name ?? resultName(file),
      size: data.size,
      frames: data.frames ?? "1",
      width: data.width ?? "",
      height: data.height ?? ""
    };
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length || isCompressing) return;

    setIsCompressing(true);
    setError("");
    setProgress("");
    clearResults();

    const nextResults: Result[] = [];

    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        setProgress(`${index + 1}/${files.length} 처리 중: ${file.name}`);
        const nextResult = await compressFile(file);
        nextResults.push(nextResult);
        setResults([...nextResults]);
      }

      setProgress(`${files.length}개 파일 압축 완료`);
    } catch (nextError) {
      nextResults.forEach((result) => URL.revokeObjectURL(result.url));
      setResults([]);
      setError(nextError instanceof Error ? nextError.message : "압축 중 문제가 발생했습니다.");
      setProgress("");
    } finally {
      setIsCompressing(false);
    }
  }

  function reset() {
    setFiles([]);
    setError("");
    setProgress("");
    setQuality(70);
    setEffort(4);
    setResizePercent(100);
    setLossless(false);
    setSmartSubsample(true);
    setStripMetadata(true);
    clearResults();
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <main className="shell">
      <section className="intro">
        <div>
          <p className="eyebrow">
            <Sparkles size={16} />
            animated WebP optimizer
          </p>
          <h1>움직이는 WebP를 더 가볍게</h1>
          <p className="lead">여러 파일을 한 번에 올리고, 품질과 크기를 조절해 애니메이션을 유지한 채 압축합니다.</p>
        </div>
        <button className="ghost-button" type="button" onClick={reset}>
          <RefreshCcw size={18} />
          초기화
        </button>
      </section>

      <form className="workspace" onSubmit={onSubmit}>
        <section className="upload-panel">
          <div
            className={`dropzone ${isDragging ? "dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              selectFiles(event.dataTransfer.files);
            }}
          >
            <input ref={inputRef} type="file" accept="image/webp,.webp" multiple onChange={onInputChange} />
            {previewUrl ? (
              <img src={previewUrl} alt="업로드한 WebP 미리보기" />
            ) : (
              <div className="empty-preview">
                <ImagePlus size={44} />
                <strong>WebP 파일을 여러 개 끌어오세요</strong>
                <span>또는 클릭해서 선택</span>
              </div>
            )}
          </div>

          <div className="file-row">
            <div>
              <span>선택된 파일</span>
              <strong>{files.length ? `${files.length}개` : "선택된 파일 없음"}</strong>
            </div>
            <div>
              <span>총 용량</span>
              <strong>{files.length ? formatBytes(totalOriginalSize) : "-"}</strong>
            </div>
          </div>

          {files.length ? (
            <div className="file-list">
              {files.map((file) => (
                <div className="file-item" key={fileId(file)}>
                  <strong>{file.name}</strong>
                  <span>{formatBytes(file.size)}</span>
                </div>
              ))}
            </div>
          ) : null}

          {error ? (
            <p className="message error">
              <XCircle size={18} />
              {error}
            </p>
          ) : null}
        </section>

        <section className="controls-panel">
          <div className="panel-heading">
            <Settings2 size={20} />
            <h2>압축 설정</h2>
          </div>

          <label className="range-control">
            <span>
              품질
              <b>{quality}</b>
            </span>
            <input type="range" min="1" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} disabled={lossless} />
          </label>

          <label className="range-control">
            <span>
              인코딩 강도
              <b>{effort}</b>
            </span>
            <input type="range" min="0" max="6" value={effort} onChange={(event) => setEffort(Number(event.target.value))} />
          </label>

          <label className="range-control">
            <span>
              크기 축소
              <b>{resizePercent}%</b>
            </span>
            <input type="range" min="10" max="100" step="5" value={resizePercent} onChange={(event) => setResizePercent(Number(event.target.value))} />
          </label>

          <div className="toggle-grid">
            <label className="toggle">
              <input type="checkbox" checked={lossless} onChange={(event) => setLossless(event.target.checked)} />
              <span />
              무손실
            </label>
            <label className="toggle">
              <input type="checkbox" checked={smartSubsample} onChange={(event) => setSmartSubsample(event.target.checked)} />
              <span />
              선명도 보정
            </label>
            <label className="toggle">
              <input type="checkbox" checked={stripMetadata} onChange={(event) => setStripMetadata(event.target.checked)} />
              <span />
              메타데이터 제거
            </label>
          </div>

          <button className="primary-button" type="submit" disabled={!files.length || isCompressing}>
            {isCompressing ? <Loader2 className="spin" size={19} /> : <UploadCloud size={19} />}
            {isCompressing ? "압축 중..." : "선택 파일 압축"}
          </button>

          {progress ? <p className="progress-text">{progress}</p> : null}
        </section>

        <section className="result-panel">
          <div className="panel-heading">
            <FileArchive size={20} />
            <h2>결과</h2>
          </div>

          {results.length ? (
            <>
              <div className="summary-row">
                <div>
                  <span>압축 후 총 용량</span>
                  <strong>{formatBytes(totalCompressedSize)}</strong>
                </div>
                <div>
                  <span>전체 감소율</span>
                  <strong>{totalReduction}%</strong>
                </div>
              </div>

              <div className="result-list">
                {results.map((result) => {
                  const reduction = Math.max(0, Math.round((1 - result.size / result.originalSize) * 100));

                  return (
                    <article className="result-item" key={result.id}>
                      <div className="result-thumb">
                        <img src={result.url} alt={`${result.originalName} 압축 결과 미리보기`} />
                      </div>
                      <div className="result-info">
                        <strong>{result.originalName}</strong>
                        <span>
                          {formatBytes(result.originalSize)} → {formatBytes(result.size)} · {reduction}% 감소
                        </span>
                        <span>
                          프레임 {result.frames} · {result.width && result.height ? `${result.width} x ${result.height}` : "크기 정보 없음"}
                        </span>
                      </div>
                      <a className="icon-button" href={result.url} download={result.name} aria-label={`${result.originalName} 다운로드`}>
                        <Download size={18} />
                      </a>
                    </article>
                  );
                })}
              </div>

              <p className="message success">
                <CheckCircle2 size={18} />
                {results.length}개 파일 압축이 완료되었습니다.
              </p>
            </>
          ) : (
            <div className="empty-result">
              <FileArchive size={42} />
              <strong>압축 결과가 여기에 표시됩니다</strong>
            </div>
          )}
        </section>
      </form>
    </main>
  );
}
