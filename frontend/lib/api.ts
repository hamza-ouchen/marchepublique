import type {
  ChatResponse,
  CompanyProfile,
  DashboardResponse,
  OpportunityDetail,
  Status,
} from "./types";
import { clearAuth, getAuth } from "../app/lib";

// Vide = même origine (le rewrite Next /api/* -> FastAPI). En local on peut
// aussi viser directement http://127.0.0.1:8000 via .env.local.
const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

export const COMPANY_ID =
  process.env.NEXT_PUBLIC_COMPANY_ID || "EXPLEO-IT-001";

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authorization(),
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) {
    if (response.status === 401) handleUnauthorized();
    let detail = `Erreur ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // réseau / HTML
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

function authorization(): Record<string, string> {
  const auth = getAuth();
  return auth ? { Authorization: `Bearer ${auth.token}` } : {};
}

function handleUnauthorized() {
  clearAuth();
  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    const query = window.location.pathname === "/source" ? window.location.search : "";
    window.location.replace("/login" + (query ? "?source=" + encodeURIComponent(query) : ""));
  }
}

function params(values: Record<string, string | number | boolean | undefined | null>) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}

async function download(path: string, name: string, method = "GET") {
  const blob = await fetchFile(path, method);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchFile(path: string, method: string, signal?: AbortSignal) {
  const response = await fetch(`${BASE_URL}${path}`, { method, headers: authorization(), signal });
  if (!response.ok) {
    if (response.status === 401) handleUnauthorized();
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : `Téléchargement indisponible (${response.status}).`);
  }
  return response.blob();
}

export const api = {
  sourceFile(reference: string, filename: string, signal?: AbortSignal) {
    return fetchFile(`/api/opportunity-archive${params({ reference, filename })}`, "POST", signal);
  },
  profile() {
    return request<CompanyProfile>("/api/profile");
  },

  updateProfile(profile: Partial<CompanyProfile>) {
    return request<CompanyProfile>("/api/profile", { method: "PATCH", body: JSON.stringify(profile) });
  },

  opportunityDocument(reference: string) {
    return request<{ url: string }>(`/api/opportunity-document${params({ reference })}`);
  },

  opportunityDetail(reference: string) {
    return request<OpportunityDetail>(`/api/opportunity-detail${params({ reference })}`);
  },

  downloadArchive(reference: string) {
    const name = reference.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 100);
    return download(`/api/opportunity-archive${params({ reference })}`, `dce-${name}.zip`, "POST");
  },

  async downloadReport(reference: string): Promise<void> {
    const name = reference.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
    return download(`/api/opportunity-report${params({ reference })}`, `sou9na-rapport-${name}.pdf`);
  },

  dashboard(companyId?: string, date?: string) {
    return request<DashboardResponse>(
      `/api/dashboard${params({ company_id: companyId, date })}`,
    );
  },

  chat(message: string, companyId = COMPANY_ID, date?: string) {
    return request<ChatResponse>(
      `/api/chat${params({ message, company_id: companyId, date })}`,
      { method: "POST" },
    );
  },

  save(companyId: string, reference: string, saved: boolean) {
    return request<{ reference: string; saved: boolean }>(
      `/api/opportunity-save${params({
        reference,
        company_id: companyId,
        saved,
      })}`,
      { method: "POST" },
    );
  },

  update(
    companyId: string,
    reference: string,
    statut?: Status,
    note?: string,
  ) {
    return request<{ reference: string }>(
      `/api/opportunity-follow-up${params({ company_id: companyId, reference })}`,
      { method: "PATCH", body: JSON.stringify({ statut: statut ? statusToBackend(statut) : undefined, note }) },
    );
  },

  prospect(payload: Record<string, unknown>) {
    return request<{ succes: boolean }>("/api/prospects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

function statusToBackend(status: Status): string {
  if (status === "prep") return "envoye";
  if (status === "submitted") return "gagne";
  if (status === "lost") return "perdu";
  return "a_etudier";
}
