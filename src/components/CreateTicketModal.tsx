import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ROLE_META, type SkillCategory } from '../constants';
import type { RoomMember } from '../types';

interface CreateTicketModalProps {
  open: boolean;
  members: RoomMember[];
  roomFiles?: { id: string; filePath: string; language: string; roleScope: string }[];
  onClose: () => void;
  onCreate: (payload: {
    title: string;
    userStory: string;
    acceptanceCriteria: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
    skillCategory?: SkillCategory;
    assigneeId?: string | null;
    isChangeRequest?: boolean;
    targetFiles?: string[];
    starterCode?: string;
  }) => Promise<void>;
}

export function CreateTicketModal({
  open,
  members,
  roomFiles = [],
  onClose,
  onCreate,
}: CreateTicketModalProps) {
  const [title, setTitle] = useState('');
  const [userStory, setUserStory] = useState('');
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('');
  const [priority, setPriority] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM');
  const [roleTrack, setRoleTrack] = useState<'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK'>('BACKEND_DEV');
  const [skillCategory, setSkillCategory] = useState<SkillCategory>('PYTHON_BACKEND');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [starterCode, setStarterCode] = useState('');
  const [isChangeRequest, setIsChangeRequest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  function toggleTargetFile(path: string) {
    setSelectedFiles((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]
    );
  }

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
        skillCategory,
        assigneeId: assigneeId || null,
        isChangeRequest,
        targetFiles: selectedFiles.length > 0 ? selectedFiles : undefined,
        starterCode: starterCode.trim() ? starterCode : undefined,
      });
      setTitle('');
      setUserStory('');
      setAcceptanceCriteria('');
      setPriority('MEDIUM');
      setRoleTrack('BACKEND_DEV');
      setAssigneeId('');
      setSelectedFiles([]);
      setStarterCode('');
      setIsChangeRequest(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="bg-surface border border-hairline rounded-xl shadow-xl max-w-2xl w-full p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-ink">Create Ticket / Change Request</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-muted hover:text-ink rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Ticket Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Fix Negative Amount Bug in /api/v2/charges"
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                className="w-full px-3 py-2 text-xs border rounded-lg"
              >
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Engineering Track</label>
              <select
                value={roleTrack}
                onChange={(e) => setRoleTrack(e.target.value as 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK')}
                className="w-full px-3 py-2 text-xs border rounded-lg"
              >
                <option value="BACKEND_DEV">Backend Dev</option>
                <option value="FRONTEND_DEV">Frontend Dev</option>
                <option value="FULLSTACK">Fullstack</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Certification Category</label>
              <select
                value={skillCategory}
                onChange={(e) => setSkillCategory(e.target.value as SkillCategory)}
                className="w-full px-3 py-2 text-xs border rounded-lg"
              >
                <option value="PYTHON_BACKEND">Python &amp; Backend (0/3)</option>
                <option value="DATA_SCIENCE">Data Analysis &amp; DS (0/3)</option>
                <option value="ML">Machine Learning (0/2)</option>
                <option value="AI_INTEGRATION">AI Integration (0/2)</option>
                <option value="QA_TESTING">QA Testing (0/2)</option>
                <option value="DEVOPS">DevOps &amp; Release (0/1)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Assign Engineer</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full px-3 py-2 text-xs border rounded-lg"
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

          {roomFiles.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Target File(s) in Shared Repo
              </label>
              <div className="border border-hairline rounded-lg p-2.5 bg-inset grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                {roomFiles.map((rf) => {
                  const checked = selectedFiles.includes(rf.filePath);
                  return (
                    <label
                      key={rf.id}
                      className={`px-2.5 py-1.5 rounded-md border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        checked ? 'border-[#2563EB] bg-[#EFF6FF]/60' : 'border-hairline bg-surface'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTargetFile(rf.filePath)}
                          className="rounded"
                        />
                        <span className="font-mono text-[11px] truncate text-ink">{rf.filePath}</span>
                      </span>
                      <span className="text-[10px] text-ink-muted shrink-0">{rf.roleScope}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">User Story</label>
            <textarea
              required
              rows={2}
              value={userStory}
              onChange={(e) => setUserStory(e.target.value)}
              placeholder="As a [role], I need [capability] so that [outcome]..."
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Acceptance Criteria</label>
            <textarea
              required
              rows={3}
              value={acceptanceCriteria}
              onChange={(e) => setAcceptanceCriteria(e.target.value)}
              placeholder="- Criterion 1&#10;- Criterion 2&#10;- Criterion 3"
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              Starter Code / Bug to Inject (Optional — overrides first target file)
            </label>
            <textarea
              rows={3}
              value={starterCode}
              onChange={(e) => setStarterCode(e.target.value)}
              placeholder="// Optional custom starter code or buggy snippet for the student to fix..."
              className="w-full px-3 py-2 text-xs font-mono border rounded-lg"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={isChangeRequest}
              onChange={(e) => setIsChangeRequest(e.target.checked)}
              className="rounded"
            />
            <span>Flag as Mid-Sprint Change Request</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:bg-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
