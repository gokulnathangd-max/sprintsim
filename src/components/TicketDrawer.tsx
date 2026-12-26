import { ReactNode } from 'react';

/**
 * TicketDrawer — redesigned side drawer for ticket actions
 * Consistent card layout, action buttons, progress indicators
 * Inspiration: Linear's side panel, Notion's sidebar
 */
export function TicketDrawer() {
  return (
    <div className="fixed right-0 top-0 bottom-0 z-50 w-64 bg-surface border-l border-border shadow-lg transform -translate-x-full sm:translate-x-0 transition-transform duration-300">
      <div className="h-full p-4 overflow-y-auto">
        {/* Tickets */}
        <div className="space-y-2">
          {/* Sample tickets */}
          <div className="rounded-md bg-subtle border border-border p-3 hover:bg-inset transition-colors">
            <div className="flex items-start gap-2">
              <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
              <div>
                <p className="text-[10px] font-medium text-ink">Setup Python venv</p>
                <p className="text-[10px] text-ink-secondary">2h ago</p>
              </div>
            </div>
          </div>
          <div className="rounded-md bg-subtle border border-border p-3 hover:bg-inset transition-colors">
            <div className="flex items-start gap-2">
              <span className="w-2 h-2 rounded-full bg-success shrink-0" />
              <div>
                <p className="text-[10px] font-medium text-ink">API validation rules</p>
                <p className="text-[10px] text-ink-secondary">Yesterday</p>
              </div>
            </div>
          </div>
          <div className="rounded-md bg-subtle border border-border p-3 hover:bg-inset transition-colors">
            <div className="flex items-start gap-2">
              <span className="w-2 h-2 rounded-full bg-warning shrink-0" />
              <div>
                <p className="text-[10px] font-medium text-ink">QA test suite</p>
                <p className="text-[10px] text-ink-secondary">3d ago</p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="mt-6 p-3 rounded-md bg-subtle border border-border">
          <p className="text-[10px] text-ink-secondary mb-2">Quick Actions</p>
          <div className="flex flex-col gap-1">
            <button className="text-[10px] font-medium text-ink underline hover:text-primary">Create Ticket</button>
            <button className="text-[10px] font-medium text-ink underline hover:text-primary">View Board</button>
          </div>
        </div>
      </div>
    </div>
  );
}