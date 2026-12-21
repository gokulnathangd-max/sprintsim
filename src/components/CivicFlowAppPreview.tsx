import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Filter,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { CivicFlowPreviewState } from '../types';

interface CivicFlowAppPreviewProps {
  preview: CivicFlowPreviewState;
  csvContent: string;
}

type AppSubTab = 'citizen' | 'triage' | 'analytics';
type Department = 'Water' | 'Roads' | 'Power' | 'Sanitation';

interface GrievanceRecord {
  id: string;
  text: string;
  wardRaw: string;
  wardNormalized: string;
  department: Department;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  createdAtRaw: string;
  createdAtNormalized: string;
  isDuplicate: boolean;
  isBlank: boolean;
  isInvalidPayload?: boolean;
  source: 'csv' | 'citizen_portal';
}

function normalizeWardLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Unknown Ward';
  const cleaned = trimmed.replace(/[-_]+/g, ' ');
  const m = cleaned.match(/(\d+)/);
  if (m) return `Ward ${Number(m[1])}`;
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

function classifyDepartmentFallback(text: string): { department: Department; confidence: number } {
  const lower = text.toLowerCase();
  if (/(water|pipe|leak|sewage|wtr|pressure)/.test(lower)) return { department: 'Water', confidence: 0.91 };
  if (/(pothole|road|bridge|traffic|signal|manhole)/.test(lower)) return { department: 'Roads', confidence: 0.89 };
  if (/(power|electric|blackout|transformer|streetlight)/.test(lower)) return { department: 'Power', confidence: 0.93 };
  return { department: 'Sanitation', confidence: 0.86 };
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function parseSampleGrievancesCsv(csv: string): GrievanceRecord[] {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 1) return [];

  const seenKeys = new Set<string>();
  const rows: GrievanceRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 5) continue;
    const id = cols[0] || String(100 + i);
    const text = (cols[1] || '').trim();
    const wardRaw = cols[2] || '';
    const deptRaw = (cols[3] || 'Sanitation').trim();
    const department: Department =
      deptRaw === 'Water' || deptRaw === 'Roads' || deptRaw === 'Power' || deptRaw === 'Sanitation'
        ? deptRaw
        : classifyDepartmentFallback(text).department;
    const sevRaw = (cols[4] || 'MEDIUM').trim().toUpperCase();
    const severity: GrievanceRecord['severity'] =
      sevRaw === 'LOW' || sevRaw === 'MEDIUM' || sevRaw === 'HIGH' || sevRaw === 'CRITICAL' ? sevRaw : 'MEDIUM';
    const createdAtRaw = (cols[5] || '').trim();

    const wardNormalized = normalizeWardLabel(wardRaw);
    const dedupKey = `${text.toLowerCase()}|${wardNormalized}|${department}`;
    const isDuplicate = text.length > 0 && seenKeys.has(dedupKey);
    if (text.length > 0) seenKeys.add(dedupKey);

    const parsedDate = createdAtRaw && createdAtRaw !== 'N/A' ? Date.parse(createdAtRaw) : Number.NaN;
    const createdAtNormalized = !Number.isNaN(parsedDate)
      ? new Date(parsedDate).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
      : '2026-12-01 00:00 UTC (Imputed)';

    rows.push({
      id: `GRV-${id}`,
      text,
      wardRaw: wardRaw || '—',
      wardNormalized,
      department,
      severity,
      createdAtRaw: createdAtRaw || 'Missing',
      createdAtNormalized,
      isDuplicate,
      isBlank: text.length === 0,
      source: 'csv',
    });
  }
  return rows;
}

export function CivicFlowAppPreview({ preview, csvContent }: CivicFlowAppPreviewProps) {
  const [subTab, setSubTab] = useState<AppSubTab>('citizen');

  // Citizen Portal form state
  const [grievanceText, setGrievanceText] = useState('Broken water main flooding Elm Street intersection');
  const [wardId, setWardId] = useState<number>(-1);
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [slaHours, setSlaHours] = useState<number>(24);
  const [submitResponse, setSubmitResponse] = useState<{
    status: number;
    message: string;
    ok: boolean;
    grievanceId?: string;
  } | null>(null);
  const [submittedRows, setSubmittedRows] = useState<GrievanceRecord[]>([]);

  // Officer Triage state
  const [datasetMode, setDatasetMode] = useState<'raw' | 'cleaned'>('cleaned');
  const [deptFilter, setDeptFilter] = useState<'ALL' | Department>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const csvRows = useMemo(() => parseSampleGrievancesCsv(csvContent), [csvContent]);

  const allRows = useMemo(() => [...submittedRows, ...csvRows], [submittedRows, csvRows]);

  const visibleTriageRows = useMemo(() => {
    return allRows.filter((r) => {
      if (datasetMode === 'cleaned') {
        if (preview.csvDeduplicated && r.isDuplicate) return false;
        if (preview.csvCleanScore >= 33 && r.isBlank) return false;
      }
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false;
      return true;
    });
  }, [allRows, datasetMode, deptFilter, preview.csvDeduplicated, preview.csvCleanScore]);

  const selectedTicket = useMemo(
    () => visibleTriageRows.find((r) => r.id === selectedId) || visibleTriageRows[0] || null,
    [visibleTriageRows, selectedId]
  );

  const analyticsStats = useMemo(() => {
    const cleanRows = allRows.filter((r) => !r.isBlank && !r.isDuplicate);
    const byDept: Record<Department, number> = { Water: 0, Roads: 0, Power: 0, Sanitation: 0 };
    const bySev: Record<GrievanceRecord['severity'], number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const r of cleanRows) {
      byDept[r.department] += 1;
      bySev[r.severity] += 1;
    }
    return {
      totalRaw: allRows.length,
      cleanCount: cleanRows.length,
      duplicatesFound: allRows.filter((r) => r.isDuplicate).length,
      blankRows: allRows.filter((r) => r.isBlank).length,
      byDept,
      bySev,
    };
  }, [allRows]);

  function handleCitizenSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = grievanceText.trim();
    const emojiOnly = trimmed.length > 0 && /^[\p{Emoji}\p{Symbol}\s]+$/u.test(trimmed) && !/[a-zA-Z0-9]/.test(trimmed);
    const badWard = !Number.isInteger(wardId) || wardId <= 0;
    const badSla = !Number.isFinite(slaHours) || slaHours <= 0 || slaHours > 720;
    const isInvalid = !trimmed || emojiOnly || badWard || badSla || trimmed.length > 5000;

    if (isInvalid && !preview.wardValidationActive) {
      const bugId = `GRV-${200 + submittedRows.length + 1}`;
      const cls = classifyDepartmentFallback(trimmed || 'Sanitation issue');
      setSubmittedRows((prev) => [
        {
          id: bugId,
          text: trimmed || '(blank grievance text)',
          wardRaw: `ward ${wardId}`,
          wardNormalized: `Ward ${wardId}`,
          department: cls.department,
          severity,
          createdAtRaw: new Date().toISOString(),
          createdAtNormalized: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
          isDuplicate: false,
          isBlank: !trimmed,
          isInvalidPayload: true,
          source: 'citizen_portal',
        },
        ...prev,
      ]);
      setSelectedId(bugId);
      setSubmitResponse({
        status: 201,
        ok: false,
        grievanceId: bugId,
        message: `201 Created (BUG): Invalid payload (ward_id=${wardId}) bypassed POST /api/v2/grievances and entered the Officer Queue! Fix app/routes.py to guard with HTTP 400.`,
      });
      return;
    }

    if (isInvalid) {
      const reason = !trimmed
        ? 'Blank text rejected'
        : emojiOnly
        ? 'Emoji-only text rejected'
        : badWard
        ? `Invalid ward_id=${wardId} (must be > 0)`
        : badSla
        ? `SLA overflow (${slaHours}h not in 1..720)`
        : 'Text exceeds 5000 characters';
      setSubmitResponse({
        status: 400,
        ok: true,
        message: `400 Bad Request (Guarded): ${reason}. Blocked cleanly by app/routes.py.`,
      });
      return;
    }

    const newId = `GRV-${200 + submittedRows.length + 1}`;
    const cls = classifyDepartmentFallback(trimmed);
    setSubmittedRows((prev) => [
      {
        id: newId,
        text: trimmed,
        wardRaw: `ward ${wardId}`,
        wardNormalized: `Ward ${wardId}`,
        department: cls.department,
        severity,
        createdAtRaw: new Date().toISOString(),
        createdAtNormalized: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
        isDuplicate: false,
        isBlank: false,
        source: 'citizen_portal',
      },
      ...prev,
    ]);
    setSelectedId(newId);
    setSubmitResponse({
      status: 201,
      ok: true,
      grievanceId: newId,
      message: `201 Created: Grievance ${newId} routed to ${cls.department} (Ward ${wardId}, ${severity}).`,
    });
  }

  return (
    <div className="p-4 space-y-4">
      {/* Embedded CivicFlow AI App Frame Header */}
      <div className="rounded-xl border border-hairline bg-inset overflow-hidden">
        <div className="px-4 py-3 border-b border-hairline bg-surface flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
            <div>
              <div className="text-xs font-semibold text-ink flex items-center gap-2">
                CivicFlow AI — Smart City Grievance Portal
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                    preview.systemBanner === 'OPERATIONAL'
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : preview.systemBanner === 'PARTIAL'
                      ? 'bg-[#FFFBEB] text-[#B45309]'
                      : 'bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {preview.systemBanner}
                </span>
              </div>
              <div className="text-[11px] text-ink-muted">
                Live interactive app preview wired to your saved Python, pandas, ML &amp; AI modules
              </div>
            </div>
          </div>

          {!preview.legacyRouteRemoved && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[11px] font-medium text-[#B91C1C]">
              <AlertTriangle className="w-3 h-3" />
              GET /api/v1/legacy-tickets exposed
            </span>
          )}
        </div>

        {/* CivicFlow Internal App Navigation */}
        <div className="px-3 py-2 bg-inset flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['citizen', 'Citizen Portal', Send],
                ['triage', `Officer Triage Queue (${visibleTriageRows.length})`, ClipboardList],
                ['analytics', 'Ward Analytics', BarChart3],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  subTab === key
                    ? 'btn-primary'
                    : 'bg-surface border border-hairline text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          <span className="text-[11px] text-ink-muted tabular-nums">
            CSV Hygiene: <strong className="text-ink">{preview.csvCleanScore}%</strong>
          </span>
        </div>
      </div>

      {/* TAB 1: CITIZEN GRIEVANCE SUBMISSION PORTAL */}
      {subTab === 'citizen' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-hairline bg-surface space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-ink">Submit a Municipal Grievance</h3>
                <p className="text-[11px] text-ink-muted">
                  Calls <code>POST /api/v2/grievances</code> using your live validation logic in <code>app/routes.py</code>.
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                  preview.wardValidationActive
                    ? 'bg-[#ECFDF5] text-[#047857]'
                    : 'bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {preview.wardValidationActive ? 'Ward Guard Active (400)' : 'Ward Guard Missing (BUG)'}
              </span>
            </div>

            {/* Quick QA / Edge-Case Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-ink-muted mr-1">Test Cases:</span>
              <button
                type="button"
                onClick={() => {
                  setGrievanceText('wtr main brst near oak st pls send crew asap');
                  setWardId(4);
                  setSeverity('HIGH');
                  setSlaHours(24);
                }}
                className="px-2 py-1 rounded border border-hairline bg-inset hover:bg-subtle text-ink"
              >
                Valid English Slang (Ward 4)
              </button>
              <button
                type="button"
                onClick={() => {
                  setGrievanceText('Overflowing garbage bin outside school');
                  setWardId(-1);
                  setSeverity('MEDIUM');
                  setSlaHours(48);
                }}
                className="px-2 py-1 rounded border border-hairline bg-inset hover:bg-subtle text-ink"
              >
                Negative Ward (-1)
              </button>
              <button
                type="button"
                onClick={() => {
                  setGrievanceText('   ');
                  setWardId(2);
                  setSeverity('LOW');
                  setSlaHours(24);
                }}
                className="px-2 py-1 rounded border border-hairline bg-inset hover:bg-subtle text-ink"
              >
                Blank Text
              </button>
              <button
                type="button"
                onClick={() => {
                  setGrievanceText('🚧🔥💧');
                  setWardId(3);
                  setSeverity('HIGH');
                  setSlaHours(24);
                }}
                className="px-2 py-1 rounded border border-hairline bg-inset hover:bg-subtle text-ink"
              >
                Emoji Noise
              </button>
            </div>

            <form onSubmit={handleCitizenSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-ink-secondary mb-1">
                  Complaint Description (English)
                </label>
                <textarea
                  rows={2}
                  value={grievanceText}
                  onChange={(e) => setGrievanceText(e.target.value)}
                  placeholder="Describe the civic issue in English..."
                  className="w-full px-3 py-2 text-xs border rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-ink-secondary mb-1">Ward ID</label>
                  <input
                    type="number"
                    value={wardId}
                    onChange={(e) => setWardId(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs border rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-secondary mb-1">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as GrievanceRecord['severity'])}
                    className="w-full px-3 py-1.5 text-xs border rounded-lg"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-secondary mb-1">SLA Hours</label>
                  <input
                    type="number"
                    value={slaHours}
                    onChange={(e) => setSlaHours(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs border rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-ink-muted">
                  Valid tickets are auto-classified and added to the Officer Triage Queue.
                </span>
                <button
                  type="submit"
                  className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium"
                >
                  <Send className="w-3.5 h-3.5" />
                  Submit Grievance
                </button>
              </div>
            </form>

            {submitResponse && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                  submitResponse.ok
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                }`}
              >
                <div>
                  <strong>HTTP {submitResponse.status}:</strong> {submitResponse.message}
                </div>
                {submitResponse.grievanceId && (
                  <button
                    type="button"
                    onClick={() => setSubTab('triage')}
                    className="underline font-semibold shrink-0"
                  >
                    View in Queue →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: OFFICER TRIAGE QUEUE */}
      {subTab === 'triage' && (
        <div className="space-y-4">
          {/* Dataset Hygiene & Filter Toolbar */}
          <div className="p-3.5 rounded-xl border border-hairline bg-inset space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-ink-muted mr-1">Dataset:</span>
                {(['cleaned', 'raw'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDatasetMode(mode)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                      datasetMode === mode
                        ? 'btn-primary'
                        : 'bg-surface border border-hairline text-ink-muted'
                    }`}
                  >
                    {mode === 'cleaned' ? 'Cleaned Pipeline Output' : 'Raw CSV (Dirty)'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-ink-muted" />
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value as 'ALL' | Department)}
                  className="px-2.5 py-1 text-xs border rounded-md"
                >
                  <option value="ALL">All Departments</option>
                  <option value="Water">Water</option>
                  <option value="Roads">Roads</option>
                  <option value="Power">Power</option>
                  <option value="Sanitation">Sanitation</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {[
                ['.copy() Raw Immutable', preview.csvUsesCopy],
                ['drop_duplicates()', preview.csvDeduplicated],
                ['pd.to_datetime()', preview.csvTimestampParsed],
              ].map(([label, ok]) => (
                <span
                  key={String(label)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${
                    ok
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                      : 'bg-surface border-hairline text-ink-muted'
                  }`}
                >
                  {ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                  {label}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            {/* Queue List */}
            <div className="xl:col-span-7 border border-hairline rounded-xl bg-surface divide-y divide-hairline max-h-[340px] overflow-y-auto">
              {visibleTriageRows.map((row) => {
                const isSelected = selectedTicket?.id === row.id;
                const displayWard =
                  datasetMode === 'cleaned' && preview.csvCleanScore > 0 ? row.wardNormalized : row.wardRaw;
                const displayTime =
                  datasetMode === 'cleaned' && preview.csvTimestampParsed
                    ? row.createdAtNormalized
                    : row.createdAtRaw;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={`w-full p-3 text-left transition-colors space-y-1 ${
                      isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-inset'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-ink tabular-nums">
                        {row.id} • {displayWard}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {row.isInvalidPayload && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] font-semibold">
                            INVALID BUG ROW
                          </span>
                        )}
                        {row.isDuplicate && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] font-medium">
                            Duplicate
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-inset border border-hairline text-ink-muted font-medium">
                          {row.department}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-inset border border-hairline text-ink font-semibold">
                          {row.severity}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-ink-secondary line-clamp-1">
                      {row.isBlank ? <em className="text-[#B91C1C]">(empty complaint text)</em> : row.text}
                    </div>
                    <div className="text-[10px] text-ink-muted tabular-nums">{displayTime}</div>
                  </button>
                );
              })}
            </div>

            {/* Officer Inspection Card */}
            <div className="xl:col-span-5 border border-hairline rounded-xl bg-surface p-4 space-y-3">
              {selectedTicket ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink tabular-nums">
                      {selectedTicket.id} • {selectedTicket.wardNormalized}
                    </span>
                    <span className="text-[11px] font-medium text-ink-muted">
                      {selectedTicket.source === 'citizen_portal' ? 'Live Citizen Portal' : 'Sample CSV'}
                    </span>
                  </div>

                  <p className="text-xs text-ink-secondary leading-relaxed p-2.5 rounded-lg bg-inset border border-hairline">
                    {selectedTicket.text || '(empty text row)'}
                  </p>

                  {/* ML Prediction Status */}
                  <div className="p-3 rounded-lg border border-hairline bg-inset space-y-1 text-xs">
                    <div className="font-semibold text-ink flex items-center justify-between">
                      <span>ML Department Prediction</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          preview.classifierReady
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {preview.classifierReady ? 'tfidf_logreg' : 'keyword_stub'}
                      </span>
                    </div>
                    <div className="text-ink-secondary">
                      Routed to <strong>{selectedTicket.department}</strong> (confidence:{' '}
                      {preview.classifierReady
                        ? classifyDepartmentFallback(selectedTicket.text).confidence
                        : 0.62}
                      )
                    </div>
                  </div>

                  {/* 2-Line Officer & Citizen Summarizer */}
                  <div
                    className={`p-3 rounded-lg border space-y-1.5 text-xs ${
                      preview.summarizerJsonGuarded
                        ? 'bg-[#ECFDF5]/50 border-[#A7F3D0]'
                        : 'bg-[#FFFBEB]/60 border-[#FDE68A]'
                    }`}
                  >
                    <div className="font-semibold text-ink flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        2-Line AI Triage Summary
                      </span>
                      <span className="text-[10px] font-medium text-ink-muted">
                        {preview.summarizerJsonGuarded ? 'Schema + Fallback Ready' : 'Stub Mode'}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-ink">Citizen: </span>
                      <span className="text-ink-secondary">
                        Your {selectedTicket.department} issue in {selectedTicket.wardNormalized} ({selectedTicket.severity}) has been logged for municipal dispatch.
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-ink-secondary">
                      <strong>Officer: </strong>[{selectedTicket.severity}] {selectedTicket.wardNormalized} /{' '}
                      {selectedTicket.department}: {(selectedTicket.text || 'Empty payload').slice(0, 72)}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs text-ink-muted">Select a grievance row to inspect triage details.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WARD ANALYTICS */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Total Records', analyticsStats.totalRaw],
              ['Clean Records', analyticsStats.cleanCount],
              ['Duplicates Detected', analyticsStats.duplicatesFound],
              ['Blank Text Rows', analyticsStats.blankRows],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-3.5 rounded-xl border border-hairline bg-surface">
                <div className="text-[11px] text-ink-muted">{label}</div>
                <div className="text-lg font-semibold text-ink tabular-nums mt-0.5">{val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-hairline bg-surface space-y-3">
              <h3 className="text-xs font-semibold text-ink">Grievances by Department</h3>
              {(['Water', 'Roads', 'Power', 'Sanitation'] as Department[]).map((dept) => {
                const count = analyticsStats.byDept[dept];
                const pct = analyticsStats.cleanCount > 0 ? Math.round((count / analyticsStats.cleanCount) * 100) : 0;
                return (
                  <div key={dept} className="space-y-1 text-xs">
                    <div className="flex justify-between tabular-nums">
                      <span className="font-medium text-ink">{dept}</span>
                      <span className="text-ink-muted">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-subtle overflow-hidden">
                      <div className="h-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 rounded-xl border border-hairline bg-surface space-y-2.5 text-xs">
              <h3 className="font-semibold text-ink flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Live Module Readiness
              </h3>
              {[
                ['API Input Guard (ward_id <= 0 -> 400)', preview.wardValidationActive],
                ['Legacy Route Removed (/api/v1/legacy-tickets)', preview.legacyRouteRemoved],
                ['Pandas Non-Mutating Copy (.copy())', preview.csvUsesCopy],
                ['Deduplication + Timestamp Parsing', preview.csvDeduplicated && preview.csvTimestampParsed],
                ['TF-IDF + LogisticRegression Trained', preview.classifierReady],
                ['Summarizer Schema + Timeout Fallback', preview.summarizerJsonGuarded],
              ].map(([label, ok]) => (
                <div key={String(label)} className="flex items-center justify-between gap-2 py-1 border-b border-hairline last:border-b-0">
                  <span className="text-ink-secondary">{label}</span>
                  <span className={`font-semibold ${ok ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                    {ok ? 'READY' : 'PENDING'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
