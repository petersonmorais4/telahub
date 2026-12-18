import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { radioPlayback, type RadioSettings } from "@/lib/screen-radio";

/** The device connects directly to the station; no app proxy or audio cache. */
export function PlayerRadio({ settings, videoWithSound }: { settings: RadioSettings | null | undefined; videoWithSound: boolean }) {
  const { url, volume, suspended } = radioPlayback(settings, videoWithSound);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    setBlocked(false);
    if (!url) return;
    const audio = new Audio();
    audio.volume = volumeRef.current;
    audio.preload = "none";
    audioRef.current = audio;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    const scheduleRetry = () => {
      if (!alive || retry || suspendedRef.current) return;
      retry = setTimeout(() => {
        retry = null;
        if (!alive || suspendedRef.current) return;
        audio.src = url;
        audio.load();
        play();
      }, Math.min(60_000, 5000 * 2 ** Math.min(attempts++, 4)));
    };
    const play = () => {
      if (!alive || suspendedRef.current) return;
      void audio.play().catch((error: unknown) => {
        if (!alive || suspendedRef.current) return;
        if (error instanceof DOMException && error.name === "NotAllowedError") setBlocked(true);
        else scheduleRetry();
      });
    };
    const playing = () => {
      attempts = 0;
      if (retry) clearTimeout(retry);
      retry = null;
      setBlocked(false);
    };
    const interact = () => play();
    audio.addEventListener("playing", playing);
    audio.addEventListener("error", scheduleRetry);
    audio.addEventListener("ended", scheduleRetry);
    audio.addEventListener("stalled", scheduleRetry);
    window.addEventListener("online", play);
    window.addEventListener("pointerdown", interact);
    window.addEventListener("keydown", interact);
    audio.src = url;
    play();
    return () => {
      alive = false;
      if (retry) clearTimeout(retry);
      window.removeEventListener("online", play);
      window.removeEventListener("pointerdown", interact);
      window.removeEventListener("keydown", interact);
      audio.removeEventListener("playing", playing);
      audio.removeEventListener("error", scheduleRetry);
      audio.removeEventListener("ended", scheduleRetry);
      audio.removeEventListener("stalled", scheduleRetry);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      audioRef.current = null;
    };
  }, [url]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    if (suspended) audio.pause();
    else {
      if (audio.paused && audio.currentTime > 0) audio.load();
      void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotAllowedError") setBlocked(true);
      });
    }
  }, [url, volume, suspended]);

  return url && blocked && !suspended ? (
    <Button className="absolute top-4 right-4 z-50 cursor-pointer" onClick={(event) => {
      event.stopPropagation();
      void audioRef.current?.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    }}>Clique para ativar a rádio</Button>
  ) : null;
}