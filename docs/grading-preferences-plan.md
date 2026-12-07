# Grading preferences and CSV export

Status: implementation plan; preferences and export are not yet implemented.

## Confirmed decisions

- Configure a course grading default with optional lesson assignment overrides.
- A lesson without an override inherits the course default, including future default changes.
- Support completion-based and correctness-based grading, expressed as percentages.
- Keep equal node weighting and use each student's best completed assessment attempt for correctness.
- Switching grading preferences updates gradebook presentation for existing submissions. Preserve immutable original submission receipts, deadlines, and late-penalty policies.
- Display and CSV export must use the same effective preference and grade calculation.
- Preserve the existing final-deadline fallback: use unsubmitted work when no submission exists, with unanswered checks contributing zero.
- Keep analytics performance metrics independent of grading preferences.

## Completion-credit decision to clarify

**Provisionally approved by the instructor: a node whose required work is finished earns full completion credit even if the Knowledge Check failed.** Completion measures finishing required work, rather than passing. Confirm this interpretation with Hannah and the clients before final sign-off. This is an open product clarification, not a reason to silently change the agreed behavior.

Node completion remains independent of lesson submission. Lesson completion statistics continue to require a submission.

## UI requirements

Follow the existing instructor interface, typography, spacing, controls, and table patterns. Keep controls readable and spaced; avoid crowded toolbars, oversized explanatory banners, and nested cards.

- Course Details: one labeled grading-default select with a short explanatory sentence.
- Lesson assignment settings: one select with Use course default, Completion, and Correctness. Show the inherited mode clearly.
- Gradebook: keep the existing table. Put Export CSV in the existing actions area and identify effective grading modes without adding repeated controls to student cells.
- Preserve the compact result dialog and progressive disclosure introduced on this branch.

## Implementation sequence

1. Verify issue #79 behavior: roadmap submissions are recorded and reach the gradebook. Cover idempotency, improvement work, and deadline boundaries.
2. Add course default and nullable CourseLesson override, defaulting existing courses to correctness. Add an additive migration and authorized settings updates.
3. Build one server-side grade projection for display and export. Resolve the effective mode, derive grades from recorded submission work, and preserve snapshot policy and receipt history. Define historical completion evidence and missing-data handling explicitly; do not infer unsupported completion from current edited content.
4. Update gradebook presentation to use that projection. Confirm completion weighting, handling of nodes without assessments, best-result selection after switching modes, and late penalties in both modes with focused tests.
5. Add an authorized server-side CSV export with stable student ID, name, email, and lesson percentage columns. Protect against spreadsheet formula injection and use the same precision and missing-value rules as the gradebook.
6. Verify displayed/exported parity, lesson overrides and inheritance, mode switching, incomplete and absent work, completion-only lessons, historical content, penalties, and access control. Review desktop and narrow layouts.

## Remaining implementation specifications

Document these before finalizing the calculator and export:

- How historical snapshots establish completion credit, especially exhausted retries and non-quiz tasks.
- Which recorded submission wins under completion grading and how its recorded penalty applies; do not assume the existing highest correctness grade also yields the highest completion grade.
- How pre-deadline missing values are represented in CSV while keeping numeric percentages usable and consistent with displayed states.

## Suggested commits

1. feat: add course grading defaults and lesson overrides
2. feat: project gradebook percentages by grading preference
3. feat: export configured gradebook grades as CSV

Include relevant tests with each change. Blackboard integration and AI-assisted grading are out of scope.
