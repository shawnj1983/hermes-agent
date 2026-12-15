"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const PRESETS = [
  {
    id: "enhance",
    label: "Enhance",
    prompt:
      "Enhance this photo: cleaner lighting, richer color, sharper detail. Keep the same subject, framing, and composition. Do not add new objects.",
  },
  {
    id: "watercolor",
    label: "Watercolor",
    prompt:
      "Restyle this image as a luminous watercolor painting on cold-press paper. Keep the same scene and layout.",
  },
  {
    id: "film",
    label: "Cinematic",
    prompt:
      "Restyle this as a cinematic still: gentle film grain, rich shadows, warm highlights. Keep the same subject and framing.",
  },
  {
    id: "line",
    label: "Line art",
    prompt:
      "Turn this into clean ink line art on cream paper, with spare watercolor washes. Keep recognizable shapes from the original.",
  },
  {
    id: "disposable",
    label: "90s camera",
    prompt:
      "Restyle this as a 1990s disposable-camera print: flash, slight date stamp, warm faded color. Keep the same scene.",
  },
];

const SAMPLES = [
  { id: "still-life", src: "/samples/still-life.png", label: "Still life" },
  { id: "street", src: "/samples/street.png", label: "Street" },
  { id: "studio", src: "/samples/studio.png", label: "Studio" },
];

const KEY_STORAGE = "nano-banana-aistudio-key";

type Status = {
  model: string;
  hasServerKey: boolean;
  viewer: { name: string; simulated?: boolean } | null;
};

export default function HomePage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [sourceMime, setSourceMime] = useState("image/png");
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(PRESETS[0].prompt);
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [result, setResult] = useState<string | null>(null);
  const [mode, setMode] = useState<"live" | "sample" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [clientKey, setClientKey] = useState("");
  const [split, setSplit] = useState(50);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void fetch("/api/status")
      .then((r) => r.json())
      .then((data: Status) => setStatus(data))
      .catch(() => setStatus({ model: "gemini-2.5-flash-image", hasServerKey: false, viewer: null }));
    const stored = sessionStorage.getItem(KEY_STORAGE);
    if (stored) setClientKey(stored);
  }, []);

  const pickFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    const dataUrl = await readAndShrink(file);
    setSource(dataUrl);
    setSourceMime(file.type || "image/png");
    setSampleId(null);
    setResult(null);
    setMode(null);
    setError("");
  }, []);

  const pickSample = useCallback(async (id: string, src: string) => {
    const dataUrl = await fetchAsDataUrl(src);
    setSource(dataUrl);
    setSourceMime("image/png");
    setSampleId(id);
    setResult(null);
    setMode(null);
    setError("");
  }, []);

  const generate = useCallback(async () => {
    if (!source) {
      setError("Upload or pick an image first.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("Restyling…");
    try {
      const payload: Record<string, string> = {
        image: source,
        mimeType: sourceMime,
        prompt,
      };
      if (!status?.hasServerKey && clientKey.trim()) {
        payload.clientKey = clientKey.trim();
      }
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        image?: string;
        mimeType?: string;
        mode?: "live" | "sample";
        note?: string;
        caption?: string;
      };
      if (!res.ok || !data.image) {
        throw new Error(data.error || "Restyle failed.");
      }
      const mime = data.mimeType || "image/png";
      let out = `data:${mime};base64,${data.image}`;
      if (data.mode === "sample") {
        out = await sampleRestyle(source, prompt);
      }
      setResult(out);
      setMode(data.mode || "live");
      setMessage(
        data.mode === "sample"
          ? data.note || "Sample restyle (no Gemini key yet)."
          : data.caption || "Live Nano Banana result.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restyle failed.");
      setMessage("");
    } finally {
      setBusy(false);
    }
  }, [clientKey, prompt, source, sourceMime, status?.hasServerKey]);

  const saveKey = () => {
    sessionStorage.setItem(KEY_STORAGE, clientKey.trim());
    setMessage("Key stored in this tab only (sessionStorage). It is not written to disk.");
  };

  const clearKey = () => {
    sessionStorage.removeItem(KEY_STORAGE);
    setClientKey("");
    setMessage("Local key cleared.");
  };

  const chip = useMemo(() => {
    if (status?.hasServerKey) return { cls: "ok", text: "Server key ready" };
    if (clientKey.trim()) return { cls: "ok", text: "Tab key ready" };
    return { cls: "warn", text: "Sample mode · no key" };
  }, [clientKey, status?.hasServerKey]);

  return (
    <main className="page">
      <header className="masthead">
        <div>
          <p className="wordmark">
            Nano <span>Banana</span>
          </p>
          <p className="lede">
            Upload a photo or pick a sample, then restyle it with Gemini 2.5 Flash Image.
          </p>
        </div>
        <div className="chips">
          <span className="chip">{status?.model || "gemini-2.5-flash-image"}</span>
          <span className={`chip ${chip.cls}`}>{chip.text}</span>
          {status?.viewer?.simulated ? <span className="chip">Dev viewer</span> : null}
        </div>
      </header>

      <section className="grid">
        <div className="panel">
          <h2>Before</h2>
          <div
            className="drop"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files[0];
              if (file) void pickFile(file);
            }}
          >
            {source ? <img src={source} alt="Source" /> : <p>Drop an image, or click to upload</p>}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void pickFile(file);
            }}
          />
          <div className="samples">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={sampleId === s.id ? "active" : ""}
                onClick={() => void pickSample(s.id, s.src)}
              >
                <img src={s.src} alt={s.label} />
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <h2>After</h2>
          <div className="result">
            {result ? (
              <img src={result} alt="Restyled result" />
            ) : (
              <p className="status">Result lands here.</p>
            )}
          </div>
          {source && result ? (
            <div className="compare">
              <div className="compare-frame" style={{ ["--split" as string]: `${split}%` }}>
                <img src={source} alt="" />
                <img className="after" src={result} alt="" />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={split}
                onChange={(e) => setSplit(Number(e.target.value))}
                aria-label="Before after slider"
              />
            </div>
          ) : null}
        </div>
      </section>

      <div className="prompt-row">
        <textarea
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setPresetId("");
          }}
          aria-label="Restyle prompt"
        />
        <div className="presets">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={presetId === p.id ? "active" : ""}
              onClick={() => {
                setPresetId(p.id);
                setPrompt(p.prompt);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="actions">
          <button className="go" type="button" disabled={busy} onClick={() => void generate()}>
            {busy ? "Restyling…" : "Restyle"}
          </button>
          <span className={error ? "status err" : "status"}>{error || message}</span>
        </div>
      </div>

      {!status?.hasServerKey ? (
        <form
          className="key-box"
          onSubmit={(e) => {
            e.preventDefault();
            saveKey();
          }}
        >
          <label htmlFor="client-key">
            Optional free AI Studio key (this tab only). Skip this if the published app already has a
            bound secret.
          </label>
          <input
            id="client-key"
            type="password"
            autoComplete="off"
            placeholder="AIza… (stored in sessionStorage, never sent except to this app’s /api/generate)"
            value={clientKey}
            onChange={(e) => setClientKey(e.target.value)}
          />
          <div className="actions">
            <button type="submit">Keep in this tab</button>
            <button type="button" onClick={clearKey}>
              Clear
            </button>
          </div>
        </form>
      ) : null}

      <p className="foot">
        Model: <code>gemini-2.5-flash-image</code> (Nano Banana). Free-tier keys:{" "}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
          Google AI Studio
        </a>
        . A key is required for a live Gemini restyle. Without one, the page still runs a labeled
        sample restyle. For the published app, add <code>GEMINI_API_KEY</code> under{" "}
        <a href="https://cursor.com/dashboard/apps/security/secrets" target="_blank" rel="noreferrer">
          Apps → App Secrets
        </a>
        .
      </p>
    </main>
  );
}

async function fetchAsDataUrl(src: string): Promise<string> {
  const res = await fetch(src);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read sample"));
    reader.readAsDataURL(blob);
  });
}

function readAndShrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1280;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("No canvas"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });
}

function sampleRestyle(dataUrl: string, prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No canvas"));
        return;
      }
      const lower = prompt.toLowerCase();
      if (lower.includes("watercolor") || lower.includes("line art")) {
        ctx.filter = "saturate(1.25) contrast(1.15) blur(0.4px)";
      } else if (lower.includes("cinematic") || lower.includes("film")) {
        ctx.filter = "contrast(1.2) saturate(0.9) sepia(0.15)";
      } else if (lower.includes("1990") || lower.includes("disposable")) {
        ctx.filter = "sepia(0.35) contrast(1.1) saturate(1.3)";
      } else {
        ctx.filter = "contrast(1.18) saturate(1.2) brightness(1.05)";
      }
      ctx.drawImage(img, 0, 0);
      ctx.filter = "none";
      ctx.fillStyle = "rgba(20, 17, 12, 0.72)";
      ctx.fillRect(0, canvas.height - 44, canvas.width, 44);
      ctx.fillStyle = "#e8c547";
      ctx.font = "20px Georgia, serif";
      ctx.fillText("Sample restyle · add a free AI Studio key for Nano Banana", 16, canvas.height - 16);
      resolve(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = () => reject(new Error("Could not restyle sample"));
    img.src = dataUrl;
  });
}
