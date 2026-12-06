import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { consentRedirect } from "@/lib/oauth-consent";

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // SSR has no localStorage session and would redirect signed-in users.
  ssr: false,
  head: () => ({ meta: [
    { title: "Conectar assistente — TelaHub" },
    { name: "description", content: "Autorize um assistente a acessar o TelaHub com as permissões da sua conta." },
    { property: "og:title", content: "Conectar assistente — TelaHub" },
    { property: "og:description", content: "Conexão protegida de assistentes à sua conta TelaHub." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  validateSearch: (search: Record<string, unknown>) => ({
    authorization_id: typeof search["authorization_id"] === "string" ? search["authorization_id"] : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("Solicitação ausente. Inicie novamente a conexão no assistente.");
    const { data } = await supabase.auth.getSession();
    const next = location.pathname + location.searchStr;
    if (!data.session) throw redirect({ to: "/acessar", search: { next } });
  },
  loader: async ({ location }) => {
    const authorizationId = new URLSearchParams(location.search).get("authorization_id");
    if (!authorizationId) throw new Error("Solicitação ausente.");
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error) throw new Error("Solicitação inválida ou expirada. Inicie novamente a conexão no assistente.");
    const target = consentRedirect(data);
    if (target && data && !("client" in data)) throw redirect({ href: target });
    const { data: sessionData } = await supabase.auth.getSession();
    return { authorization: data, email: sessionData.session?.user.email ?? "" };
  },
  component: Consent,
  errorComponent: ({ error }) => (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <p className="text-sm text-muted-foreground">
        Não foi possível carregar esta solicitação: {error instanceof Error ? error.message : String(error)}
      </p>
    </main>
  ),
});

function Consent() {
  const { authorization: details, email } = Route.useLoaderData();
  const client = details && "client" in details ? details.client : undefined;
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      const { data, error } = approve
        ? await supabase.auth.oauth.approveAuthorization(authorization_id)
        : await supabase.auth.oauth.denyAuthorization(authorization_id);
      if (error) throw error;
      const target = consentRedirect(data);
      if (!target) throw new Error("Redirecionamento ausente.");
      window.location.href = target;
    } catch {
      setBusy(false);
      setError(approve ? "Não foi possível aprovar. Tente novamente ou reinicie a conexão." : "Não foi possível recusar. Tente novamente.");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md text-center">
        <h1 className="text-2xl font-bold">Conectar {client?.name ?? "um aplicativo"} ao TelaHub</h1>
        <p className="mt-3 break-all text-sm">Conta: {email}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Isso permite que {client?.name ?? "o cliente"} use este aplicativo com a sua conta.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Acesso a telas, anúncios, playlists, clientes, funil e finanças conforme as permissões do seu perfil.
          Alterações devem ser confirmadas na conversa. Essa conexão não libera permissões adicionais.
        </p>
        {details && "redirect_uri" in details && typeof details.redirect_uri === "string" ? <p className="mt-3 break-all text-xs text-muted-foreground">Destino: {details.redirect_uri}</p> : null}
        {details && "scope" in details && typeof details.scope === "string" ? <p className="mt-2 text-xs text-muted-foreground">Permissões de identidade solicitadas: {details.scope.split(" ").map(s => ({ openid: "identificação", email: "e-mail", profile: "perfil" })[s as "openid" | "email" | "profile"] ?? s).join(", ")}</p> : null}
        {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
        <div className="mt-6 flex justify-center gap-3">
          <Button disabled={busy} onClick={() => decide(true)}>Aprovar conexão</Button>
          <Button disabled={busy} variant="outline" onClick={() => decide(false)}>Cancelar conexão</Button>
        </div>
      </div>
    </main>
  );
}
