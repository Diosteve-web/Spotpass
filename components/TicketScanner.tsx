"use client";

import axios from "axios";
import { Camera, CheckCircle2, LoaderCircle, ScanLine, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { getDisplayErrorMessage } from "@/lib/error-message";
import type { Html5Qrcode } from "html5-qrcode";

type ScanResult = {
  valid: true;
  ticket: {
    status: string;
    attendeeName: string;
    eventTitle: string;
    tierName: string;
  };
};

export default function TicketScanner() {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanLockRef = useRef(false);
  const [manualCode, setManualCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);

  const stopCamera = useCallback(async (updateState = true) => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try {
        if (scanner.isScanning) await scanner.stop();
        scanner.clear();
      } catch {
        // The scanner can already be stopped when navigation unmounts the page.
      }
    }
    if (updateState) setCameraRunning(false);
  }, []);

  useEffect(() => () => {
    void stopCamera(false);
  }, [stopCamera]);

  async function verifyCode(value: string) {
    const code = value.trim().toUpperCase();
    if (!code || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const { data } = await axios.post<ScanResult>("/api/tickets/verify", { code });
      setResult(data);
      await stopCamera();
    } catch (err) {
      setError(getDisplayErrorMessage(err, "Ticket verification failed."));
      scanLockRef.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function startCamera() {
    if (scannerRef.current || busy) return;
    setCameraStarting(true);
    setCameraError("");
    setError("");
    setResult(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("spotpass-ticket-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          if (scanLockRef.current) return;
          scanLockRef.current = true;
          void verifyCode(decodedText);
        },
        () => undefined,
      );
      setCameraRunning(true);
    } catch (err) {
      await stopCamera();
      setCameraError(getDisplayErrorMessage(err, "Could not start the camera. Enter the ticket code manually."));
    } finally {
      setCameraStarting(false);
    }
  }

  function submitManualCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void verifyCode(manualCode);
  }

  return (
    <section className="rounded-3xl border border-[#DCE8E0] bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-7">
      <div className="flex items-center gap-3">
        <div className="rounded-2xl bg-[#E8F5E9] p-3 text-[#06301C] dark:bg-[#17472D] dark:text-white">
          <ScanLine size={20} />
        </div>
        <div>
          <h2 className="text-lg font-extrabold">Check in a ticket</h2>
          <p className="text-xs text-slate-500 dark:text-white/60">Each valid code can be used once.</p>
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl bg-black">
        <div id="spotpass-ticket-reader" className="min-h-20 w-full" />
      </div>
      <button
        type="button"
        onClick={() => void startCamera()}
        disabled={busy || cameraStarting || cameraRunning}
        className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[#06301C] px-4 text-xs font-bold text-white disabled:opacity-60"
      >
        {cameraStarting || busy ? <LoaderCircle size={14} className="animate-spin" /> : <Camera size={14} />}
        {cameraRunning ? "Camera is running" : cameraStarting ? "Starting camera" : "Start camera"}
      </button>

      <form onSubmit={submitManualCode} className="mt-5 flex gap-2">
        <input
          value={manualCode}
          onChange={(event) => setManualCode(event.target.value)}
          autoComplete="off"
          maxLength={13}
          placeholder="SP-0123456789"
          aria-label="Ticket code"
          className="h-11 min-w-0 flex-1 rounded-xl border border-[#DCE8E0] bg-white px-3 font-mono text-sm outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-white/5"
        />
        <button
          type="submit"
          disabled={busy || !manualCode.trim()}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0FA958] px-4 text-xs font-bold text-white disabled:opacity-50"
        >
          {busy ? <LoaderCircle size={14} className="animate-spin" /> : <ScanLine size={14} />}
          Verify
        </button>
      </form>

      {cameraError && <p role="alert" className="mt-3 text-xs font-semibold text-amber-700">{cameraError}</p>}
      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">
          <XCircle size={18} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}
      {result && (
        <div role="status" className="mt-4 flex items-start gap-2 rounded-2xl bg-[#E8F5E9] p-4 text-sm text-[#06301C] dark:bg-[#17472D] dark:text-white">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#0FA958]" />
          <div>
            <p className="font-extrabold">Ticket accepted and checked in</p>
            <p className="mt-1">{result.ticket.attendeeName} · {result.ticket.tierName}</p>
            <p className="text-xs opacity-75">{result.ticket.eventTitle}</p>
          </div>
        </div>
      )}
    </section>
  );
}
