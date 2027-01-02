// ts shapes for the two types of node data the lesson ui uses
// node in the library
export interface PaletteNode {
  id: string;
  title: string;
  summary: string | null;
  nodeType?: import('@prisma/client').NodeType;
  quizBankCount: number;
  /** Raw bank size is used as a fallback for older callers and fixtures. */
  quizSelectableCount?: number;
  checkpointCount: number;
}
// node in the lesson
export interface LessonNodeEntry {
  instanceId: string;
  nodeId: string;
  title: string;
  passingPercent: string;
  allowedAttempts?: number | null;
  quizQuestionCount: string;
  isRequired: boolean;
  nodeType?: import('@prisma/client').NodeType;
  quizBankCount: number;
  quizSelectableCount?: number;
}
