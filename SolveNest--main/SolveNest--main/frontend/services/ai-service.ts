import { BackendAPI } from '@/lib/api-client';
import { Finding, TechnicalDetails } from './analysis-service';
import { ChangeFinding, ComparisonResult } from './comparison-service';
import { LangCode } from '@/lib/i18n/config';

export interface AIConversationTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AIQuestionContext {
  locationId: string;
  areaName: string;
  coordinates?: string;
  language?: LangCode;
  beforeDate?: string;
  afterDate?: string;
  findings?: Finding[] | ChangeFinding[];
  selectedFindingId?: string;
  comparison?: ComparisonResult;
  statistics?: Record<string, any>;
  technicalDetails?: TechnicalDetails;
  conversation?: AIConversationTurn[];
}

export interface AssistantResponse {
  answer: string;

  confidence?: {
    level: 'low' | 'medium' | 'high';
    value?: number;
  };

  simpleFindings?: {
    label: string;
    description?: string;
    findingId?: string;
  }[];

  actions?: {
    type: 'show_on_image' | 'compare_dates' | 'show_water' | 'show_changes';
    label: string;
    findingId?: string;
  }[];

  technicalDetails?: {
    label: string;
    value: string | number;
  }[];
}

export interface Message {
  id: string;
  sender: 'user' | 'ai';
  text?: string;
  structured?: AssistantResponse;
}

export const aiService = {
  /**
   * Submit a contextual query to the GPT-OSS reasoning assistant and return a normalized AssistantResponse.
   */
  askQuestion: async (question: string, context: AIQuestionContext): Promise<AssistantResponse> => {
    const locName = context.areaName || context.locationId || "Jaipur";

    // Helper to find finding ID by category
    const findIdByCategory = (cat: 'vegetation' | 'built-up' | 'water' | 'agriculture' | 'barren'): string | undefined => {
      if (!context.findings) return undefined;
      const match = context.findings.find(f => f.category === cat);
      return match ? match.id : undefined;
    };

    const waterId = findIdByCategory('water');
    const vegId = findIdByCategory('vegetation');
    const builtId = findIdByCategory('built-up');

    try {
      // Build comprehensive context payload for GPT-OSS
      const analysisPayload = {
        location: locName,
        coordinates: context.coordinates,
        language: context.language || 'en',
        beforeDate: context.beforeDate,
        afterDate: context.afterDate,
        findings: context.findings,
        selectedFindingId: context.selectedFindingId,
        comparison: context.comparison,
        statistics: context.statistics,
        technicalDetails: context.technicalDetails,
        conversation: context.conversation || []
      };

      const aiRes = await BackendAPI.aiAnalyze({
        analysis_result: analysisPayload,
        question: question
      });

      if (aiRes && aiRes.status === "success") {
        if (aiRes.structured_response && typeof aiRes.structured_response === 'object') {
          const sr = aiRes.structured_response;
          return {
            answer: sr.answer || "No response received.",
            confidence: sr.confidence || { level: 'medium', value: 0.75 },
            simpleFindings: Array.isArray(sr.simpleFindings) ? sr.simpleFindings : [],
            actions: Array.isArray(sr.actions) ? sr.actions : [],
            technicalDetails: Array.isArray(sr.technicalDetails) ? sr.technicalDetails : []
          };
        } else if (aiRes.analysis) {
          return {
            answer: typeof aiRes.analysis === 'string' ? aiRes.analysis : JSON.stringify(aiRes.analysis),
            confidence: { level: 'medium', value: 0.75 }
          };
        }
      }

      // Fallback to /api/reason
      const reasonRes = await BackendAPI.reasonWithEvidence({
        question: question,
        region: locName,
        ml_evidence: context.findings || context.comparison,
      });

      if (reasonRes && reasonRes.status === "success" && reasonRes.answer) {
        return {
          answer: reasonRes.answer,
          confidence: { level: 'medium', value: 0.75 },
          actions: [
            { type: 'show_on_image', label: 'Show on image', findingId: vegId || builtId || waterId },
            { type: 'compare_dates', label: 'Compare dates' }
          ]
        };
      }
    } catch (err) {
      console.warn("[AI Service] GPT-OSS backend unreachable:", err);
    }

    return {
      answer: "I couldn't answer that right now. Please try asking in a different way.",
      confidence: { level: 'low', value: 0.0 }
    };
  },

  /**
   * Submit raw data to GPT-OSS to generate a structured scientific interpretation.
   */
  analyzeData: async (analysisResult: any, question?: string, context?: any): Promise<AssistantResponse> => {
    try {
      const res = await BackendAPI.aiAnalyze({
        analysis_result: analysisResult,
        question: question,
        context: context
      });
      if (res && res.status === "success") {
        if (res.structured_response && typeof res.structured_response === 'object') {
          return res.structured_response;
        }
        return {
          answer: res.analysis || "Analysis complete.",
          confidence: { level: 'high', value: 0.88 }
        };
      }
      return {
        answer: "Unable to generate analysis at this time.",
        confidence: { level: 'low', value: 0.0 }
      };
    } catch (err) {
      console.error("[AI Service] Error calling aiAnalyze endpoint:", err);
      return {
        answer: "An error occurred while connecting to the AI analysis service.",
        confidence: { level: 'low', value: 0.0 }
      };
    }
  }
};
