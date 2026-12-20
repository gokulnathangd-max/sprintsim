import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ROLE_META } from '../constants';
import type { RoomMember } from '../types';

interface CreateTicketModalProps {
  open: boolean;
  members: RoomMember[];
  onClose: () => void;
  onCreate: (payload: {
    title: string;
    userStory: string;
    acceptanceCriteria: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
    assigneeId?: string | null;
    isChangeRequest?: boolean;
  }) => Promise<void>;
}

export function CreateTicketModal({ open, members, onClose, onCreate }: CreateTicketModalProps) {
  const [title, setTitle] = useState('');
  const [userStory, setUserStory] = useState('');
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('');
  const [priority, setPriority] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM');
  const [roleTrack, setRoleTrack] = useState<'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK'>('BACKEND_DEV');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [isChangeRequest, setIsChangeRequest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        title,
        userStory,
        acceptanceCriteria,
        priority,
        roleTrack,
        assigneeId: assigneeId || null,
        isChangeRequest,
      });
      setTitle('');
      setUserStory('');
      setAcceptanceCriteria('');
      setPriority('MEDIUM');
      setRoleTrack('BACKEND_DEV');
      setAssigneeId('');
      setIsChangeRequest(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-lg max-w-xl w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Create Ticket / Change Request</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Ticket Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Add Webhook Retry Dead-Letter Queue"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white"
              >
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">Engineering Track</label>
              <select
                value={roleTrack}
                onChange={(e) => setRoleTrack(e.target.value as 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK')}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white"
              >
                <option value="BACKEND_DEV">Backend Dev</option>
                <option value="FRONTEND_DEV">Frontend Dev</option>
                <option value="FULLSTACK">Fullstack</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">Assign Engineer</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} ({m.currentRole ? ROLE_META[m.currentRole].shortLabel : 'No role'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">User Story</label>
            <textarea
              required
              rows={2}
              value={userStory}
              onChange={(e) => setUserStory(e.target.value)}
              placeholder="As a [role], I need [capability] so that [outcome]..."
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Acceptance Criteria</label>
            <textarea
              required
              rows={3}
              value={acceptanceCriteria}
              onChange={(e) => setAcceptanceCriteria(e.target.value)}
              placeholder="- Criterion 1&#10;- Criterion 2&#10;- Criterion 3"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={isChangeRequest}
              onChange={(e) => setIsChangeRequest(e.target.checked)}
              className="rounded border-[#CBD5E1]"
            />
            <span>Flag as Mid-Sprint Change Request</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
