import { ReactNode } from 'react';

/**
 * KanbanBoard — redesigned column-based task board
 * Columns: To Do, In Progress, Code Review, QA, Ready, Done
 * Drag-and-drop friendly, consistent pill colors
 * Inspiration: Linear's kanban, Trello's card layout
 */
export function KanbanBoard() {
  const columns = [
    { id: 'todo', label: 'To Do', color: 'ink-muted' },
    { id: 'in-progress', label: 'In Progress', color: 'primary' },
    { id: 'code-review', label: 'Code Review', color: 'amber' },
    { id: 'qa', label: 'QA Testing', color: 'emerald' },
    { id: 'ready', label: 'Ready for Release', color: 'green' },
    { id: 'done', label: 'Done', color: 'ink-muted' },
  ];

  const tickets = [
    { id: 1, title: 'Setup Python venv', column: 'todo' },
    { id: 2, title: 'API validation rules', column: 'in-progress' },
    { id: 3, title: 'PR: add guard endpoints', column: 'code-review' },
    { id: 4, title: 'QA test suite', column: 'qa' },
    { id: 5, title: 'Deploy checklist', column: 'ready' },
    { id: 6, title: 'Ticket locked', column: 'done' },
  ];

  return (
    <div className="space-y-4">
      {/* Columns */}
      <div className="space-y-3">
        {columns.map((column) => (
          <div
            key={column.id}
            className="rounded-md bg-card border border-border h-[300px] overflow-y-auto p-4"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-medium text-ink">{column.label}</h3>
              <span className="text-[10px] font-semibold rounded bg-subtle px-1.5 py-0.5">
                {tickets.filter((t) => t.column === column.id).length}
              </span>
            </div>

            <div className="space-y-2">
              {tickets
                .filter((t) => t.column === column.id)
                .map((ticket) => (
                  <div
                    key={ticket.id}
                    className="p-2 rounded-sm bg-subtle text-xs text-ink hover:bg-inset transition-colors"
                  >
                    <div className="truncate line-clamp-1">{ticket.title}</div>
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}