import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Folder, Download, MoreVertical, Clapperboard, Newspaper, Pencil, Plus, Trash2 } from "lucide-react";

import { AdminShell } from "@/components/admin/AdminShell";
import { MediaPreview } from "@/components/admin/MediaPreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { groupIntoFolders } from "@/lib/media-folders";
import { MEDIA_BUCKET, type MediaRow, type MediaType, type SettingsRow } from "@/lib/signage";

export const Route = createFileRoute("/_authenticated/painel/anuncios")({
  head: () => ({
    meta: [
      { title: "TelaHUB — Anúncios" },
      {
        name: "description",
        content: "Envie imagens e vídeos, defina duração, período de veiculação e ative ou pause cada anúncio.",
      },
      { property: "og:title", content: "TelaHUB — Anúncios" },
      { property: "og:description", content: "Biblioteca de anúncios em imagem e vídeo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AnunciosPage,
});

function AnunciosPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(10);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingMedia, setDeletingMedia] = useState<MediaRow | null>(null);
  const [editingMedia, setEditingMedia] = useState<MediaRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDuration, setEditDuration] = useState(10);
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [sendReport, setSendReport] = useState(true);
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["anuncios"],
    queryFn: async () => {
      const [media, settings, contacts] = await Promise.all([
        supabase.from("media").select("*").in("type", ["image", "video"]).order("created_at", { ascending: false }),
        supabase.from("app_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("media_contacts").select("media_id, client_name"),
      ]);
      const clientNames: Record<string, string | null> = {};
      for (const c of contacts.data ?? []) clientNames[c.media_id] = c.client_name;
      return {
        media: (media.data ?? []) as MediaRow[],
        settings: (settings.data ?? null) as SettingsRow | null,
        clientNames,
      };
    },
  });

  const defaultDuration = data?.settings?.default_duration ?? 10;

  const createMedia = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Escolha um arquivo de imagem ou vídeo.");
      const type: MediaType = file.type.startsWith("video") ? "video" : "image";
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
      const path = `${crypto.randomUUID()}.${ext}`;
      setUploading(true);
      const upload = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
        cacheControl: "3600",
        contentType: file.type || "application/octet-stream",
      });
      setUploading(false);
      if (upload.error) throw upload.error;

      const { error } = await supabase.from("media").insert({
        title: title.trim() || file.name,
        type,
        storage_path: path,
        duration: type === "video" ? 0 : Number(duration) || defaultDuration,
        start_date: startDate || null,
        end_date: endDate || null,
        content_config: {},
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Anúncio publicado");
      setOpen(false);
      setTitle("");
      setFile(null);
      setDuration(defaultDuration);
      setStartDate("");
      setEndDate("");
      queryClient.invalidateQueries({ queryKey: ["anuncios"] });
    },
    onError: (error: Error) => {
      setUploading(false);
      toast.error("Não foi possível publicar", { description: error.message });
    },
  });

  const updateMedia = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Partial<MediaRow> }) => {
      const { error } = await supabase.from("media").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["anuncios"] });
    },
    onError: (error: Error) => toast.error("Não foi possível atualizar", { description: error.message }),
  });

  const addNews = useMutation({
    mutationFn: async () => {
      const existing = await supabase.from("media").select("id").eq("type", "news").limit(1);
      if (existing.error) throw existing.error;
      if (existing.data.length) return false;
      const { error } = await supabase.from("media").insert({
        title: "Notícias G1",
        type: "news",
        storage_path: `dynamic/news/${crypto.randomUUID()}`,
        duration: 15,
        content_config: {},
      });
      if (error) throw error;
      return true;
    },
    onSuccess: (created) => {
      toast.success(created ? "Notícias G1 criadas" : "Notícias G1 já estão disponíveis", {
        description: "Agora inclua \"Notícias G1\" entre os anúncios na tela de Playlists.",
      });
    },
    onError: (error: Error) => toast.error("Não foi possível adicionar", { description: error.message }),
  });

  const addMovies = useMutation({
    mutationFn: async () => {
      const existing = await supabase.from("media").select("id").eq("type", "movies").limit(1);
      if (existing.error) throw existing.error;
      if (existing.data.length) return false;
      const { error } = await supabase.from("media").insert({
        title: "Cinema em cartaz – Maxi Shopping",
        type: "movies",
        storage_path: `dynamic/movies/${crypto.randomUUID()}`,
        duration: 15,
        content_config: {},
      });
      if (error) throw error;
      return true;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["anuncios"] });
      toast.success(created ? "Cinema em cartaz criado" : "Cinema em cartaz já está disponível", {
        description: "Agora inclua \"Cinema em cartaz\" entre os anúncios na tela de Playlists.",
      });
    },
    onError: (error: Error) => toast.error("Não foi possível adicionar", { description: error.message }),
  });

  const deleteMedia = useMutation({
    mutationFn: async (media: MediaRow) => {
      await supabase.storage.from(MEDIA_BUCKET).remove([media.storage_path]);
      const { error } = await supabase.from("media").delete().eq("id", media.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Anúncio removido");
      queryClient.invalidateQueries({ queryKey: ["anuncios"] });
    },
    onError: (error: Error) => toast.error("Não foi possível remover", { description: error.message }),
  });

  const previewUrl = file ? URL.createObjectURL(file) : null;
  const isVideo = file?.type.startsWith("video") ?? false;

  function mediaDescription(media: MediaRow) {
    if (media.type === "video") return "Vídeo · duração do arquivo";
    return `Imagem · ${media.duration}s`;
  }

  async function downloadMedia(media: MediaRow) {
    try {
      const { data: blob, error } = await supabase.storage.from(MEDIA_BUCKET).download(media.storage_path);
      if (error || !blob) throw error ?? new Error("Arquivo não encontrado");
      const ext = media.storage_path.split(".").pop() ?? "bin";
      const safe = media.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "anuncio";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safe}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      toast.error("Não foi possível baixar", { description: (err as Error).message });
    }
  }

  function openEditor(media: MediaRow) {
    setReplaceFile(null);
    setEditingMedia(media);
    setEditTitle(media.title);
    setEditDuration(media.duration || defaultDuration);
    setEditStartDate(media.start_date ?? "");
    setEditEndDate(media.end_date ?? "");
    setClientName("");
    setClientEmail("");
    setSendReport(true);
    void supabase
      .from("media_contacts")
      .select("client_name, client_email, send_report")
      .eq("media_id", media.id)
      .maybeSingle()
      .then(({ data: contact }) => {
        if (!contact) return;
        setClientName(contact.client_name ?? "");
        setClientEmail(contact.client_email ?? "");
        setSendReport(contact.send_report);
      });
  }

  async function saveEdit() {
    if (!editingMedia) return;
    const email = clientEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("E-mail do anunciante inválido");
      return;
    }
    const { error: contactError } = await supabase.from("media_contacts").upsert({
      media_id: editingMedia.id,
      client_name: clientName.trim() || null,
      client_email: email || null,
      send_report: sendReport,
      updated_at: new Date().toISOString(),
    });
    if (contactError) {
      toast.error("Não foi possível salvar o anunciante", { description: contactError.message });
      return;
    }
    const normalizedTitle = editTitle.trim();
    if (!normalizedTitle) {
      toast.error("Informe o título do anúncio");
      return;
    }
    if (editingMedia.type === "image" && editDuration < 1) {
      toast.error("A duração deve ser de pelo menos 1 segundo");
      return;
    }

    let newPath: string | null = null;
    let newType: MediaType | null = null;
    if (replaceFile) {
      newType = replaceFile.type.startsWith("video") ? "video" : "image";
      const ext = replaceFile.name.split(".").pop()?.toLowerCase() ?? "bin";
      newPath = `${crypto.randomUUID()}.${ext}`;
      setReplacing(true);
      const up = await supabase.storage.from(MEDIA_BUCKET).upload(newPath, replaceFile, {
        cacheControl: "3600",
        contentType: replaceFile.type || "application/octet-stream",
      });
      setReplacing(false);
      if (up.error) {
        toast.error("Não foi possível enviar o novo arquivo", { description: up.error.message });
        return;
      }
    }
    const oldPath = editingMedia.storage_path;
    const finalType = newType ?? editingMedia.type;

    updateMedia.mutate(
      {
        id: editingMedia.id,
        values: {
          ...(newPath ? { storage_path: newPath, type: finalType, ...(finalType === "video" ? { duration: 0 } : {}) } : {}),
          title: normalizedTitle,
          ...(finalType === "image" ? { duration: Math.round(editDuration) || defaultDuration } : {}),
          start_date: editStartDate || null,
          end_date: editEndDate || null,
        },
      },
      {
        onSuccess: () => {
          if (newPath) void supabase.storage.from(MEDIA_BUCKET).remove([oldPath]);
          toast.success(newPath ? "Arquivo substituído — campanha mantida" : "Anúncio atualizado");
          setEditingMedia(null);
        },
      },
    );
  }

  return (
    <AdminShell
      title="Anúncios"
      description="Imagens e vídeos que entram nas playlists."
      actions={
        <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => addNews.mutate()} disabled={addNews.isPending}>
          <Newspaper className="mr-2 h-4 w-4" /> Notícias G1
        </Button>
        <Button variant="outline" onClick={() => addMovies.mutate()} disabled={addMovies.isPending}>
          <Clapperboard className="mr-2 h-4 w-4" /> Cinema em cartaz
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> Novo anúncio
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Novo anúncio</DialogTitle>
              <DialogDescription>
                 Escolha a imagem ou o vídeo que será exibido nas telas.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="arquivo">Imagem ou vídeo</Label>
                <Input id="arquivo" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </div>
              {previewUrl ? (
                <div className="overflow-hidden rounded-md border border-border bg-background">
                  {isVideo ? <video src={previewUrl} className="h-48 w-full object-contain" controls muted /> : <img src={previewUrl} alt="Pré-visualização" className="h-48 w-full object-contain" />}
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="titulo">Título</Label>
                <Input id="titulo" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>

              {!isVideo ? (
                <div className="space-y-2">
                  <Label htmlFor="duracao">Duração na tela (segundos)</Label>
                  <Input
                    id="duracao"
                    type="number"
                    min={1}
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                  />
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inicio">Início da veiculação</Label>
                  <Input
                    id="inicio"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fim">Fim da veiculação</Label>
                  <Input
                    id="fim"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
               <Button onClick={() => createMedia.mutate()} disabled={!file || uploading || createMedia.isPending}>
                {uploading ? "Enviando…" : "Publicar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      }
    >
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}

      {(() => {
        const folders = groupIntoFolders(data?.media ?? [], data?.clientNames ?? {});
        const current = folders.find((f) => f.key === openFolder && f.items.length > 1);
        const renderCard = (media: MediaRow) => (
          <article key={media.id} className="panel overflow-hidden">
            <MediaPreview media={media} className="h-44 w-full" controls={media.type === "video"} />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-medium">{media.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {mediaDescription(media)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {media.start_date || media.end_date
                      ? `${media.start_date ?? "sempre"} → ${media.end_date ?? "sem fim"}`
                      : "Sem período definido"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Ações de ${media.title}`} title="Mais ações">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => void downloadMedia(media)}>
                        <Download className="mr-2 h-4 w-4" /> Baixar
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => openEditor(media)}>
                        <Pencil className="mr-2 h-4 w-4" /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeletingMedia(media)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {media.active ? "No ar" : "Pausado"}
                </span>
                <Switch
                  checked={media.active}
                  onCheckedChange={(checked) =>
                    updateMedia.mutate({ id: media.id, values: { active: checked } })
                  }
                  aria-label="Ativar anúncio"
                />
              </div>
              {media.type === "video" && (
                <div className="mt-3 border-t border-border pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-muted-foreground">
                      Som do vídeo: {media.audio_enabled !== false ? "Ligado" : "Desligado"}
                    </span>
                    <Switch
                      checked={media.audio_enabled !== false}
                      disabled={updateMedia.isPending}
                      onCheckedChange={(checked) =>
                        updateMedia.mutate({ id: media.id, values: { audio_enabled: checked } })
                      }
                      aria-label={`Som do vídeo ${media.title}`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">Só toca com som nas TVs com som ligado.</p>
                </div>
              )}
            </div>
          </article>);
        if (current) {
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Button variant="outline" size="sm" onClick={() => setOpenFolder(null)}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
                </Button>
                <h2 className="truncate text-lg font-medium">{current.name}</h2>
                <span className="text-sm text-muted-foreground">{current.items.length} artes</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{current.items.map(renderCard)}</div>
            </div>
          );
        }
        return (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {folders.map((folder) => {
              const first = folder.items[0];
              if (!first) return null;
              if (folder.items.length === 1) return renderCard(first);
              const live = folder.items.filter((m) => m.active).length;
              return (
                <button
                  key={folder.key}
                  type="button"
                  onClick={() => setOpenFolder(folder.key)}
                  className="panel overflow-hidden text-left transition hover:ring-2 hover:ring-primary/40"
                >
                  <div className="grid h-44 w-full grid-cols-2 gap-px bg-border">
                    {folder.items.slice(0, 2).map((m) => (
                      <MediaPreview key={m.id} media={m} className="h-44 w-full" />
                    ))}
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-2">
                      <Folder className="h-4 w-4 shrink-0 text-primary" />
                      <h2 className="truncate font-medium">{folder.name}</h2>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Pasta · {folder.items.length} artes</p>
                    <p className="mt-4 text-sm text-muted-foreground">{live} de {folder.items.length} no ar</p>
                  </div>
                </button>
              );
            })}
          </div>
        );
      })()}

      {!isLoading && (data?.media.length ?? 0) === 0 ? (
        <p className="text-sm text-muted-foreground">
           Nenhum anúncio ainda. Publique uma imagem ou um vídeo.
        </p>
      ) : null}

      <AlertDialog open={Boolean(deletingMedia)} onOpenChange={(o) => { if (!o) setDeletingMedia(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem certeza que quer excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              O anúncio "{deletingMedia?.title}" será removido de todas as telas. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deletingMedia) deleteMedia.mutate(deletingMedia); setDeletingMedia(null); }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(editingMedia)} onOpenChange={(nextOpen) => { if (!nextOpen) setEditingMedia(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar anúncio</DialogTitle>
            <DialogDescription>
              Ajuste o título, o tempo de exibição e o período de veiculação.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-title">Título</Label>
              <Input id="edit-title" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
            </div>
            {editingMedia?.type === "image" ? (
              <div className="space-y-2">
                <Label htmlFor="edit-duration">Duração na tela (segundos)</Label>
                <Input
                  id="edit-duration"
                  type="number"
                  min={1}
                  step={1}
                  value={editDuration}
                  onChange={(event) => setEditDuration(Number(event.target.value))}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">O vídeo usa a duração do próprio arquivo.</p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edit-start">Início da veiculação</Label>
                <Input id="edit-start" type="date" value={editStartDate} onChange={(event) => setEditStartDate(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-end">Fim da veiculação</Label>
                <Input id="edit-end" type="date" value={editEndDate} onChange={(event) => setEditEndDate(event.target.value)} />
              </div>
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label htmlFor="replace-file">Substituir arquivo (imagem ou vídeo)</Label>
              <Input
                id="replace-file"
                type="file"
                accept="image/*,video/*"
                onChange={(e) => setReplaceFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                Mantém playlists, período, anunciante e histórico de exibições. Deixe vazio para não trocar.
              </p>
              {editingMedia ? (
                <Button type="button" variant="outline" size="sm" onClick={() => void downloadMedia(editingMedia)}>
                  <Download className="mr-2 h-4 w-4" /> Baixar arquivo atual
                </Button>
              ) : null}
            </div>
            <div className="space-y-3 rounded-lg border border-border p-3">
              <p className="text-sm font-medium">Anunciante (relatório semanal por e-mail)</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="client-name">Nome do anunciante</Label>
                  <Input id="client-name" value={clientName} onChange={(e) => setClientName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-email">E-mail do anunciante</Label>
                  <Input id="client-email" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="send-report">Enviar relatório automático toda segunda-feira</Label>
                <Switch id="send-report" checked={sendReport} onCheckedChange={setSendReport} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingMedia(null)}>Cancelar</Button>
            <Button onClick={saveEdit} disabled={updateMedia.isPending || replacing}>
              {replacing ? "Enviando arquivo…" : updateMedia.isPending ? "Salvando…" : "Salvar alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
