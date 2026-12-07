'use client';
import { useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { AllCommunityModule, ModuleRegistry, type ColDef, type ICellRendererParams } from 'ag-grid-community';
import { instructorGridTheme } from '@/app/components/InstructorGrid/theme';
import styles from '../gradebook/page.module.css';
import selectStyles from '@/app/components/Select/Select.module.css';
import shared from '@/app/components/InstructorGrid/grid.module.css';
import type { MetricRow } from '@/lib/courseAnalytics';
ModuleRegistry.registerModules([AllCommunityModule]);
const percent = ({ value }: { value: number | null }) => (value == null ? '—' : `${Number(value.toFixed(2))}%`);
export default function Analytics({ data }: { data: { lesson: MetricRow; nodes: MetricRow[] }[] }) {
  const [selected, setSelected] = useState('');
  const current = data.find((d) => d.lesson.id === selected);
  const rows = current ? current.nodes : data.map((d) => d.lesson);
  const columns: ColDef<MetricRow>[] = [
    {
      field: 'title',
      headerName: current ? 'Node' : 'Lesson',
      pinned: 'left',
      minWidth: 240,
      flex: 1,
      cellRenderer: ({ data: row }: ICellRendererParams<MetricRow>) =>
        row && !current ? (
          <button
            className={styles.gradeButton}
            type="button"
            onClick={() => setSelected(row.id)}
            aria-label={`View node analytics for ${row.title}`}
          >
            {row.title}
          </button>
        ) : (
          row?.title
        ),
    },
    { field: 'students', headerName: 'Enrolled students' },
    { field: 'completed', headerName: current ? 'Nodes finished' : 'Students submitted' },
    { field: 'completionRate', headerName: 'Completion rate', valueFormatter: percent },
    { field: 'averageScore', headerName: 'Avg. best KC score', valueFormatter: percent },
    { field: 'passed', headerName: 'Passed' },
    { field: 'failed', headerName: 'Failed' },
    {
      colId: 'passRate',
      headerName: 'Pass rate',
      valueGetter: ({ data: r }) => (r && r.passed + r.failed ? (r.passed / (r.passed + r.failed)) * 100 : null),
      valueFormatter: percent,
    },
    {
      colId: 'failRate',
      headerName: 'Fail rate',
      valueGetter: ({ data: r }) => (r && r.passed + r.failed ? (r.failed / (r.passed + r.failed)) * 100 : null),
      valueFormatter: percent,
    },
    { field: 'unattempted', headerName: 'Unattempted' },
    { field: 'unfinished', headerName: 'In progress' },
    { field: 'overdue', headerName: 'Overdue (not finished)' },
    { field: 'attemptsStarted', headerName: 'Attempts started' },
    { field: 'attemptsCompleted', headerName: 'Attempts completed' },
  ];
  return (
    <>
      <div className={styles.analyticsToolbar}>
        <h3 className={styles.tableHeading}>{current ? `${current.lesson.title} · Nodes` : 'Lesson performance'}</h3>
        <label className={styles.lessonFilter}>
          Lesson
          <select
            className={`${selectStyles.control} ${selectStyles.compact}`}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">All lessons</option>
            {data.map((d) => (
              <option key={d.lesson.id} value={d.lesson.id}>
                {d.lesson.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!rows.length ? (
        <p>{current ? 'This lesson has no nodes.' : 'No lessons assigned. Add lessons from the Details tab.'}</p>
      ) : (
        <>
          {!rows.some((r) => r.attemptsStarted) && <p>No student activity recorded for this view.</p>}
          <div className={shared.grid} aria-label="Course analytics">
            <AgGridReact<MetricRow>
              theme={instructorGridTheme}
              rowData={rows}
              columnDefs={columns}
              defaultColDef={{ sortable: true, resizable: true, filter: true, floatingFilter: true, width: 180 }}
              getRowId={({ data }) => data.id}
              rowHeight={44}
              animateRows={false}
              overlayNoRowsTemplate="No results match these filters."
            />
          </div>
        </>
      )}
    </>
  );
}
