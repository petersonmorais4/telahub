import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, MapPin, MoreVertical, Pencil, Plus, Radio, RotateCw, Trash2, Volume2, VolumeX } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { AddressFields } from "@/components/admin/AddressFields";
import { BusinessHoursFields } from "@/components/admin/BusinessHoursFields";
import { businessHoursSchema, type BusinessHours } from "@/lib/business-hours";
import { addressToRow, emptyAddress, geocodeAddress, type AddressForm } from "@/lib/address";

import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { validRadioUrl } from "@/lib/screen-radio";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { filterSampleScreens } from "@/lib/internal-screens";
import { formatDateTime, isOnline, randomCode, type PlaylistRow, type ScreenRow } from "@/lib/signage";

export const Route = createFileRoute("/_authenticated/painel/telas")({
  head: () => ({
    meta: [
      { title: "TelaHUB — Telas" },
      { name: "description", content: "Cadastre e acompanhe cada TV: código, local, playlist e status." },
      { property: "og:title", content: "TelaHUB — Telas" },
      { property: "og:description", content: "Gestão das telas físicas da rede de mídia indoor." },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TelasPage,
});

const NONE = "__none__";

type ScreenContact = { screen_id: string; partner_name: string | null; partner_email: string | null };
// screen_contacts is newer than the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

function TelasPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [code, setCode] = useState(randomCode());
  const [playlistId, setPlaylistId] = useState<string>(NONE);
  const [orientation, setOrientation] = useState<string>("horizontal");
  const [address, setAddress] = useState<AddressForm>(emptyAddress());
  const [businessHours, setBusinessHours] = useState<BusinessHours | null>(null);
  const [deletingScreen, setDeletingScreen] = useState<ScreenRow | null>(null);
  const [radio, setRadio] = useState<{ id: string; name: string; enabled: boolean; url: string; volume: number } | null>(null);
  const [editing, setEditing] = useState<{
    id: string;
    name: string;
    form: AddressForm;
    partnerName: string;
    partnerEmail: string;
    businessHours: BusinessHours | null;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["telas"],
    select: (result) => ({ ...result, screens: filterSampleScreens(result.screens) }),
    queryFn: async () => {
      const [screens, playlists, contacts] = await Promise.all([
        supabase.from("screens").select("*").order("created_at", { ascending: false }),
        supabase.from("playlists").select("*").order("name"),
        db.from("screen_contacts").select("screen_id, partner_name, partner_email"),
      ]);
      const contactMap: Record<string, ScreenContact> = {};
      for (const c of (contacts.data ?? []) as ScreenContact[]) contactMap[c.screen_id] = c;
      return {
        screens: (screens.data ?? []) as ScreenRow[],
        playlists: (playlists.data ?? []) as PlaylistRow[],
        contacts: contactMap,
      };
    },
  });

  const createScreen = useMutation({
    mutationFn: async () => {
      if (businessHours !== null) businessHoursSchema.parse(businessHours);
      const coords = await geocodeAddress(address).catch(() => null);
      const { error } = await supabase.from("screens").insert({
        name,
        location: location || null,
        code: code.trim().toUpperCase(),
        playlist_id: playlistId === NONE ? null : playlistId,
        orientation,
        business_hours: businessHours,
        ...addressToRow(address),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
      });
      if (error) throw error;
      return coords;
    },
    onSuccess: (coords) => {
      toast.success("Tela cadastrada");
      if (address.show_on_map && !coords) toast.warning("Endereço não localizado no mapa — revise rua/CEP.");
      setOpen(false);
      setName("");
      setLocation("");
      setCode(randomCode());
      setPlaylistId(NONE);
      setOrientation("horizontal");
      setAddress(emptyAddress());
      setBusinessHours(null);
      queryClient.invalidateQueries({ queryKey: ["telas"] });
    },
    onError: (error: Error) => toast.error("Não foi possível salvar", { description: error.message }),
  });

  const saveAddress = useMutation({
    mutationFn: async ({
      id,
      form,
      partnerName,
      partnerEmail,
      businessHours,
    }: {
      id: string;
      form: AddressForm;
      partnerName: string;
      partnerEmail: string;
      businessHours: BusinessHours | null;
    }) => {
      if (businessHours !== null) businessHoursSchema.parse(businessHours);
      const list = partnerEmail.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
      const bad = list.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
      if (bad) throw new Error(`E-mail inválido: ${bad}`);
      const email = list.join(", ");
      const coords = await geocodeAddress(form).catch(() => null);
      const { error } = await supabase
        .from("screens")
        .update({ ...addressToRow(form), business_hours: businessHours, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null })
        .eq("id", id);
      if (error) throw error;
      const { error: contactError } = await db.from("screen_contacts").upsert({
        screen_id: id,
        partner_name: partnerName.trim() || null,
        partner_email: email || null,
        updated_at: new Date().toISOString(),
      });
      if (contactError) throw contactError;
      return { coords, form };
    },
    onSuccess: ({ coords, form }) => {
      if (form.show_on_map && !coords) toast.warning("Endereço salvo, mas não localizado no mapa — revise rua/CEP.");
      else toast.success("Dados do ponto salvos");
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["telas"] });
    },
    onError: (error: Error) => toast.error("Não foi possível salvar", { description: error.message }),
  });

  const updateScreen = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Partial<ScreenRow> }) => {
      const { error } = await supabase.from("screens").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["telas"] }),
    onError: (error: Error) => toast.error("Não foi possível atualizar", { description: error.message }),
  });

  const deleteScreen = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("screens").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tela removida");
      queryClient.invalidateQueries({ queryKey: ["telas"] });
    },
  });

  const saveRadio = useMutation({
    mutationFn: async (form: NonNullable<typeof radio>) => {
      const url = form.url.trim();
      if ((url || form.enabled) && !validRadioUrl(url)) throw new Error("Informe um link HTTPS direto da transmissão, sem usuário ou senha.");
      const { error } = await supabase.from("screens").update({
        radio_enabled: form.enabled,
        radio_stream_url: url || null,
        radio_volume: form.volume,
      }).eq("id", form.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Configuração da rádio salva");
      setRadio(null);
      void queryClient.invalidateQueries({ queryKey: ["telas"] });
    },
    onError: (error: Error) => toast.error("Não foi possível salvar a rádio", { description: error.message }),
  });

  function playerUrl(screenCode: string) {
    if (typeof window === "undefined") return `/player/${screenCode}`;
    return `${window.location.origin}/player/${screenCode}`;
  }

  return (
    <AdminShell
      title="Telas"
      description="Cada tela tem um link público próprio para abrir na TV."
      actions={
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> Nova tela
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Nova tela</DialogTitle>
              <DialogDescription>
                O código faz parte do link que você abre na TV.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="nome-tela">Nome</Label>
                <Input
                  id="nome-tela"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Recepção principal"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="local-tela">Localização</Label>
                <Input
                  id="local-tela"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Térreo, hall de entrada"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="codigo-tela">Código único</Label>
                <div className="flex gap-2">
                  <Input
                    id="codigo-tela"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                  <Button type="button" variant="outline" onClick={() => setCode(randomCode())}>
                    Gerar
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Playlist</Label>
                <Select value={playlistId} onValueChange={setPlaylistId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sem playlist" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sem playlist</SelectItem>
                    {(data?.playlists ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Orientação da TV</Label>
                <Select value={orientation} onValueChange={setOrientation}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="horizontal">Horizontal (TV deitada)</SelectItem>
                    <SelectItem value="vertical">Vertical / Totem (TV em pé)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <AddressFields value={address} onChange={setAddress} />
              <BusinessHoursFields value={businessHours} onChange={setBusinessHours} />
            </div>
            <DialogFooter>
              <Button
                onClick={() => createScreen.mutate()}
                disabled={!name.trim() || !code.trim() || createScreen.isPending}
              >
                Salvar tela
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      }
    >
      <div className="panel divide-y divide-border">
        {isLoading ? <p className="p-6 text-sm text-muted-foreground">Carregando…</p> : null}
        {[...(data?.screens ?? [])]
          .sort((a, b) => Number(isOnline(b.last_seen)) - Number(isOnline(a.last_seen)))
          .map((screen) => (
          <div key={screen.id} className="flex flex-wrap items-center gap-4 p-5">
            <div className="min-w-48 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-medium">{screen.name}</p>
                <span
                  className={
                    isOnline(screen.last_seen)
                      ? "rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"
                      : "rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                  }
                >
                  {isOnline(screen.last_seen) ? "Online" : "Offline"}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {(() => {
                  const line1 = [screen.street, screen.address_number].filter(Boolean).join(", ");
                  const line2 = [screen.neighborhood, [screen.city, screen.state].filter(Boolean).join(" - ")]
                    .filter(Boolean)
                    .join(", ");
                  const addr = [line1, line2].filter(Boolean).join(" · ");
                  return [screen.location, addr].filter(Boolean).join(" · ") || "Sem endereço";
                })()}{" "}
                · Código{" "}
                <span className="font-mono font-medium text-foreground">{screen.code}</span> ·
                Sincronizou: {formatDateTime(screen.last_seen)}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Ações de ${screen.name}`} title="Mais ações">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => setEditing({
                    id: screen.id,
                    name: screen.name,
                    form: {
                      cep: screen.cep ?? "",
                      street: screen.street ?? "",
                      address_number: screen.address_number ?? "",
                      complement: screen.complement ?? "",
                      neighborhood: screen.neighborhood ?? "",
                      city: screen.city ?? "",
                      state: screen.state ?? "",
                      show_on_map: screen.show_on_map ?? false,
                    },
                    partnerName: data?.contacts[screen.id]?.partner_name ?? "",
                    partnerEmail: data?.contacts[screen.id]?.partner_email ?? "",
                    businessHours: businessHoursSchema.safeParse(screen.business_hours).success ? businessHoursSchema.parse(screen.business_hours) : null,
                  })}>
                  <MapPin className="mr-2 h-4 w-4" /> Endereço e horários
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => {
                  const next = window.prompt("Novo nome da tela", screen.name)?.trim();
                  if (next && next !== screen.name) updateScreen.mutate({ id: screen.id, values: { name: next } });
                }}>
                  <Pencil className="mr-2 h-4 w-4" /> Renomear
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => {
                  navigator.clipboard.writeText(playerUrl(screen.code));
                  toast.success("Link copiado", { description: playerUrl(screen.code) });
                }}>
                  <Copy className="mr-2 h-4 w-4" /> Copiar link do player
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`/player/${screen.code}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" /> Abrir player
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Grade: {(data?.playlists ?? []).find((p) => p.id === screen.playlist_id)?.name ?? "Sem playlist"}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={screen.playlist_id ?? NONE}
                      onValueChange={(value) => updateScreen.mutate({ id: screen.id, values: { playlist_id: value === NONE ? null : value } })}
                    >
                      <DropdownMenuRadioItem value={NONE}>Sem playlist</DropdownMenuRadioItem>
                      {(data?.playlists ?? []).map((p) => (
                        <DropdownMenuRadioItem key={p.id} value={p.id}>{p.name}</DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Orientação: {screen.orientation === "vertical" ? "Vertical" : "Horizontal"}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={screen.orientation ?? "horizontal"}
                      onValueChange={(value) => updateScreen.mutate({ id: screen.id, values: { orientation: value } })}
                    >
                      <DropdownMenuRadioItem value="horizontal">Horizontal</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="vertical">Vertical / Totem</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <RotateCw className="mr-2 h-4 w-4" /> Girar: {screen.rotation ?? (screen.orientation === "vertical" ? 90 : 0)}°
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={String(screen.rotation ?? (screen.orientation === "vertical" ? 90 : 0))}
                      onValueChange={(value) => updateScreen.mutate({ id: screen.id, values: { rotation: Number(value) } })}
                    >
                      {[0, 90, 180, 270].map((deg) => (
                        <DropdownMenuRadioItem key={deg} value={String(deg)}>{deg}°</DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    {screen.audio_enabled ? <Volume2 className="mr-2 h-4 w-4" /> : <VolumeX className="mr-2 h-4 w-4" />}
                    Som dos vídeos: {screen.audio_enabled ? "Ligado" : "Desligado"}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={screen.audio_enabled ? "on" : "off"}
                      onValueChange={(value) => updateScreen.mutate({ id: screen.id, values: { audio_enabled: value === "on" } })}
                    >
                      <DropdownMenuRadioItem value="off">Desligado</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="on">Ligado</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setRadio({ id: screen.id, name: screen.name, enabled: screen.radio_enabled === true, url: screen.radio_stream_url ?? "", volume: screen.radio_volume ?? 40 })}>
                  <Radio className="mr-2 h-4 w-4" /> Rádio online: {screen.radio_enabled ? "Ligada" : "Desligada"}
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeletingScreen(screen)}>
                  <Trash2 className="mr-2 h-4 w-4" /> Excluir
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
        {!isLoading && (data?.screens.length ?? 0) === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            Cadastre a primeira tela para gerar o link do player.
          </p>
        ) : null}
      </div>
      <Dialog open={radio !== null} onOpenChange={(value) => { if (!value) setRadio(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rádio online — {radio?.name}</DialogTitle>
            <DialogDescription>A rádio toca no aparelho e pausa durante vídeos com som ligado. O som dos anúncios é configurado separadamente.</DialogDescription>
          </DialogHeader>
          {radio && <div className="space-y-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="radio-enabled">Rádio ligada</Label>
              <Switch id="radio-enabled" checked={radio.enabled} onCheckedChange={(enabled) => setRadio({ ...radio, enabled })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="radio-url">Link direto da transmissão (HTTPS)</Label>
              <Input id="radio-url" type="url" value={radio.url} onChange={(event) => setRadio({ ...radio, url: event.target.value })} />
              <p className="text-xs text-muted-foreground">Use o endereço do áudio, não a página do site da rádio. A transmissão precisa ser compatível com o aparelho.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="radio-volume">Volume da rádio: {radio.volume}%</Label>
              <input id="radio-volume" aria-label="Volume da rádio" className="w-full accent-primary" type="range" min="0" max="100" value={radio.volume} onChange={(event) => setRadio({ ...radio, volume: Number(event.target.value) })} />
            </div>
            <p className="text-xs text-muted-foreground">No computador, o navegador pode exigir um clique para liberar o som. A rádio usa a internet do local.</p>
          </div>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRadio(null)}>Cancelar</Button>
            <Button disabled={saveRadio.isPending} onClick={() => radio && saveRadio.mutate(radio)}>{saveRadio.isPending ? "Salvando…" : "Salvar rádio"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deletingScreen)} onOpenChange={(o) => { if (!o) setDeletingScreen(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem certeza que quer excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              A tela "{deletingScreen?.name}" será removida. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deletingScreen) deleteScreen.mutate(deletingScreen.id); setDeletingScreen(null); }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Dados do ponto — {editing?.name}</DialogTitle>
            <DialogDescription>Digite o CEP para preencher o endereço. O ponto aparece no mapa da página inicial se marcado.</DialogDescription>
          </DialogHeader>
          {editing ? (
            <div className="space-y-4">
              <AddressFields value={editing.form} onChange={(form) => setEditing({ ...editing, form })} />
              <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Lembrete às 9h: enviado somente se o ponto estiver aberto e a TV estiver offline.
                </p>
                <div className="space-y-2">
                  <Label>Nome do parceiro</Label>
                  <Input
                    value={editing.partnerName}
                    onChange={(e) => setEditing({ ...editing, partnerName: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>E-mails do local (separe por vírgula)</Label>
                  <Input
                    type="text"
                    placeholder="loja@exemplo.com, gerente@exemplo.com"
                    value={editing.partnerEmail}
                    onChange={(e) => setEditing({ ...editing, partnerEmail: e.target.value })}
                  />
                </div>
              </div>
              <BusinessHoursFields value={editing.businessHours} onChange={(businessHours) => setEditing({ ...editing, businessHours })} />
            </div>
          ) : null}
          <DialogFooter>
            <Button
              disabled={saveAddress.isPending}
              onClick={() => editing && saveAddress.mutate({ id: editing.id, form: editing.form, partnerName: editing.partnerName, partnerEmail: editing.partnerEmail, businessHours: editing.businessHours })}
            >
              {saveAddress.isPending ? "Salvando…" : "Salvar dados do ponto"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
