"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { replyToRequest, startIdram } from "@/app/actions";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function ReplyForm({ locale, token }: { locale: Locale; token: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault(); setState("busy");
      const r = await replyToRequest(token, text).catch(() => ({ ok: false }));
      if (r.ok) router.refresh(); else setState("error");
    }}>
      <div className="f"><label htmlFor="reply">{t(locale, "reply")}</label><textarea id="reply" required maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} /></div>
      {state === "error" && <p className="err" role="alert">{t(locale, "err.server")}</p>}
      <button className="btn" disabled={state === "busy" || !text.trim()}>{t(locale, state === "busy" ? "sending" : "sendMessage")}</button>
    </form>
  );
}

export function IdramButton({ locale, token }: { locale: Locale; token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  return (
    <div>
      <button type="button" className="btn" disabled={state === "busy"} onClick={async () => {
        setState("busy");
        const r = await startIdram(token).catch(() => ({ ok: false as const }));
        if (!r.ok) { setState("error"); return; }
        const form = Object.assign(document.createElement("form"), { method: "POST", action: r.url });
        for (const [name, value] of Object.entries(r.fields)) form.append(Object.assign(document.createElement("input"), { type: "hidden", name, value }));
        document.body.append(form); form.submit();
      }}>{t(locale, "payIdram")}</button>
      {state === "error" && <p className="err" role="alert">{t(locale, "payFail")}</p>}
    </div>
  );
}
