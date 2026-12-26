import { ReactNode } from 'react';
import { useState } from 'react';

/**
 * CreateTicketModal — redesigned modal with design system styling
 * Accessible form fields, labeled inputs, proper contrast
 * Inspiration: Vercel's form modals, Linear create flows
 */
export function CreateTicketModal({
  isOpen,
  onRequestClose,
  onSubmit,
  initialValues = {},
}: {
  isOpen: boolean;
  onRequestClose: () => void;
  onSubmit: (values: { title: string; description?: string; assignee?: string }) => void;
  initialValues?: { title: string; description?: string; assignee?: string };
}) {
  const [localIsOpen, setLocalIsOpen] = useState(isOpen);
  const [values, setValues] = useState({
    title: initialValues.title || '',
    description: initialValues.description,
    assignee: initialValues.assignee,
  });
  const [errors, setErrors] = useState<{ title?: string }>({});

  const handleSubmit = () => {
    const newErrors: { title?: string } = {};
    if (!values.title?.trim()) {
      newErrors.title = 'Title is required';
    }
    setErrors(newErrors);
    if (!newErrors.title) {
      onSubmit(values);
      setLocalIsOpen(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setValues({ ...values, [name]: value });
    if (errors[name]) {
      const newErrors = { ...errors };
      if (value.trim()) {
        delete newErrors[name];
      }
      setErrors(newErrors);
    }
  };

  if (!localIsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 hidden items-center justify-center"
      role="dialog"
      aria-modal="true"
    >
      {localIsOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm">
          <div className="fixed inset-0 flex items-center justify-center p-4 z-10">
            <div
              className="bg-card border border-border w-full max-w-md rounded-lg shadow-lg outline-none max-h-[90vh] overflow-y-auto"
              role="dialog"
              aria-modal="true"
            >
              <div className="px-6 py-6 space-y-4">
                <h2 className="text-xl font-semibold text-ink">
                  Create New Ticket
                </h2>

                {Object.keys(errors).length > 0 && (
                  <div
                    className="mb-3 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
                  >
                    {errors.title || 'Please fix the errors below'}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">
                      Title
                    </label>
                    <input
                      name="title"
                      type="text"
                      value={values.title}
                      onChange={handleChange}
                      className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
                      placeholder="What needs to be done?"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">
                      Description (optional)
                    </label>
                    <textarea
                      name="description"
                      value={values.description || ''}
                      onChange={handleChange}
                      className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-3 text-sm font-medium shadow-sm focus:border-primary focus:ring-2 focus:ring-primary/20 resize-y"
                      placeholder="Add details about this ticket..."
                    ></textarea>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">
                      Assignee (optional)
                    </label>
                    <select
                      name="assignee"
                      value={values.assignee || ''}
                      onChange={handleChange}
                      className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="">Unassigned</option>
                      <option value="BACKEND_DEV">Backend Dev</option>
                      <option value="FRONTEND_DEV">Frontend Dev</option>
                      <option value="TECH_LEAD">Tech Lead</option>
                      <option value="QA_ENGINEER">QA Engineer</option>
                      <option value="DEVOPS_ENGINEER">DevOps Engineer</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end space-x-2">
                  <button
                    onClick={onRequestClose}
                    className="w-px h-px rounded-md bg-subtle text-ink-muted"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmit}
                    className="px-4 py-2 rounded-md bg-primary text-primary-foreground"
                  >
                    Create
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}