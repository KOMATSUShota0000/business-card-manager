"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { send } from "@/components/send";
import { EMPTY_FIELDS, FIELDS, IMAGE_HELP, IMAGE_TYPES, MAX_IMAGE_BYTES, type CardFields } from "@/lib/fields";

type Step = "select" | "reading" | "failed" | "review" | "saving";

export function NewCard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("select");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [fields, setFields] = useState<CardFields>(EMPTY_FIELDS);
  const [byAi, setByAi] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function read(image: File) {
    setStep("reading");
    setError("");
    try {
      const form = new FormData();
      form.set("image", image);
      const result = await send<{ fields: CardFields }>("/api/extract", "POST", form);
      setFields(result.fields);
      setByAi(true);
      setStep("review");
    } catch (e) {
      setError((e as Error).message);
      setStep("failed");
    }
  }

  function choose(image: File | undefined) {
    if (!image) return;
    if (!(IMAGE_TYPES as readonly string[]).includes(image.type) || image.size > MAX_IMAGE_BYTES) {
      setError(`この画像は取り込めません。対応形式: ${IMAGE_HELP}`);
      return;
    }
    setFile(image);
    void read(image);
  }

  function reset() {
    setFile(null);
    setPreview("");
    setFields(EMPTY_FIELDS);
    setByAi(false);
    setError("");
    setStep("select");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setStep("saving");
    setError("");
    try {
      const form = new FormData();
      form.set("image", file!);
      for (const { key } of FIELDS) form.set(key, fields[key]);
      const { id } = await send<{ id: number }>("/api/cards", "POST", form);
      router.push(`/cards/${id}`);
    } catch (e) {
      // 入力内容と画像は残すので、そのまま登録し直せる
      setError((e as Error).message);
      setStep("review");
    }
  }

  if (step === "select") {
    return (
      <>
        <label
          className="panel dropzone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            choose(e.dataTransfer.files[0]);
          }}
        >
          <strong>名刺画像を選択、またはここにドロップ</strong>
          <span className="muted">{IMAGE_HELP}。1枚ずつ取り込みます</span>
          <input type="file" accept={IMAGE_TYPES.join(",")} onChange={(e) => choose(e.target.files?.[0])} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
      </>
    );
  }

  return (
    <div className="split">
      {preview && <img className="card-image" src={preview} alt="取り込んだ名刺" />}
      <div className="panel stack">
        {step === "reading" && <p role="status">AIが名刺を読み取っています…(数秒かかります)</p>}
        {step === "failed" && (
          <>
            <p className="error" role="alert">{error}</p>
            <button onClick={() => read(file!)}>もう一度読み取る</button>
            <button className="secondary" onClick={() => { setError(""); setStep("review"); }}>手入力で続ける</button>
            <button className="secondary" onClick={reset}>別の画像を選ぶ</button>
          </>
        )}
        {(step === "review" || step === "saving") && (
          <form className="stack" onSubmit={save}>
            <p className="muted">
              {byAi ? "画像と見比べて、誤りがあれば直してください。読み取れなかった項目は空欄です。" : "画像を見ながら入力してください。"}
            </p>
            {FIELDS.map(({ key, label }) => (
              <label key={key}>
                <span>{label}{key === "name" && <em>必須</em>}{byAi && !fields[key] && <small>空欄・要確認</small>}</span>
                <input
                  value={fields[key]}
                  required={key === "name"}
                  maxLength={500}
                  onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
                />
              </label>
            ))}
            {error && <p className="error" role="alert">{error}</p>}
            <button disabled={step === "saving"}>{step === "saving" ? "登録中…" : error ? "もう一度登録する" : "この内容で登録"}</button>
            <button type="button" className="secondary" disabled={step === "saving"} onClick={reset}>別の画像を選ぶ</button>
          </form>
        )}
      </div>
    </div>
  );
}
