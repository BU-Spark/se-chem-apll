/** @jest-environment node */
import { createHash } from 'node:crypto';
import { nodeKey, type WorkNode } from './content';

function workNode(blockTag?: string | null): WorkNode {
  const quizQuestion = {
    id: 'question',
    nodeId: 'node',
    sortOrder: 0,
    prompt: 'Value?',
    feedbackCorrect: null,
    feedbackIncorrect: null,
    options: { type: 'shortAnswer', answerMode: 'exact', expectedAnswer: 1 },
    correctIndices: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    variants: [],
    ...(blockTag !== undefined ? { blockTag } : {}),
  };
  return {
    id: 'lesson-node',
    passingPercent: 70,
    quizQuestionCount: 1,
    node: { title: 'Node', quizQuestions: [quizQuestion], checkpoints: [] },
  } as unknown as WorkNode;
}

describe('question block content keys', () => {
  describe.each([1, 2])('MCQ variant format v%i', (version) => {
    function mcqNode(blockTag?: string | null): WorkNode {
      const node = workNode(blockTag);
      const question = node.node.quizQuestions[0];
      question.prompt = 'Choose {{kind}}.';
      question.options = {
        type: 'variantMultipleChoice',
        version,
        ...(version === 1
          ? {
              choices: [
                { id: 'a', content: 'HCl' },
                { id: 'b', content: 'NaCl' },
              ],
            }
          : {}),
      };
      question.variants = [
        {
          id: 'variant',
          quizQuestionId: question.id,
          sortOrder: 0,
          values: { kind: 'an acid' },
          answer: {
            type: 'multipleChoice',
            correctChoiceIds: ['a'],
            ...(version === 2
              ? {
                  choices: [
                    { id: 'a', content: 'HCl' },
                    { id: 'b', content: 'NaCl' },
                  ],
                }
              : {}),
          },
        },
      ];
      return node;
    }

    it.each([undefined, null, '', '   '])('preserves the pre-block hash with tag %p', (tag) => {
      const before = mcqNode();
      // Before block tags, MCQ variants were hashed with the full question row.
      const expected = createHash('sha256')
        .update(
          JSON.stringify({
            id: before.id,
            passingPercent: before.passingPercent,
            quizQuestionCount: before.quizQuestionCount,
            title: before.node.title,
            quiz: before.node.quizQuestions,
            checkpoints: before.node.checkpoints,
          })
        )
        .digest('hex');
      expect(nodeKey(mcqNode(tag))).toBe(expected);
    });

    it('normalizes tags while retaining meaningful tag and variant edits', () => {
      expect(nodeKey(mcqNode(' Acids '))).toBe(nodeKey(mcqNode('acids')));
      expect(nodeKey(mcqNode('bases'))).not.toBe(nodeKey(mcqNode('acids')));
      expect(nodeKey(mcqNode('acids'))).not.toBe(nodeKey(mcqNode()));
      const edited = mcqNode();
      edited.node.quizQuestions[0].variants[0].values = { kind: 'a base' };
      expect(nodeKey(edited)).not.toBe(nodeKey(mcqNode()));
    });
  });

  it('does not change existing untagged attempt keys when blockTag is added as null', () => {
    expect(nodeKey(workNode(null))).toBe(nodeKey(workNode()));
  });

  it('tracks tags case-insensitively and notices meaningful tag edits', () => {
    expect(nodeKey(workNode(' Acids '))).toBe(nodeKey(workNode('acids')));
    expect(nodeKey(workNode('bases'))).not.toBe(nodeKey(workNode('acids')));
  });
});

it('preserves standard work on migration and distinguishes a conversion to quiz only', () => {
  const entry = workNode();
  const previous = nodeKey(entry);
  entry.node.nodeType = 'STANDARD';
  expect(nodeKey(entry)).toBe(previous);
  entry.node.nodeType = 'QUIZ_ONLY';
  expect(nodeKey(entry)).not.toBe(previous);
});
