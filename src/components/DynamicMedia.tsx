import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CloudSun, Clapperboard, Newspaper, TrendingDown, TrendingUp, Wind } from "lucide-react";

import g1Logo from "@/assets/g1-logo.jpg.asset.json";
import moviecomLogo from "@/assets/moviecom-logo.png.asset.json";
import { requestLiveContent } from "@/lib/live-content-request";
import type { MediaRow } from "@/lib/signage";
import { cn } from "@/lib/utils";
import { liveQueryPolicy, liveRefetchInterval } from "@/lib/live-query-policy";

function configCity(media: Pick<MediaRow, "content_config">) {
  const config = media.content_config;
  if (config && typeof config === "object" && !Array.isArray(config)) {
    const city = (config as Record<string, unknown>)["city"];
    if (typeof city === "string" && city.trim()) return city.trim();
  }
  return "São Paulo";
}

function weatherLabel(code: number) {
  if (code === 0) return "Céu limpo";
  if (code <= 3) return "Parcialmente nublado";
  if (code === 45 || code === 48) return "Neblina";
  if (code <= 57) return "Garoa";
  if (code <= 67) return "Chuva";
  if (code <= 77) return "Neve";
  if (code <= 82) return "Pancadas de chuva";
  if (code <= 86) return "Pancadas de neve";
  return "Trovoadas";
}

export function DynamicMedia({
  media,
  compact = false,
  className,
}: {
  media: Pick<MediaRow, "type" | "title" | "content_config">;
  compact?: boolean;
  className?: string | undefined;
}) {
  const isWeather = media.type === "weather";
  const isNews = media.type === "news";
  const isMovies = media.type === "movies";
  const city = configCity(media);
  const { data, isError } = useQuery({
    ...liveQueryPolicy,
    queryKey: ["live-content", media.type, isWeather ? city : null],
    queryFn: () =>
      requestLiveContent(isWeather ? { type: "weather", city } : isNews ? { type: "news" } : isMovies ? { type: "movies" } : { type: "market" }),
    staleTime: (isMovies ? 30 : isNews ? 10 : 5) * 60_000,
    refetchInterval: (query) => liveRefetchInterval(Boolean(query.state.data)),
  });

  if (compact) {
    return (
      <div className={cn("flex items-center justify-center bg-secondary text-primary", className)}>
        {isWeather ? <CloudSun className="h-7 w-7" aria-hidden /> : isNews ? <Newspaper className="h-7 w-7" aria-hidden /> : isMovies ? <Clapperboard className="h-7 w-7" aria-hidden /> : <TrendingUp className="h-7 w-7" aria-hidden />}
      </div>
    );
  }

  if (!data || isError) {
    return (
      <div className={cn("flex h-full w-full flex-col items-center justify-center gap-5 bg-background text-foreground", className)}>
        {isWeather ? <CloudSun className="h-20 w-20 text-primary" aria-hidden /> : isNews ? <Newspaper className="h-20 w-20 text-primary" aria-hidden /> : isMovies ? <Clapperboard className="h-20 w-20 text-primary" aria-hidden /> : <TrendingUp className="h-20 w-20 text-primary" aria-hidden />}
        <p className="text-3xl font-semibold">{isError ? "Atualizando informações…" : "Carregando informações…"}</p>
      </div>
    );
  }

  if (data.type === "weather") {
    return (
      <div className={cn("flex h-full w-full items-center justify-center bg-background px-[7vw] text-foreground", className)}>
        <div className="grid w-full max-w-6xl grid-cols-[auto_1fr] items-center gap-[6vw]">
          <CloudSun className="h-[25vw] max-h-80 w-[25vw] max-w-80 text-primary" strokeWidth={1.3} aria-hidden />
          <div>
            <p className="text-[clamp(1.5rem,3vw,3rem)] text-muted-foreground">Clima agora</p>
            <p className="mt-3 font-display text-[clamp(3rem,8vw,8rem)] font-bold leading-none">{Math.round(data.temperature)}°</p>
            <h2 className="mt-5 text-[clamp(2rem,4vw,4rem)] font-semibold">{data.city}</h2>
            <p className="mt-2 text-[clamp(1.25rem,2.5vw,2.5rem)] text-primary">{weatherLabel(data.weatherCode)}</p>
            <div className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-[clamp(1rem,2vw,2rem)] text-muted-foreground">
              <span>Sensação {Math.round(data.apparentTemperature)}°</span>
              <span className="inline-flex items-center gap-2"><Wind className="h-[1em] w-[1em]" /> {Math.round(data.windSpeed)} km/h</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (data.type === "news") return <NewsSlide items={data.items} className={className} />;
  if (data.type === "movies") return <MoviesSlide items={data.items} cinema={data.cinema} className={className} />;

  if (data.type !== "market") return null;
  const positive = data.change >= 0;
  const TrendIcon = positive ? TrendingUp : TrendingDown;
  return (
    <div className={cn("flex h-full w-full items-center justify-center bg-background px-[8vw] text-foreground", className)}>
      <div className="w-full max-w-6xl">
        <div className="flex items-center gap-5">
          <div className="flex h-20 w-20 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <TrendIcon className="h-11 w-11" aria-hidden />
          </div>
          <div><p className="text-2xl text-muted-foreground">Mercado brasileiro</p><h2 className="text-5xl font-semibold">Ibovespa <span className="text-muted-foreground">IBOV</span></h2></div>
        </div>
        <p className="mt-14 font-display text-[clamp(4rem,10vw,10rem)] font-bold leading-none tabular-nums">{data.value.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</p>
        <div className={cn("mt-8 flex items-center gap-4 text-[clamp(2rem,4vw,4rem)] font-semibold", positive ? "text-primary" : "text-destructive")}>
          <TrendIcon className="h-[1em] w-[1em]" />
          <span>{positive ? "+" : ""}{data.changePercent.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</span>
          <span className="text-[0.55em] font-normal text-muted-foreground">dados com possível atraso</span>
        </div>
      </div>
    </div>
  );
}
function NewsSlide({ items, className }: { items: Array<{ title: string; summary: string; image: string | null }>; className?: string | undefined }) {
  // Each appearance picks the next headline so the same story doesn't repeat back-to-back.
  const [pick] = useState(() => Math.floor(Date.now() / 60_000) % Math.max(items.length, 1));
  const main = items[pick] ?? items[0];
  if (!main) return null;
  const others = [1, 2, 3].map((n) => items[(pick + n) % items.length]).filter((i) => i && i !== main);
  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-background text-foreground", className)}>
      {main.image && (
        <img src={main.image} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/20" />
      <div className="news-slide-layout relative flex h-full flex-col">
      <img
        src={g1Logo.url}
        alt="g1"
        className="news-slide-logo shrink-0 rounded-xl object-cover drop-shadow-lg"
      />
      <div className="news-slide-content mt-auto flex shrink-0 flex-col">
        <h2 className="news-slide-title line-clamp-3 shrink-0 pt-[0.15em] font-display font-bold leading-[1.22]">{main.title}</h2>
        {main.summary && <p className="news-slide-summary line-clamp-2 shrink-0 text-muted-foreground">{main.summary}</p>}
        {others.length > 0 && (
          <ul className="news-slide-others grid shrink-0 grid-cols-3 gap-6 border-t border-border">
            {others.map((item) => (
              <li key={item?.title} className="line-clamp-2 text-foreground/80">{item?.title}</li>
            ))}
          </ul>
        )}
        <p className="news-slide-source shrink-0 text-muted-foreground">Fonte: g1.globo.com</p>
      </div>
      </div>
    </div>
  );
}

const RATING_COLORS: Record<string, string> = {
  L: "bg-green-600", "10": "bg-sky-600", "12": "bg-yellow-500 text-black", "14": "bg-orange-500", "16": "bg-red-600", "18": "bg-black ring-1 ring-white/40",
};

function MoviesSlide({ items, cinema, className }: { items: Array<{ title: string; poster: string | null; rating: string | null; details: string | null }>; cinema: string; className?: string | undefined }) {
  // Each appearance starts at a different movie so every title gets screen time.
  const [start] = useState(() => (Math.floor(Date.now() / 60_000) * 4) % Math.max(items.length, 1));
  const count = Math.min(4, items.length);
  const shown = Array.from({ length: count }, (_, n) => items[(start + n) % items.length]).filter((movie) => movie !== undefined);
  return (
    <div className={cn("movies-slide flex h-full w-full flex-col bg-background px-[4%] pb-[3%] pt-[2%] text-foreground", className)}>
      <div className="movies-slide-header flex shrink-0 items-center gap-[1.5cqmin]">
        <Clapperboard className="h-[6cqmin] w-[6cqmin] shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <p className="text-[2.2cqmin] uppercase tracking-widest text-muted-foreground">Em cartaz</p>
          <h2 className="movies-slide-cinema truncate font-display text-[4.5cqmin] font-bold leading-tight">{cinema}</h2>
        </div>
        <img src={moviecomLogo.url} alt="Moviecom" className="movies-slide-logo ml-auto h-[5.5cqmin] w-auto shrink-0 object-contain" />
      </div>
      <ul className="movies-slide-grid mt-[3cqmin] grid min-h-0 flex-1 gap-[2.5cqmin]" data-count={count}>
        {shown.map((movie) => (
          <li key={movie.title} className="flex min-h-0 min-w-0 flex-col">
            <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-secondary">
              {movie.poster && <img src={movie.poster} alt="" referrerPolicy="no-referrer" className="movies-slide-poster absolute inset-0 h-full w-full object-cover" />}
              {movie.rating && (
                <span className={cn("absolute right-[1cqmin] top-[1cqmin] flex h-[5cqmin] min-w-[5cqmin] items-center justify-center rounded-md px-[0.6cqmin] text-[2.6cqmin] font-bold text-white", RATING_COLORS[movie.rating] ?? "bg-muted")}>
                  {movie.rating}
                </span>
              )}
            </div>
            <p className="mt-[1.2cqmin] line-clamp-2 shrink-0 text-[2.6cqmin] font-semibold leading-tight">{movie.title}</p>
            {movie.details && <p className="shrink-0 truncate text-[2cqmin] text-muted-foreground">{movie.details}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
