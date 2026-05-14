import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';

const MODEL = 'claude-sonnet-4-6';
const MAX_TOKENS = 1024;

interface ReportData {
  period: string;
  brandName: string;
  meta: {
    current: { spend: number; impressions: number; reach: number; conversions: number; engagements: number; cpl: number; frequency: number };
    previous: { spend: number; impressions: number; reach: number; conversions: number; cpl: number };
    delta: Record<string, number | null>;
    compliance: Record<string, number | null> | null;
  };
  tiktokOrganic: { followersEnd: number; followersGained: number; totalLikes: number } | null;
  tiktokAds: {
    current: { spend: number; impressions: number; conversions: number; cpl: number; cpm: number };
    delta: Record<string, number | null>;
    compliance: Record<string, number | null> | null;
  } | null;
  goals: Record<string, number> | null;
}

function _client(): Anthropic | null {
  if (!config.ANTHROPIC_API_KEY) {
    logger.warn('[ReportsAI] ANTHROPIC_API_KEY no configurada');
    return null;
  }
  return new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
}

function _currencyFmt(v: number) {
  return `Bs. ${v.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function _buildContext(data: ReportData): string {
  const m = data.meta;
  const tk = data.tiktokOrganic;
  const ta = data.tiktokAds;

  const lines: string[] = [
    `Marca: ${data.brandName}`,
    `Período: ${data.period}`,
    '',
    '=== META ADS ===',
    `Inversión: ${_currencyFmt(m.current.spend)} (vs mes anterior: ${_currencyFmt(m.previous.spend)}, Δ ${m.delta.spend ?? 'n/a'}%)`,
    `Impresiones: ${m.current.impressions.toLocaleString()} (Δ ${m.delta.impressions ?? 'n/a'}%)`,
    `Alcance: ${m.current.reach.toLocaleString()} (Δ ${m.delta.reach ?? 'n/a'}%)`,
    `Leads/Conversiones: ${m.current.conversions} (Δ ${m.delta.conversions ?? 'n/a'}%)`,
    `CPL: ${_currencyFmt(m.current.cpl)} (Δ ${m.delta.cpl ?? 'n/a'}%)`,
    `Interacciones: ${m.current.engagements.toLocaleString()} (Δ ${m.delta.engagements ?? 'n/a'}%)`,
    `Frecuencia promedio: ${m.current.frequency}`,
  ];

  if (m.compliance) {
    lines.push('', 'Cumplimiento de metas:');
    if (m.compliance.budget !== null) lines.push(`  Presupuesto: ${m.compliance.budget}%`);
    if (m.compliance.leads !== null) lines.push(`  Leads: ${m.compliance.leads}%`);
    if (m.compliance.impressions !== null) lines.push(`  Impresiones: ${m.compliance.impressions}%`);
  }

  if (tk) {
    lines.push(
      '',
      '=== TIKTOK ORGÁNICO ===',
      `Seguidores totales: ${tk.followersEnd.toLocaleString()}`,
      `Nuevos seguidores en el período: ${tk.followersGained >= 0 ? '+' : ''}${tk.followersGained}`,
      `Me gusta acumulados: ${tk.totalLikes.toLocaleString()}`,
    );
  }

  if (ta && ta.current.spend > 0) {
    lines.push(
      '',
      '=== TIKTOK ADS ===',
      `Inversión: ${_currencyFmt(ta.current.spend)} (Δ ${ta.delta.spend ?? 'n/a'}%)`,
      `Impresiones: ${ta.current.impressions.toLocaleString()} (Δ ${ta.delta.impressions ?? 'n/a'}%)`,
      `Conversiones: ${ta.current.conversions} (Δ ${ta.delta.conversions ?? 'n/a'}%)`,
      `CPL: ${_currencyFmt(ta.current.cpl)}`,
      `CPM: ${_currencyFmt(ta.current.cpm)}`,
    );
    if (ta.compliance) {
      if (ta.compliance.leads !== null) lines.push(`Cumplimiento leads: ${ta.compliance.leads}%`);
      if (ta.compliance.impressions !== null) lines.push(`Cumplimiento impresiones: ${ta.compliance.impressions}%`);
    }
  }

  return lines.join('\n');
}

async function _ask(client: Anthropic, systemPrompt: string, userMsg: string): Promise<string> {
  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: systemPrompt,
    messages: [{ role: 'user', content: userMsg }],
  });
  const block = msg.content[0];
  return block.type === 'text' ? block.text.trim() : '';
}

const SYSTEM = `Eres un analista experto en marketing digital para agencias de Bolivia.
Redacta análisis concisos, directos y accionables en español.
Usa cifras concretas del reporte. Evita frases genéricas.
No uses markdown. Máximo 3 párrafos por sección.`;

export async function generateReportAnalysis(data: ReportData): Promise<Record<string, string>> {
  const client = _client();
  if (!client) return {};

  const ctx = _buildContext(data);

  const sections: { key: string; prompt: string }[] = [
    {
      key: 'executive',
      prompt: `Con los siguientes datos de desempeño, redacta un RESUMEN EJECUTIVO del período para el cliente. Menciona los logros más importantes, la ejecución del presupuesto y el resultado general:\n\n${ctx}`,
    },
    {
      key: 'meta',
      prompt: `Con los datos de META ADS, redacta un análisis específico del desempeño de las campañas en Facebook e Instagram. Comenta sobre eficiencia del gasto, evolución de leads, CPL y comparación con el mes anterior:\n\n${ctx}`,
    },
    ...(data.tiktokOrganic ? [{
      key: 'tiktok',
      prompt: `Con los datos de TIKTOK ORGÁNICO, redacta un análisis del crecimiento del perfil, engagement y el contenido del período:\n\n${ctx}`,
    }] : []),
    ...((data.tiktokAds && data.tiktokAds.current.spend > 0) ? [{
      key: 'tiktokAds',
      prompt: `Con los datos de TIKTOK ADS, redacta un análisis del desempeño de las campañas pagadas en TikTok, incluyendo eficiencia de costos y cumplimiento de objetivos:\n\n${ctx}`,
    }] : []),
    {
      key: 'recommendations',
      prompt: `Basándote en los datos del período, genera una lista de 5 a 6 recomendaciones accionables y específicas para mejorar el desempeño el próximo mes. Formato: una recomendación por línea, empezando con guión (-):\n\n${ctx}`,
    },
  ];

  const results: Record<string, string> = {};

  // Run in parallel — all sections at once
  await Promise.all(
    sections.map(async (s) => {
      try {
        results[s.key] = await _ask(client, SYSTEM, s.prompt);
      } catch (err: any) {
        logger.error(`[ReportsAI] Error generating section ${s.key}`, { err: err.message });
        results[s.key] = '';
      }
    })
  );

  return results;
}
