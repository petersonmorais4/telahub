import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import telahubLogo from "@/assets/telahub-logo-oficial.png.asset.json";
import { DynamicMedia } from "@/components/DynamicMedia";
import { LiveInfoFooter } from "@/components/LiveInfoFooter";
import { PlayerRadio } from "@/components/PlayerRadio";
import { supabase } from "@/integrations/supabase/client";
import { isSampleScreen } from "@/lib/internal-screens";
import { videoHasAudio } from "@/lib/screen-audio";
import { registerPlayerOffline } from "@/lib/player-offline";
import { readCachedMedia } from "@/lib/offline-gallery";
import {
  buildPlaylistQueue,
  getSignedUrl,
  isDynamicMedia,
  type MediaRow,
  type PlayableItem,
  type PlaylistItemRow,
  type PlaylistRow,
  type ScheduleRow,
  type ScreenRow,
  type SettingsRow,
} from "@/lib/signage";

export const Route = createFileRoute("/player/$code")({
  ssr: false,
  head: ({ params }) => ({
    meta: [
      { title: "TelaHUB — Exibição" },
      { name: "description", content: "Exibição em tela cheia dos anúncios programados para esta tela." },
      { property: "og:title", content: "TelaHUB — Exibição" },
      { property: "og:description", content: "Exibição em tela cheia dos anúncios desta tela." },
      { name: "theme-color", content: "#040c0b" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black" },
      { name: "apple-mobile-web-app-title", content: "TelaHUB" },
      { name: "robots", content: "noindex" },
    ],
    links: [
      {
        rel: "manifest",
        href: `/api/public/player-manifest?code=${encodeURIComponent(params.code)}`,
      },
      { rel: "apple-touch-icon", href: "/icons/telahub-192.png" },
    ],
  }),
  component: PlayerPage,
});

interface PlayerData {
  screen: ScreenRow | null;
  playlist: PlaylistRow | null;
  items: PlaylistItemRow[];
  media: MediaRow[];
  schedules: ScheduleRow[];
  settings: SettingsRow | null;
}

function PlayerPage() {
  useEffect(() => { void registerPlayerOffline(); }, []);
  const { code } = Route.useParams();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [tick, setTick] = useState(0);
  const [currentItem, setCurrentItem] = useState<PlayableItem | null>(null);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [currentPlayKey, setCurrentPlayKey] = useState<string | null>(null);
  const [previousItem, setPreviousItem] = useState<PlayableItem | null>(null);
  const [previousUrl, setPreviousUrl] = useState<string | null>(null);
  const [previousPlayKey, setPreviousPlayKey] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPlayLogsRef = useRef<Array<{ screenId: string; mediaId: string }>>([]);
  const isFlushingLogsRef = useRef(false);
  const logRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preparedPlayRef = useRef<string | null>(null);
  const unavailableRef = useRef(new Set<string>());

  const { data } = useQuery<PlayerData>({
    queryKey: ["player", code],
    // TV boxes (WebView) podem reportar a página como oculta/offline;
    // força a atualização periódica mesmo assim.
    refetchInterval: 120_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    networkMode: "always",
    retry: true,
    initialData: () => readSnapshot(code),
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      try {
        const fresh = await fetchPlayerData();
        saveSnapshot(code, fresh);
        return fresh;
      } catch (err) {
        // Sem internet: continua com a última grade salva no aparelho.
        const snap = queryClient.getQueryData<PlayerData>(["player", code]) ?? readSnapshot(code);
        if (snap) return snap;
        throw err;
      }
    },
  });

  async function fetchPlayerData(): Promise<PlayerData> {
    {
      const screenRes = await supabase.from("screens").select("*").eq("code", code).maybeSingle();
      if (screenRes.error) throw screenRes.error;
      const screen = (screenRes.data ?? null) as ScreenRow | null;

      const [playlistRes, itemsRes, mediaRes, schedulesRes, settingsRes] = await Promise.all([
        screen?.playlist_id
          ? supabase.from("playlists").select("*").eq("id", screen.playlist_id).maybeSingle()
          : Promise.resolve({ data: null }),
        screen?.playlist_id
          ? supabase.from("playlist_items").select("*").eq("playlist_id", screen.playlist_id).order("position")
          : Promise.resolve({ data: [] }),
        supabase.from("media").select("*"),
        supabase.from("schedules").select("*"),
        supabase.from("app_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      for (const r of [playlistRes, itemsRes, mediaRes, schedulesRes, settingsRes] as Array<{ error?: unknown }>) {
        if (r.error) throw r.error;
      }

      return {
        screen,
        playlist: (playlistRes.data ?? null) as PlaylistRow | null,
        items: (itemsRes.data ?? []) as PlaylistItemRow[],
        media: (mediaRes.data ?? []) as MediaRow[],
        schedules: (schedulesRes.data ?? []) as ScheduleRow[],
        settings: (settingsRes.data ?? null) as SettingsRow | null,
      };
    }
  }

  // Baixa antecipadamente todas as mídias da grade para tocar mesmo sem internet.
  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.items.map((i) => i.media_id));
    const paths = data.media
      .filter((m) => ids.has(m.id) && m.storage_path && (m.type === "image" || m.type === "video"))
      .map((m) => m.storage_path as string);
    void prefetchToCache(paths);
  }, [data]);

  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(() => {
    if (refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      queryClient.invalidateQueries({ queryKey: ["player", code] });
    }, 2_000);
  }, [queryClient, code]);
  useEffect(() => () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
  }, []);

  // Reavalia agendamentos a cada 30s sem recarregar a página
  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t + 1) % 100000), 30_000);
    return () => clearInterval(id);
  }, []);

  // Batimento: marca a tela como online
  useEffect(() => {
    const screenCode = data?.screen?.code;
    if (!screenCode) return;

    let active = true;
    const beat = async () => {
      if (!active) return;
      await supabase.rpc("touch_screen", { p_code: screenCode });
    };
    void beat();
    const id = window.setInterval(() => void beat(), 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [data?.screen?.code]);

  // Atualização em tempo real (enxuta): só a própria tela e os itens da sua playlist.
  // Mídias, agendamentos e configurações são cobertos pelo polling de 120s.
  const rtScreenId = data?.screen?.id as string | undefined;
  const rtPlaylistId = (data?.screen?.playlist_id ?? null) as string | null;
  useEffect(() => {
    if (!rtScreenId) return;
    const BACKOFF = [5_000, 15_000, 60_000, 120_000, 300_000];
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let stable: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let hadDrop = false;
    let alive = true;
    const IGNORED = new Set(["last_seen", "status"]);
    const onScreen = (payload: { old?: Record<string, unknown>; new?: Record<string, unknown> }) => {
      const o = payload.old ?? {};
      const n = payload.new ?? {};
      const keys = Object.keys(n).filter((k) => !IGNORED.has(k));
      // Sem "old" completo (replica identity padrão), compara com os dados atuais
      const changed = keys.some((k) => k in o && JSON.stringify(o[k]) !== JSON.stringify(n[k]));
      const current = queryClient.getQueryData<{ screen?: Record<string, unknown> | null }>(["player", code])?.screen;
      const changedVsCache = current
        ? keys.some((k) => k in current && JSON.stringify(current[k]) !== JSON.stringify(n[k]))
        : true;
      if (changed || changedVsCache) refresh();
    };
    const scheduleRetry = () => {
      if (!alive || retry) return;
      const base = BACKOFF[Math.min(attempt, BACKOFF.length - 1)] ?? 300_000;
      attempt++;
      const wait = Math.round(base * (0.8 + Math.random() * 0.4));
      retry = setTimeout(() => {
        retry = null;
        subscribe();
      }, wait);
    };
    const subscribe = () => {
      if (!alive) return;
      const ch = supabase
        .channel(`player-${code}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "screens", filter: `id=eq.${rtScreenId}` },
          onScreen,
        );
      if (rtPlaylistId) {
        ch.on(
          "postgres_changes",
          { event: "*", schema: "public", table: "playlist_items", filter: `playlist_id=eq.${rtPlaylistId}` },
          refresh,
        );
      }
      channel = ch;
      ch.subscribe((status, err) => {
        if (ch !== channel) return; // eventos de canais já removidos
        if (status !== "SUBSCRIBED") console.warn("[player realtime]", status, err?.message ?? "");
        if (status === "SUBSCRIBED") {
          if (hadDrop) {
            hadDrop = false;
            refresh();
          }
          if (stable) clearTimeout(stable);
          stable = setTimeout(() => {
            attempt = 0;
          }, 120_000);
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          hadDrop = true;
          if (stable) clearTimeout(stable);
          channel = null;
          void supabase.removeChannel(ch);
          scheduleRetry();
        }
      });
    };
    subscribe();
    return () => {
      alive = false;
      if (retry) clearTimeout(retry);
      if (stable) clearTimeout(stable);
      const ch = channel;
      channel = null;
      if (ch) void supabase.removeChannel(ch);
    };
  }, [code, refresh, queryClient, rtScreenId, rtPlaylistId]);

  // Reconexão automática após queda de internet
  useEffect(() => {
    const onOnline = () => refresh();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [refresh]);

  const queue = useMemo(() => {
    if (!data) return [];
    const mediaById = new Map(data.media.map((m) => [m.id, m]));
    return buildPlaylistQueue(
      data.items,
      mediaById,
      data.schedules,
      data.screen?.playlist_id ?? null,
      new Date(),
    );
    // tick força reavaliação periódica dos horários
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, tick]);

  const currentIndex = queue.length > 0 ? index % queue.length : 0;
  const current = queue[currentIndex] ?? null;
  const settings = data?.settings ?? null;

  const [readyKey, setReadyKey] = useState<string | null>(null);
  const advance = useCallback(() => {
    setIndex((prev) => prev + 1);
  }, []);

  // Carrega URL do item atual e inicia crossfade quando pronto
  useEffect(() => {
    if (!current) {
      setCurrentItem(null);
      setCurrentUrl(null);
      setCurrentPlayKey(null);
      setPreviousItem(null);
      setPreviousUrl(null);
      setPreviousPlayKey(null);
      preparedPlayRef.current = null;
      return;
    }
    const playKey = `${index}:${current.itemId}:${current.media.id}`;
    if (preparedPlayRef.current === playKey) return;
    preparedPlayRef.current = playKey;

    // A failed download never replaces the last visible ad with an empty slide.
    // Recheck missing files at the next schedule tick instead of spinning forever.
    if (unavailableRef.current.has(current.media.id)) {
      if (queue.some(item => !unavailableRef.current.has(item.media.id))) advance();
      return;
    }

    const loadUrl = isDynamicMedia(current.media)
      ? Promise.resolve<string | null>("dynamic")
      : current.media.type === "image"
        ? loadCachedImage(current.media.storage_path)
        : loadCachedVideo(current.media.storage_path).then((u) => (u ? preloadVideo(u).then(() => u) : u));
    let deadline: ReturnType<typeof setTimeout>;
    const boundedLoad = Promise.race([
      loadUrl.catch(() => null),
      new Promise<null>(resolve => { deadline = setTimeout(() => resolve(null), 5_000); }),
    ]);
    boundedLoad.then((value) => {
      clearTimeout(deadline);
      // Ignora apenas se outro item já assumiu; refetch não cancela o carregamento
      if (preparedPlayRef.current !== playKey) return;
      if (!value) {
        unavailableRef.current.add(current.media.id);
        if (queue.some(item => !unavailableRef.current.has(item.media.id))) advance();
        return;
      }
      setPreviousItem(currentItem);
      setPreviousUrl(currentUrl);
      setPreviousPlayKey(currentPlayKey);
      setCurrentItem(current);
      setCurrentUrl(value);
      setCurrentPlayKey(playKey);
    });
  }, [current, currentItem, currentPlayKey, currentUrl, index, queue, advance]);

  useEffect(() => {
    if (unavailableRef.current.size === 0) return;
    unavailableRef.current.clear();
    preparedPlayRef.current = null;
    setIndex(previous => previous + 1);
  }, [tick, data]);

  // Pré-carrega o próximo item (link + arquivo da imagem) para a troca ser imediata
  useEffect(() => {
    if (queue.length < 2) return;
    // Próximo primeiro, depois o restante da grade em segundo plano
    let cancelled = false;
    void (async () => {
      for (let i = 1; i <= queue.length && !cancelled; i++) {
        const item = queue[(currentIndex + i) % queue.length];
        if (!item || isDynamicMedia(item.media)) continue;
        if (item.media.type === "image") await loadCachedImage(item.media.storage_path);
        else {
          // Baixa o vídeo inteiro para o aparelho (toca sem depender da internet)
          const u = await loadCachedVideo(item.media.storage_path);
          if (u && i === 1) void preloadVideo(u);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queue, currentIndex]);

  // Tempo de exibição: começa só quando o item está carregado e visível,
  // e depende apenas da chave estável (refetch não reinicia o cronômetro)
  const visibleType = currentItem?.media.type;
  const visibleDuration = currentItem?.media.duration;
  const defaultDuration = settings?.default_duration;
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!currentPlayKey || !visibleType) return;
    // Vídeo avança no fim; o cronômetro é só segurança contra travas do aparelho
    const seconds =
      visibleType === "video" ? Math.max(visibleDuration || 0, 0) + 120 : visibleDuration || defaultDuration || 10;
    timerRef.current = setTimeout(advance, Math.max(1, seconds) * 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlayKey, advance]);

  const flushPlayLogs = useCallback(async () => {
    if (isFlushingLogsRef.current || pendingPlayLogsRef.current.length === 0) return;
    isFlushingLogsRef.current = true;

    while (pendingPlayLogsRef.current.length > 0) {
      const pending = pendingPlayLogsRef.current[0];
      if (!pending) break;
      const { error } = await supabase.from("play_logs").insert({
        screen_id: pending.screenId,
        media_id: pending.mediaId,
      });
      if (error) break;
      pendingPlayLogsRef.current.shift();
    }

    isFlushingLogsRef.current = false;
    if (pendingPlayLogsRef.current.length > 0 && !logRetryRef.current) {
      logRetryRef.current = setTimeout(() => {
        logRetryRef.current = null;
        void flushPlayLogs();
      }, 5_000);
    }
  }, []);

  // Registra somente quando a imagem carregou ou o vídeo começou a tocar.
  // Falhas ficam na fila e continuam sendo reenviadas mesmo após a troca do anúncio.
  const recordPresentedMedia = useCallback((mediaId: string) => {
    const screen = data?.screen;
    if (!screen || isSampleScreen(screen)) return;
    const screenId = screen.id;
    pendingPlayLogsRef.current.push({ screenId, mediaId });
    void flushPlayLogs();
  }, [data?.screen, flushPlayLogs]);

  useEffect(() => () => {
    if (logRetryRef.current) clearTimeout(logRetryRef.current);
  }, []);

  // Logo para a tela padrão
  useEffect(() => {
    const path = settings?.logo_url;
    if (!path) {
      setLogoUrl(null);
      return;
    }
    let alive = true;
    getSignedUrl(path).then((value) => {
      if (alive) setLogoUrl(value);
    });
    return () => {
      alive = false;
    };
  }, [settings?.logo_url]);

  const [viewportLandscape, setViewportLandscape] = useState(false);
  useEffect(() => {
    const update = () => setViewportLandscape(window.innerWidth > window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const background = settings?.player_bg || "#000000";
  const animation = settings?.transition === "slide" ? "signage-slide-in" : "signage-fade-in";

  function goFullscreen() {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
  }

  const currentReady =
    !currentItem || currentItem.media.type !== "video" || readyKey === currentPlayKey;
  const exitAnimation = settings?.transition === "slide" ? "signage-slide-out" : "signage-fade-out";

  function onExitEnd() {
    setPreviousItem(null);
    setPreviousUrl(null);
    setPreviousPlayKey(null);
  }

  const playingMedia = data?.media.find((media) => media.id === currentItem?.media.id) ?? currentItem?.media;
  const audio = videoHasAudio(data?.screen, playingMedia);
  const manualRotation = data?.screen?.rotation;
  const degrees =
    manualRotation ?? (data?.screen?.orientation === "vertical" && viewportLandscape ? 90 : 0);
  const sideways = degrees === 90 || degrees === 270;
  const rotate = degrees !== 0;
  return (
    <div
      onClick={goFullscreen}
      className={`fixed flex cursor-none items-center justify-center overflow-hidden ${sideways ? "" : "inset-0"}`}
      style={
        sideways
          ? {
              backgroundColor: background,
              top: "50%",
              left: "50%",
              width: "100vh",
              height: "100vw",
              transform: `translate(-50%, -50%) rotate(${degrees}deg)`,
            }
          : rotate
            ? { backgroundColor: background, transform: `rotate(${degrees}deg)` }
            : { backgroundColor: background }
      }
    >
      <div className="absolute inset-x-0 top-0 bottom-11 overflow-hidden md:bottom-14">
        {previousItem && previousUrl && previousPlayKey && (
          <MediaElement
            key={`previous-${previousPlayKey}`}
            item={previousItem}
            url={previousUrl}
            animation={currentReady ? exitAnimation : ""}
            advance={advance}
            fill={data?.screen?.orientation === "vertical" || sideways}
            onAnimationEnd={onExitEnd}
          />
        )}
        {currentItem && currentUrl && currentPlayKey ? (
          <MediaElement
            key={`current-${currentPlayKey}`}
            item={currentItem}
            url={currentUrl}
            animation={currentItem.media.type === "video" ? "" : animation}
            advance={advance}
            fill={data?.screen?.orientation === "vertical" || sideways}
            audio={audio}
            onPresented={recordPresentedMedia}
            onReady={() => setReadyKey(currentPlayKey)}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-6 px-10 text-center">
            {!data || queue.length > 0 ? (
              <img
                src={telahubLogo.url}
                alt="TelaHUB"
                className="max-h-[40vh] max-w-[60vw] object-contain"
              />
            ) : logoUrl ? (
              <img src={logoUrl} alt="" className="max-h-[40vh] max-w-[60vw] object-contain" />
            ) : (
              <p className="font-display text-5xl font-bold text-white/90">
                {settings?.company_name ?? "TelaHUB"}
              </p>
            )}
            <p className="text-2xl text-white/60">
              {!data
                ? "Carregando conteúdo"
                : !data.screen
                  ? "Tela não encontrada"
                  : queue.length === 0
                    ? (settings?.idle_message ?? "Em breve novos conteúdos")
                    : "Carregando conteúdo"}
            </p>
          </div>
        )}
      </div>
      <LiveInfoFooter city={data ? settings?.weather_city?.trim() || "São Paulo" : null} />
      <PlayerRadio settings={data?.screen} videoWithSound={audio} />
    </div>
  );
}

const MEDIA_CACHE = "telahub-media-v1";
const SNAPSHOT_PREFIX = "telahub_player_snapshot_";

function readSnapshot(code: string): PlayerData | undefined {
  try {
    if (typeof localStorage === "undefined") return undefined;
    const raw = localStorage.getItem(SNAPSHOT_PREFIX + code);
    return raw ? (JSON.parse(raw) as PlayerData) : undefined;
  } catch {
    return undefined;
  }
}

function saveSnapshot(code: string, data: PlayerData) {
  try {
    if (data.screen) localStorage.setItem(SNAPSHOT_PREFIX + code, JSON.stringify(data));
  } catch {
    /* armazenamento cheio: ignora */
  }
}

let prefetchRunning = false;
/** Grava no aparelho, um por vez, os arquivos ainda não guardados. */
async function prefetchToCache(paths: string[]) {
  if (prefetchRunning || typeof caches === "undefined") return;
  prefetchRunning = true;
  try {
    const cache = await caches.open(MEDIA_CACHE);
    for (const path of paths) {
      const key = `https://cache.telahub.local/${encodeURIComponent(path)}`;
      try {
        if (await cache.match(key)) continue;
        const signed = await getSignedUrl(path);
        if (!signed) continue;
        const res = await fetch(signed);
        if (!res.ok) continue;
        const blob = await res.blob();
        await cache.put(key, new Response(blob, { headers: { "Content-Type": blob.type || "application/octet-stream" } }));
      } catch {
        /* tenta de novo na próxima atualização */
      }
    }
  } finally {
    prefetchRunning = false;
  }
}
const blobUrls = new Map<string, Promise<string | null>>();

/**
 * Baixa a imagem por completo (com cache persistente no aparelho, chaveado pelo
 * caminho do arquivo), decodifica e devolve um endereço local. Assim a imagem
 * nunca aparece "aos poucos" e as próximas voltas não dependem da internet.
 */
function loadCachedImage(path: string): Promise<string | null> {
  const existing = blobUrls.get(path);
  if (existing) return existing;
  const promise = (async () => {
    const key = `https://cache.telahub.local/${encodeURIComponent(path)}`;
    let blob: Blob | null = await readCachedMedia(path);
    let cache: Cache | null = null;
    try {
      if (typeof caches !== "undefined") {
        cache = await caches.open(MEDIA_CACHE);
        const hit = await cache.match(key);
        if (hit) blob = await hit.blob();
      }
    } catch {
      cache = null;
    }
    if (!blob) {
      const signed = await getSignedUrl(path);
      if (!signed) return null;
      try {
        const res = await fetch(signed);
        if (!res.ok) return null;
        blob = await res.blob();
        if (cache) void cache.put(key, new Response(blob)).catch(() => undefined);
      } catch {
        return null;
      }
    }
    const local = URL.createObjectURL(blob);
    if (!(await preloadImage(local))) { URL.revokeObjectURL(local); return null; }
    return local;
  })();
  blobUrls.set(path, promise);
  promise.then((v) => {
    if (!v) blobUrls.delete(path);
  });
  return promise;
}

const videoBlobUrls = new Map<string, Promise<string | null>>();

/** Guarda o vídeo completo no aparelho e devolve endereço local (sem streaming). */
function loadCachedVideo(path: string): Promise<string | null> {
  const existing = videoBlobUrls.get(path);
  if (existing) return existing;
  const promise = (async () => {
    const saved = await readCachedMedia(path);
    if (saved) return URL.createObjectURL(saved);
    const key = `https://cache.telahub.local/${encodeURIComponent(path)}`;
    let cache: Cache | null = null;
    try {
      if (typeof caches !== "undefined") {
        cache = await caches.open(MEDIA_CACHE);
        const hit = await cache.match(key);
        if (hit) return URL.createObjectURL(await hit.blob());
      }
    } catch {
      cache = null;
    }
    const signed = await getSignedUrl(path);
    if (!signed) return null;
    try {
      const res = await fetch(signed);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (cache) {
        void cache
          .put(key, new Response(blob, { headers: { "Content-Type": blob.type || "video/mp4" } }))
          .catch(() => undefined);
      }
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  })();
  videoBlobUrls.set(path, promise);
  promise.then((v) => {
    if (!v) videoBlobUrls.delete(path);
  });
  return promise;
}

const warmVideos = new Map<string, { el: HTMLVideoElement; ready: Promise<void> }>();

function getWarmVideo(url: string) {
  const existing = warmVideos.get(url);
  if (existing) return existing;
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.disablePictureInPicture = true;
  v.setAttribute("muted", "");
  v.setAttribute("playsinline", "");
  v.poster = TRANSPARENT_POSTER;
  const ready = new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 6_000);
    const done = () => {
      clearTimeout(t);
      resolve();
    };
    v.addEventListener("canplay", done, { once: true });
    v.addEventListener("error", done, { once: true });
  });
  v.src = url;
  v.load();
  const entry = { el: v, ready };
  warmVideos.set(url, entry);
  // Mantém poucos vídeos em memória; nunca descarta um que está na tela
  for (const [key, val] of warmVideos) {
    if (warmVideos.size <= 3) break;
    if (key === url || val.el.isConnected) continue;
    val.el.removeAttribute("src");
    val.el.load();
    warmVideos.delete(key);
  }
  return entry;
}

/**
 * Começa a baixar o vídeo com antecedência. O MESMO elemento é usado na
 * exibição, então o arquivo é baixado uma única vez (sem disputar a internet).
 */
function preloadVideo(url: string): Promise<void> {
  return getWarmVideo(url).ready;
}

const TRANSPARENT_POSTER =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function PlayerVideo({
  url,
  fill,
  audio,
  active,
  onPlaying,
  onEnded,
}: {
  url: string;
  fill: boolean;
  audio: boolean;
  active: boolean;
  onPlaying: () => void;
  onEnded: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({ onPlaying, onEnded });
  cbRef.current = { onPlaying, onEnded };
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const v = getWarmVideo(url).el;
    v.className = `absolute inset-0 h-full w-full ${fill ? "object-cover" : "object-contain"}`;
    host.appendChild(v);
    if (!active) {
      v.pause();
      return () => {
        if (v.parentNode === host) host.removeChild(v);
      };
    }
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      v.pause();
      cbRef.current.onEnded();
    };
    const playing = () => cbRef.current.onPlaying();
    // Travou no buffer por muito tempo: segue para o próximo
    let stall: ReturnType<typeof setTimeout> | null = null;
    const waiting = () => {
      if (stall) clearTimeout(stall);
      stall = setTimeout(finish, 12_000);
    };
    const resume = () => {
      if (stall) clearTimeout(stall);
      stall = null;
    };
    v.addEventListener("playing", playing);
    v.addEventListener("playing", resume);
    v.addEventListener("ended", finish);
    v.addEventListener("error", finish);
    v.addEventListener("waiting", waiting);
    if (v.ended || v.currentTime > 0.5) {
      try {
        v.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    const setMuted = (muted: boolean) => {
      v.muted = muted;
      if (muted) v.setAttribute("muted", "");
      else v.removeAttribute("muted");
    };
    // Som só nas telas que o ligam; as demais seguem sempre no mudo
    setMuted(!audio);
    const p = v.play();
    if (p)
      p.catch(() => {
        if (v.muted) {
          setTimeout(finish, 1000);
          return;
        }
        // O aparelho barrou o som automático: exibe sem som em vez de travar a grade
        setMuted(true);
        v.play().catch(() => setTimeout(finish, 1000));
      });
    if (!v.paused && v.readyState >= 3) playing();
    return () => {
      if (stall) clearTimeout(stall);
      v.removeEventListener("playing", playing);
      v.removeEventListener("playing", resume);
      v.removeEventListener("ended", finish);
      v.removeEventListener("error", finish);
      v.removeEventListener("waiting", waiting);
      setMuted(true);
      if (v.parentNode === host) host.removeChild(v);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, active]);
  useEffect(() => {
    if (!active) return;
    const v = getWarmVideo(url).el;
    v.muted = !audio;
    if (audio) v.removeAttribute("muted");
    else v.setAttribute("muted", "");
  }, [url, active, audio]);
  return <div ref={hostRef} className="absolute inset-0" />;
}

const preloadedImages = new Map<string, Promise<boolean>>();

/** Baixa e decodifica a imagem antes de exibi-la (máx. 4 s de espera). */
function preloadImage(url: string): Promise<boolean> {
  const cached = preloadedImages.get(url);
  if (cached) return cached;
  const promise = new Promise<boolean>((resolve) => {
    const img = new Image();
    const done = () => resolve(true);
    const timeout = setTimeout(() => resolve(false), 4_000);
    img.onload = () => {
      clearTimeout(timeout);
      if (img.decode) img.decode().then(done, () => resolve(false));
      else done();
    };
    img.onerror = () => {
      clearTimeout(timeout);
      preloadedImages.delete(url);
      resolve(false);
    };
    img.src = url;
  });
  preloadedImages.set(url, promise);
  if (preloadedImages.size > 50) {
    const first = preloadedImages.keys().next().value;
    if (first) preloadedImages.delete(first);
  }
  return promise;
}

function MediaElement({
  item,
  url,
  animation,
  advance,
  onAnimationEnd,
  onPresented,
  onReady,
  fill = false,
  audio = false,
}: {
  fill?: boolean;
  audio?: boolean;
  item: PlayableItem;
  url: string;
  animation: string;
  advance: () => void;
  onAnimationEnd?: () => void;
  onPresented?: (mediaId: string) => void;
  onReady?: () => void;
}) {
  const hasReportedRef = useRef(false);
  const reportPresented = () => {
    if (hasReportedRef.current || !onPresented) return;
    hasReportedRef.current = true;
    onPresented(item.media.id);
  };

  if (isDynamicMedia(item.media)) {
    return (
      <div
        key={item.itemId}
        className={`absolute inset-0 h-full w-full ${animation}`}
        onAnimationEnd={onAnimationEnd}
      >
        <DynamicMedia media={item.media} />
      </div>
    );
  }

  const isVideo = item.media.type === "video";
  return (
    <div
      key={item.itemId}
      className={`absolute inset-0 h-full w-full overflow-hidden ${isVideo ? "" : "bg-black"} ${animation}`}
      onAnimationEnd={onAnimationEnd}
    >
      {!isVideo && (
        <img
          src={url}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md [transform:translateZ(0)]"
        />
      )}
      {isVideo ? (
        <PlayerVideo url={url} fill={fill} audio={audio} active={!!onPresented} onPlaying={() => { reportPresented(); onReady?.(); }} onEnded={advance} />
      ) : (
        <img
          src={url}
          alt=""
          decoding="async"
          data-testid={`player-media-${item.media.id}`}
          className={`absolute inset-0 h-full w-full ${fill ? "object-cover" : "object-contain"}`}
          onLoad={() => {
            reportPresented();
            onReady?.();
          }}
          onError={advance}
        />
      )}
    </div>
  );
}
