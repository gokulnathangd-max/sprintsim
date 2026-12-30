import { useState } from 'react';
import { RefreshCw, Trash2, X, AlertTriangle } from 'lucide-react';
import { ROLES, ROLE_META } from '../constants';
import type { EngineeringRole, RoomMember } from '../types';

interface RotateRolesModalProps {
  open: boolean;
  members: RoomMember[];
  onClose: () => void;
  onAssignRole: (userId: string, role: EngineeringRole, note?: string) => Promise<void>;
  onRemoveStudent: (member: RoomMember) => void;
  onShiftRotation: (note?: string) => Promise<void>;
}

export function RotateRolesModal({
  open,
  members,
  onClose,
  onAssignRole,
  onRemoveStudent,
  onShiftRotation,
}: RotateRolesModalProps) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleShift() {
    setError(null);
    setBusy(true);
    try {
      await onShiftRotation(note.trim() || undefined);
      setNote('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rotate team.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSingleChange(userId: string, role: EngineeringRole) {
    setError(null);
    setBusy(true);
    try {
      await onAssignRole(userId, role, note.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-lg max-w-2xl w-full p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">Manage Roles &amp; Rotate Team</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Rotate student responsibilities mid-sprint while preserving immutable Role History and author locks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {members.length <= 1 ? (
          <div className="mb-4 p-3 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] flex items-start gap-2 text-xs text-[#1D4ED8]">
            <RefreshCw className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Solo Rotation Mode active:</strong> Since only 1 student is working through all roles in this room, rotating to Tech Lead allows them to review and approve their own PRs. Unfinished tickets are still flagged <em>Needs Reassignment</em>.
            </div>
          </div>
        ) : (
          <div className="mb-4 p-3 rounded-md bg-[#FFFBEB] border border-[#FDE68A] flex items-start gap-2 text-xs text-[#B45309]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Rotation Safety Rules active:</strong> Original authors remain blocked from approving their own PRs in multi-student rooms even if rotated to Tech Lead, and unfinished tickets on rotated engineers are flagged <em>Needs Reassignment</em>.
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <div className="mb-4">
          <label className="block text-xs font-medium text-[#334155] mb-1.5">
            Rotation Note (Optional — logged to room timeline)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Day 8 — QA & DevOps Rotation"
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
          />
        </div>

        <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto mb-5">
          {members.map((m) => (
            <div key={m.userId} className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[#0F172A]">{m.name}</div>
                <div className="text-xs text-[#64748B]">
                  {m.roleHistory.length} role stint{m.roleHistory.length === 1 ? '' : 's'} logged
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  disabled={busy}
                  value={m.currentRole || ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      handleSingleChange(m.userId, e.target.value as EngineeringRole);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] rounded-md bg-white text-[#0F172A]"
                >
                  <option value="" disabled>
                    Unassigned — Select role...
                  </option>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRemoveStudent(m)}
                  className="p-1.5 rounded border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C]"
                  title={`Remove ${m.name} from room`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
          <div className="text-[11px] text-[#64748B]">
            Shift order: Backend → Frontend → Tech Lead → QA → DevOps → Backend
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
            >
              Done
            </button>
            <button
              type="button"
              disabled={busy || members.length === 0}
              onClick={handleShift}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Shift Team Rotation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
