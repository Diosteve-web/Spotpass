import type { RouteStep } from "@/lib/maps/map.types";

export function isSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function stopSpeaking(): void {
  if (!isSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakText(text: string): void {
  if (!isSupported() || !text.trim()) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.trim());
  const voices = window.speechSynthesis.getVoices();
  const hasNgVoice = voices.some((v) => v.lang.toLowerCase().startsWith("en-ng"));
  utterance.lang = hasNgVoice ? "en-NG" : "en-US";
  utterance.rate = 0.95;
  utterance.pitch = 1;

  window.speechSynthesis.speak(utterance);
}

export function speakStep(step: RouteStep): void {
  const distance = Math.round(step.distanceMeters);
  const text =
    distance >= 15
      ? `In ${distance} meters, ${step.instruction}`
      : step.instruction;
  speakText(text);
}
