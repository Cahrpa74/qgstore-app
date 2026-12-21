import {
  ApiTierMode,
  BatchContextResponse,
  BatchResponseMeta,
  LeadGenResult,
  SpeakerInput,
  WaterfallProviderStatus,
} from "../types";

export class LeadGenApiError extends Error {
  status: number;
  code?: string;
  isQuotaExhausted?: boolean;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    isQuotaExhausted?: boolean,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "LeadGenApiError";
    this.status = status;
    this.code = code;
    this.isQuotaExhausted = isQuotaExhausted;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface TargetInput {
  company: string;
  domain: string;
}

export interface BatchLeadGenResponse {
  results: LeadGenResult[];
  meta?: BatchResponseMeta;
}

export const leadGenService = {
  async getProviderStatus(): Promise<WaterfallProviderStatus> {
    try {
      const response = await fetch("/api/leads/providers", { cache: "no-store" });
      if (!response.ok) throw new Error("Provider status unavailable");
      const data = await response.json();
      return {
        googleGrounding: Boolean(data?.googleGrounding),
        apollo: Boolean(data?.apollo),
        snov: Boolean(data?.snov),
        quickEnrich: Boolean(data?.quickEnrich),
        dnsMx: data?.dnsMx !== false,
      };
    } catch {
      return {
        googleGrounding: false,
        apollo: false,
        snov: false,
        quickEnrich: false,
        dnsMx: true,
      };
    }
  },

  async analyzeBatchContext(
    sampleTargets: string[],
    roles: string[],
    mode: ApiTierMode = "auto"
  ): Promise<BatchContextResponse> {
    try {
      const response = await fetch("/api/leads/batch-context", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sampleTargets, roles, mode }),
      });
      if (!response.ok) {
        return { batchIndustry: "", nicheKeywords: [] };
      }
      const data = await response.json().catch(() => ({}));
      return {
        batchIndustry: typeof data?.batchIndustry === "string" ? data.batchIndustry : "",
        nicheKeywords: Array.isArray(data?.nicheKeywords) ? data.nicheKeywords : [],
      };
    } catch {
      return { batchIndustry: "", nicheKeywords: [] };
    }
  },

  async findLeadsBatch(
    targets: TargetInput[],
    roles: string[],
    mode: ApiTierMode = "auto",
    batchIndustry = ""
  ): Promise<BatchLeadGenResponse> {
    const response = await fetch("/api/leads/batch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ targets, roles, mode, batchIndustry }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message =
        typeof data?.error === "string" && data.error
          ? data.error
          : `Request failed with status ${response.status}`;
      throw new LeadGenApiError(
        message,
        response.status,
        data?.code,
        Boolean(data?.isQuotaExhausted),
        typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined
      );
    }

    return {
      results: Array.isArray(data?.results) ? (data.results as LeadGenResult[]) : [],
      meta: data?.meta as BatchResponseMeta | undefined,
    };
  },

  async discoverSpeakersBatch(
    speakers: SpeakerInput[],
    eventContext = "",
    mode: ApiTierMode = "auto"
  ): Promise<BatchLeadGenResponse> {
    const response = await fetch("/api/leads/speakers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ speakers, eventContext, mode }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message =
        typeof data?.error === "string" && data.error
          ? data.error
          : `Speaker discovery failed with status ${response.status}`;
      throw new LeadGenApiError(
        message,
        response.status,
        data?.code,
        Boolean(data?.isQuotaExhausted),
        typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined
      );
    }

    return {
      results: Array.isArray(data?.results) ? (data.results as LeadGenResult[]) : [],
      meta: data?.meta as BatchResponseMeta | undefined,
    };
  },
};
